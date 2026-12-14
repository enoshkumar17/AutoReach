import { prisma } from '../prisma.js';
import {
  harvestAllAtsJobs,
  discoverBoardsFromUrls,
  persistHarvestedJobs,
  HarvestedJob,
} from '../harvester/index.js';
import {
  isStudentRole,
  isIndiaOrRemoteLocation,
  isJdIneligibleForIndianStudents,
  categorizeRole,
} from '../harvester/filter.js';
import { BOT_USER_AGENT, canonicalizeJobUrl, stripHtmlToText } from '../harvester/utils.js';
import { analyzeJobEligibility, enrichAmbiguousJobsWithGemini } from '../harvester/batchExtractor.js';
import { enrichMissingDescriptionsFromUrls } from '../harvester/jdEnricher.js';
import { determineRoleType } from '../harvester/providers/shared.js';
import {
  fetchRemoteOkStudentJobs,
  fetchWeWorkRemotelyJobs,
} from '../harvester/providers/remoteFeeds.js';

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
  ecosystem?: string;
  provider?: string;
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
  batchConfidence?: 'jd_explicit' | 'term_inferred' | 'role_standard' | 'ai_verified';
  batchEvidence?: string;
  degreeRequired: string;
  durationMonths: number | null;
  stipend: string;
  descriptionSummary?: string;
  requirements?: string[];
  url: string;
  source: 'direct_ats' | 'workday' | 'remote_feed' | 'official_feed';
  status: 'open' | 'closed';
  closedAt?: string | null;
  closedAgoLabel?: string | null;
}

let lastFetchedAt: Date | null = null;
const CACHE_TTL_MS = 15 * 60 * 1000;
let syncInFlight: Promise<LiveListingItem[]> | null = null;

function calculateAge(dateStr?: string, fallbackIso?: string): { hours: number; days: number; label: string } {
  const targetDate = dateStr ? new Date(dateStr) : fallbackIso ? new Date(fallbackIso) : new Date();
  const validMs = Number.isNaN(targetDate.getTime()) ? Date.now() : targetDate.getTime();
  const diffMs = Math.max(0, Date.now() - validMs);
  const hours = Math.floor(diffMs / (1000 * 60 * 60));
  const days = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  let label = 'Recently';
  if (hours < 1) label = 'Just now';
  else if (hours < 24) label = `${hours}h ago`;
  else if (days === 1) label = 'Yesterday';
  else if (days < 30) label = `${days}d ago`;
  else label = `${Math.floor(days / 30)}mo ago`;

  return { hours, days, label };
}

/**
 * Fetches supplementary India student listings from Sarthzk/internship-tracker AND promotes
 * any Workday/Greenhouse/Ashby/Lever/Workable URLs discovered inside it into TrackedBoard.
 */
