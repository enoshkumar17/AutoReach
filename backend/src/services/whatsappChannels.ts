import crypto from 'crypto';
import { prisma } from '../prisma.js';
import { analyzeJobEligibility } from '../harvester/batchExtractor.js';
import { categorizeRole } from '../harvester/filter.js';

export interface SeedWhatsAppChannel {
  inviteCode: string;
  channelUrl: string;
  fallbackName: string;
  telegramMirror?: string;
  syncMode: 'mirror_sync' | 'channel_directory';
}

export const SEEDED_WHATSAPP_CHANNELS: SeedWhatsAppChannel[] = [
  {
    inviteCode: '0029VanMb4B4tRrxFifuK51i',
    channelUrl: 'https://whatsapp.com/channel/0029VanMb4B4tRrxFifuK51i',
    fallbackName: 'Apna College',
    syncMode: 'channel_directory',
  },
  {
    inviteCode: '0029Va6I79K60eBfQ92DwH0W',
    channelUrl: 'https://whatsapp.com/channel/0029Va6I79K60eBfQ92DwH0W',
    fallbackName: 'Krishan Kumar - Jobs & Internships Updates',
    telegramMirror: 'jobs_and_internships_updates',
    syncMode: 'mirror_sync',
  },
  {
    inviteCode: '0029Va9sXNw3AzNa6mBs060w',
    channelUrl: 'https://whatsapp.com/channel/0029Va9sXNw3AzNa6mBs060w',
    fallbackName: 'Arsh Goyal',
    telegramMirror: 'goyalarsh',
    syncMode: 'mirror_sync',
  },
  {
    inviteCode: '0029VaHlzBTKgsNobcviOA36',
    channelUrl: 'https://whatsapp.com/channel/0029VaHlzBTKgsNobcviOA36',
    fallbackName: "Vishal's Community",
    syncMode: 'channel_directory',
  },
  {
    inviteCode: '0029VamO3lQKbYMQCXe5Zt14',
    channelUrl: 'https://whatsapp.com/channel/0029VamO3lQKbYMQCXe5Zt14',
    fallbackName: 'Job Opportunities - Internships, Freshers & Experienced',
    syncMode: 'channel_directory',
  },
];

const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

let lastSyncTimestamp = 0;
let activeSyncPromise: Promise<{ channelsCount: number; newlyAdded: number }> | null = null;

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#064;/g, '@')
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      try {
        return String.fromCodePoint(parseInt(hex, 16));
      } catch {
        return _;
      }
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      try {
        return String.fromCodePoint(parseInt(dec, 10));
      } catch {
        return _;
      }
    })
    .trim();
}

export function extractInviteCode(input: string): string | null {
  const cleaned = (input || '').trim();
  const urlMatch = cleaned.match(/whatsapp\.com\/channel\/([A-Za-z0-9_-]{12,40})/i);
  if (urlMatch) return urlMatch[1];
  if (/^[A-Za-z0-9_-]{16,40}$/.test(cleaned)) return cleaned;
  return null;
}

export function cleanTelegramHandle(input?: string | null): string | null {
  if (!input) return null;
  const trimmed = input.trim().replace(/^@/, '');
  const m = trimmed.match(/t\.me\/(?:s\/)?([A-Za-z0-9_]{4,50})/i);
  if (m) return m[1];
  if (/^[A-Za-z0-9_]{4,50}$/.test(trimmed)) return trimmed;
  return null;
}

