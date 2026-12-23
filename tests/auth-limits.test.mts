import test from 'node:test';
import assert from 'node:assert/strict';
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { NextRequest } from 'next/server';

// An in-memory stand-in for the storage, so nothing leaves the test.
const files = new Map<string, string>();
(S3Client.prototype as unknown as { send: (c: unknown) => Promise<unknown> }).send = async (c) => {
  if (c instanceof PutObjectCommand) files.set(c.input.Key!, String(c.input.Body));
  else if (c instanceof DeleteObjectCommand) files.delete(c.input.Key!);
  else if (c instanceof GetObjectCommand) {
    const text = files.get(c.input.Key!);
    if (text === undefined) throw Object.assign(new Error('missing'), { name: 'NoSuchKey' });
    return { Body: { transformToString: async () => text } };
  }
  return {};
};
delete process.env.TURNSTILE_SECRET_KEY;
process.env.SESSION_SECRET = 'test-only';

const { createResetCode, verifyResetCode } = await import('../lib/reset-tokens');
const forgot = await import('../app/api/auth/forgot-password/route');
const register = await import('../app/api/auth/register/route');
const post = (path: string, ip: string, body: unknown) =>
  new NextRequest(`https://app.test${path}`, { method: 'POST', headers: { 'x-real-ip': ip, 'x-forwarded-for': ip }, body: JSON.stringify(body) });
const wrong = (code: string) => (code === '000000' ? '000001' : '000000');

test('reset code: the right code works once, even after 4 wrong guesses', async () => {
  const code = await createResetCode('a@example.com');
  for (let i = 0; i < 4; i++) assert.equal(await verifyResetCode('a@example.com', wrong(code)), false);
  assert.equal(await verifyResetCode('a@example.com', code), true);
  assert.equal(await verifyResetCode('a@example.com', code), false);
});

test('reset code: 5 wrong guesses kill it, and a new code works again', async () => {
  const code = await createResetCode('b@example.com');
  for (let i = 0; i < 5; i++) await verifyResetCode('b@example.com', wrong(code));
  assert.equal(await verifyResetCode('b@example.com', code), false);
  assert.equal(await verifyResetCode('b@example.com', await createResetCode('b@example.com')), true);
});

test('forgot password: the 6th request from one network is refused', async () => {
  const codes: number[] = [];
  for (let i = 0; i < 6; i++) codes.push((await forgot.POST(post('/api/auth/forgot-password', '192.0.2.1', { email: 'nobody@example.com' }))).status);
  assert.deepEqual(codes, [200, 200, 200, 200, 200, 429]);
});

test('sign-up: successful sign-ups count too, so the 6th from one network is refused', async () => {
  const codes: number[] = [];
  for (let i = 0; i < 6; i++) {
    const body = { email: `new${i}@example.com`, name: 'Pat Smith', password: 'Long-Enough-Pass-42!', agreed: true, healthConsent: true };
    codes.push((await register.POST(post('/api/auth/register', '192.0.2.2', body))).status);
  }
  assert.deepEqual(codes, [200, 200, 200, 200, 200, 429]);
});
