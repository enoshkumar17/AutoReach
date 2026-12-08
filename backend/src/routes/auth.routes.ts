import { Router, Request, Response } from 'express';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { prisma } from '../prisma.js';
import { JWT_SECRET, generateToken, authMiddleware } from '../middleware/auth.js';
import { authLimiter } from '../middleware/rateLimit.js';
import { encryptSecret } from '../utils/crypto.js';
import { sendSystemEmail } from '../services/systemMailer.js';
import {
  buildGoogleAuthUrl,
  exchangeGoogleCode,
  isGoogleOAuthConfigured,
  resolvePublicOrigin,
  verifyGoogleState,
} from '../services/googleOAuth.js';

const router = Router();

function hashResetCode(code: string): string {
  return crypto.createHmac('sha256', JWT_SECRET).update(code.trim()).digest('hex');
}

function getRequestOrigin(req: Request): string {
  const protoHeader = req.headers['x-forwarded-proto'];
  const proto = typeof protoHeader === 'string' ? protoHeader.split(',')[0].trim() : req.protocol || 'http';
  const host = req.get('host') || `localhost:${process.env.PORT || 5000}`;
  return resolvePublicOrigin(`${proto}://${host}`);
}

// POST /api/auth/register - Create a new user account with isolated profile
router.post('/register', authLimiter, async (req: Request, res: Response) => {
  try {
    const { email, password, name } = req.body;

    if (!email || typeof email !== 'string') {
      return res.status(400).json({ error: 'A valid email address is required.' });
    }

    if (!password || typeof password !== 'string' || password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters long.' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(normalizedEmail)) {
      return res.status(400).json({ error: 'Invalid email format.' });
    }

    const cleanName = (name && typeof name === 'string' && name.trim()) ? name.trim() : normalizedEmail.split('@')[0];

    // Check if user already exists
    const existingUser = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (existingUser) {
      return res.status(409).json({ error: 'An account with this email already exists. Please sign in.' });
    }

    // Hash password securely
    const passwordHash = await bcrypt.hash(password, 10);

    // Create user
    const user = await prisma.user.create({
      data: {
        email: normalizedEmail,
        passwordHash,
        name: cleanName,
        role: 'USER',
      },
    });

    // Auto-create initial candidate profile for this user
    await prisma.candidateProfile.create({
      data: {
        userId: user.id,
        fullName: cleanName,
        email: normalizedEmail,
        degree: 'B.Tech / B.S. in Computer Science',
        targetBatch: 2028,
        targetRoles: 'SWE, SDE, Backend, Fullstack, Systems',
        emailAlertsEnabled: true,
        alertFrequency: 'INSTANT',
      },
    });

    const token = generateToken({
      userId: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
    });

    res.status(201).json({
      success: true,
      token,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
      },
    });
  } catch (error: any) {
    console.error('[Auth Register Error]:', error);
    res.status(500).json({ error: error.message || 'Registration failed.' });
  }
});

// POST /api/auth/login - Authenticate existing user
router.post('/login', authLimiter, async (req: Request, res: Response) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const normalizedEmail = (email as string).trim().toLowerCase();

    const user = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    if (!user.passwordHash) {
      return res.status(401).json({
        error: 'This account uses Google Sign-In. Continue with Google or use Forgot password to set a password.',
      });
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    // Ensure candidate profile exists
    const profile = await prisma.candidateProfile.findUnique({
      where: { userId: user.id },
    });

    if (!profile) {
      await prisma.candidateProfile.create({
        data: {
          userId: user.id,
          fullName: user.name,
          email: user.email,
          degree: 'B.Tech / B.S. in Computer Science',
          targetBatch: 2028,
          targetRoles: 'SWE, SDE, Backend, Fullstack, Systems',
          emailAlertsEnabled: true,
          alertFrequency: 'INSTANT',
        },
      });
    }

    const token = generateToken({
      userId: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
    });

    res.json({
      success: true,
      token,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
      },
    });
  } catch (error: any) {
    console.error('[Auth Login Error]:', error);
    res.status(500).json({ error: error.message || 'Login failed.' });
  }
});

