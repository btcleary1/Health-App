import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_PHOTO_CHARS, parsePhoto } from '../lib/chat-photo';

test('chat photos: only a reasonably sized JPEG is accepted', () => {
  assert.ok(parsePhoto({ mediaType: 'image/jpeg', data: '/9j/4AAQ' }));
  for (const bad of [null, {}, { mediaType: 'image/png', data: '/9j/4AAQ' }, { mediaType: 'image/jpeg', data: 'JVBERi0x' }, { mediaType: 'image/jpeg', data: '/9j/ <x>' }, { mediaType: 'image/jpeg', data: '/9j/' + 'A'.repeat(MAX_PHOTO_CHARS) }]) {
    assert.equal(parsePhoto(bad), null);
  }
});
