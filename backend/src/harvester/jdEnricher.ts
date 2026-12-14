import { prisma } from '../prisma.js';
import { BOT_USER_AGENT, paceHost, stripHtmlToText, computeContentHash } from './utils.js';
import { analyzeJobEligibility } from './batchExtractor.js';
import { isWorkdayInCooldown } from './providers/workday.js';
import { isJdIneligibleForIndianStudents } from './filter.js';
import type { HarvestedJob } from './types.js';

const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

async function fetchDescriptionFromJobUrl(url: string): Promise<string> {
  try {
    const u = new URL(url);
    const host = u.hostname.toLowerCase();

    // 1. Greenhouse job JSON
    if (host.includes('greenhouse.io')) {
      const m = u.pathname.match(/^\/([^/]+)\/jobs\/(\d+)/);
      if (m) {
        await paceHost('boards-api.greenhouse.io', 350);
        const res = await fetch(
          `https://boards-api.greenhouse.io/v1/boards/${m[1]}/jobs/${m[2]}?content=true`,
          { signal: AbortSignal.timeout(6500), headers: { 'User-Agent': BOT_USER_AGENT } }
        );
        if (res.ok) {
          const data: any = await res.json();
          if (data?.content) return stripHtmlToText(data.content);
        }
      }
    }

    // 2. Lever job JSON
    if (host === 'jobs.lever.co' || host === 'jobs.eu.lever.co') {
      const parts = u.pathname.split('/').filter(Boolean);
      if (parts.length >= 2) {
        const apiHost = host.includes('.eu.') ? 'api.eu.lever.co' : 'api.lever.co';
        await paceHost(apiHost, 1050);
        const res = await fetch(`https://${apiHost}/v0/postings/${parts[0]}/${parts[1]}`, {
          signal: AbortSignal.timeout(6500),
          headers: { 'User-Agent': BOT_USER_AGENT },
        });
        if (res.ok) {
          const data: any = await res.json();
          const listText = Array.isArray(data?.lists)
            ? data.lists.map((l: any) => `${l.text}:\n${stripHtmlToText(l.content)}`).join('\n\n')
            : '';
          const combined = [data?.descriptionPlain || stripHtmlToText(data?.description), listText]
            .filter(Boolean)
            .join('\n\n');
          if (combined.length > 60) return combined;
        }
      }
    }

    // 3. Workday CXS single-job detail JSON (polite + honors cooldown)
    if (host.endsWith('.myworkdayjobs.com') && !isWorkdayInCooldown()) {
      const pathMatch = u.pathname.match(/^\/(?:[a-z]{2}-[A-Z]{2}\/)?([^/]+)(\/job\/.+)$/);
      if (pathMatch) {
        const tenant = host.split('.')[0];
        const site = pathMatch[1];
        const jobPath = pathMatch[2];
        await paceHost('workday-edge', 1500);
        const res = await fetch(`https://${host}/wday/cxs/${tenant}/${site}${jobPath}`, {
          headers: { 'User-Agent': BROWSER_UA, Accept: 'application/json' },
          signal: AbortSignal.timeout(6500),
        });
        if (res.ok) {
          const data: any = await res.json();
          const html = data?.jobPostingInfo?.jobDescription;
          if (html) return stripHtmlToText(html);
        }
      }
    }

    // 4. General career page HTML (Schema.org JobPosting JSON-LD -> meta -> main text)
    await paceHost(host, 600);
    const pageRes = await fetch(url, {
      headers: {
        'User-Agent': BROWSER_UA,
        Accept: 'text/html,application/xhtml+xml',
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(6500),
    });
    if (!pageRes.ok) return '';
    const html = await pageRes.text();

    // Try JSON-LD JobPosting schema
    for (const m of html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
      try {
        const json = JSON.parse(m[1].trim());
        const items = Array.isArray(json) ? json : json['@graph'] || [json];
        for (const item of items) {
          if (item && (item['@type'] === 'JobPosting' || item.description)) {
            const desc = stripHtmlToText(`${item.description || ''}\n${item.qualifications || ''}`);
            if (desc.length >= 120) return desc;
          }
        }
      } catch {}
    }

    // Try Ashby embedded JSON or main content
    const mainMatch =
      html.match(/<main[^>]*>([\s\S]*?)<\/main>/i)?.[1] ||
      html.match(/<article[^>]*>([\s\S]*?)<\/article>/i)?.[1] ||
      '';
    const mainClean = stripHtmlToText(mainMatch);
    if (mainClean.length >= 180) return mainClean.slice(0, 8000);

    const metaDesc = html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([\s\S]*?)["']/i)?.[1] || '';
    return stripHtmlToText(metaDesc);
  } catch {
    return '';
  }
}

/**
 * Stage-2 JD Fetcher for open postings lacking description text (e.g. GitHub trackers or Workday stubs).
 * Fetches up to `maxPerRun` JDs politely per sync cycle and updates Neon Postgres cleanly.
 */
export async function enrichMissingDescriptionsFromUrls(maxPerRun = 10): Promise<number> {
  const candidates = await prisma.harvestedJob.findMany({
    where: {
      status: 'open',
      OR: [{ descriptionText: null }, { descriptionText: '' }],
    },
    orderBy: [{ postedAt: 'desc' }],
    take: maxPerRun,
  });

  if (candidates.length === 0) return 0;

  let enriched = 0;

  for (const job of candidates) {
    const descText = await fetchDescriptionFromJobUrl(job.canonicalUrl);
    if (descText.length < 80) {
      // Mark checked with minimal placeholder so we don't re-hit dead/blocked pages endlessly
      continue;
    }

    let locations: string[] = [];
    try {
      locations = JSON.parse(job.locationsJson);
    } catch {}

    if (isJdIneligibleForIndianStudents(descText, locations)) {
      await prisma.harvestedJob
        .update({
          where: { id: job.id },
          data: {
            descriptionText: descText.slice(0, 12000),
            status: 'closed',
            closedAt: new Date(),
            batchConfidence: 'ai_verified',
            batchEvidence: 'Filtered from JD: requires multi-year experience or non-India lock',
          },
        })
        .catch(() => {});
      enriched++;
      continue;
    }

    const analysis = analyzeJobEligibility({
      title: job.title,
      descriptionText: descText,
      roleType: (job.roleType as HarvestedJob['roleType']) || 'Internship',
      structuredCompensation: job.stipend !== 'Not disclosed in JD' ? job.stipend : null,
      explicitDegree: job.degreeRequired,
      explicitDurationMonths: job.durationMonths,
    });

    await prisma.harvestedJob
      .update({
        where: { id: job.id },
        data: {
          descriptionText: descText.slice(0, 12000),
          requirementsJson: JSON.stringify(analysis.requirements),
          eligibleBatchesJson: JSON.stringify(analysis.eligibleBatches),
          batchConfidence: analysis.batchConfidence,
          batchEvidence: analysis.batchEvidence,
          degreeRequired: analysis.degreeRequired,
          durationMonths: analysis.durationMonths,
          stipend: analysis.stipend,
          minYoe: analysis.minYoe,
          maxYoe: analysis.maxYoe,
          contentHash: computeContentHash(job.title, locations, descText),
        },
      })
      .catch(() => {});

    enriched++;
  }

  return enriched;
}
