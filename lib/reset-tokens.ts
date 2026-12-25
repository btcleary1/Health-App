import { r2Put, r2Del, r2GetTagged, r2PutIfTag } from './r2';
import { spendGuess } from './limits';
import { createHash, timingSafeEqual, randomInt } from 'crypto';

const PREFIX = 'health-app/reset-tokens/';
const TTL_MS = 15 * 60 * 1000;

interface ResetToken {
  email: string;
  codeHash: string; // SHA-256 of the 6-digit code — not stored in plaintext
  expiresAt: number;
  attempts?: number; // guesses so far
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
  // 5 guesses per code, from any network. Each one is counted before the answer is given.
  const result = await spendGuess<ResetToken>({ get: r2GetTagged, put: r2PutIfTag }, path, (record) => {
    // Constant-time comparison to prevent timing oracle
    const expected = Buffer.from(record.codeHash, 'hex');
    const provided = Buffer.from(hashCode(String(code)), 'hex');
    return expected.length === provided.length && timingSafeEqual(expected, provided);
  });
  if (result === 'ok') await r2Del(path);
  return result === 'ok';
}
