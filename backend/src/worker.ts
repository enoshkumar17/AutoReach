import dotenv from 'dotenv';
dotenv.config();

import { prisma } from './prisma.js';
import { syncLiveListings } from './services/liveTracker.js';
import { processAndNotifyListings } from './services/jobAlertEngine.js';
import { checkAllUsersInboxesForReplies } from './services/replyDetector.js';

const SCAN_INTERVAL_MS = 15 * 60 * 1000;
const REPLY_INTERVAL_MS = 5 * 60 * 1000;

async function runHarvestCycle() {
  try {
    console.log('[Worker] Running live ATS scan & alert evaluation...');
    const listings = await syncLiveListings(true);
    const result = await processAndNotifyListings(listings);
    console.log(`[Worker] ATS cycle complete: ${listings.length} listings, ${result.matchedCount} matched, ${result.emailsSent} alerts sent.`);
  } catch (err: any) {
    console.error('[Worker] ATS cycle error:', err.message);
  }
}

async function runReplyCycle() {
  try {
    const result = await checkAllUsersInboxesForReplies();
    if (result.usersChecked > 0 || result.newRepliesTotal > 0 || result.overdueMarked > 0) {
      console.log(
        `[Worker] Reply sync: ${result.usersChecked} inbox(es) scanned, ${result.newRepliesTotal} new replies, ${result.overdueMarked} marked follow-up due.`
      );
    }
  } catch (err: any) {
    console.error('[Worker] Reply sync error:', err.message);
  }
}

async function main() {
  await prisma.$connect();
  console.log('[AutoReach Worker] Connected to database. Starting standalone background loops...');

  await runHarvestCycle();
  await runReplyCycle();

  setInterval(runHarvestCycle, SCAN_INTERVAL_MS);
  setInterval(runReplyCycle, REPLY_INTERVAL_MS);
}

main().catch((err) => {
  console.error('[AutoReach Worker] Fatal startup error:', err);
  process.exit(1);
});
