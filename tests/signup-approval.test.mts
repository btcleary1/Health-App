import test from 'node:test';
import assert from 'node:assert/strict';
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { NextRequest } from 'next/server';

// An in-memory stand-in for the storage and no network, so nothing leaves the test.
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
globalThis.fetch = async () => new Response('{}');
delete process.env.TURNSTILE_SECRET_KEY;
delete process.env.RESEND_API_KEY;
process.env.SESSION_SECRET = 'test-only';

const register = await import('../app/api/auth/register/route');
const login = await import('../app/api/auth/login/route');
const users = await import('../lib/users');

const password = 'Long-Enough-Pass-42!';
const post = (path: string, body: object) => new NextRequest(`https://app.test${path}`, {
  method: 'POST', headers: { 'x-real-ip': '192.0.2.9', 'x-forwarded-for': '192.0.2.9' }, body: JSON.stringify(body),
});
const signUp = (email: string) => register.POST(post('/api/auth/register', { email, name: 'Pat Smith', password, agreed: true, healthConsent: true }));
const logIn = (email: string) => login.POST(post('/api/auth/login', { email, password }));
const signedIn = (res: Response) => (res.headers.get('set-cookie') ?? '').includes('health_session=');

test('a new account gets no session until the owner approves it', async () => {
  const owner = await signUp('owner@example.com');
  assert.ok(signedIn(owner), 'the first account is the owner and is let in');

  const res = await signUp('new@example.com');
  assert.equal((await res.json()).pending, true);
  assert.ok(!signedIn(res));

  const refused = await logIn('new@example.com');
  assert.equal(refused.status, 403);
  assert.ok(!signedIn(refused));

  const user = await users.getUserByEmail('new@example.com');
  assert.equal(await users.approveUser(user!.userId), true);
  const allowed = await logIn('new@example.com');
  assert.equal(allowed.status, 200);
  assert.ok(signedIn(allowed));
});

test('accounts from before approval existed are still approved', async () => {
  assert.equal(users.isPending({}), false);
});
