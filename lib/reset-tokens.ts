import { r2Get, r2Put, r2Del } from './r2';
import { createHash, timingSafeEqual, randomInt } from 'crypto';

const PREFIX = 'health-app/reset-tokens/';
const TTL_MS = 15 * 60 * 1000;
const MAX_TRIES = 5; // wrong guesses allowed per code, from any network (Cleary suite baseline)

interface ResetToken {
  email: string;
  codeHash: string; // SHA-256 of the 6-digit code — not stored in plaintext
  expiresAt: number;
  attempts?: number; // wrong guesses so far
}

function hashCode(code: string): string {
  return createHash('sha256').update(code).digest('hex');
}

export async function createResetCode(email: string): Promise<string> {
  const code = randomInt(0, 1_000_000).toString().padStart(6, '0');
  const record: ResetToken = {
    email: email.toLowerCase(),
    codeHash: hashCode(code),
    expiresAt: Date.now() + TTL_MS,
  };
  const key = Buffer.from(email.toLowerCase()).toString('hex');
  await r2Put(`${PREFIX}${key}.json`, JSON.stringify(record));
  return code;
}

export async function verifyResetCode(email: string, code: string): Promise<boolean> {
  const key = Buffer.from(email.toLowerCase()).toString('hex');
  const path = `${PREFIX}${key}.json`;
  const record = await r2Get<ResetToken>(path);
  if (!record) return false;
  if (Date.now() > record.expiresAt) return false;
  const attempts = record.attempts ?? 0;
  if (attempts >= MAX_TRIES) return false;

  // Constant-time comparison to prevent timing oracle
  const expected = Buffer.from(record.codeHash, 'hex');
  const provided = Buffer.from(hashCode(code), 'hex');
  if (expected.length !== provided.length || !timingSafeEqual(expected, provided)) {
    await r2Put(path, JSON.stringify({ ...record, attempts: attempts + 1 }));
    return false;
  }

  await r2Del(path);
  return true;
}