export async function fetchWhatsAppChannelMeta(channelUrl: string): Promise<{
  name?: string;
  description?: string;
  followerLabel?: string;
  avatarUrl?: string;
  error?: string;
}> {
  try {
    const res = await fetch(channelUrl, {
      headers: {
        'User-Agent': BROWSER_UA,
        Accept: 'text/html,application/xhtml+xml',
        'Accept-Language': 'en-US,en;q=0.9',
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(8500),
    });

    if (!res.ok) {
      return { error: `HTTP ${res.status}` };
    }

    const html = await res.text();
    const ogTitle = html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']*)["']/i)?.[1] || '';
    const ogDesc = html.match(/<meta[^>]+property=["']og:description["'][^>]+content=["']([\s\S]*?)["']\s*\/?>/i)?.[1] || '';
    const ogImg = html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']*)["']/i)?.[1] || '';

    const cleanTitle = decodeHtmlEntities(ogTitle).replace(/\s*-\s*WhatsApp channel$/i, '').trim();
    const cleanDesc = decodeHtmlEntities(ogDesc);
    const cleanImg = decodeHtmlEntities(ogImg);

    const followerMatch = cleanDesc.match(/([\d.,]+[KMB]?\s+followers?)/i);
    const followerLabel = followerMatch ? followerMatch[1] : undefined;

    // Strip leading "Channel • 307K followers • " prefix for clean bio text
    const bio = cleanDesc
      .replace(/^Channel\s*•\s*[\d.,]+[KMB]?\s+followers?\s*•?\s*/i, '')
      .trim();

    return {
      name: cleanTitle || undefined,
      description: bio || cleanDesc || undefined,
      followerLabel,
      avatarUrl: cleanImg && !cleanImg.includes('static.whatsapp.net') ? cleanImg : undefined,
    };
  } catch (err: any) {
    return { error: err?.message || 'Fetch error' };
  }
}

interface ParsedMirrorPost {
  externalPostId: string;
  sourceUrl: string;
  rawMessage: string;
  links: string[];
  postedAt: Date;
}

export async function fetchTelegramMirrorPosts(handle: string): Promise<ParsedMirrorPost[]> {
  const url = `https://t.me/s/${encodeURIComponent(handle)}`;
  const res = await fetch(url, {
    headers: { 'User-Agent': BROWSER_UA },
    signal: AbortSignal.timeout(9500),
  });
  if (!res.ok) {
    throw new Error(`Telegram mirror HTTP ${res.status}`);
  }

  const html = await res.text();
  const chunks = html.split('<div class="tgme_widget_message_wrap');
  const results: ParsedMirrorPost[] = [];

  for (let i = 1; i < chunks.length; i++) {
    const block = chunks[i];
    const dataPostMatch = block.match(/data-post="([^"]+)"/);
    const timeMatch = block.match(/<time[^>]+datetime="([^"]+)"/);
    const textMatch = block.match(/<div class="tgme_widget_message_text[^"]*"[^>]*>([\s\S]*?)<\/div>/);

    if (!dataPostMatch || !textMatch) continue;

    const rawPostSlug = dataPostMatch[1].trim();
    const textHtml = textMatch[1];
    const links = [...textHtml.matchAll(/href="([^"]+)"/g)]
      .map((m) => decodeHtmlEntities(m[1]))
      .filter((href) => /^https?:\/\//i.test(href) && !href.includes(`t.me/${handle}`));

    const plainText = decodeHtmlEntities(
      textHtml
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<\/p>/gi, '\n')
        .replace(/<[^>]+>/g, ' ')
    )
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .replace(/[ \t]{2,}/g, ' ')
      .trim();

    if (plainText.length < 12 || /pinned\s*«/i.test(plainText)) continue;

    const postedAt = timeMatch && !Number.isNaN(Date.parse(timeMatch[1]))
      ? new Date(timeMatch[1])
      : new Date();

    results.push({
      externalPostId: `tg:${rawPostSlug}`,
      sourceUrl: `https://t.me/${rawPostSlug}`,
      rawMessage: plainText,
      links,
      postedAt,
    });
  }

  return results;
}

interface ExtractedUpdateData {
  title: string;
  company: string;
  roleType: string;
  category: string;
  location: string | null;
  eligibleBatches: number[];
  stipend: string | null;
  deadlineLabel: string | null;
  applyUrl: string | null;
  extractedSummary: string;
  isJobDrop: boolean;
}

