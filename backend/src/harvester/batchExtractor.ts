import type { HarvestedJob } from './types.js';
import { prisma } from '../prisma.js';
import { stripHtmlToText } from './utils.js';

export interface AnalyzedJobMetadata {
  eligibleBatches: number[];
  eligibleBatchesLabel: string;
  batchConfidence: 'jd_explicit' | 'term_inferred' | 'role_standard' | 'ai_verified';
  batchEvidence: string;
  degreeRequired: string;
  durationMonths: number | null;
  stipend: string;
  minYoe: number | null;
  maxYoe: number | null;
  requirements: string[];
  descriptionSummary: string;
}

const VALID_BATCH_YEARS = new Set([2025, 2026, 2027, 2028, 2029]);

/**
 * Extracts explicit graduation batch years (2025..2029) from academic / graduation context in title & JD,
 * cleanly distinguishing graduation year from internship start term (e.g., "Summer 2027 Intern" -> Class of 2028).
 */
export function analyzeJobEligibility(input: {
  title: string;
  descriptionText?: string;
  roleType: HarvestedJob['roleType'];
  structuredCompensation?: string | null;
  explicitBatches?: number[] | null;
  explicitDegree?: string | null;
  explicitDurationMonths?: number | null;
}): AnalyzedJobMetadata {
  const title = input.title || '';
  const body = stripHtmlToText(input.descriptionText || '');
  const combined = `${title}\n${body}`;
  const lower = combined.toLowerCase();

  // 1. Explicit graduation year phrases (supports "2026 and 2027", "2027/2028", "Class of 2027 or 2028", etc.)
  const explicitGradYears = new Set<number>();
  const yearList = '202[5-9](?:\\s*(?:[/,&-]|\\bor\\b|\\band\\b|\\bto\\b)\\s*202[5-9]){0,3}';
  const gradPatterns: RegExp[] = [
    new RegExp(`(?:class|batch(?:es)?|cohort)\\s*(?:of\\s*)?(${yearList})`, 'gi'),
    new RegExp(`(?:graduat(?:e|ing|ion)|pass\\s*out|passout|completing)[^.\\n]{0,55}?(${yearList})`, 'gi'),
    new RegExp(`(${yearList})\\s*(?:batch|pass\\s*out|passout|graduates?|graduating|cohort)`, 'gi'),
    new RegExp(`expected\\s+(?:completion|degree|graduation)[^.\\n]{0,55}?(${yearList})`, 'gi'),
  ];

  for (const rx of gradPatterns) {
    for (const match of combined.matchAll(rx)) {
      const years = match[0].match(/202[5-9]/g) || [];
      for (const y of years) {
        const yr = parseInt(y, 10);
        if (VALID_BATCH_YEARS.has(yr)) explicitGradYears.add(yr);
      }
    }
  }

  // Fallback to explicit upstream metadata only when JD/title lacked explicit graduation years
  if (explicitGradYears.size === 0 && Array.isArray(input.explicitBatches) && input.explicitBatches.length > 0) {
    for (const yr of input.explicitBatches) {
      if (VALID_BATCH_YEARS.has(yr)) explicitGradYears.add(yr);
    }
  }

  let eligibleBatches: number[] = [];
  let batchConfidence: AnalyzedJobMetadata['batchConfidence'] = 'role_standard';
  let batchEvidence = '';

  if (explicitGradYears.size > 0) {
    eligibleBatches = Array.from(explicitGradYears).sort((a, b) => a - b);
    batchConfidence = 'jd_explicit';
    batchEvidence = `Mentioned in posting: ${eligibleBatches.join(', ')} batch`;
  } else {
    // 2. Academic cohort & work-term rules calibrated for December 2026
    const inferred = new Set<number>();
    const reasons: string[] = [];

    const hasPreFinal = /\b(pre-final|prefinal|penultimate|3rd\s*year|third\s*year|rising\s*senior|junior\s+standing)\b/i.test(lower);
    const hasFinalYear = /\b(final\s*year|4th\s*year|fourth\s*year|graduating\s+senior)\b/i.test(lower);
    const hasSecondYear = /\b(2nd\s*year|second\s*year|sophomore|1st\s*(?:&|and|or)\s*2nd\s*year)\b/i.test(lower);

    if (hasPreFinal) {
      inferred.add(2028);
      reasons.push('Pre-final / penultimate year -> 2028 batch');
    }
    if (hasFinalYear) {
      inferred.add(2027);
      reasons.push('Final year -> 2027 batch');
    }
    if (hasSecondYear) {
      inferred.add(2029);
      inferred.add(2028);
      reasons.push('2nd year / Sophomore -> 2028–2029');
    }

    const hasExplicitSeason2027 = /\b(summer\s*2027|2027\s*summer|spring\s*2027|winter\s*2027|jan(?:uary)?\s*[-–to]+\s*jun(?:e)?\s*2027|jan\s*2027)\b/i.test(lower);

    // Check explicit internship term years cleanly without conflicting fallback
    if (/\b(summer\s*2027|2027\s*summer)\b/i.test(lower)) {
      inferred.add(2028);
      if (/\b(masters|ms|m\.tech|phd)\b/i.test(lower)) inferred.add(2027);
      reasons.push('Summer 2027 term -> 2028 batch');
    }
    if (/\b(summer\s*2028|2028\s*summer)\b/i.test(lower)) {
      inferred.add(2029);
      reasons.push('Summer 2028 term -> 2029 batch');
    }
    if (/\b(jan(?:uary)?\s*[-–to]+\s*jun(?:e)?\s*2027|spring\s*2027|winter\s*2027|jan\s*2027)\b/i.test(lower)) {
      inferred.add(2027);
      reasons.push('Jan–Jun / Spring / Winter 2027 -> 2027 batch');
    }
    if (!hasExplicitSeason2027 && /\b2027\s+intern\b/i.test(title.toLowerCase())) {
      inferred.add(2027);
      inferred.add(2028);
      reasons.push('2027 Internship -> 2027 & 2028 batches');
    }
    if (/\b2028\s+intern\b/i.test(title.toLowerCase())) {
      inferred.add(2028);
      reasons.push('2028 title marker -> 2028 batch');
    }

    if (inferred.size > 0) {
      eligibleBatches = Array.from(inferred).sort((a, b) => a - b);
      batchConfidence = 'term_inferred';
      batchEvidence = reasons.slice(0, 2).join(' · ');
    } else if (input.roleType === 'PPO / Full-Time') {
      eligibleBatches = [2026, 2027];
      batchConfidence = 'role_standard';
      batchEvidence = 'Entry-level / New Grad FTE (2026 freshers & 2027 grads)';
    } else if (input.roleType === '6-Month Intern') {
      eligibleBatches = [2027, 2028];
      batchConfidence = 'role_standard';
      batchEvidence = '6-month / rolling intern cohort (2027–2028 batches)';
    } else if (input.roleType === 'Summer Intern') {
      eligibleBatches = [2028];
      batchConfidence = 'term_inferred';
      batchEvidence = 'Upcoming Summer internship -> 2028 batch';
    } else {
      eligibleBatches = [2027, 2028];
      batchConfidence = 'role_standard';
      batchEvidence = 'Active student internship (2027–2028 cohorts)';
    }
  }

  const eligibleBatchesLabel = eligibleBatches.map((b) => `Batch ${b}`).join(', ');

  // 3. Duration extraction from JD
  let durationMonths = input.explicitDurationMonths ?? null;
  if (durationMonths === null) {
    const durMatch = lower.match(/(\d{1,2})\s*[-–]?\s*(?:to\s*\d{1,2}\s*)?(months?|weeks?)/i);
    if (durMatch) {
      const n = parseInt(durMatch[1], 10);
      if (durMatch[2].startsWith('month') && n >= 1 && n <= 12) {
        durationMonths = n;
      } else if (durMatch[2].startsWith('week') && n >= 4 && n <= 52) {
        durationMonths = Math.max(1, Math.round(n / 4));
      }
    } else if (input.roleType === '6-Month Intern') {
      durationMonths = 6;
    } else if (input.roleType === 'Summer Intern') {
      durationMonths = 3;
    }
  }

  // 4. Degree requirement extraction from JD
  let degreeRequired = input.explicitDegree || '';
  if (!degreeRequired) {
    const degreeHits: string[] = [];
    if (/\b(b\.?tech|b\.?e\.?|bachelor'?s|bs\b|b\.sc)\b/i.test(lower)) degreeHits.push('B.Tech / B.E. / BS');
    if (/\b(m\.?tech|m\.?s\.?|master'?s|mca)\b/i.test(lower)) degreeHits.push('M.Tech / MS / MCA');
    if (/\bph\.?d\b/i.test(lower)) degreeHits.push('PhD');
    degreeRequired = degreeHits.length > 0 ? degreeHits.join(' / ') : "Pursuing Bachelor's / Master's in CS or related field";
  }

  // 5. Real stipend / salary extraction (prefers structured ATS compensation -> regex -> honest Not disclosed)
  let stipend = (input.structuredCompensation || '').trim();
  if (!stipend || stipend === 'null') {
    const inrMatch = combined.match(/(?:₹|INR|Rs\.?)\s*[\d,.]+\s*(?:k|K|LPA|lpa|lakhs?|\/\s*(?:month|mo|yr|year|annum))?(?:\s*[-–to]+\s*(?:₹|INR|Rs\.?)?\s*[\d,.]+\s*(?:k|K|LPA|lpa|lakhs?|\/\s*(?:month|mo|yr|year|annum))?)?/);
    const usdMatch = combined.match(/\$\s*\d{2,3}(?:,\d{3})*(?:k|K)?(?:\s*[-–to]+\s*\$?\s*\d{2,3}(?:,\d{3})*(?:k|K)?)?\s*(?:\/\s*(?:hr|hour|mo|month|yr|year)|per\s*(?:hour|month|year)|USD)?/);
    if (inrMatch && inrMatch[0].length <= 35) {
      stipend = inrMatch[0].trim();
    } else if (usdMatch && (usdMatch[0].includes('k') || usdMatch[0].includes('hr') || usdMatch[0].includes('hour') || usdMatch[0].includes('month') || usdMatch[0].includes('USD'))) {
      stipend = usdMatch[0].trim();
    } else {
      stipend = 'Not disclosed in JD';
    }
  }

  // 6. YOE extraction
  let minYoe: number | null = null;
  let maxYoe: number | null = null;
  const yoeRange = lower.match(/\b(\d)\s*[-–to]+\s*(\d)\s*years?\s+(?:of\s+)?experience\b/i);
  if (yoeRange) {
    minYoe = parseInt(yoeRange[1], 10);
    maxYoe = parseInt(yoeRange[2], 10);
  } else if (input.roleType !== 'PPO / Full-Time') {
    minYoe = 0;
    maxYoe = 0;
  }

  // 7. Extract concise real summary + requirements bullets directly from descriptionText
  const lines = body
    .split('\n')
    .map((l) => l.replace(/^[•\-*\s]+/, '').trim())
    .filter((l) => l.length >= 25 && l.length <= 280);

  const reqBullets = lines
    .filter((l) =>
      /\b(pursuing|graduat|b\.?tech|bachelor|degree|python|java|c\+\+|typescript|javascript|react|go|rust|sql|algorithm|data structure|experience|currently enrolled|batch|202[6-9])\b/i.test(
        l
      )
    )
    .slice(0, 3);

  const summaryLines = lines
    .filter((l) => !reqBullets.includes(l) && !/equal opportunity|e-verify|accommodation|benefits|401k/i.test(l))
    .slice(0, 2);

  const descriptionSummary =
    summaryLines.length > 0
      ? summaryLines.join(' ').slice(0, 360)
      : body.slice(0, 280).trim() || '';

  return {
    eligibleBatches,
    eligibleBatchesLabel,
    batchConfidence,
    batchEvidence,
    degreeRequired,
    durationMonths,
    stipend,
    minYoe,
    maxYoe,
    requirements: reqBullets,
    descriptionSummary,
  };
}

/**
 * Selective Gemini verification pass ONLY for newly discovered jobs that lacked explicit graduation years in Stage 1.
 * Caches results directly into HarvestedJob in Neon PostgreSQL so each job is parsed at most once.
 */
export async function enrichAmbiguousJobsWithGemini(limitPerRun = 10): Promise<number> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return 0;

  const candidates = await prisma.harvestedJob.findMany({
    where: {
      status: 'open',
      batchConfidence: { not: 'ai_verified' },
      descriptionText: { not: null },
    },
    orderBy: { firstSeenAt: 'desc' },
    take: limitPerRun,
  });

  const valid = candidates.filter((c) => stripHtmlToText(c.descriptionText).length >= 120);
  if (valid.length === 0) return 0;

  let updatedCount = 0;

  for (const job of valid) {
    const cleanJd = stripHtmlToText(job.descriptionText || '');
    const prompt = `You are verifying an official tech job/internship posting for Indian students.
Current date: December 2026.
Graduation batch definitions in India:
- Batch 2026: Already graduated in 2026 (New Grad / 0-1 yr freshers)
- Batch 2027: Currently 4th / final year B.Tech/BE/M.Tech (graduating May/June 2027; eligible for Jan–Jun 2027 6-month internships & 2027 New Grad FTE)
- Batch 2028: Currently 3rd / pre-final year (graduating May/June 2028; eligible for Summer 2027 internships & off-cycle internships explicitly accepting 2028)
- Batch 2029: Currently 2nd year (graduating 2029; sophomore/2nd-year fellowships)

IMPORTANT STRICTNESS RULES:
1. Do NOT invent 2028 if the JD explicitly says "Final year", "2027 graduates", "Jan–Jun 2027", "Class of 2027", or "FTE starting 2027".
2. Do NOT omit 2026 if the JD says "2026 and 2027 graduates".
3. Do NOT omit 2028 if the JD says "Summer 2027 intern", "Pre-final year", "penultimate year", or "graduating in 2028".
4. Set "isActuallySenior": true if the role requires >= 2 years of full-time post-graduation industry experience OR is a non-tech HR/sales/retail/real-estate role.

Company: ${job.company}
Title: ${job.title}
Locations: ${job.locationsJson}
Job Description:
${cleanJd.slice(0, 3200)}

Return ONLY valid JSON:
{
  "eligibleBatches": [2027],
  "evidence": "exact short basis from JD (e.g. 'Requires graduating in 2027 / Final year B.Tech')",
  "degreeRequired": "concise degree string",
  "durationMonths": 3 or 6 or null,
  "stipend": "exact compensation from JD or null",
  "requirements": ["req 1", "req 2", "req 3"],
  "maxYoe": 0 or 1 or 2,
  "isActuallySenior": false
}`;

    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent?key=${apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: 'application/json', temperature: 0.1 },
          }),
          signal: AbortSignal.timeout(9000),
        }
      );

      if (!res.ok) continue;
      const json: any = await res.json();
      const rawText = json?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!rawText) continue;

      const parsed = JSON.parse(rawText);
      if (
        parsed.isActuallySenior === true ||
        (typeof parsed.maxYoe === 'number' && parsed.maxYoe >= 2 && !/\bintern\b/i.test(job.title))
      ) {
        await prisma.harvestedJob.update({
          where: { id: job.id },
          data: {
            status: 'closed',
            closedAt: new Date(),
            batchConfidence: 'ai_verified',
            batchEvidence: 'Filtered: requires experienced hire or non-tech profile',
          },
        });
        updatedCount++;
        continue;
      }

      const batches = Array.isArray(parsed.eligibleBatches)
        ? parsed.eligibleBatches.map(Number).filter((y: number) => VALID_BATCH_YEARS.has(y))
        : [];

      if (batches.length > 0) {
        const cleanReqs = Array.isArray(parsed.requirements)
          ? parsed.requirements
              .filter((r: any) => typeof r === 'string' && r.trim().length > 8)
              .map((r: string) => stripHtmlToText(r).slice(0, 180))
              .slice(0, 3)
          : [];

        await prisma.harvestedJob.update({
          where: { id: job.id },
          data: {
            descriptionText: cleanJd.slice(0, 12000),
            eligibleBatchesJson: JSON.stringify(Array.from(new Set(batches)).sort((a: any, b: any) => a - b)),
            batchConfidence: 'ai_verified',
            batchEvidence:
              typeof parsed.evidence === 'string' && parsed.evidence.trim()
                ? parsed.evidence.trim().slice(0, 150)
                : 'Verified from full job description',
            ...(cleanReqs.length > 0 ? { requirementsJson: JSON.stringify(cleanReqs) } : {}),
            ...(typeof parsed.degreeRequired === 'string' && parsed.degreeRequired
              ? { degreeRequired: parsed.degreeRequired.slice(0, 120) }
              : {}),
            ...(typeof parsed.stipend === 'string' && parsed.stipend.trim() && parsed.stipend !== 'null'
              ? { stipend: parsed.stipend.trim().slice(0, 80) }
              : {}),
            ...(typeof parsed.durationMonths === 'number' ? { durationMonths: parsed.durationMonths } : {}),
            ...(typeof parsed.maxYoe === 'number' ? { maxYoe: parsed.maxYoe } : {}),
          },
        });
        updatedCount++;
      }
    } catch (_) {
      // Never block harvester on individual Gemini rate/parse errors
    }
  }

  return updatedCount;
}
