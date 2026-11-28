import { TrackedCompany, HarvestedJob } from '../types.js';

interface GreenhouseRawJob {
  id: number;
  title: string;
  absolute_url: string;
  location?: { name?: string };
  departments?: Array<{ name: string }>;
  updated_at?: string;
  content?: string;
}

export async function fetchGreenhouseJobs(company: TrackedCompany): Promise<HarvestedJob[]> {
  try {
    const url = `https://boards-api.greenhouse.io/v1/boards/${company.boardToken}/jobs?content=false`;
    const res = await fetch(url, {
      signal: AbortSignal.timeout(6000),
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AutoReach/5.0',
      },
    });

    if (!res.ok) return [];
    const data: any = await res.json();
    const rawJobs: GreenhouseRawJob[] = data?.jobs || [];

    const results: HarvestedJob[] = [];

    for (const job of rawJobs) {
      const title = job.title || '';
      const loc = job.location?.name || 'Remote';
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
        titleLower.includes('ai') ||
        titleLower.includes('systems') ||
        titleLower.includes('backend') ||
        titleLower.includes('frontend') ||
        titleLower.includes('fullstack');

      if (!isTech) continue;

      // Location match: prioritize India or Remote
      const isIndia =
        locLower.includes('india') ||
        locLower.includes('bangalore') ||
        locLower.includes('bengaluru') ||
        locLower.includes('hyderabad') ||
        locLower.includes('pune') ||
        locLower.includes('mumbai') ||
        locLower.includes('delhi') ||
        locLower.includes('gurgaon') ||
        locLower.includes('noida') ||
        locLower.includes('remote');

      if (!isIndia) continue;

      const isIntern = titleLower.includes('intern') || titleLower.includes('university') || titleLower.includes('co-op');
      const isSummer = titleLower.includes('summer');
      const roleType = isIntern ? (isSummer ? 'Summer Intern' : '6-Month Intern') : 'PPO / Full-Time';

      const dateStr = job.updated_at ? job.updated_at.split('T')[0] : new Date().toISOString().split('T')[0];
      const hoursOld = job.updated_at
        ? Math.max(0, Math.floor((Date.now() - new Date(job.updated_at).getTime()) / (1000 * 60 * 60)))
        : 12;

      results.push({
        id: `gh:${company.slug}:${job.id}`,
        company: company.name,
        companySlug: company.slug,
        title,
        category: titleLower.includes('data') || titleLower.includes('ml') ? 'data_ml' : 'swe',
        categoryLabel: titleLower.includes('data') || titleLower.includes('ml') ? 'Data & AI / ML' : 'Software Engineering',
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
        degreeRequired: 'B.Tech / B.E. / M.Tech / MCA or equivalent',
        durationMonths: isIntern ? (isSummer ? 3 : 6) : null,
        stipend: isIntern ? 'Competitive Industry Stipend' : 'Standard Full-Time CTC',
        url: job.absolute_url,
        source: 'direct_ats',
        status: 'open',
      });
    }

    return results;
  } catch (err: any) {
    console.warn(`[Harvester:Greenhouse] ${company.name} notice:`, err.message);
    return [];
  }
}
