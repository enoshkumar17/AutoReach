import nodemailer from 'nodemailer';
import path from 'path';
import fs from 'fs';
import { decryptSecret } from '../utils/crypto.js';
import { getGoogleOAuthConfig, getFreshGoogleAccessToken } from './googleOAuth.js';

export interface SendEmailOptions {
  to: string;
  subject: string;
  body: string;
  resumePath?: string | null;
  resumeBuffer?: Buffer | null;
  resumeFileName?: string | null;
  gmailUser?: string;
  gmailAppPassword?: string;
  gmailAuthType?: string | null;
  gmailRefreshToken?: string | null;
  inReplyTo?: string | null;
  references?: string | null;
}

export async function createTransporter(
  gmailUser?: string,
  gmailAppPassword?: string,
  gmailAuthType?: string | null,
  gmailRefreshToken?: string | null
) {
  const user = gmailUser || process.env.GMAIL_USER;

  if (user && gmailAuthType === 'oauth2' && gmailRefreshToken) {
    const accessToken = await getFreshGoogleAccessToken(gmailRefreshToken);
    const refreshToken = decryptSecret(gmailRefreshToken);
    const { clientId, clientSecret } = getGoogleOAuthConfig();

    if (accessToken && refreshToken && clientId && clientSecret) {
      return nodemailer.createTransport({
        service: 'gmail',
        auth: {
          type: 'OAuth2',
          user,
          clientId,
          clientSecret,
          refreshToken,
          accessToken,
        },
      });
    }
  }

  const pass = decryptSecret(gmailAppPassword) || process.env.GMAIL_APP_PASSWORD;

  if (!user || !pass) {
    throw new Error('Gmail credentials missing. Connect Google OAuth or configure a Gmail App Password.');
  }

  return nodemailer.createTransport({
    service: 'gmail',
    auth: {
      user,
      pass,
    },
  });
}

async function sendViaGmailRestApi(mailOptions: any, accessToken: string) {
  const streamTransport = nodemailer.createTransport({
    streamTransport: true,
    buffer: true,
    newline: 'unix',
  });
  const compiled = await streamTransport.sendMail(mailOptions);
  const rawBase64Url = Buffer.from(compiled.message as Buffer)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

  const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ raw: rawBase64Url }),
  });

  const data: any = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      data?.error?.message || `Gmail REST send failed (HTTP ${res.status}). Ensure Gmail API is enabled in Google Cloud.`
    );
  }

  return {
    messageId: compiled.messageId || `<${data.id}@mail.gmail.com>`,
    accepted: [mailOptions.to],
  };
}

export async function verifyEmailCredentials(
  gmailUser?: string,
  gmailAppPassword?: string,
  gmailAuthType?: string | null,
  gmailRefreshToken?: string | null
): Promise<{ success: boolean; message: string }> {
  try {
    if (gmailUser && gmailAuthType === 'oauth2' && gmailRefreshToken) {
      const accessToken = await getFreshGoogleAccessToken(gmailRefreshToken);
      if (!accessToken) {
        return { success: false, message: 'Google OAuth token unavailable. Reconnect Gmail in Settings.' };
      }
      return { success: true, message: 'Google OAuth2 Gmail connection is active.' };
    }
    const transporter = await createTransporter(
      gmailUser,
      gmailAppPassword,
      gmailAuthType,
      gmailRefreshToken
    );
    await transporter.verify();
    return { success: true, message: 'Gmail credentials successfully verified.' };
  } catch (error: any) {
    return { success: false, message: error.message || 'Failed to verify Gmail credentials.' };
  }
}

export async function sendApplicationEmail(options: SendEmailOptions) {
  const senderEmail = options.gmailUser || process.env.GMAIL_USER;

  const attachments: any[] = [];
  if (options.resumeBuffer && options.resumeBuffer.length > 0) {
    attachments.push({
      filename: options.resumeFileName || 'Resume.pdf',
      content: options.resumeBuffer,
      contentType: 'application/pdf',
    });
  } else if (options.resumePath && fs.existsSync(options.resumePath)) {
    attachments.push({
      filename: options.resumeFileName || path.basename(options.resumePath),
      path: options.resumePath,
    });
  }

  const formattedHtml = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; font-size: 15px; line-height: 1.6; color: #1f2937;">
      ${options.body.replace(/\n/g, '<br/>')}
    </div>
  `;

  const mailOptions: any = {
    from: senderEmail,
    to: options.to,
    subject: options.subject,
    text: options.body,
    html: formattedHtml,
    attachments: attachments,
  };

  if (options.inReplyTo) {
    mailOptions.inReplyTo = options.inReplyTo;
    mailOptions.references = options.references || options.inReplyTo;
  }

  if (senderEmail && options.gmailAuthType === 'oauth2' && options.gmailRefreshToken) {
    const accessToken = await getFreshGoogleAccessToken(options.gmailRefreshToken);
    if (accessToken) {
      return await sendViaGmailRestApi(mailOptions, accessToken);
    }
  }

  const transporter = await createTransporter(
    options.gmailUser,
    options.gmailAppPassword,
    options.gmailAuthType,
    options.gmailRefreshToken
  );

  const info = await transporter.sendMail(mailOptions);
  return {
    messageId: info.messageId,
    accepted: info.accepted,
  };
}

export interface SendHtmlEmailOptions {
  to: string;
  subject: string;
  html: string;
  text?: string;
  gmailUser?: string;
  gmailAppPassword?: string;
  gmailAuthType?: string | null;
  gmailRefreshToken?: string | null;
}

export async function sendHtmlEmail(options: SendHtmlEmailOptions) {
  const senderEmail = options.gmailUser || process.env.GMAIL_USER;

  const mailOptions = {
    from: `"AutoReach Job Radar" <${senderEmail}>`,
    to: options.to,
    subject: options.subject,
    html: options.html,
    text: options.text || options.subject,
  };

  if (senderEmail && options.gmailAuthType === 'oauth2' && options.gmailRefreshToken) {
    const accessToken = await getFreshGoogleAccessToken(options.gmailRefreshToken);
    if (accessToken) {
      return await sendViaGmailRestApi(mailOptions, accessToken);
    }
  }

  const transporter = await createTransporter(
    options.gmailUser,
    options.gmailAppPassword,
    options.gmailAuthType,
    options.gmailRefreshToken
  );

  const info = await transporter.sendMail(mailOptions);
  return {
    messageId: info.messageId,
    accepted: info.accepted,
  };
}
