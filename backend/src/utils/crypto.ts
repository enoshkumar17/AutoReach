import crypto from 'crypto';
import { JWT_SECRET } from '../middleware/auth.js';

const ENCRYPTED_PREFIX = 'enc:v1:';
const ALGORITHM = 'aes-256-gcm';

function getEncryptionKey(): Buffer {
  const rawSecret =
    process.env.CREDENTIALS_ENCRYPTION_KEY?.trim() || JWT_SECRET;
  return crypto.createHash('sha256').update(rawSecret).digest();
}

/**
 * Encrypts a sensitive credential (such as a user's Gmail App Password) using AES-256-GCM.
 * Empty values pass through unchanged so clearing a field continues to work.
 */
export function encryptSecret(plaintext: string): string {
  if (!plaintext) return plaintext;
  if (plaintext.startsWith(ENCRYPTED_PREFIX)) return plaintext;

  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGORITHM, getEncryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return `${ENCRYPTED_PREFIX}${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
}

/**
 * Decrypts a stored credential produced by `encryptSecret`.
 * Legacy unencrypted values are returned as-is for backward compatibility until re-saved.
 */
export function decryptSecret(stored?: string | null): string | undefined {
  if (!stored) return undefined;
  if (!stored.startsWith(ENCRYPTED_PREFIX)) {
    return stored;
  }

  try {
    const payload = stored.slice(ENCRYPTED_PREFIX.length);
    const [ivHex, authTagHex, cipherHex] = payload.split(':');
    if (!ivHex || !authTagHex || !cipherHex) {
      return undefined;
    }

    const decipher = crypto.createDecipheriv(
      ALGORITHM,
      getEncryptionKey(),
      Buffer.from(ivHex, 'hex')
    );
    decipher.setAuthTag(Buffer.from(authTagHex, 'hex'));

    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(cipherHex, 'hex')),
      decipher.final(),
    ]);
    return decrypted.toString('utf8');
  } catch (err: any) {
    console.warn(`[Security] Failed to decrypt stored credential: ${err.message}`);
    return undefined;
  }
}
