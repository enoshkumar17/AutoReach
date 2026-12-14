import { Router, Request, Response } from 'express';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { prisma } from '../prisma.js';
import { authMiddleware, JWT_SECRET, TokenPayload } from '../middleware/auth.js';

const router = Router();

function normalizeCompanyKey(company?: string | null): string {
  return (company || '')
    .toLowerCase()
    .replace(/\b(india|inc|llc|ltd|pvt|private|limited|technologies|tech)\b/gi, '')
    .replace(/[^a-z0-9]/g, '')
    .trim();
}

function getOptionalUserId(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  try {
    const decoded = jwt.verify(authHeader.split(' ')[1], JWT_SECRET) as TokenPayload;
    return decoded.userId || null;
  } catch {
    return null;
  }
}

async function getReviewsPayload(viewerUserId: string | null) {
  const reviews = await prisma.review.findMany({
    orderBy: { createdAt: 'desc' },
    take: 100,
  });

  const totalReviews = reviews.length;
  const averageRating =
    totalReviews > 0
      ? Number((reviews.reduce((sum, r) => sum + r.rating, 0) / totalReviews).toFixed(1))
      : 0;

  const breakdown: Record<number, number> = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  for (const r of reviews) {
    if (breakdown[r.rating] !== undefined) breakdown[r.rating]++;
  }

  return {
    totalReviews,
    averageRating,
    breakdown,
    reviews: reviews.map((r) => ({
      id: r.id,
      authorName: r.authorName,
      authorBatch: r.authorBatch,
      rating: r.rating,
      title: r.title,
      comment: r.comment,
      createdAt: r.createdAt.toISOString(),
      isOwner: Boolean(viewerUserId && r.userId === viewerUserId),
    })),
  };
}

// GET /api/community/metrics - live platform impact & usage counters persisted in PostgreSQL
router.get('/metrics', async (_req: Request, res: Response) => {
  try {
    const [uniqueUsers, applyMetric, markedAppliedCount, recruiterEmailsSent, reviewAgg] =
      await Promise.all([
        prisma.user.count(),
        prisma.siteMetric.findUnique({ where: { key: 'apply_clicks' } }),
        prisma.userItemState.count({ where: { category: 'opening_applied' } }),
        prisma.application.count({
          where: {
            sourceType: { not: 'PORTAL' },
            status: { notIn: ['DRAFT', 'FAILED'] },
          },
        }),
        prisma.review.aggregate({
          _count: { id: true },
          _avg: { rating: true },
        }),
      ]);

    res.json({
      uniqueUsers,
      applyClicks: applyMetric?.count || 0,
      markedAppliedCount,
      recruiterEmailsSent,
      totalReviews: reviewAgg._count.id || 0,
      averageRating: reviewAgg._avg.rating ? Number(reviewAgg._avg.rating.toFixed(1)) : 0,
    });
  } catch (err: any) {
    console.error('[CommunityMetrics] Error:', err);
    res.status(500).json({ error: 'Failed to load community metrics.' });
  }
});

