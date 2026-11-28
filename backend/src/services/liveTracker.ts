import { harvestAllAtsJobs } from '../harvester/index.js';
import { isStudentRole, isIndiaOrRemoteLocation, categorizeRole } from '../harvester/filter.js';

export interface EnrichedMetadata {
  eligible_batches?: number[];
  degree?: string;
  duration_months?: number;
  term?: string;
  stipend?: string | null;
  model?: string;
}

export interface RawSarthzkListing {
  id: string;
  company: string;
  company_slug: string;
  title: string;
  category: string;
  locations: string[];
  date_posted?: string;
  first_seen?: string;
  last_seen?: string;
  external_id?: string;
  status: string;
  url: string;
  source?: string;
  is_remote?: boolean;
  closed_at?: string | null;
  enrichment?: EnrichedMetadata | null;
}

export interface LiveListingItem {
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
  isUrgentFresh: boolean; // Posted within last 48 hours
  deadline: string;
  eligibleBatches: number[];
  eligibleBatchesLabel: string;
  degreeRequired: string;
  durationMonths: number | null;
  stipend: string;
  url: string;
  source: 'direct_ats' | 'official_feed';
  status: 'open' | 'closed';
  closedAt?: string | null;
  closedAgoLabel?: string | null;
}

// In-memory cache for ultra-fast queries
let cachedListings: LiveListingItem[] = [];
let lastFetchedAt: Date | null = null;
const CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes TTL

// Helper to calculate hours/days ago
function calculateAge(dateStr?: string, fallbackIso?: string): { hours: number; days: number; label: string } {
  const targetDate = dateStr ? new Date(dateStr) : (fallbackIso ? new Date(fallbackIso) : new Date());
  const now = new Date();
  const diffMs = Math.max(0, now.getTime() - targetDate.getTime());
  const hours = Math.floor(diffMs / (1000 * 60 * 60));
  const days = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  let label = 'Recently';
  if (hours < 1) {
    label = 'Just now';
  } else if (hours < 24) {
    label = `${hours}h ago`;
  } else if (days === 1) {
    label = 'Yesterday';
  } else if (days < 30) {
    label = `${days}d ago`;
  } else {
    label = `${Math.floor(days / 30)}mo ago`;
  }

  return { hours, days, label };
}

// Determine role type (Summer, 6-month, PPO, or Full-time)
function determineRoleType(title: string, durationMonths?: number | null, term?: string): LiveListingItem['roleType'] {
  const t = title.toLowerCase();
  const tm = (term || '').toLowerCase();

  if (t.includes('6-month') || t.includes('6 month') || (durationMonths && durationMonths >= 5 && durationMonths <= 6)) {
    return '6-Month Intern';
  }
  if (tm.includes('summer') || (durationMonths && durationMonths <= 3) || t.includes('summer')) {
    return 'Summer Intern';
  }
  if (t.includes('full-time') || t.includes('full time') || t.includes('graduate') || t.includes('fresher') || t.includes('sde 1') || t.includes('engineer i')) {
    return 'PPO / Full-Time';
  }
  return 'Internship';
}

/**
 * Fetch verified canonical tech postings from Sarthzk/internship-tracker
 * Strictly filtered to college student internships and campus placements.
 */
async function fetchCanonicalListings(): Promise<LiveListingItem[]> {
  try {
    const res = await fetch('https://raw.githubusercontent.com/Sarthzk/internship-tracker/main/data/listings.json', {
      signal: AbortSignal.timeout(10000),
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AutoReach/5.0',
      },
    });

    if (!res.ok) return [];
    const rawList: RawSarthzkListing[] = (await res.json()) as RawSarthzkListing[];
    if (!Array.isArray(rawList)) return [];

    return rawList
      .filter((item) => {
        // 1. Strict student role validation (purges senior, staff, sales, marketing, non-tech)
        if (!isStudentRole(item.title)) {
          return false;
        }

        // 2. Strict location validation (India or India-remote only)
        if (!isIndiaOrRemoteLocation(item.locations)) {
          return false;
        }

        // 3. Status filter: Keep all open jobs. If closed, only keep if closed within 7 days
        if (item.status === 'closed') {
          const closedDate = item.closed_at ? new Date(item.closed_at) : (item.date_posted ? new Date(item.date_posted) : null);
          if (!closedDate) return false;
          const daysOld = Math.floor((Date.now() - closedDate.getTime()) / (1000 * 60 * 60 * 24));
          return daysOld <= 7;
        }

        return true;
      })
      .map((item) => {
        const age = calculateAge(item.date_posted, item.first_seen);
        const isClosed = item.status === 'closed';
        const isUrgentFresh = age.hours <= 48 && !isClosed;
        const catInfo = categorizeRole(item.title, item.category);
        const duration = item.enrichment?.duration_months || null;
        const roleType = determineRoleType(item.title, duration, item.enrichment?.term);

        const batches = Array.isArray(item.enrichment?.eligible_batches) && item.enrichment!.eligible_batches.length > 0
          ? item.enrichment!.eligible_batches
          : [2026, 2027]; // Tech internships in India currently recruit 2026/2027 batches

        const batchesLabel = batches.map((b) => `Batch ${b}`).join(', ');

        let deadline = 'Rolling (Closes in 24-48h once full)';
        let closedAgoLabel: string | null = null;

        if (isClosed) {
          deadline = 'Closed';
          const closedDate = item.closed_at ? new Date(item.closed_at) : (item.date_posted ? new Date(item.date_posted) : new Date());
          const closedDaysOld = Math.max(0, Math.floor((Date.now() - closedDate.getTime()) / (1000 * 60 * 60 * 24)));
          closedAgoLabel = closedDaysOld === 0 ? 'Closed today' : closedDaysOld === 1 ? 'Closed yesterday' : `Closed ${closedDaysOld}d ago`;
        }

        let stipend = item.enrichment?.stipend || 'Competitive (Standard Industry Stipend)';
        if (!stipend || stipend === 'null') {
          stipend = 'Competitive';
        }

        return {
          id: item.id || `feed:${item.company_slug}:${item.external_id || Math.random().toString(36).slice(2)}`,
          company: item.company,
          companySlug: item.company_slug,
          title: item.title,
          category: catInfo.category,
          categoryLabel: catInfo.label,
          roleType: roleType,
          locations: Array.isArray(item.locations) && item.locations.length > 0 ? item.locations : ['India (Bangalore / Hyderabad)'],
          datePosted: item.date_posted || (item.first_seen ? item.first_seen.split('T')[0] : 'Recent'),
          postedAgoLabel: age.label,
          hoursOld: age.hours,
          daysOld: age.days,
          isUrgentFresh: isUrgentFresh,
          deadline: deadline,
          eligibleBatches: batches,
          eligibleBatchesLabel: batchesLabel,
          degreeRequired: item.enrichment?.degree || "Bachelor's / Master's degree in CS or related",
          durationMonths: duration,
          stipend: stipend,
          url: item.url,
          source: 'official_feed' as const,
          status: isClosed ? ('closed' as const) : ('open' as const),
          closedAt: item.closed_at || null,
          closedAgoLabel: closedAgoLabel,
        };
      });
  } catch (err: any) {
    console.warn(`[LiveTracker] Canonical feed fetch notice: ${err.message}`);
    return [];
  }
}

