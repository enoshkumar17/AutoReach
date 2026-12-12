export type AtsProvider =
  | 'greenhouse'
  | 'ashby'
  | 'lever'
  | 'workable'
  | 'recruitee'
  | 'pinpoint'
  | 'gem'
  | 'teamtailor'
  | 'rippling'
  | 'workday';

export type CompanyEcosystem = 'bigtech' | 'mnc' | 'unicorn' | 'startup' | 'ai';

export interface TrackedCompany {
  name: string;
  slug: string;
  provider: AtsProvider;
  boardToken: string;
  workdayHost?: string;
  workdaySite?: string;
  domain?: string;
  ecosystem?: CompanyEcosystem;
  category?: 'fintech' | 'ai_ml' | 'saas' | 'ecomm' | 'security' | 'infra';
  prioritizeLocations?: string[];
}

export interface HarvestedJob {
  id: string;
  canonicalUrl?: string;
  company: string;
  companySlug: string;
  ecosystem?: string;
  title: string;
  category: 'swe' | 'data_ml' | 'quant' | 'hardware' | 'product' | 'general';
  categoryLabel: string;
  roleType: 'Summer Intern' | '6-Month Intern' | 'PPO / Full-Time' | 'Internship';
  locations: string[];
  descriptionText?: string;
  requirements?: string[];
  datePosted: string;
  postedAgoLabel: string;
  hoursOld: number;
  daysOld: number;
  isUrgentFresh: boolean;
  deadline: string;
  eligibleBatches: number[];
  eligibleBatchesLabel: string;
  batchConfidence?: 'jd_explicit' | 'term_inferred' | 'role_standard' | 'ai_verified';
  batchEvidence?: string;
  degreeRequired: string;
  durationMonths: number | null;
  stipend: string;
  minYoe?: number | null;
  maxYoe?: number | null;
  url: string;
  source: 'direct_ats' | 'workday' | 'remote_feed' | 'official_feed';
  provider?: string;
  status: 'open' | 'closed';
  rawDepartment?: string;
}
