import { TrackedCompany, HarvestedJob } from '../types.js';
import { BOT_USER_AGENT, paceHost } from '../utils.js';
import { buildHarvestedJobFromRaw } from './shared.js';

/**
 * Workable public widget API (supports ?details=true for full descriptions in 1 call)
 */
export async function fetchWorkableJobs(company: TrackedCompany): Promise<HarvestedJob[]> {
  try {
    await paceHost('apply.workable.com', 350);
    const url = `https://apply.workable.com/api/v1/widget/accounts/${company.boardToken}?details=true`;
    const res = await fetch(url, {
      signal: AbortSignal.timeout(8000),
      headers: { 'User-Agent': BOT_USER_AGENT },
    });
    if (!res.ok) return [];
    const data: any = await res.json();
    const rawJobs: any[] = data?.jobs || [];
    const results: HarvestedJob[] = [];

    for (const job of rawJobs) {
      const locs: string[] = [];
      if (job.city || job.country) {
        locs.push([job.city, job.state, job.country].filter(Boolean).join(', '));
      }
      if (job.telecommuting) locs.push('Remote');

      const built = buildHarvestedJobFromRaw({
        externalId: String(job.shortcode || job.id || job.url),
        company,
        title: job.title || '',
        locations: locs.length > 0 ? locs : ['Remote'],
        descriptionHtmlOrText: job.description || '',
        rawCategory: job.department,
        commitment: job.employment_type,
        publishedAtIso: job.published_on,
        url: job.url || job.application_url || `https://apply.workable.com/${company.boardToken}`,
        source: 'direct_ats',
      });
      if (built) results.push(built);
    }
    return results;
  } catch (err: any) {
    console.warn(`[Harvester:Workable] ${company.name} notice:`, err.message);
    return [];
  }
}

/**
 * Recruitee public offers JSON API
 */
export async function fetchRecruiteeJobs(company: TrackedCompany): Promise<HarvestedJob[]> {
  try {
    const url = `https://${company.boardToken}.recruitee.com/api/offers/`;
    const res = await fetch(url, {
      signal: AbortSignal.timeout(8000),
      headers: { 'User-Agent': BOT_USER_AGENT },
    });
    if (!res.ok) return [];
    const data: any = await res.json();
    const offers: any[] = data?.offers || [];
    const results: HarvestedJob[] = [];

    for (const job of offers) {
      const locs: string[] = [];
      if (job.location) locs.push(job.location);
      if (job.remote) locs.push('Remote');

      const desc = [job.description, job.requirements].filter(Boolean).join('\n\n');
      const salary = job.min_salary || job.max_salary
        ? `${job.currency || ''}${job.min_salary || ''}–${job.max_salary || ''}`
        : null;

      const built = buildHarvestedJobFromRaw({
        externalId: String(job.id || job.slug),
        company,
        title: job.title || '',
        locations: locs.length > 0 ? locs : ['Remote'],
        descriptionHtmlOrText: desc,
        rawCategory: job.department,
        commitment: job.employment_type_code,
        publishedAtIso: job.published_at || job.created_at,
        url: job.careers_url || job.careers_apply_url || `https://${company.boardToken}.recruitee.com`,
        source: 'direct_ats',
        structuredCompensation: salary,
      });
      if (built) results.push(built);
    }
    return results;
  } catch (err: any) {
    console.warn(`[Harvester:Recruitee] ${company.name} notice:`, err.message);
    return [];
  }
}

/**
 * Pinpoint public postings.json API (company & published_at are always null; relies on tracked board + DB firstSeenAt)
 */
export async function fetchPinpointJobs(company: TrackedCompany): Promise<HarvestedJob[]> {
  try {
    const url = `https://${company.boardToken}.pinpointhq.com/postings.json`;
    const res = await fetch(url, {
      signal: AbortSignal.timeout(8000),
      headers: { 'User-Agent': BOT_USER_AGENT },
    });
    if (!res.ok) return [];
    const raw: any = await res.json();
    const list: any[] = Array.isArray(raw) ? raw : raw?.data || [];
    const results: HarvestedJob[] = [];

    for (const job of list) {
      const locs = [job.location?.name, job.workplace_type === 'remote' ? 'Remote' : ''].filter(Boolean);
      const built = buildHarvestedJobFromRaw({
        externalId: String(job.id),
        company,
        title: job.title || '',
        locations: locs.length > 0 ? locs : ['Remote'],
        descriptionHtmlOrText: [job.description, job.compensation].filter(Boolean).join('\n'),
        rawCategory: job.job?.department?.name,
        commitment: job.employment_type_text,
        url: job.url || `https://${company.boardToken}.pinpointhq.com`,
        source: 'direct_ats',
        structuredCompensation: job.compensation || null,
      });
      if (built) results.push(built);
    }
    return results;
  } catch (err: any) {
    console.warn(`[Harvester:Pinpoint] ${company.name} notice:`, err.message);
    return [];
  }
}

