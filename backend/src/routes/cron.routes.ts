import crypto from 'crypto';
import { Router, Request, Response } from 'express';
import { syncLiveListings } from '../services/liveTracker.js';
import { processAndNotifyListings } from '../services/jobAlertEngine.js';
import { checkAllUsersInboxesForReplies } from '../services/replyDetector.js';

const router = Router();
let cronRunning = false;

function isAuthorizedCron(req: Request): boolean {
  const configuredSecret = process.env.CRON_SECRET?.trim();
  if (!configuredSecret) return false;

  const authHeader = req.headers.authorization;
  const bearerToken =
    authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const headerSecret =
    (typeof req.headers['x-cron-secret'] === 'string' ? req.headers['x-cron-secret'].trim() : '') ||
    bearerToken;

  if (!headerSecret) return false;

  const a = Buffer.from(configuredSecret);
  const b = Buffer.from(headerSecret);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

// POST /api/cron/tick - secure external cron webhook to wake & run full harvest + alerts + reply checks
router.post('/tick', async (req: Request, res: Response) => {
  if (!isAuthorizedCron(req)) {
    return res.status(401).json({ error: 'Unauthorized cron request.' });
  }

  if (cronRunning) {
    return res.json({ success: true, skipped: true, reason: 'Background cycle already in progress.' });
  }

  cronRunning = true;
  const startedAt = new Date().toISOString();

  try {
    const listings = await syncLiveListings(true);
    const alertResult = await processAndNotifyListings(listings);
    const replyResult = await checkAllUsersInboxesForReplies();

    res.json({
      success: true,
      startedAt,
      finishedAt: new Date().toISOString(),
      listingsCount: listings.length,
      alerts: alertResult,
      replies: replyResult,
    });
  } catch (error: any) {
    console.error('[Cron Tick Error]:', error);
    res.status(500).json({ error: error.message || 'Cron execution failed.' });
  } finally {
    cronRunning = false;
  }
});

export default router;
