import { sendHtmlEmail } from './mailer.js';

export interface SystemEmailOptions {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

/**
 * Dispatches transactional system emails (job alerts, morning digests, password reset codes)
 * through a dedicated provider (Resend API when configured) or platform Gmail SMTP fallback,
 * keeping system notifications separate from candidates' personal cold-outreach quotas.
 */
export async function sendSystemEmail(options: SystemEmailOptions): Promise<{
  provider: 'resend' | 'platform_smtp';
  id?: string;
}> {
  const resendApiKey = process.env.RESEND_API_KEY?.trim();
  const resendFrom = process.env.RESEND_FROM_EMAIL?.trim() || 'AutoReach <onboarding@resend.dev>';

  if (resendApiKey) {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: resendFrom,
        to: [options.to],
        subject: options.subject,
        html: options.html,
        text: options.text || options.subject,
      }),
    });

    const payload: any = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(payload?.message || payload?.error || `Resend delivery failed (${res.status})`);
    }
    return { provider: 'resend', id: payload?.id };
  }

  const platformUser = process.env.GMAIL_USER?.trim();
  const platformPass = process.env.GMAIL_APP_PASSWORD?.trim();
  if (!platformUser || !platformPass) {
    throw new Error(
      'System email provider is not configured (set RESEND_API_KEY or platform GMAIL_USER / GMAIL_APP_PASSWORD).'
    );
  }

  const result = await sendHtmlEmail({
    to: options.to,
    subject: options.subject,
    html: options.html,
    text: options.text,
    gmailUser: platformUser,
    gmailAppPassword: platformPass,
  });

  return { provider: 'platform_smtp', id: result.messageId };
}
