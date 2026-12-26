// Bursts of simultaneous tries must not beat the attempt limits or the reset code's 5 guesses (lib/limits.ts).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { countTry, spendGuess, type Attempts, type SwapStore } from '../lib/limits';

console.error = () => {};

function memory<T>(start?: T, failWrites = false): SwapStore<T> {
  let value: T | null = start ?? null;
  let version = 0;
  const later = () => new Promise((r) => setTimeout(r, Math.random() * 5));
  return {
    async get() {
      await later();
      return { value, tag: value == null ? null : String(version) };
    },
    async put(_key, next, tag) {
      await later();
      if (failWrites) throw new Error('throttled');
      if (tag !== (value == null ? null : String(version))) return false;
      value = next;
      version++;
      return true;
    },
  };
}
const burst = <R>(n: number, f: () => Promise<R>) => Promise.all(Array.from({ length: n }, f));
const WINDOW = 15 * 60_000;
type Code = { code: string; expiresAt: number; attempts: number };
const code = () => memory<Code>({ code: '123456', expiresAt: Date.now() + WINDOW, attempts: 0 });

test('one at a time: exactly the limit gets through, then it says how long to wait', async () => {
  const s = memory<Attempts>();
  for (let i = 0; i < 5; i++) assert.equal(await countTry(s, 'k', 5, WINDOW), 0);
  const wait = await countTry(s, 'k', 5, WINDOW);
  assert.ok(wait > 890 && wait <= 900, `wait ${wait}`);
});

test('100 at once: never more than the limit', async () => {
  const s = memory<Attempts>();
  const allowed = (await burst(100, () => countTry(s, 'k', 5, WINDOW))).filter((w) => w === 0).length;
  assert.ok(allowed >= 1 && allowed <= 5, `allowed ${allowed}`);
});

test('an old window starts over, and a failed write is not a free try', async () => {
  assert.equal(await countTry(memory<Attempts>({ count: 5, windowStart: Date.now() - WINDOW - 1000 }), 'k', 5, WINDOW), 0);
  assert.ok((await countTry(memory<Attempts>(undefined, true), 'k', 5, WINDOW)) > 0);
});

test('reset code: 100 guesses at once check the code at most 5 times that count', async () => {
  const s = code();
  await burst(100, () => spendGuess(s, 'k', () => false));
  const spent = (await s.get('k')).value!.attempts;
  assert.ok(spent >= 1 && spent <= 5, `spent ${spent}`);
});

test('reset code: 5 wrong guesses kill it, and a right code sent 20 times at once works once', async () => {
  const w = code();
  for (let i = 0; i < 5; i++) assert.equal(await spendGuess(w, 'k', () => false), 'wrong');
  assert.equal(await spendGuess(w, 'k', () => true), 'used-up');
  const r = code();
  const results = await burst(20, () => spendGuess(r, 'k', (rec) => rec.code === '123456'));
  assert.equal(results.filter((x) => x === 'ok').length, 1);
});
