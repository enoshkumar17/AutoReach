export interface CategoryResult {
  category: 'swe' | 'data_ml' | 'quant' | 'hardware' | 'product' | 'general';
  label: string;
}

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
  'distinguished',
  'consultant',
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
  'audit',
  'procurement',
  'logistics',
  'facilities',
  'real estate',
  'market specialist',
  'openhouse',
  'open house',
  'data center',
  'commercial banking',
  'equity research',
  'wealth management',
  'brokerage',
  'av producer',
  'video producer',
  'copywriter',
  'content writer',
  'retail ops',
  'insurance client',
  'clinical intern',
  'experience 2-',
  'experience 3-',
  'experience 4-',
  'experience 5-',
  'legal intern',
  'finance intern',
];

const NEGATIVE_WORD_REGEX = /\b(ii|iii|iv|v|2|3|4|hr|bd|bdr|sdr|tax)\b/i;

const POSITIVE_STUDENT_PATTERNS: RegExp[] = [
  /\bintern(?:s|ship|ships|ing)?\b/i,
  /\bco-?op\b/i,
  /\bapprentice(?:ship)?\b/i,
  /\bstudent\b/i,
  /\buniversity\b/i,
  /\bcampus\b/i,
  /\bsummer\b/i,
  /\bwinter\b/i,
  /\bfall\b/i,
  /\bspring\b/i,
  /\b[36][-\s]?months?\b/i,
  /\bworking student\b/i,
  /\bfellow(?:ship)?\b/i,
  /\b(?:engineer|engineering|graduate|technical|software)\s+trainee\b/i,
  /\bdevelopment program\b/i,
  /\bfreshers?\b/i,
  /\b(?:new|university)\s+grad(?:uate)?s?\b/i,
  /\bgraduate\s+(?:engineer|software|developer)\b/i,
  /\bentry[-\s]?level\b/i,
  /\bearly career\b/i,
  /\bassociate\s+(?:software|engineer|developer|qa|data|member of technical staff)\b/i,
  /\bamts\b/i,
  /\bjunior\s+(?:software|engineer|developer)\b/i,
  /\b(?:sde|software engineer|software development engineer|member of technical staff|mts)[-\s]*(?:1|i)\b/i,
];

/**
 * Validates whether a job posting title targets college students, interns, or entry-level freshers.
 */
export function isStudentRole(title: string): boolean {
  if (!title) return false;
  const t = title.toLowerCase().replace(/\s+/g, ' ').trim();

  for (const neg of NEGATIVE_KEYWORDS) {
    if (t.includes(neg)) {
      return false;
    }
  }

  if (/\b(?:2|3|4|5)\+?\s*[-–to]*\s*(?:\d+\+?\s*)?yrs?\b/i.test(t) || /\b(?:2|3|4|5)\+\s*years?\b/i.test(t)) {
    return false;
  }

  if (NEGATIVE_WORD_REGEX.test(t)) {
    const isLevelMatch = /\b(engineer|developer|scientist|analyst|sde)\s*(ii|iii|iv|v|2|3|4)\b/i.test(t);
    if (isLevelMatch) return false;
    if (/\b(bd|hr|bdr|sdr)\b/i.test(t)) return false;
  }

  return POSITIVE_STUDENT_PATTERNS.some((rx) => rx.test(t));
}

