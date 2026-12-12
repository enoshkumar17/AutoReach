import { TrackedCompany, HarvestedJob } from '../types.js';
import { BOT_USER_AGENT, paceHost } from '../utils.js';
import { buildHarvestedJobFromRaw } from './shared.js';

interface GreenhouseRawJob {
  id: number;
  title: string;
  absolute_url: string;
  location?: { name?: string };
  departments?: Array<{ name: string }>;
  updated_at?: string;
  first_published?: string;
  content?: string;
}

export async function fetchGreenhouseJobs(company: TrackedCompany): Promise<HarvestedJob[]> {
  try {
    await paceHost('boards-api.greenhouse.io', 250);
    const url = `https://boards-api.greenhouse.io/v1/boards/${company.boardToken}/jobs?content=true`;
    const res = await fetch(url, {
      signal: AbortSignal.timeout(8000),
      headers: {
        'User-Agent': BOT_USER_AGENT,
      },
    });

    if (!res.ok) return [];
    const data: any = await res.json();
    const rawJobs: GreenhouseRawJob[] = data?.jobs || [];
    const results: HarvestedJob[] = [];

    for (const job of rawJobs) {
      const built = buildHarvestedJobFromRaw({
        externalId: String(job.id),
        company,
        title: job.title || '',
        locations: [job.location?.name || 'Remote'],
        descriptionHtmlOrText: job.content || '',
        rawCategory: job.departments?.[0]?.name,
        publishedAtIso: job.first_published || job.updated_at,
        url: job.absolute_url,
        source: 'direct_ats',
      });
      if (built) results.push(built);
    }

    return results;
  } catch (err: any) {
    console.warn(`[Harvester:Greenhouse] ${company.name} notice:`, err.message);
    return [];
  }
}
