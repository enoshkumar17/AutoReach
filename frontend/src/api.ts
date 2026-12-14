import type { AuthUser, UserSyncState } from './types';

const TOKEN_KEY = 'autoreach_token';

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

// Global fetch interceptor: Automatically attaches Bearer token to all /api requests
const originalFetch = window.fetch;
window.fetch = async function (input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;

  let modifiedInit = init;
  if (url.startsWith('/api') && !url.startsWith('/api/auth/login') && !url.startsWith('/api/auth/register')) {
    const token = getStoredToken();
    if (token) {
      modifiedInit = { ...init };
      const headers = new Headers(modifiedInit.headers || {});
      if (!headers.has('Authorization')) {
        headers.set('Authorization', `Bearer ${token}`);
      }
      modifiedInit.headers = headers;
    }
  }

  const response = await originalFetch(input, modifiedInit);

  // If unauthorized on protected routes, broadcast event to App
  if (response.status === 401 && !url.startsWith('/api/auth')) {
    setStoredToken(null);
    window.dispatchEvent(new CustomEvent('autoreach:unauthorized'));
  }

  return response;
};

export async function apiRegister(
  email: string,
  password: string,
  name?: string
): Promise<{ success: boolean; token?: string; user?: AuthUser; error?: string }> {
  try {
    const res = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, name }),
    });
    const data = await res.json();
    if (!res.ok) {
      return { success: false, error: data.error || 'Registration failed.' };
    }
    if (data.token) {
      setStoredToken(data.token);
    }
    return { success: true, token: data.token, user: data.user };
  } catch (err: any) {
    return { success: false, error: err.message || 'Network error during registration.' };
  }
}

export async function apiLogin(
  email: string,
  password: string
): Promise<{ success: boolean; token?: string; user?: AuthUser; error?: string }> {
  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const data = await res.json();
    if (!res.ok) {
      return { success: false, error: data.error || 'Invalid email or password.' };
    }
    if (data.token) {
      setStoredToken(data.token);
    }
    return { success: true, token: data.token, user: data.user };
  } catch (err: any) {
    return { success: false, error: err.message || 'Network error during login.' };
  }
}

export async function apiGetCurrentUser(): Promise<AuthUser | null> {
  const token = getStoredToken();
  if (!token) return null;

  try {
    const res = await fetch('/api/auth/me');
    if (res.ok) {
      const data = await res.json();
      return data.user;
    }
    setStoredToken(null);
    return null;
  } catch (_) {
    return null;
  }
}

export function apiLogout() {
  setStoredToken(null);
}

export async function apiGetAuthProviders(): Promise<{ googleEnabled: boolean }> {
  try {
    const res = await fetch('/api/auth/providers');
    if (res.ok) {
      return await res.json();
    }
  } catch (_) {}
  return { googleEnabled: false };
}

export async function apiForgotPassword(
  email: string
): Promise<{ success: boolean; message?: string; error?: string }> {
  try {
    const res = await fetch('/api/auth/forgot-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    });
    const data = await res.json();
    if (!res.ok) return { success: false, error: data.error || 'Request failed.' };
    return { success: true, message: data.message };
  } catch (err: any) {
    return { success: false, error: err.message || 'Network error.' };
  }
}

export async function apiResetPassword(
  email: string,
  code: string,
  newPassword: string
): Promise<{ success: boolean; token?: string; user?: AuthUser; error?: string }> {
  try {
    const res = await fetch('/api/auth/reset-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, code, newPassword }),
    });
    const data = await res.json();
    if (!res.ok) return { success: false, error: data.error || 'Password reset failed.' };
    if (data.token) {
      setStoredToken(data.token);
    }
    return { success: true, token: data.token, user: data.user };
  } catch (err: any) {
    return { success: false, error: err.message || 'Network error.' };
  }
}

export async function apiGetGoogleConnectUrl(): Promise<{ url?: string; error?: string }> {
  try {
    const res = await fetch('/api/auth/google/connect-url', { method: 'POST' });
    const data = await res.json();
    if (!res.ok) return { error: data.error || 'Google OAuth is not available.' };
    return { url: data.url };
  } catch (err: any) {
    return { error: err.message || 'Network error.' };
  }
}

export async function apiGetUserState(): Promise<UserSyncState | null> {
  try {
    const res = await fetch('/api/user-state');
    if (res.ok) {
      return await res.json();
    }
  } catch (_) {}
  return null;
}

export async function apiSyncUserState(
  category: 'opening_archived' | 'opening_applied' | 'hackathon_registered' | 'program_registered',
  itemKey: string,
  active: boolean,
  metadata?: Record<string, any>
): Promise<boolean> {
  try {
    const res = await fetch('/api/user-state/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ category, itemKey, active, metadata }),
    });
    return res.ok;
  } catch (_) {
    return false;
  }
}

export async function apiBulkUserState(
  items: Array<{
    category: 'opening_archived' | 'opening_applied' | 'hackathon_registered' | 'program_registered';
    itemKey: string;
    metadata?: Record<string, any>;
  }>
): Promise<UserSyncState | null> {
  try {
    const res = await fetch('/api/user-state/bulk', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items }),
    });
    if (res.ok) return await res.json();
  } catch (_) {}
  return null;
}

export async function apiPruneArchivedUserState(keepKeys: string[]): Promise<boolean> {
  try {
    const res = await fetch('/api/user-state/prune', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ category: 'opening_archived', keepKeys }),
    });
    return res.ok;
  } catch (_) {
    return false;
  }
}

export async function apiGetWhatsAppFeed() {
  const res = await fetch('/api/whatsapp/feed');
  if (!res.ok) throw new Error('Failed to load WhatsApp updates');
  return res.json();
}

export async function apiSyncWhatsAppChannels() {
  const res = await fetch('/api/whatsapp/sync', { method: 'POST' });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Sync failed');
  return data;
}

export async function apiAddWhatsAppChannel(payload: {
  channelUrl: string;
  name?: string;
  telegramMirror?: string;
}) {
  const res = await fetch('/api/whatsapp/channels', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to add channel');
  return data;
}

export async function apiDeleteWhatsAppChannel(id: number) {
  const res = await fetch(`/api/whatsapp/channels/${id}`, { method: 'DELETE' });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to delete channel');
  return data;
}

export async function apiIngestWhatsAppPost(payload: { channelId?: number; rawText: string }) {
  const res = await fetch('/api/whatsapp/ingest', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to extract post');
  return data;
}

export async function apiGetCommunityMetrics() {
  const res = await fetch('/api/community/metrics');
  if (!res.ok) throw new Error('Failed to load usage metrics');
  return res.json();
}

export async function apiTrackApplyClick(payload: {
  company: string;
  listingId?: string;
}): Promise<void> {
  try {
    await fetch('/api/community/track-apply', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      keepalive: true,
    });
  } catch (_) {}
}

export async function apiGetReviews() {
  const res = await fetch('/api/community/reviews');
  if (!res.ok) throw new Error('Failed to load reviews');
  return res.json();
}

export async function apiCreateReview(payload: { rating: number; title?: string; comment: string }) {
  const res = await fetch('/api/community/reviews', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to submit review');
  return data;
}

export async function apiDeleteReview(id: number) {
  const res = await fetch(`/api/community/reviews/${id}`, { method: 'DELETE' });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to delete review');
  return data;
}
