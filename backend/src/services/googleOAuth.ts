import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { JWT_SECRET } from '../middleware/auth.js';
import { decryptSecret } from '../utils/crypto.js';

export type GoogleOAuthMode = 'login' | 'connect_gmail';

interface GoogleOAuthStatePayload {
  mode: GoogleOAuthMode;
  nonce: string;
  origin: string;
  userId?: string;
}

const accessTokenCache = new Map<string, { accessToken: string; expiresAt: number }>();

export function getGoogleOAuthConfig() {
  const rawClientId = process.env.GOOGLE_CLIENT_ID?.trim() || '';
  const clientId = rawClientId
    .replace(/^['"]|['"]$/g, '')
    .replace(/^https?:\/\//i, '')
    .replace(/\/+$/, '');
  const rawSecret = process.env.GOOGLE_CLIENT_SECRET?.trim() || '';
  const clientSecret = rawSecret.replace(/^['"]|['"]$/g, '');
  return {
    clientId,
    clientSecret,
    enabled: Boolean(clientId && clientSecret),
  };
}

export function isGoogleOAuthConfigured(): boolean {
  return getGoogleOAuthConfig().enabled;
}

export function resolvePublicOrigin(fallbackOrigin: string): string {
  const configured = process.env.PUBLIC_APP_URL?.trim();
  if (configured) {
    return configured.replace(/\/+$/, '');
  }
  return fallbackOrigin.replace(/\/+$/, '');
}

export function buildGoogleAuthUrl(params: {
  mode: GoogleOAuthMode;
  origin: string;
  userId?: string;
}): string {
  const { clientId, enabled } = getGoogleOAuthConfig();
  if (!enabled) {
    throw new Error('Google OAuth is not configured on this server.');
  }

  const origin = resolvePublicOrigin(params.origin);
  const redirectUri = `${origin}/api/auth/google/callback`;

  const statePayload: GoogleOAuthStatePayload = {
    mode: params.mode,
    nonce: crypto.randomBytes(12).toString('hex'),
    origin,
    ...(params.userId ? { userId: params.userId } : {}),
  };

  const signedState = jwt.sign(statePayload, JWT_SECRET, { expiresIn: '10m' });

  const scopes =
    params.mode === 'connect_gmail'
      ? [
          'openid',
          'email',
          'https://www.googleapis.com/auth/gmail.send',
          'https://www.googleapis.com/auth/gmail.readonly',
        ]
      : ['openid', 'email', 'profile'];

  const search = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: scopes.join(' '),
    state: signedState,
    include_granted_scopes: 'true',
  });

  if (params.mode === 'connect_gmail') {
    search.set('access_type', 'offline');
    search.set('prompt', 'consent');
  } else {
    search.set('prompt', 'select_account');
  }

  return `https://accounts.google.com/o/oauth2/v2/auth?${search.toString()}`;
}

export function verifyGoogleState(stateToken: string): GoogleOAuthStatePayload {
  return jwt.verify(stateToken, JWT_SECRET) as GoogleOAuthStatePayload;
}

export async function exchangeGoogleCode(params: {
  code: string;
  redirectUri: string;
}): Promise<{
  email: string;
  name: string;
  googleId: string;
  avatarUrl?: string;
  refreshToken?: string;
  accessToken: string;
}> {
  const { clientId, clientSecret, enabled } = getGoogleOAuthConfig();
  if (!enabled) {
    throw new Error('Google OAuth is not configured on this server.');
  }

  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code: params.code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: params.redirectUri,
      grant_type: 'authorization_code',
    }).toString(),
  });

  const tokenData: any = await tokenRes.json();
  if (!tokenRes.ok || !tokenData.access_token) {
    throw new Error(tokenData.error_description || tokenData.error || 'Failed to exchange Google authorization code.');
  }

  const profileRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
    headers: { Authorization: `Bearer ${tokenData.access_token}` },
  });

  const profileData: any = await profileRes.json();
  if (!profileRes.ok || !profileData.email || !profileData.sub) {
    throw new Error('Unable to retrieve Google account email profile.');
  }

  if (profileData.email_verified === false) {
    throw new Error('Google email address is not verified.');
  }

  return {
    email: String(profileData.email).trim().toLowerCase(),
    name: String(profileData.name || profileData.email.split('@')[0]).trim(),
    googleId: String(profileData.sub),
    avatarUrl: profileData.picture ? String(profileData.picture) : undefined,
    refreshToken: tokenData.refresh_token ? String(tokenData.refresh_token) : undefined,
    accessToken: String(tokenData.access_token),
  };
}

export async function getFreshGoogleAccessToken(storedRefreshToken?: string | null): Promise<string | undefined> {
  const refreshToken = decryptSecret(storedRefreshToken);
  if (!refreshToken) return undefined;

  const cacheKey = crypto.createHash('sha256').update(refreshToken).digest('hex');
  const cached = accessTokenCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now() + 60 * 1000) {
    return cached.accessToken;
  }

  const { clientId, clientSecret, enabled } = getGoogleOAuthConfig();
  if (!enabled) {
    throw new Error('Google OAuth client credentials are missing on the server.');
  }

  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    }).toString(),
  });

  const data: any = await tokenRes.json();
  if (!tokenRes.ok || !data.access_token) {
    throw new Error(data.error_description || data.error || 'Google Gmail token expired. Reconnect Gmail in Settings.');
  }

  const ttlMs = (Number(data.expires_in) || 3600) * 1000;
  accessTokenCache.set(cacheKey, {
    accessToken: String(data.access_token),
    expiresAt: Date.now() + ttlMs,
  });

  return String(data.access_token);
}