// GET /api/auth/me - Retrieve currently authenticated user session
router.get('/me', authMiddleware, async (req: Request, res: Response) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.userId },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        createdAt: true,
      },
    });

    if (!user) {
      return res.status(404).json({ error: 'User account not found.' });
    }

    res.json({ user });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/auth/providers - discover enabled OAuth sign-in methods
router.get('/providers', (_req: Request, res: Response) => {
  res.json({
    googleEnabled: isGoogleOAuthConfigured(),
  });
});

// GET /api/auth/google/start - initiate Google Sign-In flow
router.get('/google/start', (req: Request, res: Response) => {
  if (!isGoogleOAuthConfigured()) {
    const origin = getRequestOrigin(req);
    return res.redirect(`${origin}/#oauth_error=${encodeURIComponent('Google Sign-In is not configured on this server yet.')}`);
  }
  const url = buildGoogleAuthUrl({
    mode: 'login',
    origin: getRequestOrigin(req),
  });
  return res.redirect(url);
});

// POST /api/auth/google/connect-url - authenticated endpoint to start Gmail OAuth2 connection
router.post('/google/connect-url', authMiddleware, (req: Request, res: Response) => {
  if (!isGoogleOAuthConfigured()) {
    return res.status(400).json({ error: 'Google OAuth client credentials are not configured on this server yet.' });
  }
  const url = buildGoogleAuthUrl({
    mode: 'connect_gmail',
    origin: getRequestOrigin(req),
    userId: req.userId!,
  });
  res.json({ url });
});

// GET /api/auth/google/callback - handle Google Sign-In and Gmail OAuth2 callbacks
router.get('/google/callback', async (req: Request, res: Response) => {
  const fallbackOrigin = getRequestOrigin(req);
  try {
    const { code, state, error } = req.query;
    if (error || typeof code !== 'string' || typeof state !== 'string') {
      const msg = typeof error === 'string' ? `Google auth cancelled: ${error}` : 'Missing Google authorization code.';
      return res.redirect(`${fallbackOrigin}/#oauth_error=${encodeURIComponent(msg)}`);
    }

    const decodedState = verifyGoogleState(state);
    const origin = decodedState.origin || fallbackOrigin;
    const redirectUri = `${origin}/api/auth/google/callback`;

    const googleUser = await exchangeGoogleCode({ code, redirectUri });

    if (decodedState.mode === 'connect_gmail' && decodedState.userId) {
      const existingProfile = await prisma.candidateProfile.findUnique({
        where: { userId: decodedState.userId },
      });

      const encryptedRefresh = googleUser.refreshToken
        ? encryptSecret(googleUser.refreshToken)
        : existingProfile?.gmailRefreshToken || undefined;

      if (!encryptedRefresh) {
        return res.redirect(
          `${origin}/#oauth_error=${encodeURIComponent('Google did not return an offline refresh token. Remove AutoReach access in Google permissions and reconnect.')}`
        );
      }

      if (existingProfile) {
        await prisma.candidateProfile.update({
          where: { id: existingProfile.id },
          data: {
            gmailUser: googleUser.email,
            gmailAuthType: 'oauth2',
            gmailRefreshToken: encryptedRefresh,
          },
        });
      }

      return res.redirect(`${origin}/#gmail_connected=1`);
    }

    // Mode: login / register via Google Sign-In
    let user = await prisma.user.findFirst({
      where: {
        OR: [{ googleId: googleUser.googleId }, { email: googleUser.email }],
      },
    });

    if (!user) {
      user = await prisma.user.create({
        data: {
          email: googleUser.email,
          googleId: googleUser.googleId,
          avatarUrl: googleUser.avatarUrl,
          name: googleUser.name,
          role: 'USER',
        },
      });

      await prisma.candidateProfile.create({
        data: {
          userId: user.id,
          fullName: googleUser.name,
          email: googleUser.email,
          degree: 'B.Tech / B.S. in Computer Science',
          targetBatch: 2028,
          targetRoles: 'SWE, SDE, Backend, Fullstack, Systems',
          emailAlertsEnabled: true,
          alertFrequency: 'INSTANT',
        },
      });
    } else if (!user.googleId || (!user.avatarUrl && googleUser.avatarUrl)) {
      user = await prisma.user.update({
        where: { id: user.id },
        data: {
          googleId: user.googleId || googleUser.googleId,
          avatarUrl: user.avatarUrl || googleUser.avatarUrl,
        },
      });
    }

    const token = generateToken({
      userId: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
    });

    return res.redirect(`${origin}/#auth_token=${encodeURIComponent(token)}`);
  } catch (err: any) {
    console.error('[Google OAuth Callback Error]:', err);
    return res.redirect(
      `${fallbackOrigin}/#oauth_error=${encodeURIComponent(err?.message || 'Google authentication failed.')}`
    );
  }
});

