import { ImapFlow } from 'imapflow';
import { prisma } from '../prisma.js';
import { decryptSecret } from '../utils/crypto.js';
import { getFreshGoogleAccessToken } from './googleOAuth.js';

export async function classifyReplySentiment(subject: string, textSnippet: string): Promise<'INTERVIEW' | 'QUESTION' | 'REJECTED' | 'GENERAL'> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return 'GENERAL';

  const prompt = `Classify this recruiter reply to a student job application into exactly ONE category:
- INTERVIEW: If the recruiter wants to schedule an interview, screening call, meet, or asked for candidate's availability.
- REJECTED: If they are not hiring, position filled, or politely declining.
- QUESTION: If they are asking for assignment, links, GPA, or questions.
- GENERAL: Auto-replies, general acknowledgement, or out of office.

Subject: "${subject}"
Content Snippet: "${textSnippet}"

Output ONLY the category name.`;

  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent?key=${apiKey}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
    });
    const json = await res.json();
    const raw = json.candidates?.[0]?.content?.parts?.[0]?.text?.trim().toUpperCase();
    if (raw?.includes('INTERVIEW')) return 'INTERVIEW';
    if (raw?.includes('REJECT')) return 'REJECTED';
    if (raw?.includes('QUESTION')) return 'QUESTION';
    return 'GENERAL';
  } catch (_) {
    return 'GENERAL';
  }
}

export interface CheckRepliesOptions {
  user?: string;
  pass?: string;
  authType?: string | null;
  refreshToken?: string | null;
  userId?: string;
}

export async function markOverdueFollowUps(userId?: string): Promise<number> {
  const fourDaysAgo = new Date(Date.now() - 4 * 24 * 60 * 60 * 1000);
  const whereDue: any = {
    status: 'SENT',
    sentAt: { lte: fourDaysAgo },
    followUpCount: 0,
  };
  if (userId) {
    whereDue.userId = userId;
  }

  const res = await prisma.application.updateMany({
    where: whereDue,
    data: {
      status: 'FOLLOW_UP_DUE',
    },
  });
  return res.count;
}

export async function checkInboxForReplies(options?: CheckRepliesOptions) {
  const user = options?.user || process.env.GMAIL_USER;
  const pass = decryptSecret(options?.pass) || process.env.GMAIL_APP_PASSWORD;
  const useOAuth2 = Boolean(user && options?.authType === 'oauth2' && options?.refreshToken);

  if (!user || (!useOAuth2 && !pass)) {
    return { success: false, message: 'Gmail credentials not configured.' };
  }

  // 1. Mark applications sent > 4 days ago as FOLLOW_UP_DUE if still awaiting reply
  await markOverdueFollowUps(options?.userId);

  // 2. Find all applications that are awaiting reply or follow-up due
  const pendingWhere: any = {
    status: {
      in: ['SENT', 'FOLLOW_UP_DUE'],
    },
  };
  if (options?.userId) {
    pendingWhere.userId = options.userId;
  }

  const pendingApps = await prisma.application.findMany({
    where: pendingWhere,
  });

  if (pendingApps.length === 0) {
    return { success: true, checked: 0, newReplies: 0, message: 'No applications awaiting reply.' };
  }

  if (useOAuth2) {
    const accessToken = await getFreshGoogleAccessToken(options?.refreshToken);
    if (!accessToken) {
      return { success: false, message: 'Google OAuth token unavailable. Reconnect Gmail in Settings.' };
    }

    let newRepliesCount = 0;
    const updatedApps: any[] = [];

    try {
      for (const app of pendingApps) {
        const afterSec = app.sentAt ? Math.floor(new Date(app.sentAt).getTime() / 1000) : Math.floor((Date.now() - 30 * 86400_000) / 1000);
        const q = `from:${app.recipientEmail} after:${afterSec}`;
        const listRes = await fetch(
          `https://gmail.googleapis.com/gmail/v1/users/me/messages?q=${encodeURIComponent(q)}&maxResults=3`,
          { headers: { Authorization: `Bearer ${accessToken}` } }
        );

        if (!listRes.ok) {
          const errJson: any = await listRes.json().catch(() => ({}));
          throw new Error(errJson?.error?.message || `Gmail REST search failed (HTTP ${listRes.status})`);
        }

        const listData: any = await listRes.json();
        const latestMsg = listData.messages?.[0];
        if (!latestMsg?.id) continue;

        let replySubject = 'Reply received';
        let replyDate = new Date();

        const msgRes = await fetch(
          `https://gmail.googleapis.com/gmail/v1/users/me/messages/${latestMsg.id}?format=metadata&metadataHeaders=Subject&metadataHeaders=Date`,
          { headers: { Authorization: `Bearer ${accessToken}` } }
        );
        if (msgRes.ok) {
          const msgData: any = await msgRes.json();
          const headers: Array<{ name: string; value: string }> = msgData.payload?.headers || [];
          const subj = headers.find((h) => h.name.toLowerCase() === 'subject')?.value;
          const dateVal = headers.find((h) => h.name.toLowerCase() === 'date')?.value;
          if (subj) replySubject = subj;
          if (dateVal && !Number.isNaN(Date.parse(dateVal))) replyDate = new Date(dateVal);
        }

        const sentiment = await classifyReplySentiment(replySubject, replySubject);
        let newStatus = 'REPLIED';
        if (sentiment === 'INTERVIEW') newStatus = 'INTERVIEW';
        else if (sentiment === 'REJECTED') newStatus = 'REJECTED';

        const updated = await prisma.application.update({
          where: { id: app.id },
          data: {
            status: newStatus,
            sentiment,
            replySnippet: replySubject,
            notes: `[${sentiment}] ${replySubject} (Received on ${replyDate.toLocaleDateString()})`,
          },
        });

        newRepliesCount++;
        updatedApps.push(updated);
      }

      return {
        success: true,
        checked: pendingApps.length,
        newReplies: newRepliesCount,
        updatedApps,
        message: `Checked ${pendingApps.length} application(s) via Gmail API. Found ${newRepliesCount} new response(s).`,
      };
    } catch (error: any) {
      console.error('[ReplyDetector] Gmail REST error checking replies:', error);
      return {
        success: false,
        message: error.message || 'Failed to check inbox via Gmail API.',
      };
    }
  }

  const imapAuth: { user: string; pass?: string } = { user, pass };

  const client = new ImapFlow({
    host: 'imap.gmail.com',
    port: 993,
    secure: true,
    auth: imapAuth,
    logger: false,
  });

  let newRepliesCount = 0;
  const updatedApps: any[] = [];

  try {
    await client.connect();
    const lock = await client.getMailboxLock('INBOX');

    try {
      for (const app of pendingApps) {
        const searchCriteria: any = {
          from: app.recipientEmail,
        };

        if (app.sentAt) {
          const sentDate = new Date(app.sentAt);
          sentDate.setHours(0, 0, 0, 0);
          searchCriteria.since = sentDate;
        }

        const messageUids = await client.search(searchCriteria);

        if (messageUids && messageUids.length > 0) {
          const latestUid = messageUids[messageUids.length - 1];
          let replySubject = 'Reply received';
          let replyDate = new Date();

          for await (const message of client.fetch(latestUid, { envelope: true })) {
            if (message.envelope) {
              replySubject = message.envelope.subject || 'No Subject';
              if (message.envelope.date) {
                replyDate = new Date(message.envelope.date);
              }
            }
          }

          // AI sentiment classification
          const sentiment = await classifyReplySentiment(replySubject, replySubject);

          let newStatus = 'REPLIED';
          if (sentiment === 'INTERVIEW') {
            newStatus = 'INTERVIEW';
          } else if (sentiment === 'REJECTED') {
            newStatus = 'REJECTED';
          }

          // Update application in database
          const updated = await prisma.application.update({
            where: { id: app.id },
            data: {
              status: newStatus,
              sentiment: sentiment,
              replySnippet: replySubject,
              notes: `[${sentiment}] ${replySubject} (Received on ${replyDate.toLocaleDateString()})`,
            },
          });

          newRepliesCount++;
          updatedApps.push(updated);
        }
      }
    } finally {
      lock.release();
    }

    await client.logout();

    return {
      success: true,
      checked: pendingApps.length,
      newReplies: newRepliesCount,
      updatedApps,
      message: `Checked ${pendingApps.length} application(s). Found ${newRepliesCount} new response(s).`,
    };
  } catch (error: any) {
    console.error('[ReplyDetector] Error checking replies:', error);
    try {
      await client.logout();
    } catch (_) {}
    return {
      success: false,
      message: error.message || 'Failed to check inbox via IMAP.',
    };
  }
}

