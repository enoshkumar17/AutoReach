export interface CategoryResult {
  category: 'swe' | 'data_ml' | 'quant' | 'hardware' | 'product' | 'general';
  label: string;
}

// Zero-tolerance negative keywords: immediately discard any experienced or non-tech business roles
const NEGATIVE_KEYWORDS: string[] = [
  'senior',
  'sr.',
  'sr ',
  'staff',
  'principal',
  'lead',
  'manager',
  'director',
  'vp ',
  'vp-',
  'vice president',
  'architect',
  'head of',
  'chief',
  'specialist',
  'distinguished',
  'consultant',
  'expert',
  // Non-tech / Corporate / Backoffice / Business / Sales / HR
  'sales',
  'marketing',
  'recruiter',
  'recruiting',
  'talent acquisition',
  'human resources',
  'operations manager',
  'account executive',
  'business development',
  'accounts receivables',
  'client support',
  'customer support',
  'payroll',
  'compliance',
  'investigations',
  'accounting',
  'tax ',
  'audit',
  'procurement',
  'logistics',
  'facilities',
];

// Word-boundary based negative tokens (e.g. "ii", "iii", "hr", "bd")
const NEGATIVE_WORD_REGEX = /\b(ii|iii|iv|v|2|3|4|hr|bd|bdr|sdr|tax)\b/i;

// Positive student / placement keywords (MUST match at least one)
const POSITIVE_STUDENT_KEYWORDS: string[] = [
  'intern',
  'internship',
  'co-op',
  'coop',
  'apprentice',
  'apprenticeship',
  'student',
  'university',
  'campus',
  'summer',
  'winter',
  'fall',
  'spring',
  '6-month',
  '6 month',
  '3-month',
  '3 month',
  'working student',
  // Trainee roles (must be technical / graduate)
  'engineer trainee',
  'engineering trainee',
  'graduate trainee',
  'technical trainee',
  'software trainee',
  'development program',
  // Entry-level / Fresher / Campus Placement
  'fresher',
  'graduate engineer',
  'graduate software',
  'graduate developer',
  'entry level',
  'early career',
  'associate software',
  'associate engineer',
  'associate developer',
  'associate qa',
  'associate data',
  'junior software',
  'junior engineer',
  'junior developer',
  'sde 1',
  'sde-1',
  'sde i',
  'software engineer 1',
  'software engineer i',
  'software development engineer 1',
  'software development engineer i',
  'member of technical staff 1',
  'mts 1',
  'mts i',
];

/**
 * Validates whether a job posting is genuinely for college students, interns, or campus freshers.
 * Rejects all senior, staff, lead, manager, and non-tech business/sales postings.
 */
export function isStudentRole(title: string): boolean {
  if (!title) return false;
  const t = title.toLowerCase();

  // 1. Check zero-tolerance negative keywords
  for (const neg of NEGATIVE_KEYWORDS) {
    if (t.includes(neg)) {
      return false;
    }
  }

  // 2. Check regex-based level markers or short non-tech acronyms
  if (NEGATIVE_WORD_REGEX.test(t)) {
    // Exclude if it's "Engineer II", "Scientist 2", etc.
    const isLevelMatch = /\b(engineer|developer|scientist|analyst|sde)\s*(ii|iii|iv|v|2|3|4)\b/i.test(t);
    if (isLevelMatch) {
      return false;
    }
    // Check if it's "BD - Intern" or "HR Intern"
    if (/\b(bd|hr|bdr|sdr)\b/i.test(t)) {
      return false;
    }
  }

  // 3. Must match at least one positive student/fresher keyword
  for (const pos of POSITIVE_STUDENT_KEYWORDS) {
    if (t.includes(pos)) {
      return true;
    }
  }

  return false;
}

/**
 * Validates that the location is India, India-remote, or global remote without foreign restrictions.
 */
