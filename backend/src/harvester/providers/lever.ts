import { TrackedCompany, HarvestedJob } from '../types.js';

interface LeverRawJob {
  id: string;
  text: string;
  hostedUrl: string;
  applyUrl?: string;
  categories?: {
    commitment?: string;
    department?: string;
    location?: string;
    team?: string;
  };
  createdAt?: number;
}

export async function fetchLeverJobs(company: TrackedCompany): Promise<HarvestedJob[]> {
  try {
    const url = `https://api.lever.co/v0/postings/${company.boardToken}?mode=json`;
    const res = await fetch(url, {
      signal: AbortSignal.timeout(6000),
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AutoReach/5.0',
      },
    });

    if (!res.ok) return [];
    const rawJobs: LeverRawJob[] = (await res.json()) as LeverRawJob[];
    if (!Array.isArray(rawJobs)) return [];

    const results: HarvestedJob[] = [];

    for (const job of rawJobs) {
      const title = job.text || '';
      const loc = job.categories?.location || 'Remote';
      const titleLower = title.toLowerCase();
      const locLower = loc.toLowerCase();

      // Check tech relevance
      const isTech =
        titleLower.includes('engineer') ||
        titleLower.includes('developer') ||
        titleLower.includes('software') ||
        titleLower.includes('intern') ||
        titleLower.includes('data') ||
        titleLower.includes('machine learning') ||
        titleLower.includes('backend') ||
        titleLower.includes('frontend') ||
        titleLower.includes('fullstack');

      if (!isTech) continue;

      // Location match: India or Remote
      const isEligibleLocation =
        locLower.includes('india') ||
        locLower.includes('bangalore') ||
        locLower.includes('bengaluru') ||
        locLower.includes('remote');

      if (!isEligibleLocation) continue;

      const isIntern = titleLower.includes('intern') || (job.categories?.commitment || '').toLowerCase().includes('intern');
      const isSummer = titleLower.includes('summer');
      const roleType = isIntern ? (isSummer ? 'Summer Intern' : '6-Month Intern') : 'PPO / Full-Time';

      const dateStr = job.createdAt ? new Date(job.createdAt).toISOString().split('T')[0] : new Date().toISOString().split('T')[0];
      const hoursOld = job.createdAt
        ? Math.max(0, Math.floor((Date.now() - job.createdAt) / (1000 * 60 * 60)))
        : 14;

      results.push({
        id: `lever:${company.slug}:${job.id}`,
        company: company.name,
        companySlug: company.slug,
        title,
        category: titleLower.includes('data') ? 'data_ml' : 'swe',
        categoryLabel: titleLower.includes('data') ? 'Data & AI / ML' : 'Software Engineering',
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
        degreeRequired: 'B.Tech / B.E. / MCA or equivalent',
        durationMonths: isIntern ? (isSummer ? 3 : 6) : null,
        stipend: isIntern ? 'Standard Intern Stipend' : 'Competitive CTC',
        url: job.hostedUrl || job.applyUrl || `https://jobs.lever.co/${company.boardToken}`,
        source: 'direct_ats',
        status: 'open',
      });
    }

    return results;
  } catch (err: any) {
    console.warn(`[Harvester:Lever] ${company.name} notice:`, err.message);
    return [];
  }
}
