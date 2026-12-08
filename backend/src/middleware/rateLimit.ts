import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import type { Request } from 'express';

function userOrIpKey(req: Request): string {
  return req.userId ? `user:${req.userId}` : ipKeyGenerator(req.ip || '127.0.0.1');
}

export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 25,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts. Please wait 15 minutes and try again.' },
});

export const aiExtractLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  keyGenerator: userOrIpKey,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'AI extraction rate limit reached. Please wait a few minutes before generating more pitches.' },
});

export const listingsRefreshLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 6,
  keyGenerator: userOrIpKey,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Live ATS sync rate limit reached. Listings refresh automatically every 15 minutes.' },
});

export const verifyLinkLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 40,
  keyGenerator: userOrIpKey,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many link verification requests. Please wait a few minutes.' },
});

export const apiGlobalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many API requests. Please slow down briefly.' },
});