async function fetchCanonicalListings(): Promise<HarvestedJob[]> {
  try {
    const res = await fetch(
      'https://raw.githubusercontent.com/Sarthzk/internship-tracker/main/data/listings.json',
      {
        signal: AbortSignal.timeout(10000),
        headers: { 'User-Agent': BOT_USER_AGENT },
      }
    );
    if (!res.ok) return [];
    const rawList: RawSarthzkListing[] = (await res.json()) as RawSarthzkListing[];
    if (!Array.isArray(rawList)) return [];

    // Self-discover new ATS boards (especially Workday, Greenhouse, Lever, Ashby) automatically
    await discoverBoardsFromUrls(
      rawList
        .filter((x) => x.status === 'open')
        .map((x) => ({ url: x.url, company: x.company }))
    ).catch(() => 0);

    const results: HarvestedJob[] = [];
    for (const item of rawList) {
      if (!isStudentRole(item.title)) continue;
      if (!isIndiaOrRemoteLocation(item.locations)) continue;

      if (item.status === 'closed') {
        const closedDate = item.closed_at
          ? new Date(item.closed_at)
          : item.date_posted
            ? new Date(item.date_posted)
            : null;
        if (!closedDate) continue;
        const daysOld = Math.floor((Date.now() - closedDate.getTime()) / (1000 * 60 * 60 * 24));
        if (daysOld > 7) continue;
      }

      const age = calculateAge(item.date_posted, item.first_seen);
      const isClosed = item.status === 'closed';
      const catInfo = categorizeRole(item.title, item.category);
      const duration = item.enrichment?.duration_months || null;
      const roleType = determineRoleType(item.title, item.enrichment?.term, duration);

      // IMPORTANT: Run real batch extractor even when enrichment.eligible_batches is []
      const eligibility = analyzeJobEligibility({
        title: `${item.title} ${item.enrichment?.term || ''}`.trim(),
        descriptionText: item.enrichment?.term ? `Term: ${item.enrichment.term}` : '',
        roleType,
        structuredCompensation: item.enrichment?.stipend,
        explicitBatches: item.enrichment?.eligible_batches,
        explicitDegree: item.enrichment?.degree,
        explicitDurationMonths: duration,
      });

      const canonical = canonicalizeJobUrl(item.url);
      const isWorkdayLink = item.url.includes('myworkdayjobs.com');

      results.push({
        id: item.id || `feed:${item.company_slug}:${canonical.slice(-24)}`,
        canonicalUrl: canonical,
        company: item.company,
        companySlug: item.company_slug,
        ecosystem: 'bigtech',
        title: item.title,
        category: catInfo.category,
        categoryLabel: catInfo.label,
        roleType,
        locations:
          Array.isArray(item.locations) && item.locations.length > 0
            ? item.locations
            : ['India (Bangalore / Hyderabad)'],
        requirements: eligibility.requirements,
        datePosted: item.date_posted || (item.first_seen ? item.first_seen.split('T')[0] : new Date().toISOString().split('T')[0]),
        postedAgoLabel: age.label,
        hoursOld: age.hours,
        daysOld: age.days,
        isUrgentFresh: age.hours <= 48 && !isClosed,
        deadline: isClosed ? 'Closed' : 'Rolling',
        eligibleBatches: eligibility.eligibleBatches,
        eligibleBatchesLabel: eligibility.eligibleBatchesLabel,
        batchConfidence: eligibility.batchConfidence,
        batchEvidence: eligibility.batchEvidence,
        degreeRequired: eligibility.degreeRequired,
        durationMonths: eligibility.durationMonths,
        stipend: eligibility.stipend,
        minYoe: eligibility.minYoe,
        maxYoe: eligibility.maxYoe,
        url: item.url,
        source: isWorkdayLink ? 'workday' : 'official_feed',
        provider: isWorkdayLink ? 'workday' : 'tracker',
        status: isClosed ? 'closed' : 'open',
      });
    }

    return results;
  } catch (err: any) {
    console.warn(`[LiveTracker] Canonical feed fetch notice: ${err.message}`);
    return [];
  }
}

/**
 * Fetches global remote / India-eligible new-grad & internship roles from SimplifyJobs listings.json
 */
