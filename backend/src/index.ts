import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

// Load environment variables
dotenv.config();

import { prisma } from './prisma.js';
import { apiGlobalLimiter } from './middleware/rateLimit.js';
import authRoutes from './routes/auth.routes.js';
import profileRoutes from './routes/profile.routes.js';
import extractRoutes from './routes/extract.routes.js';
import applicationsRoutes from './routes/applications.routes.js';
import liveListingsRoutes from './routes/liveListings.routes.js';
import notificationsRoutes from './routes/notifications.routes.js';
import userStateRoutes from './routes/userState.routes.js';
import cronRoutes from './routes/cron.routes.js';
import whatsappRoutes from './routes/whatsapp.routes.js';
import communityRoutes from './routes/community.routes.js';
import { checkAllUsersInboxesForReplies } from './services/replyDetector.js';
import { syncLiveListings } from './services/liveTracker.js';
import { syncWhatsAppChannels } from './services/whatsappChannels.js';
import { processAndNotifyListings } from './services/jobAlertEngine.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 5000;

// Behind Render/Cloudflare reverse proxies, trust 1 proxy hop for accurate rate-limit IPs
app.set('trust proxy', 1);

// Baseline HTTP security headers
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

app.use(cors());
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));

// Serve uploaded files statically if needed
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

// Health check endpoint (verifies database connectivity for Render / uptime monitors)
app.get('/api/health', async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({
      status: 'ok',
      database: 'connected',
      service: 'AutoReach Core API',
      version: '4.5.0',
      timestamp: new Date().toISOString(),
    });
  } catch (err: any) {
    res.status(503).json({
      status: 'error',
      database: 'unreachable',
      service: 'AutoReach Core API',
      timestamp: new Date().toISOString(),
    });
  }
});

// Global API rate limit & route mounting
app.use('/api', apiGlobalLimiter);
app.use('/api/auth', authRoutes);
app.use('/api/profile', profileRoutes);
app.use('/api/extract', extractRoutes);
app.use('/api/applications', applicationsRoutes);
app.use('/api/live-listings', liveListingsRoutes);
app.use('/api/notifications', notificationsRoutes);
app.use('/api/user-state', userStateRoutes);
app.use('/api/cron', cronRoutes);
app.use('/api/whatsapp', whatsappRoutes);
app.use('/api/community', communityRoutes);

// Production: Serve static frontend build if present
const possibleFrontendPaths = [
  path.join(__dirname, '../../frontend/dist'),
  path.resolve(process.cwd(), 'frontend/dist'),
  path.resolve(process.cwd(), '../frontend/dist'),
];
const frontendDist = possibleFrontendPaths.find((p) => fs.existsSync(p));

if (frontendDist) {
  console.log(`[AutoReach] Serving static frontend from: ${frontendDist}`);
  app.use(express.static(frontendDist));
  app.use((req, res, next) => {
    if (req.method === 'GET' && !req.path.startsWith('/api') && !req.path.startsWith('/uploads')) {
      return res.sendFile(path.join(frontendDist, 'index.html'));
    }
    next();
  });
}

app.listen(PORT, () => {
  console.log(`[AutoReach API] Running smoothly at http://localhost:${PORT}`);

  if (process.env.DISABLE_WEB_BACKGROUND_JOBS !== 'true') {
    // Initial background ATS scan and alert dispatch 5s after startup
    setTimeout(async () => {
      try {
        console.log('[JobAlertEngine] Performing startup live ATS scan & profile matching...');
        const listings = await syncLiveListings(false);
        const result = await processAndNotifyListings(listings);
        console.log(`[JobAlertEngine] Startup check complete: ${result.matchedCount} matched, ${result.emailsSent} email alerts sent.`);
      } catch (err: any) {
        console.warn(`[JobAlertEngine] Startup scan notice: ${err.message}`);
      }
    }, 5000);

    // Automated background live ATS scanner & email alert engine every 15 minutes
    setInterval(async () => {
      try {
        console.log('[JobAlertEngine] Running periodic live ATS scan for new batch opportunities...');
        const listings = await syncLiveListings(true);
        await syncWhatsAppChannels(false).catch(() => {});
        const result = await processAndNotifyListings(listings);
        if (result.matchedCount > 0) {
          console.log(`[JobAlertEngine] Dispatched ${result.emailsSent} new job alerts (${result.matchedCount} matches).`);
        }
      } catch (err: any) {
        console.warn(`[JobAlertEngine] Periodic scan notice: ${err.message}`);
      }
    }, 15 * 60 * 1000);

    // Automated background multi-user reply checker every 5 minutes
    setInterval(async () => {
      try {
        await checkAllUsersInboxesForReplies();
      } catch (_) {}
    }, 5 * 60 * 1000);
  }
});
