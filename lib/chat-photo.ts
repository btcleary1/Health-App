// A photo attached to a chat message (for example a medical record). It is sent to the AI to be read and
// is never stored by the app: it lives in the browser tab with the rest of the chat.

export type ChatPhoto = { mediaType: 'image/jpeg'; data: string };

export const MAX_PHOTO_CHARS = 3_000_000; // base64 length, about 2.2 MB
export const PHOTO_ONLY_TEXT = "Here's a photo of a medical record.";

// The browser always re-encodes to JPEG (which drops location data), so nothing else is accepted.
export function parsePhoto(v: unknown): ChatPhoto | null {
  const p = v as { mediaType?: unknown; data?: unknown } | null | undefined;
  if (!p || p.mediaType !== 'image/jpeg' || typeof p.data !== 'string') return null;
  if (p.data.length > MAX_PHOTO_CHARS || !p.data.startsWith('/9j/') || !/^[A-Za-z0-9+/]+={0,2}$/.test(p.data)) return null;
  return { mediaType: 'image/jpeg', data: p.data };
}