/**
 * Multi-user background reply checker: marks overdue follow-ups across all accounts,
 * then sequentially scans connected user Gmail inboxes that have pending SENT/FOLLOW_UP_DUE rows.
 */
export async function checkAllUsersInboxesForReplies(): Promise<{
  overdueMarked: number;
  usersChecked: number;
  newRepliesTotal: number;
}> {
  const overdueMarked = await markOverdueFollowUps();
  const minCooldown = new Date(Date.now() - 3 * 60 * 1000);

  const pendingUsers = await prisma.application.findMany({
    where: {
      userId: { not: null },
      status: { in: ['SENT', 'FOLLOW_UP_DUE'] },
    },
    distinct: ['userId'],
    select: { userId: true },
  });

  const userIds = pendingUsers.map((r) => r.userId).filter((id): id is string => Boolean(id));
  if (userIds.length === 0) {
    return { overdueMarked, usersChecked: 0, newRepliesTotal: 0 };
  }

  const profiles = await prisma.candidateProfile.findMany({
    where: {
      userId: { in: userIds },
      gmailUser: { not: null },
      OR: [
        { lastReplyCheckAt: null },
        { lastReplyCheckAt: { lt: minCooldown } },
      ],
    },
    select: {
      id: true,
      userId: true,
      gmailUser: true,
      gmailAppPassword: true,
      gmailAuthType: true,
      gmailRefreshToken: true,
    },
  });

  let usersChecked = 0;
  let newRepliesTotal = 0;

  for (const profile of profiles) {
    const hasAppPass = Boolean(profile.gmailAppPassword && profile.gmailAppPassword.trim());
    const hasOAuth = profile.gmailAuthType === 'oauth2' && Boolean(profile.gmailRefreshToken);
    if (!profile.userId || !profile.gmailUser || (!hasAppPass && !hasOAuth)) continue;

    try {
      const result = await checkInboxForReplies({
        userId: profile.userId,
        user: profile.gmailUser,
        pass: profile.gmailAppPassword || undefined,
        authType: profile.gmailAuthType,
        refreshToken: profile.gmailRefreshToken,
      });
      usersChecked++;
      newRepliesTotal += result.newReplies || 0;
    } catch (_) {
      // Skip individual user mailbox errors so remaining users still sync
    } finally {
      await prisma.candidateProfile
        .update({
          where: { id: profile.id },
          data: { lastReplyCheckAt: new Date() },
        })
        .catch(() => {});
    }
  }

  return { overdueMarked, usersChecked, newRepliesTotal };
}