function pickBestApplyUrl(links: string[], rawText: string): string | null {
  const inlineUrls = [...rawText.matchAll(/https?:\/\/[^\s<>"')]+/gi)].map((m) =>
    m[0].replace(/[.,;!?]+$/, '')
  );
  const all = [...new Set([...links, ...inlineUrls])];
  if (all.length === 0) return null;

  const preferred = all.find(
    (u) =>
      !/t\.me\//i.test(u) &&
      !/whatsapp\.com\/channel/i.test(u) &&
      !/instagram\.com/i.test(u) &&
      !/youtube\.com|youtu\.be/i.test(u)
  );
  if (preferred) return preferred;

  const nonChannel = all.find((u) => !/t\.me\//i.test(u) && !/whatsapp\.com\/channel/i.test(u));
  return nonChannel || all[0] || null;
}

function deterministicExtractWhatsAppPost(
  rawText: string,
  links: string[],
  channelName: string
): ExtractedUpdateData {
  const lines = rawText
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const lower = rawText.toLowerCase();
  const applyUrl = pickBestApplyUrl(links, rawText);

  const isHiringTerm =
    /\b(hiring|intern|internship|opening|openings|fresher|batch|2025|2026|2027|2028|2029|lpa|stipend|apply|challenge|hackathon|fellowship|off[-\s]?campus|apprentice|software|developer|engineer|analyst|sde)\b/i.test(
      rawText
    );
  const isPureSocialChatter =
    /\b(fascinated about future|subscribe to my youtube|watch this video|podcast episode|vlog)\b/i.test(
      lower
    ) && !applyUrl;

  const isJobDrop =
    isHiringTerm &&
    !isPureSocialChatter &&
    (Boolean(applyUrl) ||
      /\b(intern|hiring|fresher|batch|challenge|hackathon|apply|stipend|lpa)\b/i.test(rawText));

  // Extract explicit company or title fields if structured (common in WhatsApp job channels)
  const companyLine = rawText.match(/(?:^|\n)\s*(?:🏢\s*)?(?:Company(?:\s+name)?|Organization|Org)\s*[:\-–]\s*([^\n]+)/i)?.[1]?.trim();
  const roleLine = rawText.match(/(?:^|\n)\s*(?:💼\s*)?(?:Role|Position|Profile|Challenge Name|Job Title)\s*[:\-–]\s*([^\n]+)/i)?.[1]?.trim();
  const locLine = rawText.match(/(?:^|\n)\s*(?:📍\s*)?(?:Location|City|Work Mode)\s*[:\-–]\s*([^\n]+)/i)?.[1]?.trim();
  const batchLine = rawText.match(/(?:^|\n)\s*(?:🎓\s*)?(?:Batch(?:\s+Eligible)?|Batches|Eligible|Eligibility)\s*[:\-–]\s*([^\n]+)/i)?.[1]?.trim();
  const ctcLine = rawText.match(/(?:^|\n)\s*(?:💰\s*)?(?:Stipend|CTC|Salary|Package|Compensation)\s*[:\-–]\s*([^\n]+)/i)?.[1]?.trim();
  const deadlineLine =
    rawText.match(/(?:Last\s+\d+\s+days?\s+left|Only\s+\d+\s+days?\s+left|Deadline\s*[:\-]\s*[^\n]+|Last date\s*[:\-]\s*[^\n]+)/i)?.[0]?.trim() ||
    null;

  // Fallback company detection from "X hiring" / "collab with X" / "at X"
  let company = companyLine || '';
  if (!company) {
    const isHiringMatch = rawText.match(/\b([A-Z][A-Za-z0-9.& ]{1,26}?)\s+is\s+hiring\b/);
    const collabMatch = rawText.match(/(?:collab(?:oration)?\s+with|opportunities\s+at)\s+([A-Z][A-Za-z0-9.& ]{1,26})/i);
    if (isHiringMatch) company = isHiringMatch[1].trim();
    else if (collabMatch) company = collabMatch[1].trim();
  }
  if (!company) {
    const headerCandidate = lines.find(
      (l) =>
        !/^(#reshare|last \d+ day|only \d+ day|apply|eligible|batch|role)/i.test(l) &&
        l.length <= 60
    );
    company = headerCandidate?.split(/[-–|:]/)[0]?.trim().slice(0, 35) || channelName.split('-')[0].trim();
  }

  let title = roleLine || '';
  if (!title) {
    const descriptiveLine = lines.find(
      (l) => l.length > 8 && !/^https?:\/\//i.test(l) && !/^apply\s*link/i.test(l) && !/^#/.test(l)
    );
    title = (descriptiveLine || lines[0] || 'Opportunity Update').slice(0, 110);
  }

  // Role type & category
  let roleType = 'Update';
  if (/hackathon|challenge|contest/i.test(rawText)) roleType = 'Hackathon / Contest';
  else if (/intern/i.test(rawText)) roleType = 'Internship';
  else if (/fresher|new grad|lpa|full[-\s]?time/i.test(rawText)) roleType = 'Full-Time / Fresher';
  else if (isJobDrop) roleType = 'Hiring Alert';

  const cat = /hackathon|challenge|contest/i.test(rawText)
    ? 'hackathon'
    : categorizeRole(title).category;

  const mappedRoleType: 'Summer Intern' | '6-Month Intern' | 'PPO / Full-Time' | 'Internship' =
    /intern/i.test(rawText) ? 'Internship' : /fresher|new grad|full[-\s]?time/i.test(rawText) ? 'PPO / Full-Time' : 'Internship';

  const analysis = analyzeJobEligibility({
    title: `${title} ${batchLine || ''}`,
    descriptionText: rawText,
    roleType: mappedRoleType,
  });

  // Ensure explicit batch numbers from "2025/2026/2027/2028/2029" inside post text are captured
  const yearMatches = [...rawText.matchAll(/\b(202[5-9])\b/g)].map((m) => parseInt(m[1], 10));
  const mergedBatches = Array.from(
    new Set([
      ...analysis.eligibleBatches,
      ...yearMatches.filter((y) => y >= 2025 && y <= 2029),
    ])
  ).sort((a, b) => a - b);

  // Clean readable summary (max 240 chars)
  const summaryLines = lines
    .filter(
      (l) =>
        !/^https?:\/\//i.test(l) &&
        !/^#\w+$/.test(l) &&
        !/^(?:do share with your friends|join for more opportunities)/i.test(l)
    )
    .slice(0, 4)
    .join(' · ');
  const extractedSummary =
    summaryLines.length > 235 ? summaryLines.slice(0, 232) + '...' : summaryLines;

  return {
    title,
    company: company.replace(/[^\w\s.&+-]/g, '').trim() || 'Hiring Alert',
    roleType,
    category: cat,
    location: locLine || null,
    eligibleBatches: mergedBatches.length > 0 ? mergedBatches : [2027, 2028],
    stipend: ctcLine || analysis.stipend || null,
    deadlineLabel: deadlineLine,
    applyUrl,
    extractedSummary,
    isJobDrop,
  };
}

async function refineWithGemini(
  rawText: string,
  fallback: ExtractedUpdateData
): Promise<ExtractedUpdateData> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return fallback;

  const prompt = `Extract structured Indian student tech job/internship/hackathon metadata from this WhatsApp channel post.
Return STRICT JSON ONLY:
{
  "isJobDrop": boolean,
  "company": string,
  "title": string,
  "roleType": "Internship" | "Full-Time / Fresher" | "Hackathon / Contest" | "Resource / News",
  "category": "swe" | "data_ml" | "quant" | "product" | "hackathon" | "general",
  "location": string | null,
  "eligibleBatches": number[],
  "stipend": string | null,
  "deadlineLabel": string | null,
  "summary": string
}

Rules:
- eligibleBatches should contain graduation years from [2025, 2026, 2027, 2028, 2029]. If "all college students", use [2026, 2027, 2028, 2029]. If "freshers / 2026 passouts", use [2026].
- Keep summary concise (1-2 clean sentences, max 190 chars).
- Set isJobDrop=false if it is only a general opinion, podcast, YouTube vlog, or motivational post without a job/internship/hackathon/fellowship.

Post:
${rawText.slice(0, 1400)}`;

  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent?key=${apiKey}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0.1,
        },
      }),
      signal: AbortSignal.timeout(7000),
    });

    if (!res.ok) return fallback;
    const json: any = await res.json();
    const text = json?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) return fallback;

    const parsed = JSON.parse(text);
    const batches = Array.isArray(parsed.eligibleBatches)
      ? parsed.eligibleBatches
          .map((n: any) => Number(n))
          .filter((n: number) => Number.isInteger(n) && n >= 2025 && n <= 2030)
      : fallback.eligibleBatches;

    return {
      title: typeof parsed.title === 'string' && parsed.title.trim() ? parsed.title.trim().slice(0, 120) : fallback.title,
      company: typeof parsed.company === 'string' && parsed.company.trim() ? parsed.company.trim().slice(0, 50) : fallback.company,
      roleType: typeof parsed.roleType === 'string' && parsed.roleType.trim() ? parsed.roleType.trim() : fallback.roleType,
      category: typeof parsed.category === 'string' && parsed.category.trim() ? parsed.category.trim() : fallback.category,
      location: typeof parsed.location === 'string' && parsed.location.trim() ? parsed.location.trim() : fallback.location,
      eligibleBatches: batches.length > 0 ? batches : fallback.eligibleBatches,
      stipend: typeof parsed.stipend === 'string' && parsed.stipend.trim() ? parsed.stipend.trim() : fallback.stipend,
      deadlineLabel: typeof parsed.deadlineLabel === 'string' && parsed.deadlineLabel.trim() ? parsed.deadlineLabel.trim() : fallback.deadlineLabel,
      applyUrl: fallback.applyUrl,
      extractedSummary: typeof parsed.summary === 'string' && parsed.summary.trim() ? parsed.summary.trim().slice(0, 240) : fallback.extractedSummary,
      isJobDrop: typeof parsed.isJobDrop === 'boolean' ? parsed.isJobDrop : fallback.isJobDrop,
    };
  } catch {
    return fallback;
  }
}

