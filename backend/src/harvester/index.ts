import { prisma } from '../prisma.js';
import { TRACKED_COMPANIES } from './companies.js';
import { AtsProvider, CompanyEcosystem, HarvestedJob, TrackedCompany } from './types.js';
import { fetchGreenhouseJobs } from './providers/greenhouse.js';
import { fetchAshbyJobs } from './providers/ashby.js';
import { fetchLeverJobs } from './providers/lever.js';
import {
  fetchWorkableJobs,
  fetchRecruiteeJobs,
  fetchPinpointJobs,
  fetchGemJobs,
  fetchTeamtailorJobs,
} from './providers/startupAts.js';
import { fetchRipplingJobs } from './providers/rippling.js';
import { fetchWorkdayJobs, isWorkdayInCooldown } from './providers/workday.js';
import { computeContentHash, canonicalizeJobUrl, extractBoardFromUrl, stripHtmlToText } from './utils.js';
import { enrichAmbiguousJobsWithGemini } from './batchExtractor.js';

export * from './types.js';
export * from './companies.js';
export * from './linkVerifier.js';

let seededOnce = false;

/**
 * Ensures TrackedBoard table is seeded with curated startups, big tech, and Workday MNC boards.
 */
export async function ensureTrackedBoardsSeeded(): Promise<void> {
  if (seededOnce) return;
  for (const c of TRACKED_COMPANIES) {
    await prisma.trackedBoard.upsert({
      where: {
        provider_slug: { provider: c.provider, slug: c.slug },
      },
      update: {
        company: c.name,
        boardToken: c.boardToken,
        workdayHost: c.workdayHost || null,
        workdaySite: c.workdaySite || null,
        domain: c.domain || null,
        ecosystem: c.ecosystem || 'tech',
      },
      create: {
        company: c.name,
        slug: c.slug,
        provider: c.provider,
        boardToken: c.boardToken,
        workdayHost: c.workdayHost || null,
        workdaySite: c.workdaySite || null,
        domain: c.domain || null,
        ecosystem: c.ecosystem || 'tech',
        isActive: true,
      },
    });
  }
  seededOnce = true;
}

/**
 * Automatically extracts ATS slugs from external apply URLs and saves newly discovered boards into PostgreSQL.
 */
export async function discoverBoardsFromUrls(
  candidates: Array<{ url?: string; company?: string }>
): Promise<number> {
  let added = 0;
  const existingBoards = await prisma.trackedBoard.findMany({
    select: { provider: true, slug: true, boardToken: true },
  });
  const seenSlugs = new Set(existingBoards.map((b) => `${b.provider}:${b.slug.toLowerCase()}`));
  const seenTokens = new Set(existingBoards.map((b) => `${b.provider}:${b.boardToken.toLowerCase()}`));

  for (const item of candidates) {
    if (!item.url) continue;
    const parsed = extractBoardFromUrl(item.url, item.company);
    if (!parsed) continue;
    const slugKey = `${parsed.provider}:${parsed.slug.toLowerCase()}`;
    const tokenKey = `${parsed.provider}:${parsed.boardToken.toLowerCase()}`;
    if (seenSlugs.has(slugKey) || seenTokens.has(tokenKey)) continue;
    seenSlugs.add(slugKey);
    seenTokens.add(tokenKey);

    try {
      await prisma.trackedBoard.create({
        data: {
          company: parsed.name,
          slug: parsed.slug,
          provider: parsed.provider,
          boardToken: parsed.boardToken,
          workdayHost: parsed.workdayHost || null,
          workdaySite: parsed.workdaySite || null,
          ecosystem: parsed.ecosystem || 'startup',
          isActive: true,
        },
      });
      added++;
    } catch (_) {}
  }

  return added;
}

export async function harvestCompanyJobs(
  company: TrackedCompany,
  existingByExternalKey?: Map<string, { descriptionText?: string | null; postedAt?: Date }>
): Promise<{ jobs: HarvestedJob[]; rateLimited?: boolean }> {
  switch (company.provider) {
    case 'greenhouse':
      return { jobs: await fetchGreenhouseJobs(company) };
    case 'ashby':
      return { jobs: await fetchAshbyJobs(company) };
    case 'lever':
      return { jobs: await fetchLeverJobs(company) };
    case 'workable':
      return { jobs: await fetchWorkableJobs(company) };
    case 'recruitee':
      return { jobs: await fetchRecruiteeJobs(company) };
    case 'pinpoint':
      return { jobs: await fetchPinpointJobs(company) };
    case 'gem':
      return { jobs: await fetchGemJobs(company) };
    case 'teamtailor':
      return { jobs: await fetchTeamtailorJobs(company) };
    case 'rippling':
      return { jobs: await fetchRipplingJobs(company, existingByExternalKey) };
    case 'workday':
      return fetchWorkdayJobs(company, existingByExternalKey);
    default:
      return { jobs: [] };
  }
}

