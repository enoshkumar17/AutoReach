import { Router, Request, Response } from 'express';
import { authMiddleware } from '../middleware/auth.js';
import { prisma } from '../prisma.js';
import {
  getWhatsAppFeedResponse,
  syncWhatsAppChannels,
  addCustomWhatsAppChannel,
  ingestPastedWhatsAppText,
} from '../services/whatsappChannels.js';

const router = Router();

// GET /api/whatsapp/feed - get all tracked WhatsApp channels + extracted updates
router.get('/feed', async (_req: Request, res: Response) => {
  try {
    const data = await getWhatsAppFeedResponse();
    res.json(data);
  } catch (err: any) {
    console.error('[WhatsAppRoute] Feed error:', err);
    res.status(500).json({ error: err?.message || 'Failed to fetch WhatsApp updates.' });
  }
});

// POST /api/whatsapp/sync - manually refresh WhatsApp channel metadata and public mirror feeds
router.post('/sync', authMiddleware, async (_req: Request, res: Response) => {
  try {
    const syncResult = await syncWhatsAppChannels(true);
    const feed = await getWhatsAppFeedResponse();
    res.json({ ...feed, syncResult });
  } catch (err: any) {
    console.error('[WhatsAppRoute] Sync error:', err);
    res.status(500).json({ error: err?.message || 'Failed to sync WhatsApp channels.' });
  }
});

// POST /api/whatsapp/channels - add a WhatsApp channel URL (and optional Telegram mirror handle)
router.post('/channels', authMiddleware, async (req: Request, res: Response) => {
  try {
    const { channelUrl, name, telegramMirror } = req.body || {};
    if (!channelUrl || typeof channelUrl !== 'string') {
      return res.status(400).json({ error: 'channelUrl is required.' });
    }
    const channel = await addCustomWhatsAppChannel({ channelUrl, name, telegramMirror });
    const feed = await getWhatsAppFeedResponse();
    res.json({ channel, ...feed });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Could not add WhatsApp channel.' });
  }
});

// DELETE /api/whatsapp/channels/:id - remove a tracked channel
router.delete('/channels/:id', authMiddleware, async (req: Request, res: Response) => {
  try {
    const id = parseInt(String(req.params.id), 10);
    if (Number.isNaN(id)) {
      return res.status(400).json({ error: 'Invalid channel ID.' });
    }
    await prisma.whatsAppChannel.delete({ where: { id } });
    const feed = await getWhatsAppFeedResponse();
    res.json(feed);
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Failed to delete WhatsApp channel.' });
  }
});

// POST /api/whatsapp/ingest - paste raw WhatsApp message text and extract structured opportunity card(s)
router.post('/ingest', authMiddleware, async (req: Request, res: Response) => {
  try {
    const { channelId, rawText } = req.body || {};
    if (!rawText || typeof rawText !== 'string') {
      return res.status(400).json({ error: 'rawText is required.' });
    }
    const parsedId = channelId ? parseInt(String(channelId), 10) : undefined;
    const created = await ingestPastedWhatsAppText({
      channelId: parsedId && !Number.isNaN(parsedId) ? parsedId : undefined,
      rawText,
    });
    const feed = await getWhatsAppFeedResponse();
    res.json({ createdCount: created.length, ...feed });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Failed to extract WhatsApp post.' });
  }
});

export default router;
