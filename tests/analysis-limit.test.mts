import test from 'node:test';
import assert from 'node:assert/strict';
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { NextRequest, NextResponse } from 'next/server';

// In-memory storage and a made-up AI, so nothing leaves the test or costs money.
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
let aiCalls = 0;
globalThis.fetch = (async () => {
  aiCalls++;
  return Response.json({ id: 'm', type: 'message', role: 'assistant', model: 'made-up', content: [{ type: 'text', text: '{}' }], stop_reason: 'end_turn', usage: { input_tokens: 1, output_tokens: 1 } });
}) as typeof fetch;
process.env.SESSION_SECRET = 'test-only';
process.env.ANTHROPIC_API_KEY = 'test-not-real';

const { setSessionCookie } = await import('../lib/session');
const analysis = await import('../app/api/ai-analysis/route');

test('deep analysis: successful runs count, so the 11th from one network is refused', async () => {
  const signedIn = NextResponse.json({});
  setSessionCookie(signedIn, { userId: 'u1', email: 'a@example.test', name: 'A', role: 'user' });
  const cookie = signedIn.cookies.getAll().map((c) => `${c.name}=${c.value}`).join('; ');
  const run = () => analysis.POST(new NextRequest('https://app.test/api/ai-analysis', { method: 'POST', headers: { cookie, 'x-real-ip': '192.0.2.9', 'x-forwarded-for': '192.0.2.9' }, body: '{}' }));
  const codes: number[] = [];
  for (let i = 0; i < 11; i++) codes.push((await run()).status);
  assert.deepEqual(codes, [...Array(10).fill(200), 429]);
  assert.equal(aiCalls, 10);
});