/**
 * Persists a batch of HarvestedJob entries into Neon PostgreSQL with deduplication,
 * content-hash caching, and multi-strike closure tracking for authoritative ATS boards.
 */
export async function persistHarvestedJobs(
  jobs: HarvestedJob[],
  syncedCompanySlugs?: Set<string>
): Promise<number> {
  const existingAll = await prisma.harvestedJob.findMany({
    select: {
      id: true,
      externalKey: true,
      companySlug: true,
      contentHash: true,
      batchConfidence: true,
      descriptionText: true,
      status: true,
      missCount: true,
      source: true,
      firstSeenAt: true,
    },
  });

  const existingByKey = new Map(existingAll.map((e) => [e.externalKey, e]));
  const seenKeysThisRun = new Set<string>();
  let upserted = 0;

  for (const job of jobs) {
    const extKey = job.id;
    seenKeysThisRun.add(extKey);

    const descText = stripHtmlToText(job.descriptionText || '');
    const newHash = computeContentHash(job.title, job.locations, descText);
    const prev = existingByKey.get(extKey);

    // Never resurrect postings explicitly closed by JD/AI eligibility verification
    if (prev && prev.status === 'closed' && prev.batchConfidence === 'ai_verified') {
      continue;
    }

    // Never let an empty stub overwrite an already-fetched real JD & its classification
    const preserveEnrichedJd =
      Boolean(prev && prev.descriptionText && prev.descriptionText.length >= 100 && descText.length < 80);

    // Preserve prior AI-verified eligibility when posting content hasn't changed
    const keepAiVerified =
      Boolean(prev && prev.batchConfidence === 'ai_verified' && (prev.contentHash === newHash || preserveEnrichedJd));

    const postedAt = job.datePosted && !Number.isNaN(Date.parse(job.datePosted))
      ? new Date(job.datePosted)
      : new Date();

    const updateData: Record<string, any> = {
      canonicalUrl: job.canonicalUrl || canonicalizeJobUrl(job.url),
      company: job.company,
      companySlug: job.companySlug,
      ecosystem: job.ecosystem || 'tech',
      title: job.title,
      category: job.category,
      categoryLabel: job.categoryLabel,
      roleType: job.roleType,
      locationsJson: JSON.stringify(job.locations),
      source: job.source,
      provider: job.provider || job.source,
      status: job.status,
      missCount: job.status === 'closed' ? 2 : 0,
      closedAt: job.status === 'closed' ? new Date() : null,
      lastSeenAt: new Date(),
    };

    if (!preserveEnrichedJd && descText) {
      updateData.descriptionText = descText.slice(0, 12000);
      updateData.contentHash = newHash;
      if (job.requirements) updateData.requirementsJson = JSON.stringify(job.requirements);
    }

    if (!keepAiVerified && !preserveEnrichedJd) {
      updateData.eligibleBatchesJson = JSON.stringify(job.eligibleBatches);
      updateData.batchConfidence = job.batchConfidence || 'term_inferred';
      updateData.batchEvidence = job.batchEvidence || null;
      updateData.degreeRequired = job.degreeRequired;
      updateData.durationMonths = job.durationMonths;
      updateData.minYoe = job.minYoe ?? null;
      updateData.maxYoe = job.maxYoe ?? null;
      updateData.stipend = job.stipend;
    }

    try {
      await prisma.harvestedJob.upsert({
        where: { externalKey: extKey },
        update: updateData,
        create: {
          externalKey: extKey,
          canonicalUrl: job.canonicalUrl || canonicalizeJobUrl(job.url),
          company: job.company,
          companySlug: job.companySlug,
          ecosystem: job.ecosystem || 'tech',
          title: job.title,
          category: job.category,
          categoryLabel: job.categoryLabel,
          roleType: job.roleType,
          locationsJson: JSON.stringify(job.locations),
          descriptionText: descText ? descText.slice(0, 12000) : null,
          requirementsJson: job.requirements ? JSON.stringify(job.requirements) : null,
          contentHash: newHash,
          eligibleBatchesJson: JSON.stringify(job.eligibleBatches),
          batchConfidence: job.batchConfidence || 'term_inferred',
          batchEvidence: job.batchEvidence || null,
          degreeRequired: job.degreeRequired,
          durationMonths: job.durationMonths,
          stipend: job.stipend,
          minYoe: job.minYoe ?? null,
          maxYoe: job.maxYoe ?? null,
          source: job.source,
          provider: job.provider || job.source,
          status: job.status,
          missCount: job.status === 'closed' ? 2 : 0,
          closedAt: job.status === 'closed' ? new Date() : null,
          postedAt,
          lastSeenAt: new Date(),
        },
      });
      upserted++;
    } catch (_) {}
  }

  // 2-strike closure cushioning for authoritative direct ATS boards that succeeded in this run
  if (syncedCompanySlugs && syncedCompanySlugs.size > 0) {
    for (const prev of existingAll) {
      if (
        prev.status === 'open' &&
        (prev.source === 'direct_ats' || prev.source === 'workday') &&
        syncedCompanySlugs.has(prev.companySlug) &&
        !seenKeysThisRun.has(prev.externalKey)
      ) {
        const nextMiss = prev.missCount + 1;
        await prisma.harvestedJob
          .update({
            where: { id: prev.id },
            data: {
              missCount: nextMiss,
              ...(nextMiss >= 2 ? { status: 'closed', closedAt: new Date() } : {}),
            },
          })
          .catch(() => {});
      }
    }
  }

  return upserted;
}

