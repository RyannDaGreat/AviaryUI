import { test } from 'node:test';
import assert from 'node:assert/strict';
import { zipSync, unzipSync, strToU8, strFromU8 } from 'fflate';
import { packSession, unpackSession, sanitizeFileName, SESSION_EXTENSION, SESSION_MIME_TYPE } from './session.js';

const MEDIA_BYTES = Uint8Array.from({ length: 5000 }, (_, i) => (i * 37) % 256);
const SESSION = {
  transcript: { segments: [{ start: 0, end: 1.5, text: 'Hello penguins' }] },
  meta: { appVersion: '0.1.0', title: 'Talk', language: 'en', model: 'whisper-base', device: 'webgpu' },
  media: { name: '../My Talk: part 1?.mp3', type: 'audio/mpeg', bytes: MEDIA_BYTES },
};

/** Pure function. Zip bytes holding one session.json made from `record`. @example zipRecord({}) instanceof Uint8Array // true */
const zipRecord = (record) => zipSync({ 'session.json': strToU8(JSON.stringify(record)) });

test('constants', () => {
  assert.equal(SESSION_EXTENSION, '.ptsession');
  assert.match(SESSION_MIME_TYPE, /^application\/[\w.+-]+$/);
});

test('sanitizeFileName', () => {
  assert.equal(sanitizeFileName('../My Talk: part 1?.mp4'), '_My Talk_ part 1_.mp4');
  assert.equal(sanitizeFileName('インタビュー.m4a'), 'インタビュー.m4a');
  assert.equal(sanitizeFileName('...'), 'media');
});

test('round trip with media keeps everything and stores media uncompressed', () => {
  const zip = packSession(SESSION);
  assert.deepEqual(unpackSession(zip), { meta: SESSION.meta, transcript: SESSION.transcript, media: { name: SESSION.media.name, type: 'audio/mpeg', bytes: MEDIA_BYTES } });

  const entries = unzipSync(zip);
  assert.deepEqual(Object.keys(entries).sort(), ['media/_My Talk_ part 1_.mp3', 'session.json']);
  const record = JSON.parse(strFromU8(entries['session.json']));
  assert.equal(record.format, 'penguin-transcribe-session');
  assert.equal(record.version, 1);
  assert.deepEqual(record.media, { name: SESSION.media.name, type: 'audio/mpeg', path: 'media/_My Talk_ part 1_.mp3' });
  // Stored entries contain the raw bytes verbatim inside the archive.
  assert.ok(Buffer.from(zip).includes(Buffer.from(MEDIA_BYTES)), 'media should be stored, not deflated');
});

test('round trip without media', () => {
  const unpacked = unpackSession(packSession({ ...SESSION, media: null }));
  assert.deepEqual(unpacked, { meta: SESSION.meta, transcript: SESSION.transcript, media: null });
  assert.deepEqual(Object.keys(unzipSync(packSession({ ...SESSION, media: null }))), ['session.json']);
});

test('error cases', () => {
  assert.throws(() => unpackSession(strToU8('hello, not a zip')), /not a zip archive/);
  assert.throws(() => unpackSession(zipSync({ 'other.txt': strToU8('hi') })), /session\.json is missing/);
  assert.throws(() => unpackSession(zipSync({ 'session.json': strToU8('{oops') })), /not valid JSON/);
  assert.throws(() => unpackSession(zipRecord({ format: 'something-else', version: 1 })), /format is "something-else"/);
  assert.throws(() => unpackSession(zipRecord({ format: 'penguin-transcribe-session', version: 2 })), /Unsupported session version 2/);
  const missingMedia = { format: 'penguin-transcribe-session', version: 1, meta: {}, transcript: {}, media: { name: 'a.mp3', type: 'audio/mpeg', path: 'media/a.mp3' } };
  assert.throws(() => unpackSession(zipRecord(missingMedia)), /media file media\/a\.mp3 is missing/);
});
