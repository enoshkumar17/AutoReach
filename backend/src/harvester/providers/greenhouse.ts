import { TrackedCompany, HarvestedJob } from '../types.js';
import { isStudentRole, isIndiaOrRemoteLocation, categorizeRole } from '../filter.js';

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

      // 1. Strict student/internship filter - purge senior, staff, lead, sales, non-tech
      if (!isStudentRole(title)) {
        continue;
      }

      // 2. Location match: prioritize India or verified Global/India Remote
      if (!isIndiaOrRemoteLocation([loc])) {
        continue;
      }

      const titleLower = title.toLowerCase();
      const isIntern = titleLower.includes('intern') || titleLower.includes('university') || titleLower.includes('co-op') || titleLower.includes('apprentice');
      const isSummer = titleLower.includes('summer');
      const roleType = isIntern ? (isSummer ? 'Summer Intern' : '6-Month Intern') : 'PPO / Full-Time';

      const dateStr = job.updated_at ? job.updated_at.split('T')[0] : new Date().toISOString().split('T')[0];
      const hoursOld = job.updated_at
        ? Math.max(0, Math.floor((Date.now() - new Date(job.updated_at).getTime()) / (1000 * 60 * 60)))
        : 12;

      const catInfo = categorizeRole(title, job.departments?.[0]?.name);

      results.push({
        id: `gh:${company.slug}:${job.id}`,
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
