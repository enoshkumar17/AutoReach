import { HarvestedJob } from '../types.js';
import { isStudentRole, isIndiaOrRemoteLocation, isJdIneligibleForIndianStudents, categorizeRole } from '../filter.js';
import { BOT_USER_AGENT, canonicalizeJobUrl, stripHtmlToText } from '../utils.js';
import { analyzeJobEligibility } from '../batchExtractor.js';
import { determineRoleType } from './shared.js';

function decodeTag(block: string, tag: string): string {
  const rx = new RegExp(`<${tag}[^>]*>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?<\\/${tag}>`, 'i');
  const m = block.match(rx);
  return m ? m[1].trim() : '';
}

/**
 * Fetches verified India/Global-Remote student & fresher startup roles from RemoteOK public JSON API.
 */
export async function fetchRemoteOkStudentJobs(): Promise<HarvestedJob[]> {
  try {
    const res = await fetch('https://remoteok.com/api', {
      signal: AbortSignal.timeout(8000),
      headers: { 'User-Agent': BOT_USER_AGENT },
    });
    if (!res.ok) return [];
    const data: any = await res.json();
    if (!Array.isArray(data)) return [];

    const results: HarvestedJob[] = [];
    for (const item of data) {
      if (!item?.position || !item?.company || !item?.url) continue;
      const title = String(item.position);
      const loc = String(item.location || 'Worldwide Remote');

      if (!isStudentRole(title) || !isIndiaOrRemoteLocation([loc])) continue;

      const desc = stripHtmlToText(item.description || '');
      if (desc && isJdIneligibleForIndianStudents(desc, [loc])) continue;

      const roleType = determineRoleType(title);
      const comp =
        item.salary_min || item.salary_max
          ? `$${Math.round((item.salary_min || 0) / 1000)}k–$${Math.round((item.salary_max || 0) / 1000)}k/yr`
          : null;

      const eligibility = analyzeJobEligibility({
        title,
        descriptionText: desc,
        roleType,
        structuredCompensation: comp,
      });

      const catInfo = categorizeRole(title, Array.isArray(item.tags) ? item.tags.join(' ') : '');
      const postedDate = item.date ? new Date(item.date) : new Date();
      const hoursOld = Math.max(0, Math.floor((Date.now() - postedDate.getTime()) / (1000 * 60 * 60)));

      results.push({
        id: `remoteok:${item.id || item.slug}`,
        canonicalUrl: canonicalizeJobUrl(item.apply_url || item.url),
        company: String(item.company),
        companySlug: String(item.company).toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        ecosystem: 'startup',
        title,
        category: catInfo.category,
        categoryLabel: catInfo.label,
        roleType,
        locations: [loc || 'Worldwide Remote'],
        descriptionText: desc || undefined,
        requirements: eligibility.requirements,
        datePosted: postedDate.toISOString().split('T')[0],
        postedAgoLabel: hoursOld < 24 ? `${hoursOld}h ago` : `${Math.floor(hoursOld / 24)}d ago`,
        hoursOld,
        daysOld: Math.floor(hoursOld / 24),
        isUrgentFresh: hoursOld <= 48,
        deadline: 'Rolling',
        eligibleBatches: eligibility.eligibleBatches,
        eligibleBatchesLabel: eligibility.eligibleBatchesLabel,
        batchConfidence: eligibility.batchConfidence,
        batchEvidence: eligibility.batchEvidence,
        degreeRequired: eligibility.degreeRequired,
        durationMonths: eligibility.durationMonths,
        stipend: eligibility.stipend,
        minYoe: eligibility.minYoe,
        maxYoe: eligibility.maxYoe,
        url: item.apply_url || item.url,
        source: 'remote_feed',
        provider: 'remoteok',
        status: 'open',
      });
    }

    return results;
  } catch (err: any) {
    console.warn(`[Harvester:RemoteOK] Notice:`, err.message);
    return [];
  }
}

/**
 * Fetches worldwide remote startup engineering jobs from We Work Remotely public RSS feed.
 */
export async function fetchWeWorkRemotelyJobs(): Promise<HarvestedJob[]> {
  try {
    const res = await fetch('https://weworkremotely.com/remote-job-rss-feed', {
      signal: AbortSignal.timeout(8000),
      headers: { 'User-Agent': BOT_USER_AGENT },
    });
    if (!res.ok) return [];
    const xml = await res.text();
    const items = xml.match(/<item>[\s\S]*?<\/item>/gi) || [];
    const results: HarvestedJob[] = [];

    for (const item of items) {
      const fullTitle = decodeTag(item, 'title');
      const parts = fullTitle.split(':');
      const company = parts.length > 1 ? parts[0].trim() : 'Remote Startup';
      const title = parts.length > 1 ? parts.slice(1).join(':').trim() : fullTitle;
      const link = decodeTag(item, 'link');
      const region = decodeTag(item, 'region') || 'Worldwide Remote';
      const desc = stripHtmlToText(decodeTag(item, 'description'));
      const pubDateRaw = decodeTag(item, 'pubDate');

      if (!isStudentRole(title) || !isIndiaOrRemoteLocation([region])) continue;
      if (desc && isJdIneligibleForIndianStudents(desc, [region])) continue;

      const roleType = determineRoleType(title);
      const eligibility = analyzeJobEligibility({ title, descriptionText: desc, roleType });
      const catInfo = categorizeRole(title, decodeTag(item, 'category'));
      const postedDate = pubDateRaw ? new Date(pubDateRaw) : new Date();
      const hoursOld = Math.max(0, Math.floor((Date.now() - postedDate.getTime()) / (1000 * 60 * 60)));

      results.push({
        id: `wwr:${canonicalizeJobUrl(link).slice(-24)}`,
        canonicalUrl: canonicalizeJobUrl(link),
        company,
        companySlug: company.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        ecosystem: 'startup',
        title,
        category: catInfo.category,
        categoryLabel: catInfo.label,
        roleType,
        locations: [region],
        descriptionText: desc || undefined,
        requirements: eligibility.requirements,
        datePosted: postedDate.toISOString().split('T')[0],
        postedAgoLabel: hoursOld < 24 ? `${hoursOld}h ago` : `${Math.floor(hoursOld / 24)}d ago`,
        hoursOld,
        daysOld: Math.floor(hoursOld / 24),
        isUrgentFresh: hoursOld <= 48,
        deadline: 'Rolling',
        eligibleBatches: eligibility.eligibleBatches,
        eligibleBatchesLabel: eligibility.eligibleBatchesLabel,
        batchConfidence: eligibility.batchConfidence,
        batchEvidence: eligibility.batchEvidence,
        degreeRequired: eligibility.degreeRequired,
        durationMonths: eligibility.durationMonths,
        stipend: eligibility.stipend,
        minYoe: eligibility.minYoe,
        maxYoe: eligibility.maxYoe,
        url: link,
        source: 'remote_feed',
        provider: 'weworkremotely',
        status: 'open',
      });
    }

    return results;
  } catch (err: any) {
    console.warn(`[Harvester:WWR] Notice:`, err.message);
    return [];
  }
}
