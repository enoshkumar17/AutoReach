export type AtsProvider = 'greenhouse' | 'ashby' | 'lever';

export interface TrackedCompany {
  name: string;
  slug: string;
  provider: AtsProvider;
  boardToken: string; // token in URL
  domain?: string;
  category?: 'fintech' | 'ai_ml' | 'saas' | 'ecomm' | 'security' | 'infra';
  prioritizeLocations?: string[]; // e.g. ['India', 'Bengaluru', 'Bangalore', 'Remote']
}

export interface HarvestedJob {
  id: string;
  company: string;
  companySlug: string;
  title: string;
  category: 'swe' | 'data_ml' | 'quant' | 'hardware' | 'product' | 'general';
  categoryLabel: string;
  roleType: 'Summer Intern' | '6-Month Intern' | 'PPO / Full-Time' | 'Internship';
  locations: string[];
  datePosted: string;
  postedAgoLabel: string;
  hoursOld: number;
  daysOld: number;
  isUrgentFresh: boolean;
  deadline: string;
  eligibleBatches: number[];
  eligibleBatchesLabel: string;
  degreeRequired: string;
  durationMonths: number | null;
  stipend: string;
  url: string;
  source: 'direct_ats';
  status: 'open' | 'closed';
  rawDepartment?: string;
}
