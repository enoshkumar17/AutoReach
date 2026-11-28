import { TRACKED_COMPANIES } from './companies.js';
import { HarvestedJob, TrackedCompany } from './types.js';
import { fetchGreenhouseJobs } from './providers/greenhouse.js';
import { fetchAshbyJobs } from './providers/ashby.js';
import { fetchLeverJobs } from './providers/lever.js';
import { verifyJobUrl } from './linkVerifier.js';

export * from './types.js';
export * from './companies.js';
export * from './linkVerifier.js';

/**
 * Harvest jobs for a single company based on its ATS provider
 */
export async function harvestCompanyJobs(company: TrackedCompany): Promise<HarvestedJob[]> {
  switch (company.provider) {
    case 'greenhouse':
      return fetchGreenhouseJobs(company);
    case 'ashby':
      return fetchAshbyJobs(company);
    case 'lever':
      return fetchLeverJobs(company);
    default:
      return [];
  }
}

export interface HarvestOptions {
  verifyLinks?: boolean;
  companies?: TrackedCompany[];
}

/**
 * Harvest all tracked companies concurrently, deduplicate, and optionally verify link health
 */
export async function harvestAllAtsJobs(options: HarvestOptions = {}): Promise<HarvestedJob[]> {
  const companyList = options.companies || TRACKED_COMPANIES;
  console.log(`[Harvester] Starting harvest across ${companyList.length} direct corporate ATS endpoints...`);

  const results = await Promise.allSettled(companyList.map((c) => harvestCompanyJobs(c)));

  const allJobs: HarvestedJob[] = [];
  for (const r of results) {
    if (r.status === 'fulfilled' && Array.isArray(r.value)) {
      allJobs.push(...r.value);
    }
  }

  // Deduplicate by company + title
  const seenKeys = new Set<string>();
  const deduplicated: HarvestedJob[] = [];

  for (const job of allJobs) {
    const key = `${job.companySlug}:${job.title.toLowerCase().replace(/[^a-z0-9]/g, '')}`;
    if (!seenKeys.has(key)) {
      seenKeys.add(key);
      deduplicated.push(job);
    }
  }

  // Sort by freshness (<48h first) and then hours old
  deduplicated.sort((a, b) => {
    if (a.isUrgentFresh && !b.isUrgentFresh) return -1;
    if (!a.isUrgentFresh && b.isUrgentFresh) return 1;
    return a.hoursOld - b.hoursOld;
  });

  // Optional link health check on harvested jobs (samples up to 20 to avoid rate limits)
  if (options.verifyLinks && deduplicated.length > 0) {
    console.log(`[Harvester] Verifying links for ${Math.min(deduplicated.length, 25)} top harvested listings...`);
    const toCheck = deduplicated.slice(0, 25);
    await Promise.all(
      toCheck.map(async (job) => {
        const { isAlive } = await verifyJobUrl(job.url, 4000);
        if (!isAlive) {
          job.status = 'closed';
        }
      })
    );
  }

  console.log(`[Harvester] Completed harvest: found ${deduplicated.length} active tech postings from verified ATS endpoints.`);
  return deduplicated;
}