async function fetchSimplifyRemoteAndIndiaJobs(): Promise<HarvestedJob[]> {
  const urls = [
    'https://raw.githubusercontent.com/SimplifyJobs/Summer2027-Internships/dev/.github/scripts/listings.json',
    'https://raw.githubusercontent.com/SimplifyJobs/New-Grad-Positions/dev/.github/scripts/listings.json',
  ];

  const collected: HarvestedJob[] = [];

  for (const feedUrl of urls) {
    try {
      const res = await fetch(feedUrl, {
        signal: AbortSignal.timeout(9000),
        headers: { 'User-Agent': BOT_USER_AGENT },
      });
      if (!res.ok) continue;
      const items: any[] = (await res.json()) as any[];
      if (!Array.isArray(items)) continue;

      const isNewGradFeed = feedUrl.includes('New-Grad');

      for (const item of items) {
        if (item.active === false || item.is_visible === false) continue;
        const title = String(item.title || '');
        const company = String(item.company_name || '');
        const url = String(item.url || '');
        const locs: string[] = Array.isArray(item.locations) ? item.locations : [];

        if (!title || !company || !url) continue;
        if (!isStudentRole(title)) continue;
        if (!isIndiaOrRemoteLocation(locs)) continue;
        if (isJdIneligibleForIndianStudents(`${title} ${(item.terms || []).join(' ')}`, locs)) continue;

        const termsStr = Array.isArray(item.terms) ? item.terms.join(', ') : '';
        const roleType = isNewGradFeed ? 'PPO / Full-Time' : determineRoleType(`${title} ${termsStr}`);

        const eligibility = analyzeJobEligibility({
          title: `${title} ${termsStr}`.trim(),
          descriptionText: termsStr ? `Terms: ${termsStr}` : '',
          roleType,
        });

        const catInfo = categorizeRole(title, item.category);
        const postedTs = typeof item.date_posted === 'number' ? item.date_posted * 1000 : Date.now();
        const age = calculateAge(new Date(postedTs).toISOString());

        collected.push({
          id: `simplify:${item.id || canonicalizeJobUrl(url).slice(-24)}`,
          canonicalUrl: canonicalizeJobUrl(url),
          company,
          companySlug: company.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
          ecosystem: 'startup',
          title,
          category: catInfo.category,
          categoryLabel: catInfo.label,
          roleType,
          locations: locs.slice(0, 4),
          requirements: eligibility.requirements,
          datePosted: new Date(postedTs).toISOString().split('T')[0],
          postedAgoLabel: age.label,
          hoursOld: age.hours,
          daysOld: age.days,
          isUrgentFresh: age.hours <= 48,
          deadline: 'Rolling',
          eligibleBatches: eligibility.eligibleBatches,
          eligibleBatchesLabel: eligibility.eligibleBatchesLabel,
          batchConfidence: eligibility.batchConfidence,
          batchEvidence: eligibility.batchEvidence,
          degreeRequired: eligibility.degreeRequired,
          durationMonths: eligibility.durationMonths,
          stipend: eligibility.stipend,
          minYoe: eligibility.minYoe,
          maxYoe: eligibility.maxYoe,
          url,
          source: 'official_feed',
          provider: 'simplify',
          status: 'open',
        });
      }
    } catch (_) {}
  }

  // Promote discovered ATS links from SimplifyJobs into TrackedBoard automatically
  if (collected.length > 0) {
    await discoverBoardsFromUrls(collected.map((c) => ({ url: c.url, company: c.company }))).catch(() => 0);
  }

  return collected;
}

function sourcePriority(source: string): number {
  if (source === 'direct_ats') return 4;
  if (source === 'workday') return 3;
  if (source === 'remote_feed') return 2;
  return 1;
}

/**
 * Reads all persisted live + recently closed postings from Neon PostgreSQL and deduplicates
 * across sources (Direct ATS > Workday > Remote Feeds > GitHub Trackers).
 */
