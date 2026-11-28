import { TrackedCompany, HarvestedJob } from '../types.js';
import { isStudentRole, isIndiaOrRemoteLocation, categorizeRole } from '../filter.js';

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

      // 1. Strict student/intern filter
      if (!isStudentRole(title)) {
        continue;
      }

      // 2. Location match: India or Global/India Remote
      const locs = [loc, ...(job.secondaryLocations || [])];
      if (!isIndiaOrRemoteLocation(locs)) {
        continue;
      }

      const titleLower = title.toLowerCase();
      const isIntern = titleLower.includes('intern') || titleLower.includes('fellow') || titleLower.includes('residency') || titleLower.includes('student');
      const isSummer = titleLower.includes('summer');
      const roleType = isIntern ? (isSummer ? 'Summer Intern' : '6-Month Intern') : 'PPO / Full-Time';

      const dateStr = job.publishedAt ? job.publishedAt.split('T')[0] : new Date().toISOString().split('T')[0];
      const hoursOld = job.publishedAt
        ? Math.max(0, Math.floor((Date.now() - new Date(job.publishedAt).getTime()) / (1000 * 60 * 60)))
        : 8;

      const catInfo = categorizeRole(title, job.department);

      results.push({
        id: `ashby:${company.slug}:${job.id}`,
        company: company.name,
        companySlug: company.slug,
        title,
        category: catInfo.category,
        categoryLabel: catInfo.label,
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