// POST /api/community/track-apply - increments Apply link click counter at most once per user per company, skipping already-applied companies
router.post('/track-apply', async (req: Request, res: Response) => {
  try {
    const { company, listingId } = req.body || {};
    const companyKey = normalizeCompanyKey(typeof company === 'string' ? company : '');
    const listingKey = typeof listingId === 'string' ? listingId.trim() : undefined;

    const currentMetric = await prisma.siteMetric.findUnique({ where: { key: 'apply_clicks' } });
    const currentCount = currentMetric?.count || 0;

    if (!companyKey) {
      return res.json({ incremented: false, reason: 'missing_company', applyClicks: currentCount });
    }

    const viewerUserId = getOptionalUserId(req);
    const visitorKey = viewerUserId
      ? `user:${viewerUserId}`
      : `ip:${crypto.createHash('sha256').update(String(req.ip || 'anon')).digest('hex').slice(0, 20)}`;

    // 1. If authenticated user already marked this listing OR this company as Applied, do NOT increment apply clicks
    if (viewerUserId) {
      const appliedRows = await prisma.userItemState.findMany({
        where: { userId: viewerUserId, category: 'opening_applied' },
        select: { itemKey: true, metadata: true },
      });

      const isAlreadyApplied = appliedRows.some((row) => {
        if (listingKey && row.itemKey === listingKey) return true;
        if (row.metadata) {
          try {
            const meta = JSON.parse(row.metadata);
            if (normalizeCompanyKey(meta?.company) === companyKey) return true;
          } catch {}
        }
        return false;
      });

      if (isAlreadyApplied) {
        return res.json({
          incremented: false,
          reason: 'already_applied',
          applyClicks: currentCount,
        });
      }
    }

    // 2. Deduplicate per (user/visitor, company) cleanly
    const existingClick = await prisma.applyClick.findUnique({
      where: { visitorKey_companyKey: { visitorKey, companyKey } },
    });

    if (existingClick) {
      return res.json({
        incremented: false,
        reason: 'already_clicked_company',
        applyClicks: currentCount,
      });
    }

    await prisma.applyClick.create({
      data: {
        visitorKey,
        companyKey,
        listingKey: listingKey || null,
      },
    });

    const updated = await prisma.siteMetric.upsert({
      where: { key: 'apply_clicks' },
      update: { count: { increment: 1 } },
      create: { key: 'apply_clicks', count: 1 },
    });

    return res.json({ incremented: true, applyClicks: updated.count });
  } catch (err: any) {
    // Handle concurrent unique constraint cleanly without double counting
    if (err?.code === 'P2002') {
      const currentMetric = await prisma.siteMetric.findUnique({ where: { key: 'apply_clicks' } });
      return res.json({
        incremented: false,
        reason: 'already_clicked_company',
        applyClicks: currentMetric?.count || 0,
      });
    }
    res.status(500).json({ error: 'Failed to record apply click.' });
  }
});

// GET /api/community/reviews - list student reviews & ratings
router.get('/reviews', async (req: Request, res: Response) => {
  try {
    const viewerUserId = getOptionalUserId(req);
    const payload = await getReviewsPayload(viewerUserId);
    res.json(payload);
  } catch (err: any) {
    console.error('[CommunityReviews] List error:', err);
    res.status(500).json({ error: 'Failed to fetch reviews.' });
  }
});

// POST /api/community/reviews - submit a new student rating & review
router.post('/reviews', authMiddleware, async (req: Request, res: Response) => {
  try {
    const { rating, title, comment } = req.body || {};
    const numRating = Number(rating);
    if (!Number.isInteger(numRating) || numRating < 1 || numRating > 5) {
      return res.status(400).json({ error: 'Please select a star rating from 1 to 5.' });
    }

    const cleanComment = typeof comment === 'string' ? comment.trim() : '';
    if (cleanComment.length < 5 || cleanComment.length > 1200) {
      return res.status(400).json({ error: 'Comment must be between 5 and 1200 characters.' });
    }

    const cleanTitle = typeof title === 'string' && title.trim() ? title.trim().slice(0, 90) : null;

    const [user, profile] = await Promise.all([
      prisma.user.findUnique({ where: { id: req.userId! }, select: { name: true } }),
      prisma.candidateProfile.findUnique({ where: { userId: req.userId! }, select: { targetBatch: true } }),
    ]);

    const review = await prisma.review.create({
      data: {
        userId: req.userId!,
        authorName: user?.name || req.user?.name || 'Student',
        authorBatch: profile?.targetBatch ? `${profile.targetBatch} Batch` : null,
        rating: numRating,
        title: cleanTitle,
        comment: cleanComment,
      },
    });

    const payload = await getReviewsPayload(req.userId!);
    res.status(201).json({ review, ...payload });
  } catch (err: any) {
    console.error('[CommunityReviews] Create error:', err);
    res.status(500).json({ error: 'Failed to submit review.' });
  }
});

// DELETE /api/community/reviews/:id - delete your own review
router.delete('/reviews/:id', authMiddleware, async (req: Request, res: Response) => {
  try {
    const id = parseInt(String(req.params.id), 10);
    if (Number.isNaN(id)) {
      return res.status(400).json({ error: 'Invalid review ID.' });
    }

    const existing = await prisma.review.findUnique({ where: { id } });
    if (!existing || existing.userId !== req.userId) {
      return res.status(403).json({ error: 'You can only delete your own review.' });
    }

    await prisma.review.delete({ where: { id } });
    const payload = await getReviewsPayload(req.userId!);
    res.json(payload);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to delete review.' });
  }
});

export default router;