export function isIndiaOrRemoteLocation(locations: string[]): boolean {
  if (!locations || locations.length === 0) return true;
  const locStr = locations.join(' ').toLowerCase();

  const foreignExplicit = [
    'united states',
    'usa',
    'us remote',
    'remote - usa',
    'remote, us',
    'remote (us)',
    'san francisco',
    'new york',
    'seattle',
    'austin',
    'london',
    'uk',
    'united kingdom',
    'canada',
    'toronto',
    'germany',
    'berlin',
    'australia',
    'sydney',
    'singapore',
    'colombo',
    'sri lanka',
    'ireland',
    'dublin',
    'israel',
    'tel aviv',
    'tokyo',
    'japan',
    'france',
    'paris',
    'netherlands',
    'amsterdam',
    'spain',
    'madrid',
    'sweden',
    'poland',
    'brazil',
    'mexico',
    'latam',
    'emea',
    'apac',
  ];

  const hasForeign = foreignExplicit.some((f) => locStr.includes(f));

  const indiaKeywords = [
    'india',
    'ind',
    'ind-',
    'bangalore',
    'bengaluru',
    'hyderabad',
    'pune',
    'mumbai',
    'delhi',
    'gurgaon',
    'gurugram',
    'noida',
    'chennai',
    'kolkata',
    'ahmedabad',
    'kochi',
    'chandigarh',
    'karnataka',
    'telangana',
    'maharashtra',
  ];

  const hasIndia = indiaKeywords.some((k) => locStr.includes(k));

  if (hasForeign && !hasIndia) {
    return false;
  }

  if (hasIndia) {
    return true;
  }

  if (locStr.includes('remote') || locStr.includes('global')) {
    return !hasForeign;
  }

  return false;
}

/**
 * Accurately categorizes tech roles to ensure Software Engineering contains ONLY real software roles
 */
export function categorizeRole(title: string, rawCategory?: string): CategoryResult {
  const t = title.toLowerCase();
  const c = (rawCategory || '').toLowerCase();

  // Data / AI / ML
  if (
    t.includes('data') ||
    t.includes('machine learning') ||
    t.includes('ml ') ||
    t.includes('ai ') ||
    t.includes('ai/') ||
    t.includes('nlp') ||
    t.includes('computer vision') ||
    t.includes('deep learning') ||
    t.includes('applied science') ||
    c.includes('data') ||
    c.includes('ml') ||
    c.includes('ai')
  ) {
    return { category: 'data_ml', label: 'Data & AI / ML' };
  }

  // Quant
  if (t.includes('quant') || t.includes('trading') || t.includes('algorithmic') || c.includes('quant')) {
    return { category: 'quant', label: 'Quant & High-Frequency' };
  }

  // Hardware / Silicon
  if (
    t.includes('hardware') ||
    t.includes('silicon') ||
    t.includes('vlsi') ||
    t.includes('embedded') ||
    t.includes('fpga') ||
    t.includes('asic') ||
    t.includes('firmware') ||
    t.includes('soc') ||
    c.includes('hardware')
  ) {
    return { category: 'hardware', label: 'Hardware & Systems' };
  }

  // Product & UI/UX Design
  if (
    t.includes('product manage') ||
    t.includes('product intern') ||
    t.includes('apm') ||
    t.includes('product designer') ||
    t.includes('ui/ux') ||
    t.includes('ux/ui') ||
    t.includes('design intern') ||
    c.includes('product')
  ) {
    return { category: 'product', label: 'Product & Design' };
  }

  // Software Engineering (Strict matches - NOT bare 'dev')
  if (
    t.includes('software') ||
    t.includes('swe') ||
    t.includes('sde') ||
    t.includes('backend') ||
    t.includes('frontend') ||
    t.includes('fullstack') ||
    t.includes('full stack') ||
    t.includes('web developer') ||
    t.includes('app developer') ||
    t.includes('mobile') ||
    t.includes('android') ||
    t.includes('ios') ||
    t.includes('systems') ||
    t.includes('cloud') ||
    t.includes('devops') ||
    t.includes('security') ||
    t.includes('cyber') ||
    t.includes('qa') ||
    t.includes('quality') ||
    t.includes('test') ||
    t.includes('site reliability') ||
    t.includes('sre') ||
    c.includes('swe') ||
    c.includes('software')
  ) {
    return { category: 'swe', label: 'Software Engineering' };
  }

  return { category: 'general', label: 'Tech & Engineering' };
}
