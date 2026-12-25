import { r2Del, r2GetTagged, r2PutIfTag } from './r2';
import { countTry } from './limits';

const WINDOW_MS = 15 * 60 * 1000;
const PREFIX = 'health-app/rate-limit/tries/';

const fileFor = (id: string, namespace: string) =>
  `${PREFIX}${`${namespace}_${id}`.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80)}.json`;

/** Counts one try and throws "Too many requests..." once there have been `max` in the window. */
export async function countAttempt(id: string, max: number, namespace: string, windowMs = WINDOW_MS): Promise<void> {
  const seconds = await countTry({ get: r2GetTagged, put: r2PutIfTag }, fileFor(id, namespace), max, windowMs);
  if (seconds) throw new Error(`Too many requests. Try again in ${seconds} seconds.`);
}

/** Forgets the count after a success, so only failures add up. */
export async function clearAttempts(id: string, namespace: string): Promise<void> {
  await r2Del(fileFor(id, namespace));
}
