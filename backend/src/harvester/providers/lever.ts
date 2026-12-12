import { TrackedCompany, HarvestedJob } from '../types.js';
import { BOT_USER_AGENT, paceHost } from '../utils.js';
import { buildHarvestedJobFromRaw } from './shared.js';

interface LeverRawJob {
  id: string;
  text: string;
  hostedUrl: string;
  applyUrl?: string;
  descriptionPlain?: string;
  description?: string;
  additionalPlain?: string;
  lists?: Array<{ text?: string; content?: string }>;
  salaryRange?: { min?: number; max?: number; currency?: string; interval?: string };
  categories?: {
    commitment?: string;
    department?: string;
    location?: string;
    allLocations?: string[];
    team?: string;
  };
  createdAt?: number;
}

export async function fetchLeverJobs(company: TrackedCompany): Promise<HarvestedJob[]> {
  try {
    // Lever robots.txt specifies Crawl-delay: 1
    await paceHost('api.lever.co', 1050);
    const url = `https://api.lever.co/v0/postings/${company.boardToken}?mode=json`;
    const res = await fetch(url, {
      signal: AbortSignal.timeout(8000),
      headers: {
        'User-Agent': BOT_USER_AGENT,
      },
    });

    if (!res.ok) return [];
    const rawJobs: LeverRawJob[] = (await res.json()) as LeverRawJob[];
    if (!Array.isArray(rawJobs)) return [];

    const results: HarvestedJob[] = [];

    for (const job of rawJobs) {
      const locs =
        Array.isArray(job.categories?.allLocations) && job.categories!.allLocations!.length > 0
          ? job.categories!.allLocations!
          : [job.categories?.location || 'Remote'];

      const sections = [
        job.descriptionPlain || job.description || '',
        ...(job.lists || []).map((l) => `${l.text || ''}\n${l.content || ''}`),
        job.additionalPlain || '',
      ]
        .filter(Boolean)
        .join('\n\n');

      let compStr: string | null = null;
      if (job.salaryRange?.min || job.salaryRange?.max) {
        const cur = job.salaryRange.currency || '$';
        const min = job.salaryRange.min ? `${cur}${job.salaryRange.min.toLocaleString()}` : '';
        const max = job.salaryRange.max ? `${cur}${job.salaryRange.max.toLocaleString()}` : '';
        compStr = [min, max].filter(Boolean).join('–') + (job.salaryRange.interval ? `/${job.salaryRange.interval}` : '');
      }

      const built = buildHarvestedJobFromRaw({
        externalId: job.id,
        company,
        title: job.text || '',
        locations: locs,
        descriptionHtmlOrText: sections,
        rawCategory: job.categories?.department || job.categories?.team,
        commitment: job.categories?.commitment,
        publishedAtIso: job.createdAt ? new Date(job.createdAt).toISOString() : undefined,
        url: job.hostedUrl || job.applyUrl || `https://jobs.lever.co/${company.boardToken}`,
        source: 'direct_ats',
        structuredCompensation: compStr,
      });

      if (built) results.push(built);
    }

    return results;
  } catch (err: any) {
    console.warn(`[Harvester:Lever] ${company.name} notice:`, err.message);
    return [];
  }
}
