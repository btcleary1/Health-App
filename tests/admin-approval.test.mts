// Only the owner can approve a waiting sign-up. Made-up people; storage is in memory. Run: npm run test:unit
import test from 'node:test';
import assert from 'node:assert/strict';
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { NextRequest } from 'next/server';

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
const admin = await import('../app/api/admin/users/route');
const users = await import('../lib/users');

const password = 'Long-Enough-Pass-42!';
const send = (method: string, path: string, body?: object, cookie = '') => new NextRequest(`https://app.test${path}`, {
  method, headers: { cookie, 'x-real-ip': '192.0.2.10', 'x-forwarded-for': '192.0.2.10' }, body: body ? JSON.stringify(body) : undefined,
});
const cookieOf = (res: Response) => (res.headers.get('set-cookie') ?? '').split(';')[0];
const signUp = (email: string) => register.POST(send('POST', '/api/auth/register', { email, name: 'Pat Smith', password, agreed: true, healthConsent: true }));
const logIn = (email: string) => login.POST(send('POST', '/api/auth/login', { email, password }));

test('a member cannot approve anyone; the owner can', async () => {
  const owner = cookieOf(await signUp('owner@example.com'));
  await signUp('member@example.com');
  await users.approveUser((await users.getUserByEmail('member@example.com'))!.userId);
  const member = cookieOf(await logIn('member@example.com'));
  await signUp('waiting@example.com');
  const userId = (await users.getUserByEmail('waiting@example.com'))!.userId;

  const refused = await admin.PATCH(send('PATCH', '/api/admin/users', { userId, approve: true }, member));
  assert.equal(refused.status, 403);
  assert.equal((await logIn('waiting@example.com')).status, 403);

  const ok = await admin.PATCH(send('PATCH', '/api/admin/users', { userId, approve: true }, owner));
  assert.equal(ok.status, 200);
  assert.equal((await logIn('waiting@example.com')).status, 200);
});