export async function ensureSeededWhatsAppChannels(): Promise<void> {
  for (const seed of SEEDED_WHATSAPP_CHANNELS) {
    try {
      const existing = await prisma.whatsAppChannel.findUnique({
        where: { inviteCode: seed.inviteCode },
      });
      if (!existing) {
        await prisma.whatsAppChannel.create({
          data: {
            inviteCode: seed.inviteCode,
            channelUrl: seed.channelUrl,
            name: seed.fallbackName,
            telegramMirror: seed.telegramMirror || null,
            syncMode: seed.syncMode,
            isActive: true,
          },
        });
      }
    } catch (_) {}
  }
}

export async function syncWhatsAppChannels(forceMetaRefresh = false): Promise<{
  channelsCount: number;
  newlyAdded: number;
}> {
  if (activeSyncPromise) return activeSyncPromise;

  activeSyncPromise = (async () => {
    await ensureSeededWhatsAppChannels();

    const channels = await prisma.whatsAppChannel.findMany({
      where: { isActive: true },
      orderBy: { id: 'asc' },
    });

    let newlyAdded = 0;
    let geminiCallsRemaining = 6;
    const metaStaleThreshold = Date.now() - 12 * 60 * 60 * 1000;

    for (const channel of channels) {
      const needsMeta =
        forceMetaRefresh ||
        !channel.lastSyncedAt ||
        !channel.followerLabel ||
        channel.lastSyncedAt.getTime() < metaStaleThreshold;

      if (needsMeta) {
        const meta = await fetchWhatsAppChannelMeta(channel.channelUrl);
        if (!meta.error) {
          await prisma.whatsAppChannel.update({
            where: { id: channel.id },
            data: {
              ...(meta.name ? { name: meta.name } : {}),
              ...(meta.description ? { description: meta.description } : {}),
              ...(meta.followerLabel ? { followerLabel: meta.followerLabel } : {}),
              ...(meta.avatarUrl ? { avatarUrl: meta.avatarUrl } : {}),
              lastSyncedAt: new Date(),
              lastError: null,
            },
          });
        } else {
          await prisma.whatsAppChannel.update({
            where: { id: channel.id },
            data: { lastError: meta.error },
          });
        }
      }

      if (channel.telegramMirror) {
        try {
          const posts = await fetchTelegramMirrorPosts(channel.telegramMirror);
          const candidateIds = posts.map((p) => p.externalPostId);
          const existingRows = await prisma.whatsAppUpdate.findMany({
            where: { externalPostId: { in: candidateIds } },
            select: { externalPostId: true },
          });
          const existingSet = new Set(existingRows.map((r) => r.externalPostId));

          for (const post of posts) {
            if (existingSet.has(post.externalPostId)) continue;

            let extracted = deterministicExtractWhatsAppPost(
              post.rawMessage,
              post.links,
              channel.name
            );
            if (extracted.isJobDrop && geminiCallsRemaining > 0) {
              extracted = await refineWithGemini(post.rawMessage, extracted);
              geminiCallsRemaining--;
            }

            await prisma.whatsAppUpdate.create({
              data: {
                channelId: channel.id,
                externalPostId: post.externalPostId,
                title: extracted.title,
                company: extracted.company,
                roleType: extracted.roleType,
                category: extracted.category,
                location: extracted.location,
                eligibleBatchesJson: JSON.stringify(extracted.eligibleBatches),
                stipend: extracted.stipend,
                deadlineLabel: extracted.deadlineLabel,
                applyUrl: extracted.applyUrl,
                sourceUrl: post.sourceUrl,
                rawMessage: post.rawMessage,
                extractedSummary: extracted.extractedSummary,
                isJobDrop: extracted.isJobDrop,
                ingestedBy: 'auto',
                postedAt: post.postedAt,
              },
            });
            newlyAdded++;
          }

          await prisma.whatsAppChannel.update({
            where: { id: channel.id },
            data: { lastSyncedAt: new Date(), lastError: null },
          });
        } catch (err: any) {
          await prisma.whatsAppChannel.update({
            where: { id: channel.id },
            data: { lastError: err?.message || 'Mirror sync error' },
          });
        }
      }
    }

    lastSyncTimestamp = Date.now();
    console.log(`[WhatsApp] Synced ${channels.length} channels (+${newlyAdded} new updates).`);
    return { channelsCount: channels.length, newlyAdded };
  })().finally(() => {
    activeSyncPromise = null;
  });

  return activeSyncPromise;
}

