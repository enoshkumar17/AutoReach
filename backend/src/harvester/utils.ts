import crypto from 'crypto';
import type { TrackedCompany } from './types.js';

const lastHostRequestAt = new Map<string, number>();

export const BOT_USER_AGENT = 'AutoReachBot/2.0 (+https://autoreach-crgv.onrender.com)';

/**
 * Enforces polite sequential pacing per host/cluster so external ATS APIs are never overloaded.
 */
export async function paceHost(hostKey: string, minIntervalMs: number): Promise<void> {
  const now = Date.now();
  const prev = lastHostRequestAt.get(hostKey) || 0;
  const waitMs = prev + minIntervalMs - now;
  if (waitMs > 0) {
    await new Promise((resolve) => setTimeout(resolve, waitMs));
  }
  lastHostRequestAt.set(hostKey, Date.now());
}

/**
 * Converts HTML job descriptions into clean, readable plain text with preserved line breaks.
 */
export function stripHtmlToText(input?: string | null): string {
  if (!input) return '';
  // Decode HTML entities FIRST because feeds like Greenhouse double-encode tags (&lt;div&gt;)
  let text = input
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&ndash;|&mdash;/gi, '–')
    .replace(/&#(\d+);/g, (_m, dec) => String.fromCharCode(Number(dec) || 32))
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => String.fromCharCode(parseInt(hex, 16) || 32));

  text = text
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<\s*br\s*\/?>/gi, '\n')
    .replace(/<\s*\/(p|div|h[1-6]|tr)\s*>/gi, '\n')
    .replace(/<\s*li[^>]*>/gi, '\n• ')
    .replace(/<\s*\/li\s*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ');

  return text
    .replace(/[ \t\r]+/g, ' ')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function canonicalizeJobUrl(rawUrl: string): string {
  try {
    const u = new URL(rawUrl.trim());
    const removeParams = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'gh_src', 'lever-source', 'ref', 'source'];
    for (const p of removeParams) {
      u.searchParams.delete(p);
    }
    u.hash = '';
    return u.toString().replace(/\/+$/, '');
  } catch {
    return rawUrl.trim();
  }
}

export function computeContentHash(title: string, locations: string[], descriptionText: string): string {
  const payload = `${title.trim().toLowerCase()}|${locations.join(',').toLowerCase()}|${descriptionText.slice(0, 6000)}`;
  return crypto.createHash('sha256').update(payload).digest('hex');
}

export function normalizeSlug(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Extracts a direct ATS board config from any job application URL (Greenhouse, Ashby, Lever,
 * Workable, Recruitee, Pinpoint, Gem, Rippling, Workday) for automatic self-discovery.
 */
export function extractBoardFromUrl(rawUrl: string, companyName?: string): TrackedCompany | null {
  try {
    const u = new URL(rawUrl);
    const host = u.hostname.toLowerCase();
    const segments = u.pathname.split('/').filter(Boolean);
    const cleanCompany = (companyName || '').trim();

    if ((host === 'boards.greenhouse.io' || host === 'job-boards.greenhouse.io') && segments[0]) {
      const slug = segments[0].toLowerCase();
      return {
        name: cleanCompany || slug,
        slug,
        provider: 'greenhouse',
        boardToken: segments[0],
        ecosystem: 'startup',
      };
    }

    if (host === 'jobs.ashbyhq.com' && segments[0]) {
      const slug = segments[0].toLowerCase();
      return {
        name: cleanCompany || slug,
        slug,
        provider: 'ashby',
        boardToken: segments[0],
        ecosystem: 'startup',
      };
    }

    if ((host === 'jobs.lever.co' || host === 'jobs.eu.lever.co') && segments[0]) {
      const slug = segments[0].toLowerCase();
      return {
        name: cleanCompany || slug,
        slug,
        provider: 'lever',
        boardToken: segments[0],
        ecosystem: 'startup',
      };
    }

    if (host === 'apply.workable.com' && segments[0] && segments[0] !== 'j') {
      const slug = segments[0].toLowerCase();
      return {
        name: cleanCompany || slug,
        slug,
        provider: 'workable',
        boardToken: segments[0],
        ecosystem: 'startup',
      };
    }

    if (host.endsWith('.recruitee.com')) {
      const sub = host.replace(/\.recruitee\.com$/, '');
      if (sub && sub !== 'www') {
        return {
          name: cleanCompany || sub,
          slug: sub,
          provider: 'recruitee',
          boardToken: sub,
          ecosystem: 'startup',
        };
      }
    }

    if (host.endsWith('.pinpointhq.com')) {
      const sub = host.replace(/\.pinpointhq\.com$/, '');
      if (sub && sub !== 'www') {
        return {
          name: cleanCompany || sub,
          slug: sub,
          provider: 'pinpoint',
          boardToken: sub,
          ecosystem: 'startup',
        };
      }
    }

    if (host === 'jobs.gem.com' && segments[0]) {
      const slug = segments[0].toLowerCase();
      return {
        name: cleanCompany || slug,
        slug,
        provider: 'gem',
        boardToken: segments[0],
        ecosystem: 'startup',
      };
    }

    if (host === 'ats.rippling.com' && segments[0]) {
      const token = segments[0] === 'en-GB' || segments[0] === 'en-US' ? segments[1] : segments[0];
      if (token) {
        return {
          name: cleanCompany || token,
          slug: token.toLowerCase(),
          provider: 'rippling',
          boardToken: token,
          ecosystem: 'startup',
        };
      }
    }

    const wdMatch = host.match(/^([a-z0-9-]+)\.wd(\d+)\.myworkdayjobs\.com$/);
    if (wdMatch && segments[0]) {
      const tenant = wdMatch[1];
      // Support optional locale prefix like /en-US/Site/job/...
      const site = /^[a-z]{2}(-[A-Z]{2})?$/i.test(segments[0]) && segments[1] ? segments[1] : segments[0];
      if (site && site !== 'job') {
        return {
          name: cleanCompany || tenant.toUpperCase(),
          slug: `${tenant}-${site.toLowerCase()}`,
          provider: 'workday',
          boardToken: `${tenant}:${site}`,
          workdayHost: host,
          workdaySite: site,
          ecosystem: 'mnc',
        };
      }
    }

    return null;
  } catch {
    return null;
  }
}
