import { TrackedCompany, HarvestedJob } from '../types.js';
import { isStudentRole, isIndiaOrRemoteLocation } from '../filter.js';
import { paceHost } from '../utils.js';
import { buildHarvestedJobFromRaw } from './shared.js';

const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

// Edge-wide circuit breaker: if *.myworkdayjobs.com returns HTTP 429, pause gracefully for 25 minutes
let workdayCooldownUntil = 0;

export function isWorkdayInCooldown(): boolean {
  return Date.now() < workdayCooldownUntil;
}

function parseWorkdayRelativeDate(postedOn?: string): string {
  const now = Date.now();
  const s = (postedOn || '').toLowerCase();
  if (s.includes('today')) return new Date(now).toISOString();
  if (s.includes('yesterday')) return new Date(now - 24 * 60 * 60 * 1000).toISOString();
  const match = s.match(/(\d+)\+?\s*day/);
  if (match) {
    const days = Math.min(90, parseInt(match[1], 10));
    return new Date(now - days * 24 * 60 * 60 * 1000).toISOString();
  }
  return new Date(now - 3 * 24 * 60 * 60 * 1000).toISOString();
}

function resolveWorkdayTarget(company: TrackedCompany): { tenant: string; host: string; site: string } | null {
  if (company.workdayHost && company.workdaySite) {
    const tenant = company.workdayHost.split('.')[0];
    return { tenant, host: company.workdayHost, site: company.workdaySite };
  }
  const [tenant, site] = company.boardToken.split(':');
  if (tenant && site && company.workdayHost) {
    return { tenant, host: company.workdayHost, site };
  }
  return null;
}

/**
 * Polite, list-first Workday CXS adapter:
 * - Paces globally across myworkdayjobs.com to prevent 429 edge blocks
 * - Uses full pagination (limit=20 per page) across focused student queries ("intern", "graduate")
 * - Fetches individual job detail CXS JSON ONLY for brand-new unseen postings cached in Postgres
 */
export async function fetchWorkdayJobs(
  company: TrackedCompany,
  existingByExternalKey?: Map<string, { descriptionText?: string | null; postedAt?: Date }>
): Promise<{ jobs: HarvestedJob[]; rateLimited: boolean }> {
  if (isWorkdayInCooldown()) {
    return { jobs: [], rateLimited: true };
  }

  const target = resolveWorkdayTarget(company);
  if (!target) {
    return { jobs: [], rateLimited: false };
  }

  const origin = `https://${target.host}`;
  const pageUrl = `${origin}/${target.site}`;
  const cxsBase = `${origin}/wday/cxs/${target.tenant}/${target.site}`;

  try {
    // 1. Obtain session cookies gently
    await paceHost('workday-edge', 1600);
    const initRes = await fetch(pageUrl, {
      signal: AbortSignal.timeout(7000),
      headers: { 'User-Agent': BROWSER_UA },
    });

    if (initRes.status === 429) {
      workdayCooldownUntil = Date.now() + 25 * 60 * 1000;
      console.warn('[Harvester:Workday] Rate limited (429) — cooling down Workday cluster for 25m.');
      return { jobs: [], rateLimited: true };
    }

    const cookies = (initRes.headers.getSetCookie ? initRes.headers.getSetCookie() : [])
      .map((c) => c.split(';')[0])
      .join('; ');

    const commonHeaders: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'User-Agent': BROWSER_UA,
      Origin: origin,
      Referer: pageUrl,
      ...(cookies ? { Cookie: cookies } : {}),
    };

    const seenPaths = new Set<string>();
    const rawMatched: any[] = [];

    // Focused student searches avoid scanning thousands of senior postings
    for (const searchText of ['intern', 'graduate']) {
      let offset = 0;
      const limit = 20;
      let total = 20;

      while (offset < total && offset < 200) {
        await paceHost('workday-edge', 1500);
        const listRes = await fetch(`${cxsBase}/jobs`, {
          method: 'POST',
          headers: commonHeaders,
          body: JSON.stringify({ appliedFacets: {}, limit, offset, searchText }),
          signal: AbortSignal.timeout(7000),
        });

        if (listRes.status === 429) {
          workdayCooldownUntil = Date.now() + 25 * 60 * 1000;
          return { jobs: [], rateLimited: true };
        }
        if (!listRes.ok) break;

        const data: any = await listRes.json();
        if (offset === 0 && typeof data.total === 'number') {
          total = data.total;
        }

        const postings: any[] = data.jobPostings || [];
        if (postings.length === 0) break;

        for (const post of postings) {
          const extPath = post.externalPath;
          if (!extPath || seenPaths.has(extPath)) continue;
          seenPaths.add(extPath);

          const title = post.title || '';
          const locText = post.locationsText || '';
          if (isStudentRole(title) && isIndiaOrRemoteLocation([locText])) {
            rawMatched.push(post);
          }
        }

        if (postings.length < limit) break;
        offset += limit;
      }
    }

    const results: HarvestedJob[] = [];
    let detailCalls = 0;

    for (const post of rawMatched) {
      const extPath = post.externalPath as string;
      const externalId = extPath.replace(/^\/+/, '').replace(/[^a-zA-Z0-9_-]+/g, '_');
      const externalKey = `workday:${company.slug}:${externalId}`;
      const existing = existingByExternalKey?.get(externalKey);

      let descHtml = existing?.descriptionText || '';
      let primaryLocation = post.locationsText || 'India';
      let applyUrl = `${origin}/${target.site}${extPath}`;
      let postedIso = existing?.postedAt
        ? existing.postedAt.toISOString()
        : parseWorkdayRelativeDate(post.postedOn);

      // Detail call ONLY when we do not already have this job's description in Postgres
      if (!descHtml && detailCalls < 8) {
        try {
          await paceHost('workday-edge', 1400);
          const detRes = await fetch(`${cxsBase}${extPath}`, {
            headers: commonHeaders,
            signal: AbortSignal.timeout(7000),
          });
          if (detRes.status === 429) {
            workdayCooldownUntil = Date.now() + 25 * 60 * 1000;
            break;
          }
          if (detRes.ok) {
            const det: any = await detRes.json();
            const info = det?.jobPostingInfo;
            if (info) {
              descHtml = info.jobDescription || '';
              if (info.externalUrl) applyUrl = info.externalUrl;
              if (info.startDate) postedIso = info.startDate;
              // Format primary location safely with country descriptor (do not mix into additionalLocations)
              if (info.location) {
                const country = info.country?.descriptor;
                primaryLocation = country && !info.location.toLowerCase().includes(country.toLowerCase())
                  ? `${info.location}, ${country}`
                  : info.location;
              }
            }
            detailCalls++;
          }
        } catch {}
      }

      const built = buildHarvestedJobFromRaw({
        externalId,
        company,
        title: post.title || '',
        locations: [primaryLocation],
        descriptionHtmlOrText: descHtml,
        publishedAtIso: postedIso,
        url: applyUrl,
        source: 'workday',
      });

      if (built) results.push(built);
    }

    return { jobs: results, rateLimited: false };
  } catch (err: any) {
    console.warn(`[Harvester:Workday] ${company.name} notice:`, err.message);
    return { jobs: [], rateLimited: false };
  }
}