export async function addCustomWhatsAppChannel(input: {
  channelUrl: string;
  name?: string;
  telegramMirror?: string;
}) {
  const inviteCode = extractInviteCode(input.channelUrl);
  if (!inviteCode) {
    throw new Error('Please paste a valid WhatsApp channel link (https://whatsapp.com/channel/...).');
  }

  const normalizedUrl = `https://whatsapp.com/channel/${inviteCode}`;
  const telegramHandle = cleanTelegramHandle(input.telegramMirror);
  const meta = await fetchWhatsAppChannelMeta(normalizedUrl);

  const channelName = input.name?.trim() || meta.name || `WhatsApp Channel (${inviteCode.slice(0, 8)})`;
  const syncMode = telegramHandle ? 'mirror_sync' : 'channel_directory';

  const existing = await prisma.whatsAppChannel.findUnique({
    where: { inviteCode },
  });

  const saved = existing
    ? await prisma.whatsAppChannel.update({
        where: { id: existing.id },
        data: {
          channelUrl: normalizedUrl,
          name: channelName,
          ...(meta.description ? { description: meta.description } : {}),
          ...(meta.followerLabel ? { followerLabel: meta.followerLabel } : {}),
          ...(meta.avatarUrl ? { avatarUrl: meta.avatarUrl } : {}),
          ...(telegramHandle ? { telegramMirror: telegramHandle } : {}),
          syncMode,
          isActive: true,
          lastSyncedAt: new Date(),
        },
      })
    : await prisma.whatsAppChannel.create({
        data: {
          inviteCode,
          channelUrl: normalizedUrl,
          name: channelName,
          description: meta.description || null,
          followerLabel: meta.followerLabel || null,
          avatarUrl: meta.avatarUrl || null,
          telegramMirror: telegramHandle,
          syncMode,
          isActive: true,
          lastSyncedAt: new Date(),
        },
      });

  if (telegramHandle) {
    await syncWhatsAppChannels(false);
  }

  return saved;
}