export async function readPersistedListingsFromDb(): Promise<LiveListingItem[]> {
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

  const rows = await prisma.harvestedJob.findMany({
    where: {
      OR: [
        { status: 'open' },
        { status: 'closed', closedAt: { gte: sevenDaysAgo } },
      ],
    },
    orderBy: [{ status: 'desc' }, { postedAt: 'desc' }],
  });

  // Sort rows by source priority first so Direct ATS / Workday always win deduplication over syndicated feeds
  rows.sort((a, b) => sourcePriority(b.source) - sourcePriority(a.source));

  const seenUrls = new Set<string>();
  const seenCompanyTitle = new Set<string>();
  const items: LiveListingItem[] = [];

  for (const row of rows) {
    const canonUrl = row.canonicalUrl;
    const compTitleKey = `${row.company.toLowerCase().replace(/[^a-z0-9]/g, '')}:${row.title
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '')}`;

    if (seenUrls.has(canonUrl) || seenCompanyTitle.has(compTitleKey)) {
      continue;
    }
    seenUrls.add(canonUrl);
    seenCompanyTitle.add(compTitleKey);

    let locations: string[] = ['India / Remote'];
    let batches: number[] = [2027, 2028];
    let requirements: string[] = [];

    try {
      const parsedLocs = JSON.parse(row.locationsJson);
      if (Array.isArray(parsedLocs) && parsedLocs.length > 0) locations = parsedLocs;
    } catch {}

    if (!isStudentRole(row.title) || !isIndiaOrRemoteLocation(locations)) {
      continue;
    }
    try {
      const parsedBatches = JSON.parse(row.eligibleBatchesJson);
      if (Array.isArray(parsedBatches) && parsedBatches.length > 0) batches = parsedBatches;
    } catch {}
    try {
      if (row.requirementsJson) {
        const parsedReqs = JSON.parse(row.requirementsJson);
        if (Array.isArray(parsedReqs)) requirements = parsedReqs;
      }
    } catch {}

    const age = calculateAge(row.postedAt.toISOString(), row.firstSeenAt.toISOString());
    const isClosed = row.status === 'closed';
    let closedAgoLabel: string | null = null;
    if (isClosed) {
      const closedMs = (row.closedAt || row.lastSeenAt).getTime();
      const closedDays = Math.max(0, Math.floor((Date.now() - closedMs) / (1000 * 60 * 60 * 24)));
      closedAgoLabel = closedDays === 0 ? 'Closed today' : closedDays === 1 ? 'Closed yesterday' : `Closed ${closedDays}d ago`;
    }

    // Build clean description summary from actual stored JD text (guaranteed HTML-free)
    const descClean = stripHtmlToText(row.descriptionText || '');
    const summaryLines = descClean
      ? descClean
          .split('\n')
          .map((l) => l.replace(/^[•\-*\s]+/, '').trim())
          .filter((l) => l.length >= 25 && !/equal opportunity|e-verify|401k|benefits/i.test(l))
          .slice(0, 2)
      : [];
    const descriptionSummary = summaryLines.join(' ').slice(0, 380) || undefined;
    const cleanRequirements = requirements
      .map((r) => stripHtmlToText(String(r)))
      .filter((r) => r.length >= 8);

    items.push({
      id: row.externalKey,
      company: row.company,
      companySlug: row.companySlug,
      ecosystem: row.ecosystem,
      provider: row.provider,
      title: row.title,
      category: (row.category as LiveListingItem['category']) || 'swe',
      categoryLabel: row.categoryLabel,
      roleType: (row.roleType as LiveListingItem['roleType']) || 'Internship',
      locations,
      datePosted: row.postedAt.toISOString().split('T')[0],
      postedAgoLabel: age.label,
      hoursOld: age.hours,
      daysOld: age.days,
      isUrgentFresh: age.hours <= 48 && !isClosed,
      deadline: isClosed ? 'Closed' : 'Rolling',
      eligibleBatches: batches,
      eligibleBatchesLabel: batches.map((b) => `Batch ${b}`).join(', '),
      batchConfidence: (row.batchConfidence as LiveListingItem['batchConfidence']) || 'term_inferred',
      batchEvidence: row.batchEvidence || undefined,
      degreeRequired: row.degreeRequired,
      durationMonths: row.durationMonths,
      stipend: row.stipend,
      descriptionSummary,
      requirements: cleanRequirements,
      url: row.canonicalUrl,
      source: (row.source as LiveListingItem['source']) || 'direct_ats',
      status: isClosed ? 'closed' : 'open',
      closedAt: row.closedAt ? row.closedAt.toISOString() : null,
      closedAgoLabel,
    });
  }

  // Sort: open first, then <48h urgent first, then newest
  items.sort((a, b) => {
    if (a.status === 'open' && b.status !== 'open') return -1;
    if (a.status !== 'open' && b.status === 'open') return 1;
    if (a.isUrgentFresh && !b.isUrgentFresh) return -1;
    if (!a.isUrgentFresh && b.isUrgentFresh) return 1;
    return a.hoursOld - b.hoursOld;
  });

  return items;
}