// POST /api/auth/forgot-password - send 6-digit password reset code via transactional system email
router.post('/forgot-password', authLimiter, async (req: Request, res: Response) => {
  try {
    const { email } = req.body;
    if (!email || typeof email !== 'string') {
      return res.status(400).json({ error: 'Valid email address is required.' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const user = await prisma.user.findUnique({ where: { email: normalizedEmail } });

    if (user) {
      const code = String(crypto.randomInt(100000, 999999));
      const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

      await prisma.passwordResetToken.updateMany({
        where: { userId: user.id, usedAt: null },
        data: { usedAt: new Date() },
      });

      await prisma.passwordResetToken.create({
        data: {
          userId: user.id,
          codeHash: hashResetCode(code),
          expiresAt,
        },
      });

      try {
        await sendSystemEmail({
          to: user.email,
          subject: 'AutoReach — Your password reset code',
          html: `
            <div style="font-family:Inter,Arial,sans-serif;max-width:460px;margin:20px auto;padding:24px;border:1px solid #e4e4e7;border-radius:8px;color:#18181b;">
              <h2 style="margin:0 0 8px;font-size:20px;">Reset your AutoReach password</h2>
              <p style="margin:0 0 18px;font-size:14px;color:#52525b;">Use the 6-digit code below to set a new password. It expires in 15 minutes.</p>
              <div style="font-size:28px;font-weight:700;letter-spacing:6px;background:#fafaf9;border:1px solid #d4d4d8;border-radius:6px;padding:14px;text-align:center;margin-bottom:16px;">${code}</div>
              <p style="margin:0;font-size:12px;color:#71717a;">If you did not request this, you can safely ignore this email.</p>
            </div>
          `,
          text: `Your AutoReach password reset code is: ${code} (expires in 15 minutes).`,
        });
      } catch (mailErr: any) {
        console.warn(`[Auth Forgot Password] Mail dispatch warning: ${mailErr.message}`);
      }
    }

    res.json({
      success: true,
      message: 'If an account exists for that email, a 6-digit reset code has been sent.',
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to initiate password reset.' });
  }
});

// POST /api/auth/reset-password - verify 6-digit reset code and update password
router.post('/reset-password', authLimiter, async (req: Request, res: Response) => {
  try {
    const { email, code, newPassword } = req.body;
    if (!email || typeof email !== 'string' || !code || typeof code !== 'string') {
      return res.status(400).json({ error: 'Email and 6-digit verification code are required.' });
    }
    if (!newPassword || typeof newPassword !== 'string' || newPassword.length < 6) {
      return res.status(400).json({ error: 'New password must be at least 6 characters long.' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const user = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (!user) {
      return res.status(400).json({ error: 'Invalid or expired reset code.' });
    }

    const activeToken = await prisma.passwordResetToken.findFirst({
      where: {
        userId: user.id,
        usedAt: null,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!activeToken) {
      return res.status(400).json({ error: 'Invalid or expired reset code.' });
    }

    const submittedHash = Buffer.from(hashResetCode(code));
    const expectedHash = Buffer.from(activeToken.codeHash);
    if (
      submittedHash.length !== expectedHash.length ||
      !crypto.timingSafeEqual(submittedHash, expectedHash)
    ) {
      return res.status(400).json({ error: 'Invalid or expired reset code.' });
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);
    await prisma.$transaction([
      prisma.user.update({
        where: { id: user.id },
        data: { passwordHash },
      }),
      prisma.passwordResetToken.update({
        where: { id: activeToken.id },
        data: { usedAt: new Date() },
      }),
    ]);

    const token = generateToken({
      userId: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
    });

    res.json({
      success: true,
      message: 'Password updated cleanly.',
      token,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
      },
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Password reset failed.' });
  }
});

export default router;