export interface HarvestOptions {
  maxWorkdayBoardsPerRun?: number;
  maxStandardBoardsPerRun?: number;
}

/**
 * Self-contained ATS orchestrator:
 * 1. Loads active TrackedBoard rows from PostgreSQL
 * 2. Syncs non-Workday boards in polite paced batches of 4
 * 3. Rotates Workday tenants sequentially (strictly limited per run to avoid Workday 429 WAF limits)
 * 4. Persists & runs selective Gemini JD batch enrichment on newly seen postings
 */
export async function harvestAllAtsJobs(options: HarvestOptions = {}): Promise<HarvestedJob[]> {
  await ensureTrackedBoardsSeeded();

  const maxWorkday = options.maxWorkdayBoardsPerRun ?? 4;
  const maxStandard = options.maxStandardBoardsPerRun ?? 45;

  const boards = await prisma.trackedBoard.findMany({
    where: { isActive: true },
    orderBy: [{ lastSyncedAt: 'asc' }],
  });

  const existingJobs = await prisma.harvestedJob.findMany({
    select: { externalKey: true, descriptionText: true, postedAt: true },
  });
  const existingByKey = new Map(existingJobs.map((j) => [j.externalKey, j]));

  const standardBoards = boards.filter((b) => b.provider !== 'workday').slice(0, maxStandard);
  const workdayBoards = boards.filter((b) => b.provider === 'workday').slice(0, maxWorkday);

  console.log(
    `[Harvester] Syncing ${standardBoards.length} direct JSON/RSS boards + up to ${workdayBoards.length} Workday CXS boards...`
  );

  const collected: HarvestedJob[] = [];
  const syncedCompanySlugs = new Set<string>();

  const toTracked = (b: typeof boards[number]): TrackedCompany => ({
    name: b.company,
    slug: b.slug,
    provider: b.provider as AtsProvider,
    boardToken: b.boardToken,
    workdayHost: b.workdayHost || undefined,
    workdaySite: b.workdaySite || undefined,
    domain: b.domain || undefined,
    ecosystem: (b.ecosystem as CompanyEcosystem) || 'tech',
  });

  // Polite chunks of 4 across standard ATS boards
  for (let i = 0; i < standardBoards.length; i += 4) {
    const chunk = standardBoards.slice(i, i + 4);
    await Promise.allSettled(
      chunk.map(async (b) => {
        const company = toTracked(b);
        const { jobs } = await harvestCompanyJobs(company, existingByKey);
        collected.push(...jobs);
        syncedCompanySlugs.add(company.slug);
        await prisma.trackedBoard
          .update({
            where: { id: b.id },
            data: { lastSyncedAt: new Date(), lastSuccessAt: new Date(), failCount: 0 },
          })
          .catch(() => {});
      })
    );
  }

  // Strictly sequential Workday CXS rotation with automatic 429 cooldown
  for (const b of workdayBoards) {
    if (isWorkdayInCooldown()) break;
    const company = toTracked(b);
    const { jobs, rateLimited } = await harvestCompanyJobs(company, existingByKey);
    await prisma.trackedBoard
      .update({
        where: { id: b.id },
        data: { lastSyncedAt: new Date(), ...(rateLimited ? {} : { lastSuccessAt: new Date() }) },
      })
      .catch(() => {});
    if (rateLimited) break;
    collected.push(...jobs);
    if (jobs.length > 0) {
      syncedCompanySlugs.add(company.slug);
    }
  }

  await persistHarvestedJobs(collected, syncedCompanySlugs);

  // Enrich up to 5 new/ambiguous descriptions with Gemini (cached permanently by contentHash)
  await enrichAmbiguousJobsWithGemini(5).catch(() => 0);

  console.log(`[Harvester] Sync complete: processed ${collected.length} student/fresher direct ATS postings.`);
  return collected;
}