/**
 * Full incremental ATS + startup sync backed by Neon PostgreSQL.
 */
export async function syncLiveListings(forceRefresh = false): Promise<LiveListingItem[]> {
  if (!forceRefresh && lastFetchedAt && Date.now() - lastFetchedAt.getTime() < CACHE_TTL_MS) {
    const dbRows = await readPersistedListingsFromDb();
    if (dbRows.length > 0) return dbRows;
  }

  if (syncInFlight) {
    return syncInFlight;
  }

  syncInFlight = (async () => {
    try {
      console.log('[LiveTracker] Starting incremental self-contained ATS & startup harvest...');

      const [, canonicalJobs, remoteOkJobs, wwrJobs, simplifyJobs] = await Promise.all([
        harvestAllAtsJobs({ maxWorkdayBoardsPerRun: 4, maxStandardBoardsPerRun: 45 }).catch((err) => {
          console.warn('[LiveTracker] ATS harvest notice:', err.message);
          return [];
        }),
        fetchCanonicalListings(),
        fetchRemoteOkStudentJobs(),
        fetchWeWorkRemotelyJobs(),
        fetchSimplifyRemoteAndIndiaJobs(),
      ]);

      await persistHarvestedJobs([
        ...canonicalJobs,
        ...remoteOkJobs,
        ...wwrJobs,
        ...simplifyJobs,
      ]);

      // Fetch real JDs for stub listings missing descriptions & run AI verification pass
      await enrichMissingDescriptionsFromUrls(12).catch((err) => {
        console.warn('[LiveTracker:JDEnricher] Notice:', err?.message || err);
        return 0;
      });
      await enrichAmbiguousJobsWithGemini(12).catch((err) => {
        console.warn('[LiveTracker:AIVerifier] Notice:', err?.message || err);
        return 0;
      });

      lastFetchedAt = new Date();
      const persisted = await readPersistedListingsFromDb();
      const batchCounts = {
        b2026: persisted.filter((l) => l.status === 'open' && l.eligibleBatches.includes(2026)).length,
        b2027: persisted.filter((l) => l.status === 'open' && l.eligibleBatches.includes(2027)).length,
        b2028: persisted.filter((l) => l.status === 'open' && l.eligibleBatches.includes(2028)).length,
      };
      console.log(
        `[LiveTracker] Synced ${persisted.length} total roles (${persisted.filter((l) => l.status === 'open').length} open | 2026:${batchCounts.b2026}, 2027:${batchCounts.b2027}, 2028:${batchCounts.b2028}).`
      );
      return persisted;
    } finally {
      syncInFlight = null;
    }
  })();

  return syncInFlight;
}

export interface ListingsQueryOptions {
  q?: string;
  batch?: string;
  category?: string;
  freshOnly?: boolean;
  status?: string;
}

export async function getLiveListings(options: ListingsQueryOptions = {}) {
  let all = await readPersistedListingsFromDb();
  if (all.length === 0) {
    all = await syncLiveListings(true);
  }

  let filtered = all;

  if (options.status) {
    filtered = filtered.filter((item) => item.status === options.status);
  }

  if (options.freshOnly) {
    filtered = filtered.filter((item) => item.isUrgentFresh && item.status === 'open');
  }

  if (options.batch) {
    const batchYear = parseInt(options.batch, 10);
    if (!Number.isNaN(batchYear)) {
      filtered = filtered.filter((item) => item.eligibleBatches.includes(batchYear));
    }
  }

  if (options.category && options.category !== 'all') {
    filtered = filtered.filter((item) => item.category === options.category);
  }

  if (options.q && options.q.trim()) {
    const query = options.q.toLowerCase().trim();
    filtered = filtered.filter(
      (item) =>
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