export async function ingestPastedWhatsAppText(params: {
  channelId?: number;
  rawText: string;
}) {
  await ensureSeededWhatsAppChannels();

  const text = (params.rawText || '').trim();
  if (text.length < 15) {
    throw new Error('Paste a full WhatsApp update or hiring post to extract.');
  }

  let channel = params.channelId
    ? await prisma.whatsAppChannel.findUnique({ where: { id: params.channelId } })
    : null;
  if (!channel) {
    channel = await prisma.whatsAppChannel.findFirst({ where: { isActive: true }, orderBy: { id: 'asc' } });
  }
  if (!channel) {
    throw new Error('No active WhatsApp channel found.');
  }

  // Allow users to separate multiple forwarded posts with --- lines
  const segments = text
    .split(/\n-{3,}\n/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 15)
    .slice(0, 10);

  const created: any[] = [];

  for (const segment of segments) {
    const hash = crypto.createHash('sha256').update(segment).digest('hex').slice(0, 24);
    const externalPostId = `pasted:${channel.inviteCode}:${hash}`;

    const exists = await prisma.whatsAppUpdate.findUnique({
      where: { externalPostId },
    });
    if (exists) {
      created.push(exists);
      continue;
    }

    let extracted = deterministicExtractWhatsAppPost(segment, [], channel.name);
    extracted = await refineWithGemini(segment, extracted);
    // If user explicitly pasted an update, treat it as an actionable card
    extracted.isJobDrop = true;

    const saved = await prisma.whatsAppUpdate.create({
      data: {
        channelId: channel.id,
        externalPostId,
        title: extracted.title,
        company: extracted.company,
        roleType: extracted.roleType,
        category: extracted.category,
        location: extracted.location,
        eligibleBatchesJson: JSON.stringify(extracted.eligibleBatches),
        stipend: extracted.stipend,
        deadlineLabel: extracted.deadlineLabel,
        applyUrl: extracted.applyUrl,
        sourceUrl: channel.channelUrl,
        rawMessage: segment,
        extractedSummary: extracted.extractedSummary,
        isJobDrop: true,
        ingestedBy: 'pasted',
        postedAt: new Date(),
      },
      include: { channel: true },
    });
    created.push(saved);
  }

  return created;
}

