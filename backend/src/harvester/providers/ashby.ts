import { TrackedCompany, HarvestedJob } from '../types.js';
import { BOT_USER_AGENT, paceHost } from '../utils.js';
import { buildHarvestedJobFromRaw } from './shared.js';

interface AshbyRawJob {
  id: string;
  title: string;
  jobUrl: string;
  department?: string;
  location?: string;
  secondaryLocations?: Array<string | { location?: string }>;
  isRemote?: boolean;
  isListed?: boolean;
  publishedAt?: string;
  descriptionPlain?: string;
  descriptionHtml?: string;
  compensation?: {
    compensationTierSummary?: string;
    scrapeableCompensationSalarySummary?: string;
    summaryComponents?: Array<{ label?: string; value?: string }>;
  };
}

export async function fetchAshbyJobs(company: TrackedCompany): Promise<HarvestedJob[]> {
  try {
    await paceHost('api.ashbyhq.com', 250);
    const url = `https://api.ashbyhq.com/posting-api/job-board/${company.boardToken}?includeCompensation=true`;
    const res = await fetch(url, {
      signal: AbortSignal.timeout(8000),
      headers: {
        'User-Agent': BOT_USER_AGENT,
      },
    });

    if (!res.ok) return [];
    const data: any = await res.json();
    const rawJobs: AshbyRawJob[] = data?.jobs || [];
    const results: HarvestedJob[] = [];

    for (const job of rawJobs) {
      // Strictly exclude unlisted/private jobs per Ashby guidelines
      if (job.isListed === false) {
        continue;
      }

      const secLocs = (job.secondaryLocations || [])
        .map((s) => (typeof s === 'string' ? s : s?.location || ''))
        .filter(Boolean);
      const baseLoc = job.location || (job.isRemote ? 'Remote' : 'Global');
      const allLocs = [baseLoc, ...secLocs];

      const compSummary =
        job.compensation?.compensationTierSummary ||
        job.compensation?.scrapeableCompensationSalarySummary ||
        job.compensation?.summaryComponents?.map((c) => `${c.label || ''}: ${c.value || ''}`).join(' · ') ||
        null;

      const built = buildHarvestedJobFromRaw({
        externalId: job.id,
        company,
        title: job.title || '',
        locations: allLocs,
        descriptionHtmlOrText: job.descriptionPlain || job.descriptionHtml || '',
        rawCategory: job.department,
        publishedAtIso: job.publishedAt,
        url: job.jobUrl,
        source: 'direct_ats',
        structuredCompensation: compSummary,
      });

      if (built) results.push(built);
    }

    return results;
  } catch (err: any) {
    console.warn(`[Harvester:Ashby] ${company.name} notice:`, err.message);
    return [];
  }
}
