// Session files: one zip holding the transcript, metadata and (optionally) the original media.
import { zipSync, unzipSync, strToU8, strFromU8 } from 'fflate';

export const SESSION_EXTENSION = '.ptsession';
/** Vendor MIME type for session files; "+zip" tells tools what the container is. */
export const SESSION_MIME_TYPE = 'application/vnd.penguin-transcribe.session+zip';

const SESSION_FORMAT = 'penguin-transcribe-session';
const SESSION_VERSION = 1; // bump when session.json changes shape; unpackSession refuses other versions
const SESSION_JSON_PATH = 'session.json';
const MEDIA_FOLDER = 'media/';
const JSON_DEFLATE_LEVEL = 6; // zlib's default trade-off between size and speed
const MEDIA_DEFLATE_LEVEL = 0; // store only: audio/video is already compressed, deflate would waste time
const FALLBACK_MEDIA_NAME = 'media';

/**
 * Pure function. Makes a file name safe as a single zip entry name on every OS: replaces path
 * separators, characters Windows forbids and control characters with "_", and drops leading dots.
 *
 * @param {string} name - Original file name
 * @returns {string}
 *
 * @example sanitizeFileName('../My Talk: part 1?.mp4') // '_My Talk_ part 1_.mp4'
 * @example sanitizeFileName('インタビュー.m4a') // 'インタビュー.m4a'
 * @example sanitizeFileName('...') // 'media'
 */
export function sanitizeFileName(name) {
  // eslint-disable-next-line no-control-regex
  const safe = name.replace(/[/\\:*?"<>|\u0000-\u001f]/g, '_').replace(/^\.+/, '');
  return safe || FALLBACK_MEDIA_NAME;
}

/**
 * Near-pure function (zip entries carry the current time as their modification time).
 * Packs a session into a zip archive.
 *
 * @param {{transcript: any, meta: object, media: {name: string, type: string, bytes: Uint8Array}|null}} session
 *   transcript: any JSON-serializable value; meta: app version, title, language, model, device...
 * @returns {Uint8Array} Zip bytes with `session.json` and, when media is given, `media/<sanitized name>`
 *
 * @example
 * const zip = packSession({transcript: {segments: []}, meta: {title: 'Talk'}, media: {name: 'talk.mp3', type: 'audio/mpeg', bytes}});
 * unpackSession(zip).media.name // 'talk.mp3'
 */
export function packSession({ transcript, meta, media }) {
  const mediaPath = media && MEDIA_FOLDER + sanitizeFileName(media.name);
  const record = {
    format: SESSION_FORMAT,
    version: SESSION_VERSION,
    meta,
    transcript,
    media: media && { name: media.name, type: media.type, path: mediaPath },
  };
  const entries = { [SESSION_JSON_PATH]: [strToU8(JSON.stringify(record)), { level: JSON_DEFLATE_LEVEL }] };
  if (media) entries[mediaPath] = [media.bytes, { level: MEDIA_DEFLATE_LEVEL }];
  return zipSync(entries);
}

/**
 * Pure function. Unpacks a session zip made by packSession.
 *
 * @param {Uint8Array} bytes - Zip bytes
 * @returns {{meta: object, transcript: any, media: {name: string, type: string, bytes: Uint8Array}|null}}
 * @throws {Error} When the bytes are not a zip, lack session.json, have the wrong format string,
 *   an unsupported version, or name a media entry that is missing
 *
 * @example
 * unpackSession(packSession({transcript: {segments: []}, meta: {title: 'Talk'}, media: null}))
 * // {meta: {title: 'Talk'}, transcript: {segments: []}, media: null}
 */
export function unpackSession(bytes) {
  let files;
  try {
    files = unzipSync(bytes);
  } catch (cause) {
    throw new Error('Not a Penguin Transcribe session: the file is not a zip archive', { cause });
  }
  if (!files[SESSION_JSON_PATH]) throw new Error(`Not a Penguin Transcribe session: ${SESSION_JSON_PATH} is missing`);

  let record;
  try {
    record = JSON.parse(strFromU8(files[SESSION_JSON_PATH]));
  } catch (cause) {
    throw new Error(`Broken Penguin Transcribe session: ${SESSION_JSON_PATH} is not valid JSON`, { cause });
  }
  if (record?.format !== SESSION_FORMAT) {
    throw new Error(`Not a Penguin Transcribe session: format is ${JSON.stringify(record?.format)}, expected "${SESSION_FORMAT}"`);
  }
  if (record.version !== SESSION_VERSION) {
    throw new Error(`Unsupported session version ${JSON.stringify(record.version)}; this app reads version ${SESSION_VERSION}`);
  }

  let media = null;
  if (record.media) {
    const mediaBytes = files[record.media.path];
    if (!mediaBytes) throw new Error(`Broken Penguin Transcribe session: media file ${record.media.path} is missing`);
    media = { name: record.media.name, type: record.media.type, bytes: mediaBytes };
  }
  return { meta: record.meta, transcript: record.transcript, media };
}
