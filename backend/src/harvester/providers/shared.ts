import { TrackedCompany, HarvestedJob } from '../types.js';
import {
  isStudentRole,
  isIndiaOrRemoteLocation,
  isJdIneligibleForIndianStudents,
  categorizeRole,
} from '../filter.js';
import { canonicalizeJobUrl, stripHtmlToText } from '../utils.js';
import { analyzeJobEligibility } from '../batchExtractor.js';

export interface RawProviderJobInput {
  externalId: string;
  company: TrackedCompany;
  title: string;
  locations: string[];
  descriptionHtmlOrText?: string | null;
  rawCategory?: string | null;
  commitment?: string | null;
  publishedAtIso?: string | null;
  url: string;
  source: HarvestedJob['source'];
  structuredCompensation?: string | null;
  explicitBatches?: number[] | null;
  explicitDegree?: string | null;
  explicitDurationMonths?: number | null;
}

export function determineRoleType(
  title: string,
  commitment?: string | null,
  durationMonths?: number | null
): HarvestedJob['roleType'] {
  const t = title.toLowerCase();
  const c = (commitment || '').toLowerCase();

  if (
    t.includes('6-month') ||
    t.includes('6 month') ||
    (durationMonths && durationMonths >= 5 && durationMonths <= 6)
  ) {
    return '6-Month Intern';
  }
  if (t.includes('summer') || (durationMonths && durationMonths <= 3)) {
    return 'Summer Intern';
  }
  if (
    t.includes('intern') ||
    t.includes('co-op') ||
    t.includes('coop') ||
    t.includes('apprentice') ||
    t.includes('student') ||
    c.includes('intern')
  ) {
    return 'Internship';
  }
  return 'PPO / Full-Time';
}

export function buildHarvestedJobFromRaw(input: RawProviderJobInput): HarvestedJob | null {
  const title = (input.title || '').trim();
  if (!title || !isStudentRole(title)) {
    return null;
  }

  const locations =
    input.locations && input.locations.length > 0
      ? input.locations.map((l) => l.trim()).filter(Boolean)
      : ['Remote'];

  if (!isIndiaOrRemoteLocation(locations)) {
    return null;
  }

  const descriptionText = stripHtmlToText(input.descriptionHtmlOrText);
  if (descriptionText && isJdIneligibleForIndianStudents(descriptionText, locations)) {
    return null;
  }

  const roleType = determineRoleType(title, input.commitment, input.explicitDurationMonths);
  const eligibility = analyzeJobEligibility({
    title,
    descriptionText,
    roleType,
    structuredCompensation: input.structuredCompensation,
    explicitBatches: input.explicitBatches,
    explicitDegree: input.explicitDegree,
    explicitDurationMonths: input.explicitDurationMonths,
  });

  if (eligibility.minYoe !== null && eligibility.minYoe >= 2 && roleType === 'PPO / Full-Time') {
    return null;
  }

  const catInfo = categorizeRole(title, input.rawCategory || undefined);

  const parsedDate = input.publishedAtIso ? new Date(input.publishedAtIso) : null;
  const isValidDate = parsedDate && !Number.isNaN(parsedDate.getTime());
  const datePosted = isValidDate
    ? parsedDate!.toISOString().split('T')[0]
    : new Date().toISOString().split('T')[0];

  const hoursOld = isValidDate
    ? Math.max(0, Math.floor((Date.now() - parsedDate!.getTime()) / (1000 * 60 * 60)))
    : 12;
  const daysOld = Math.floor(hoursOld / 24);
  const postedAgoLabel =
    hoursOld < 1
      ? 'Just now'
      : hoursOld < 24
        ? `${hoursOld}h ago`
        : daysOld === 1
          ? 'Yesterday'
          : `${daysOld}d ago`;

  return {
    id: `${input.company.provider}:${input.company.slug}:${input.externalId}`,
    canonicalUrl: canonicalizeJobUrl(input.url),
    company: input.company.name,
    companySlug: input.company.slug,
    ecosystem: input.company.ecosystem || 'tech',
    title,
    category: catInfo.category,
    categoryLabel: catInfo.label,
    roleType,
    locations: Array.from(new Set(locations)).slice(0, 4),
    descriptionText: descriptionText || undefined,
    requirements: eligibility.requirements,
    datePosted,
    postedAgoLabel,
    hoursOld,
    daysOld,
    isUrgentFresh: hoursOld <= 48,
    deadline: 'Rolling (Closes when filled)',
    eligibleBatches: eligibility.eligibleBatches,
    eligibleBatchesLabel: eligibility.eligibleBatchesLabel,
    batchConfidence: eligibility.batchConfidence,
    batchEvidence: eligibility.batchEvidence,
    degreeRequired: eligibility.degreeRequired,
    durationMonths: eligibility.durationMonths,
    stipend: eligibility.stipend,
    minYoe: eligibility.minYoe,
    maxYoe: eligibility.maxYoe,
    url: input.url,
    source: input.source,
    provider: input.company.provider,
    status: 'open',
    rawDepartment: input.rawCategory || undefined,
  };
}
