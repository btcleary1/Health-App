import test from 'node:test';
import assert from 'node:assert/strict';
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { NextRequest } from 'next/server';

// In-memory storage that honors conditional writes like R2, and no network, so nothing leaves the test.
const files = new Map<string, { text: string; tag: string }>();
let version = 0;
(S3Client.prototype as unknown as { send: (c: unknown) => Promise<unknown> }).send = async (c) => {
  await new Promise((r) => setTimeout(r, Math.random() * 5));
  if (c instanceof PutObjectCommand) {
    const cur = files.get(c.input.Key!);
    if ((c.input.IfNoneMatch && cur) || (c.input.IfMatch && cur?.tag !== c.input.IfMatch)) throw Object.assign(new Error('changed'), { name: 'PreconditionFailed' });
    files.set(c.input.Key!, { text: String(c.input.Body), tag: `v${++version}` });
  } else if (c instanceof DeleteObjectCommand) files.delete(c.input.Key!);
  else if (c instanceof GetObjectCommand) {
    const cur = files.get(c.input.Key!);
    if (!cur) throw Object.assign(new Error('missing'), { name: 'NoSuchKey' });
    return { ETag: cur.tag, Body: { transformToString: async () => cur.text } };
  }
  return {};
};
globalThis.fetch = async () => new Response('{}');
delete process.env.TURNSTILE_SECRET_KEY;
process.env.SESSION_SECRET = 'test-only';

const { createResetCode, verifyResetCode } = await import('../lib/reset-tokens');
const { createUser, approveUser } = await import('../lib/users');
const login = await import('../app/api/auth/login/route');
const tryLogin = async (email: string, password: string, ip: string) =>
  (await login.POST(new NextRequest('https://app.test/api/auth/login', { method: 'POST', headers: { 'x-real-ip': ip, 'x-forwarded-for': ip }, body: JSON.stringify({ email, password }) }))).status;

test('login: 40 guesses at once from one network, at most 5 are checked', async () => {
  const codes = await Promise.all(Array.from({ length: 40 }, (_, i) => tryLogin(`guess${i}@example.test`, 'wrong', '192.0.2.10')));
  const checked = codes.filter((c) => c === 401).length;
  assert.ok(checked >= 1 && checked <= 5, `checked ${checked}`);
  assert.equal(codes.filter((c) => c === 429).length, 40 - checked);
});

test('login: 40 guesses at one account from 40 networks, at most 10 are checked', async () => {
  const codes = await Promise.all(Array.from({ length: 40 }, (_, i) => tryLogin('target@example.test', 'wrong', `198.51.100.${i}`)));
  const checked = codes.filter((c) => c === 401).length;
  assert.ok(checked >= 1 && checked <= 10, `checked ${checked}`);
});

test('login: the right password clears the wrong tries before it', async () => {
  const user = await createUser('member@example.test', 'Made Up', 'Long-Enough-Pass-42!', 'user');
  await approveUser(user.userId);
  for (let round = 0; round < 2; round++) {
    for (let i = 0; i < 4; i++) assert.equal(await tryLogin('member@example.test', 'wrong', '192.0.2.11'), 401);
    assert.equal(await tryLogin('member@example.test', 'Long-Enough-Pass-42!', '192.0.2.11'), 200);
  }
});

test('reset code: a burst of wrong guesses still kills it, and the right code works once', async () => {
  const code = await createResetCode('a@example.test');
  const wrong = code === '000000' ? '000001' : '000000';
  for (let i = 0; i < 5; i++) assert.equal(await verifyResetCode('a@example.test', wrong), false);
  assert.equal(await verifyResetCode('a@example.test', code), false);
  const next = await createResetCode('a@example.test');
  const results = await Promise.all(Array.from({ length: 10 }, () => verifyResetCode('a@example.test', next)));
  assert.equal(results.filter(Boolean).length, 1);
});
