import { Router, Request, Response } from 'express';
import { prisma } from '../prisma.js';
import { authMiddleware } from '../middleware/auth.js';

const router = Router();

const VALID_CATEGORIES = new Set([
  'opening_archived',
  'opening_applied',
  'hackathon_registered',
  'program_registered',
]);

router.use(authMiddleware);

function buildStateResponse(rows: Array<{ category: string; itemKey: string; metadata: string | null }>) {
  const openingArchived: string[] = [];
  const openingApplied: string[] = [];
  const openingAppliedMeta: Record<string, any> = {};
  const hackathonRegistered: string[] = [];
  const programRegistered: string[] = [];

  for (const row of rows) {
    if (row.category === 'opening_archived') {
      openingArchived.push(row.itemKey);
    } else if (row.category === 'opening_applied') {
      openingApplied.push(row.itemKey);
      if (row.metadata) {
        try {
          openingAppliedMeta[row.itemKey] = JSON.parse(row.metadata);
        } catch {}
      }
    } else if (row.category === 'hackathon_registered') {
      hackathonRegistered.push(row.itemKey);
    } else if (row.category === 'program_registered') {
      programRegistered.push(row.itemKey);
    }
  }

  return {
    openingArchived,
    openingApplied,
    openingAppliedMeta,
    hackathonRegistered,
    programRegistered,
  };
}

// GET /api/user-state - load all synced per-user tracking markers
router.get('/', async (req: Request, res: Response) => {
  try {
    const userId = req.userId!;
    const rows = await prisma.userItemState.findMany({
      where: { userId },
      select: { category: true, itemKey: true, metadata: true },
    });
    res.json(buildStateResponse(rows));
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/user-state/sync - set or remove a single tracking marker
router.post('/sync', async (req: Request, res: Response) => {
  try {
    const userId = req.userId!;
    const { category, itemKey, active, metadata } = req.body;

    if (!category || !VALID_CATEGORIES.has(category)) {
      return res.status(400).json({ error: 'Invalid state category.' });
    }
    if (!itemKey || typeof itemKey !== 'string') {
      return res.status(400).json({ error: 'Valid itemKey is required.' });
    }

    if (active) {
      const serializedMeta = metadata ? JSON.stringify(metadata) : null;
      await prisma.userItemState.upsert({
        where: {
          userId_category_itemKey: {
            userId,
            category,
            itemKey,
          },
        },
        update: {
          ...(serializedMeta !== null ? { metadata: serializedMeta } : {}),
        },
        create: {
          userId,
          category,
          itemKey,
          metadata: serializedMeta,
        },
      });
    } else {
      await prisma.userItemState.deleteMany({
        where: { userId, category, itemKey },
      });
    }

    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/user-state/bulk - merge local browser state into DB cleanly
router.post('/bulk', async (req: Request, res: Response) => {
  try {
    const userId = req.userId!;
    const { items } = req.body;
    if (!Array.isArray(items)) {
      return res.status(400).json({ error: 'items array is required.' });
    }

    const sanitized = items
      .filter(
        (item) =>
          item &&
          typeof item.category === 'string' &&
          VALID_CATEGORIES.has(item.category) &&
          typeof item.itemKey === 'string' &&
          item.itemKey.trim().length > 0
      )
      .slice(0, 500);

    for (const item of sanitized) {
      const serializedMeta = item.metadata ? JSON.stringify(item.metadata) : null;
      await prisma.userItemState.upsert({
        where: {
          userId_category_itemKey: {
            userId,
            category: item.category,
            itemKey: item.itemKey,
          },
        },
        update: {
          ...(serializedMeta !== null ? { metadata: serializedMeta } : {}),
        },
        create: {
          userId,
          category: item.category,
          itemKey: item.itemKey,
          metadata: serializedMeta,
        },
      });
    }

    const rows = await prisma.userItemState.findMany({
      where: { userId },
      select: { category: true, itemKey: true, metadata: true },
    });
    res.json({ success: true, ...buildStateResponse(rows) });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/user-state/prune - prune closed openings from user's hidden list in DB
router.post('/prune', async (req: Request, res: Response) => {
  try {
    const userId = req.userId!;
    const { category, keepKeys } = req.body;
    if (category !== 'opening_archived' || !Array.isArray(keepKeys)) {
      return res.status(400).json({ error: 'Valid category and keepKeys array required.' });
    }

    await prisma.userItemState.deleteMany({
      where: {
        userId,
        category: 'opening_archived',
        itemKey: { notIn: keepKeys.filter((k) => typeof k === 'string') },
      },
    });

    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
