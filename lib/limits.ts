// Counting tries so that requests arriving at the same moment can't all slip under a limit (Cleary suite
// baseline: attempt limits). Every count is written only if nobody else wrote first (conditional write);
// a loser reads again. Storage is passed in, so tests/limits.test.mts can check this without R2.

export type Tagged<T> = { value: T | null; tag: string | null };
export type SwapStore<T> = {
  get: (key: string) => Promise<Tagged<T>>;
  put: (key: string, value: T, tag: string | null) => Promise<boolean>;
};

export type Attempts = { count: number; windowStart: number };
export type Guessable = { expiresAt: number; attempts?: number };

export const RESET_TRIES = 5;
const ROUNDS = 6;
const BUSY_SECONDS = 5;

const pause = (round: number) => new Promise((r) => setTimeout(r, round * 40 + Math.random() * 60));

// A write that fails (someone else won, or storage throttled a burst on one key) is never a free try.
async function swapped<T>(store: SwapStore<T>, key: string, value: T, tag: string | null): Promise<boolean> {
  try {
    return await store.put(key, value, tag);
  } catch (err) {
    console.error('Storage error saving a try count:', err);
    return false;
  }
}

// Counts one try. Returns 0 if allowed, or the seconds to wait.
export async function countTry(store: SwapStore<Attempts>, key: string, max: number, windowMs: number): Promise<number> {
  for (let round = 0; round < ROUNDS; round++) {
    const { value, tag } = await store.get(key);
    const now = Date.now();
    const live = value && now - value.windowStart <= windowMs ? value : null;
    if (live && live.count >= max) return Math.max(1, Math.ceil((live.windowStart + windowMs - now) / 1000));
    const next = live ? { ...live, count: live.count + 1 } : { count: 1, windowStart: now };
    if (await swapped(store, key, next, tag)) return 0;
    await pause(round);
  }
  return BUSY_SECONDS; // too busy to count: refuse rather than let it through
}

// Spends one guess at a reset code before saying whether it was right. A right code works once.
export async function spendGuess<R extends Guessable>(store: SwapStore<R>, key: string, matches: (rec: R) => boolean): Promise<'ok' | 'wrong' | 'used-up'> {
  for (let round = 0; round < ROUNDS; round++) {
    const { value, tag } = await store.get(key);
    if (!value || Date.now() > value.expiresAt) return 'wrong';
    const used = value.attempts ?? 0;
    if (used >= RESET_TRIES) return 'used-up';
    const ok = matches(value);
    if (await swapped(store, key, { ...value, attempts: ok ? RESET_TRIES : used + 1 }, tag)) return ok ? 'ok' : 'wrong';
    await pause(round);
  }
  return 'wrong';
}