/**
 * Sync all live listings across direct verified ATS endpoints and canonical verified student feed.
 * Deduplicates, prioritizes open & fresh listings, and caches in memory.
 */
export async function syncLiveListings(forceRefresh = false): Promise<LiveListingItem[]> {
  const isCacheValid = cachedListings.length > 0 && lastFetchedAt && (Date.now() - lastFetchedAt.getTime() < CACHE_TTL_MS);

  if (!forceRefresh && isCacheValid) {
    return cachedListings;
  }

  console.log('[LiveTracker] Fetching verified student internship and placement postings...');

  const [directAtsListings, canonicalListings] = await Promise.all([
    harvestAllAtsJobs({ verifyLinks: false }).catch((err) => {
      console.warn('[LiveTracker] Notice during direct ATS harvest:', err.message);
      return [];
    }),
    fetchCanonicalListings(),
  ]);

  // Combine and deduplicate by company + role title
  const combined = [...directAtsListings, ...canonicalListings];
  const seenKeys = new Set<string>();
  const deduplicated: LiveListingItem[] = [];

  for (const item of combined) {
    const key = `${item.company.toLowerCase()}:${item.title.toLowerCase().replace(/[^a-z0-9]/g, '')}`;
    if (!seenKeys.has(key)) {
      seenKeys.add(key);
      deduplicated.push(item);
    }
  }

  // Sort:
  // 1. Open status first
  // 2. Urgent fresh (<48h) first
  // 3. Newer date posted (lowest hoursOld)
  deduplicated.sort((a, b) => {
    if (a.status === 'open' && b.status !== 'open') return -1;
    if (a.status !== 'open' && b.status === 'open') return 1;

    if (a.isUrgentFresh && !b.isUrgentFresh) return -1;
    if (!a.isUrgentFresh && b.isUrgentFresh) return 1;

    return a.hoursOld - b.hoursOld;
  });

  cachedListings = deduplicated;
  lastFetchedAt = new Date();

  console.log(`[LiveTracker] Successfully synced ${cachedListings.length} student tech postings (${cachedListings.filter(l => l.status === 'open').length} open, ${cachedListings.filter(l => l.isUrgentFresh).length} fresh in <48h).`);

  return cachedListings;
}

export interface ListingsQueryOptions {
  q?: string;
  batch?: string;
  category?: string;
  freshOnly?: boolean;
  status?: string;
}

export async function getLiveListings(options: ListingsQueryOptions = {}) {
  const all = await syncLiveListings(false);

  let filtered = all;

  // Filter by status (default: show open listings, unless specific status requested)
  if (options.status) {
    filtered = filtered.filter((item) => item.status === options.status);
  }

  // Filter by fresh only (< 48 hrs)
  if (options.freshOnly) {
    filtered = filtered.filter((item) => item.isUrgentFresh && item.status === 'open');
  }

  // Filter by graduation batch (e.g., 2026, 2027)
  if (options.batch) {
    const batchYear = parseInt(options.batch, 10);
    if (!isNaN(batchYear)) {
      filtered = filtered.filter((item) => item.eligibleBatches.includes(batchYear));
    }
  }

  // Filter by category
  if (options.category && options.category !== 'all') {
    filtered = filtered.filter((item) => item.category === options.category);
  }

  // Filter by search query (company or role or location)
  if (options.q && options.q.trim()) {
    const query = options.q.toLowerCase().trim();
    filtered = filtered.filter((item) =>
      item.company.toLowerCase().includes(query) ||
      item.title.toLowerCase().includes(query) ||
      item.locations.some((l) => l.toLowerCase().includes(query)) ||
      item.categoryLabel.toLowerCase().includes(query)
    );
  }

  const openCount = all.filter((i) => i.status === 'open').length;
  const closedCount = all.filter((i) => i.status === 'closed').length;
  const freshCount = all.filter((i) => i.isUrgentFresh && i.status === 'open').length;

  return {
    total: filtered.length,
    totalAll: all.length,
    openCount,
    closedCount,
    freshCount,
    lastFetchedAt: lastFetchedAt?.toISOString() || new Date().toISOString(),
    listings: filtered,
  };
}