const FOREIGN_LOCATION_PATTERNS: RegExp[] = [
  /\bunited states\b/i,
  /\bu\.s\.a?\.?\b/i,
  /\busa\b/i,
  /\b(?:us|usa|u\.s\.)\s+remote\b/i,
  /\bremote\s*(?:in|within|across|-|–|,|\()\s*(?:the\s+)?(?:us|usa|u\.s\.|united states|uk|united kingdom|canada|europe|eu|germany|australia|latam|emea|americas)\b/i,
  /,\s*(?:us|u\.s\.|usa)\b/i,
  /\b(?:texas|california|washington|massachusetts|new jersey|illinois|florida|virginia|georgia|north carolina|colorado|arizona|ohio|michigan|pennsylvania|maryland|oregon|utah|minnesota|wisconsin)\b/i,
  /\bsan francisco\b/i,
  /\bnew york\b/i,
  /\bseattle\b/i,
  /\baustin\b/i,
  /\bboston\b/i,
  /\bchicago\b/i,
  /\blos angeles\b/i,
  /\bmountain view\b/i,
  /\bmenlo park\b/i,
  /\blondon\b/i,
  /\bunited kingdom\b/i,
  /\buk\b/i,
  /\bcanada\b/i,
  /\btoronto\b/i,
  /\bvancouver\b/i,
  /\bmontreal\b/i,
  /\bgermany\b/i,
  /\bberlin\b/i,
  /\bmunich\b/i,
  /\baustralia\b/i,
  /\bsydney\b/i,
  /\bmelbourne\b/i,
  /\bsingapore\b/i,
  /\bcolombo\b/i,
  /\bsri lanka\b/i,
  /\bireland\b/i,
  /\bdublin\b/i,
  /\bisrael\b/i,
  /\btel aviv\b/i,
  /\btokyo\b/i,
  /\bjapan\b/i,
  /\bfrance\b/i,
  /\bparis\b/i,
  /\bnetherlands\b/i,
  /\bamsterdam\b/i,
  /\bspain\b/i,
  /\bmadrid\b/i,
  /\bsweden\b/i,
  /\bpoland\b/i,
  /\bbrazil\b/i,
  /\bmexico\b/i,
  /\blatam\b/i,
  /\bemea\b/i,
  /\bamericas\b/i,
];

const INDIA_LOCATION_PATTERNS: RegExp[] = [
  /\bindia\b/i,
  /^ind-/i,
  /\bbangalore\b/i,
  /\bbengaluru\b/i,
  /\bhyderabad\b/i,
  /\bpune\b/i,
  /\bmumbai\b/i,
  /\bdelhi\b/i,
  /\bgurgaon\b/i,
  /\bgurugram\b/i,
  /\bnoida\b/i,
  /\bchennai\b/i,
  /\bkolkata\b/i,
  /\bahmedabad\b/i,
  /\bkochi\b/i,
  /\bchandigarh\b/i,
  /\bkarnataka\b/i,
  /\btelangana\b/i,
  /\bmaharashtra\b/i,
  /\btamil nadu\b/i,
  /\bncr\b/i,
];

/**
 * Validates that the location is India, India-remote, or global remote without foreign-only locks.
 */
export function isIndiaOrRemoteLocation(locations: string[]): boolean {
  if (!locations || locations.length === 0) return false;
  const locStr = locations.join(' ');

  const hasIndia = INDIA_LOCATION_PATTERNS.some((rx) => rx.test(locStr));
  if (hasIndia) return true;

  const hasForeign = FOREIGN_LOCATION_PATTERNS.some((rx) => rx.test(locStr));
  if (hasForeign) return false;

  if (/\b(remote|global|worldwide|anywhere|distributed)\b/i.test(locStr)) {
    return true;
  }

  return false;
}

/**
 * Guards against job descriptions requiring multi-year experience or US/EU work authorization locks.
 */
export function isJdIneligibleForIndianStudents(descriptionText: string, locations: string[]): boolean {
  if (!descriptionText) return false;
  const text = descriptionText.toLowerCase();
  const hasIndia = INDIA_LOCATION_PATTERNS.some((rx) => rx.test(locations.join(' ')));

  // Reject explicit US/EU-only work authorization or citizenship locks when role is not explicitly in India
  if (!hasIndia) {
    if (
      /\b(us citizen|u\.s\. citizen|united states citizenship|security clearance|active clearance|authorized to work in the united states without|work authorization in the u\.s\.|must reside in the (us|united states|canada|uk))\b/i.test(
        text
      )
    ) {
      return true;
    }
  }

  // Reject roles requiring 3+ or 2+ years unless explicitly 0-2 / intern
  const expMatch = text.match(/(?:minimum of|at least|requires?)\s+(\d+)\+?\s*(?:to\s*\d+\s*)?years?\s+(?:of\s+)?(?:experience|industry)/i);
  if (expMatch) {
    const minYears = parseInt(expMatch[1], 10);
    if (!Number.isNaN(minYears) && minYears >= 2 && !/\b0\s*[-–to]+\s*[12]\s*years?\b/i.test(text)) {
      return true;
    }
  }

  return false;
}

/**
 * Categorizes tech roles accurately into Engineering / AI / Quant / Hardware / Product buckets.
 */
export function categorizeRole(title: string, rawCategory?: string): CategoryResult {
  const t = title.toLowerCase();
  const c = (rawCategory || '').toLowerCase();

  if (
    t.includes('data') ||
    t.includes('machine learning') ||
    t.includes('ml ') ||
    t.includes('ai ') ||
    t.includes('ai/') ||
    t.includes('llm') ||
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

  if (t.includes('quant') || t.includes('trading') || t.includes('algorithmic') || c.includes('quant')) {
    return { category: 'quant', label: 'Quant & High-Frequency' };
  }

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

  if (
    t.includes('software') ||
    t.includes('swe') ||
    t.includes('sde') ||
    t.includes('amts') ||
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
    t.includes('platform engineer') ||
    t.includes('developer') ||
    c.includes('swe') ||
    c.includes('software') ||
    c.includes('engineering')
  ) {
    return { category: 'swe', label: 'Software Engineering' };
  }

  return { category: 'general', label: 'Tech & Engineering' };
}