/**
 * Gem public job board JSON API
 */
export async function fetchGemJobs(company: TrackedCompany): Promise<HarvestedJob[]> {
  try {
    await paceHost('api.gem.com', 300);
    const url = `https://api.gem.com/job_board/v0/${company.boardToken}/job_posts/`;
    const res = await fetch(url, {
      signal: AbortSignal.timeout(8000),
      headers: { 'User-Agent': BOT_USER_AGENT },
    });
    if (!res.ok) return [];
    const list: any = await res.json();
    if (!Array.isArray(list)) return [];
    const results: HarvestedJob[] = [];

    for (const job of list) {
      const locs = Array.isArray(job.offices) && job.offices.length > 0
        ? job.offices.map((o: any) => o.location?.name || o.name).filter(Boolean)
        : [job.location?.name || 'Remote'];
      if (job.location_type === 'remote') locs.push('Remote');

      const built = buildHarvestedJobFromRaw({
        externalId: String(job.id),
        company,
        title: job.title || '',
        locations: locs,
        descriptionHtmlOrText: job.content_plain || job.content || '',
        rawCategory: job.departments?.[0]?.name,
        commitment: job.employment_type,
        publishedAtIso: job.first_published_at || job.updated_at,
        url: job.absolute_url || `https://jobs.gem.com/${company.boardToken}/${job.id}`,
        source: 'direct_ats',
      });
      if (built) results.push(built);
    }
    return results;
  } catch (err: any) {
    console.warn(`[Harvester:Gem] ${company.name} notice:`, err.message);
    return [];
  }
}

function extractXmlTag(block: string, tagName: string): string {
  const rx = new RegExp(`<${tagName}[^>]*>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?<\\/${tagName}>`, 'i');
  const m = block.match(rx);
  return m ? m[1].trim() : '';
}

/**
 * Teamtailor public RSS feed (/jobs.rss)
 */
export async function fetchTeamtailorJobs(company: TrackedCompany): Promise<HarvestedJob[]> {
  try {
    const base = company.domain && company.domain.includes('.')
      ? `https://${company.domain}`
      : `https://${company.boardToken}.teamtailor.com`;
    const url = `${base.replace(/\/+$/, '')}/jobs.rss`;
    const res = await fetch(url, {
      signal: AbortSignal.timeout(8000),
      headers: { 'User-Agent': BOT_USER_AGENT },
    });
    if (!res.ok) return [];
    const xml = await res.text();
    const items = xml.match(/<item>[\s\S]*?<\/item>/gi) || [];
    const results: HarvestedJob[] = [];

    for (const item of items) {
      const title = extractXmlTag(item, 'title');
      const link = extractXmlTag(item, 'link');
      const guid = extractXmlTag(item, 'guid') || link;
      const pubDate = extractXmlTag(item, 'pubDate');
      const desc = extractXmlTag(item, 'description');
      const dept = extractXmlTag(item, 'tt:department') || extractXmlTag(item, 'department');
      const remoteStatus = extractXmlTag(item, 'tt:remoteStatus');
      const locationCity = extractXmlTag(item, 'tt:city') || extractXmlTag(item, 'tt:country');

      const locs = [locationCity, remoteStatus === 'fully' || remoteStatus === 'hybrid' ? 'Remote' : '']
        .filter(Boolean);

      const built = buildHarvestedJobFromRaw({
        externalId: guid,
        company,
        title,
        locations: locs.length > 0 ? locs : ['Remote'],
        descriptionHtmlOrText: desc,
        rawCategory: dept,
        publishedAtIso: pubDate,
        url: link,
        source: 'direct_ats',
      });
      if (built) results.push(built);
    }

    return results;
  } catch (err: any) {
    console.warn(`[Harvester:Teamtailor] ${company.name} notice:`, err.message);
    return [];
  }
}
