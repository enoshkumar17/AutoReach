import { TrackedCompany, HarvestedJob } from '../types.js';

interface AshbyRawJob {
  id: string;
  title: string;
  jobUrl: string;
  department?: string;
  location?: string;
  secondaryLocations?: string[];
  isRemote?: boolean;
  publishedAt?: string;
}

export async function fetchAshbyJobs(company: TrackedCompany): Promise<HarvestedJob[]> {
  try {
    const url = `https://api.ashbyhq.com/posting-api/job-board/${company.boardToken}`;
    const res = await fetch(url, {
      signal: AbortSignal.timeout(6000),
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AutoReach/5.0',
      },
    });

    if (!res.ok) return [];
    const data: any = await res.json();
    const rawJobs: AshbyRawJob[] = data?.jobs || [];

    const results: HarvestedJob[] = [];

    for (const job of rawJobs) {
      const title = job.title || '';
      const loc = job.location || (job.isRemote ? 'Remote' : 'Global');
      const titleLower = title.toLowerCase();
      const locLower = loc.toLowerCase();

      // Check tech relevance
      const isTech =
        titleLower.includes('engineer') ||
        titleLower.includes('developer') ||
        titleLower.includes('software') ||
        titleLower.includes('intern') ||
        titleLower.includes('research') ||
        titleLower.includes('data') ||
        titleLower.includes('machine learning') ||
        titleLower.includes('ai') ||
        titleLower.includes('systems') ||
        titleLower.includes('fullstack');

      if (!isTech) continue;

      // Location match: India or Remote / Global
      const isEligibleLocation =
        locLower.includes('india') ||
        locLower.includes('remote') ||
        locLower.includes('global') ||
        job.isRemote === true;

      if (!isEligibleLocation) continue;

      const isIntern = titleLower.includes('intern') || titleLower.includes('fellow') || titleLower.includes('residency');
      const isSummer = titleLower.includes('summer');
      const roleType = isIntern ? (isSummer ? 'Summer Intern' : '6-Month Intern') : 'PPO / Full-Time';

      const dateStr = job.publishedAt ? job.publishedAt.split('T')[0] : new Date().toISOString().split('T')[0];
      const hoursOld = job.publishedAt
        ? Math.max(0, Math.floor((Date.now() - new Date(job.publishedAt).getTime()) / (1000 * 60 * 60)))
        : 8;

      results.push({
        id: `ashby:${company.slug}:${job.id}`,
        company: company.name,
        companySlug: company.slug,
        title,
        category: titleLower.includes('ai') || titleLower.includes('research') || titleLower.includes('data') ? 'data_ml' : 'swe',
        categoryLabel: titleLower.includes('ai') || titleLower.includes('research') ? 'AI Research & Engineering' : 'Software Engineering',
        roleType,
        locations: [loc],
        datePosted: dateStr,
        postedAgoLabel: hoursOld < 24 ? `${hoursOld}h ago` : `${Math.floor(hoursOld / 24)}d ago`,
        hoursOld,
        daysOld: Math.floor(hoursOld / 24),
        isUrgentFresh: hoursOld <= 48,
        deadline: 'Rolling (Closes when filled)',
        eligibleBatches: [2025, 2026, 2027],
        eligibleBatchesLabel: 'Batch 2025, 2026, 2027',
        degreeRequired: 'B.Tech / B.E. / M.S. or equivalent tech degree',
        durationMonths: isIntern ? (isSummer ? 3 : 6) : null,
        stipend: isIntern ? 'High Stipend (AI Tier)' : 'Top-of-market CTC',
        url: job.jobUrl,
        source: 'direct_ats',
        status: 'open',
      });
    }

    return results;
  } catch (err: any) {
    console.warn(`[Harvester:Ashby] ${company.name} notice:`, err.message);
    return [];
  }
}
