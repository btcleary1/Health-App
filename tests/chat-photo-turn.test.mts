// On the turn a photo arrives, the chat may read records but must not save, delete or open anything, even
// if the AI asks to. The AI and storage are made-up stand-ins. Run: npm run test:unit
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

type Sent = { tools: { name: string }[] };
const sent: Sent[] = [];
const message = (content: object[], stop_reason: string) => new Response(JSON.stringify({
  id: 'msg_test', type: 'message', role: 'assistant', model: 'test', content, stop_reason, stop_sequence: null,
  usage: { input_tokens: 1, output_tokens: 1 },
}), { headers: { 'content-type': 'application/json' } });
// The made-up AI tries to save a note straight away, then answers in words.
globalThis.fetch = (async (_url: unknown, init?: { body?: unknown }) => {
  sent.push(JSON.parse(String(init?.body)));
  return sent.length % 2 === 1
    ? message([{ type: 'tool_use', id: 'tu_1', name: 'add_note', input: { text: 'Made-up note from a photo' } }], 'tool_use')
    : message([{ type: 'text', text: 'That looks like a visit summary. Save it?' }], 'end_turn');
}) as typeof fetch;
delete process.env.TURNSTILE_SECRET_KEY;
delete process.env.RESEND_API_KEY;
process.env.SESSION_SECRET = 'test-only';
process.env.ANTHROPIC_API_KEY = 'test-key-not-real';

const register = await import('../app/api/auth/register/route');
const chat = await import('../app/api/health-chat/route');

test('a photo turn offers read-only tools and saves nothing', async () => {
  const res = await register.POST(new NextRequest('https://app.test/api/auth/register', {
    method: 'POST', body: JSON.stringify({ email: 'owner@example.com', name: 'Pat Smith', password: 'Long-Enough-Pass-42!', agreed: true, healthConsent: true }),
  }));
  const cookie = (res.headers.get('set-cookie') ?? '').split(';')[0];

  const say = async (content: string, photo?: object) => (await chat.POST(new NextRequest('https://app.test/api/health-chat', {
    method: 'POST', headers: { cookie }, body: JSON.stringify({ messages: [{ role: 'user', content, photo }] }),
  }))).json();
  const saved = () => [...files.values()].some((v) => v.includes('Made-up note from a photo'));

  const reply = await say("Here's a photo of a medical record.", { mediaType: 'image/jpeg', data: '/9j/4AAQ' });

  assert.deepEqual(sent[0].tools.map((t) => t.name).sort(), ['get_analysis', 'get_records']);
  assert.deepEqual(reply.actions, []);
  assert.ok(!saved(), 'nothing was saved');

  // The same request without a photo does save, so the check above is a real one.
  await say('Please save that note about my visit.');
  assert.ok(saved());
});