export async function getWhatsAppFeedResponse() {
  await ensureSeededWhatsAppChannels();

  const existingUpdatesCount = await prisma.whatsAppUpdate.count();
  if (existingUpdatesCount === 0 || Date.now() - lastSyncTimestamp > 20 * 60 * 1000) {
    await syncWhatsAppChannels(existingUpdatesCount === 0);
  }

  const channels = await prisma.whatsAppChannel.findMany({
    where: { isActive: true },
    orderBy: { id: 'asc' },
    include: {
      _count: {
        select: { updates: true },
      },
    },
  });

  const updates = await prisma.whatsAppUpdate.findMany({
    orderBy: { postedAt: 'desc' },
    take: 120,
    include: {
      channel: {
        select: {
          id: true,
          name: true,
          inviteCode: true,
          channelUrl: true,
          followerLabel: true,
          avatarUrl: true,
          syncMode: true,
        },
      },
    },
  });

  const formattedUpdates = updates.map((u) => {
    let eligibleBatches: number[] = [];
    try {
      const parsed = JSON.parse(u.eligibleBatchesJson);
      if (Array.isArray(parsed)) eligibleBatches = parsed;
    } catch {}

    return {
      id: u.id,
      channelId: u.channelId,
      channelName: u.channel.name,
      channelUrl: u.channel.channelUrl,
      channelFollowerLabel: u.channel.followerLabel,
      title: u.title,
      company: u.company,
      roleType: u.roleType,
      category: u.category,
      location: u.location,
      eligibleBatches,
      stipend: u.stipend,
      deadlineLabel: u.deadlineLabel,
      applyUrl: u.applyUrl,
      sourceUrl: u.sourceUrl,
      rawMessage: u.rawMessage,
      extractedSummary: u.extractedSummary,
      isJobDrop: u.isJobDrop,
      ingestedBy: u.ingestedBy,
      postedAt: u.postedAt.toISOString(),
    };
  });

  const formattedChannels = channels.map((c) => ({
    id: c.id,
    inviteCode: c.inviteCode,
    channelUrl: c.channelUrl,
    name: c.name,
    description: c.description,
    followerLabel: c.followerLabel,
    avatarUrl: c.avatarUrl,
    telegramMirror: c.telegramMirror,
    syncMode: c.syncMode,
    updatesCount: c._count.updates,
    lastSyncedAt: c.lastSyncedAt ? c.lastSyncedAt.toISOString() : null,
    lastError: c.lastError,
  }));

  return {
    channels: formattedChannels,
    updates: formattedUpdates,
    lastSyncedAt: lastSyncTimestamp ? new Date(lastSyncTimestamp).toISOString() : null,
    stats: {
      channelsCount: formattedChannels.length,
      autoSyncedChannels: formattedChannels.filter((c) => c.syncMode === 'mirror_sync').length,
      jobDropsCount: formattedUpdates.filter((u) => u.isJobDrop).length,
      totalUpdates: formattedUpdates.length,
    },
  };
}
