/**
 * The .penguinaudio project file: a zip (fflate) holding
 *   project.json         every field of the Project, with each clip's `channels` replaced by an `audio` reference
 *   audio/t<T>c<C>.f32   one entry per clip: raw little-endian float32, planar (all of channel 0, then channel 1, ...)
 *
 * Raw float32 is exact for any audio the editor holds (it is the in-memory format), so save -> load is bit exact.
 * Entries are deflated at DEFLATE_LEVEL: float audio barely compresses, so the fastest level is used. It still
 * shrinks silence and digital-zero regions to almost nothing. Measured on 60 s of stereo 48 kHz (node 24): level 0
 * (store) 61 ms / 23.0 MB, level 1 825 ms / 21.0 MB, level 6 942 ms / 21.0 MB. Deflate is the slow part, so the UI
 * should call saveProjectAsync / loadProjectAsync: fflate runs them in Web Workers and the page stays responsive.
 *
 * project.json fields the app does not know are kept as they are (tracks, clips and labels are spread, not picked),
 * so a newer UI can add fields without a format change.
 */

import {strFromU8, strToU8, unzip, unzipSync, zip, zipSync} from 'fflate';

export const PROJECT_VERSION = 1; // bump when a change would make older apps misread a file
export const PROJECT_EXTENSION = 'penguinaudio';
export const PROJECT_MIME = 'application/x-penguin-audio';
export const PROJECT_FILE_TYPE = {description: 'Penguin Audio project', accept: {[PROJECT_MIME]: ['.' + PROJECT_EXTENSION]}};
const FORMAT_ID = 'penguin-audio'; // project.json "format" field: tells our files from other zips
const PROJECT_JSON = 'project.json';
const DEFLATE_LEVEL = 1; // fastest deflate; levels 6-9 save only a few % more on float audio at several times the time
const ZIP_MAGIC = [0x50, 0x4b, 0x03, 0x04]; // "PK\3\4", a zip local file header
const FLOAT32_BYTES = 4;

const IS_LITTLE_ENDIAN = new Uint8Array(Float32Array.of(1).buffer)[3] === 0x3f;
if (!IS_LITTLE_ENDIAN) throw new Error('project-file.js assumes a little-endian platform (every browser platform is)');

/**
 * Pure function. Planar float32 bytes of a clip's channels.
 *
 * @param {Float32Array[]} channels [C][N]
 * @returns {Uint8Array} [C * N * 4]
 *
 * @example
 * channelsToBytes([Float32Array.of(1)]) // Uint8Array [0, 0, 128, 63]
 */
export function channelsToBytes(channels) {
  const out = new Float32Array(channels.reduce((sum, ch) => sum + ch.length, 0));
  let offset = 0;
  for (const ch of channels) {
    out.set(ch, offset);
    offset += ch.length;
  }
  return new Uint8Array(out.buffer);
}

/**
 * Pure function. Splits planar float32 bytes into channels (copies, so the arrays own aligned buffers).
 *
 * @param {Uint8Array} bytes  [C * N * 4]
 * @param {number} numChannels
 * @param {number} length     N
 * @returns {Float32Array[]}  [C][N]
 *
 * @example
 * bytesToChannels(Uint8Array.of(0, 0, 128, 63, 0, 0, 0, 191), 2, 1) // [Float32Array [1], Float32Array [-0.5]]
 */
export function bytesToChannels(bytes, numChannels, length) {
  const channelBytes = length * FLOAT32_BYTES;
  return Array.from({length: numChannels}, (_, c) => {
    const start = bytes.byteOffset + c * channelBytes;
    return new Float32Array(bytes.buffer.slice(start, start + channelBytes));
  });
}

/**
 * Pure function. The zip entries of a project: project.json plus one planar float32 entry per clip.
 *
 * @param {import('../types.js').Project} project
 * @returns {Record<string, [Uint8Array, {level: number}]>}  fflate zip input
 *
 * @example
 * Object.keys(projectEntries(project)) // ['audio/t0c0.f32', 'audio/t0c1.f32', 'audio/t1c0.f32', 'project.json']
 */
export function projectEntries(project) {
  const files = {};
  const tracks = project.tracks.map((track, t) => ({
    ...track,
    clips: track.clips.map(({channels, ...clip}, c) => {
      const path = `audio/t${t}c${c}.f32`;
      files[path] = [channelsToBytes(channels), {level: DEFLATE_LEVEL}];
      return {...clip, audio: {path, channels: channels.length, length: channels[0].length}};
    }),
  }));
  const json = {...project, format: FORMAT_ID, version: PROJECT_VERSION, tracks};
  files[PROJECT_JSON] = [strToU8(JSON.stringify(json, null, 1)), {level: DEFLATE_LEVEL}];
  return files;
}

/**
 * Pure function (reads the clock for zip entry dates). Serializes a project to .penguinaudio bytes, blocking.
 *
 * @param {import('../types.js').Project} project
 * @returns {Uint8Array} zip bytes
 *
 * @example
 * const bytes = saveProject(project); // 2 stereo clips of 10 s at 48 kHz -> about 7 MB
 * loadProject(bytes)                  // deep-equal to project, bit exact audio
 */
export function saveProject(project) {
  return zipSync(projectEntries(project));
}

/**
 * Command (runs deflate in Web Workers). Same bytes as saveProject without blocking the page.
 *
 * @param {import('../types.js').Project} project
 * @returns {Promise<Uint8Array>}
 */
export function saveProjectAsync(project) {
  return new Promise((resolve, reject) => {
    // consume: the entry buffers were made by projectEntries just now, so workers may take them without copying
    zip(projectEntries(project), {consume: true}, (err, data) => (err ? reject(err) : resolve(data)));
  });
}

/**
 * Pure function. Reads .penguinaudio bytes back into a Project, blocking. Throws an Error with a clear message for
 * files that are not projects, are damaged, or come from a newer version of the app.
 *
 * @param {Uint8Array} bytes
 * @returns {import('../types.js').Project}
 *
 * @example
 * loadProject(saveProject(project)).tracks[0].clips[0].channels // the same samples as in project
 * loadProject(new Uint8Array(10)) // throws Error('Not a Penguin Audio project: the file is not a zip archive')
 */
export function loadProject(bytes) {
  checkZipMagic(bytes);
  let files;
  try {
    files = unzipSync(bytes);
  } catch (err) {
    throw damagedZip(err);
  }
  return projectFromEntries(files);
}

/**
 * Command (runs inflate in Web Workers). Same result and errors as loadProject without blocking the page.
 *
 * @param {Uint8Array} bytes
 * @returns {Promise<import('../types.js').Project>}
 */
export function loadProjectAsync(bytes) {
  return new Promise((resolve, reject) => {
    checkZipMagic(bytes); // a throw inside the executor rejects the promise
    unzip(bytes, (err, files) => {
      if (err) return reject(damagedZip(err));
      try {
        resolve(projectFromEntries(files));
      } catch (validationError) {
        reject(validationError); // hand validation errors to the promise instead of throwing inside fflate's callback
      }
    });
  });
}

/**
 * Pure function. Throws unless the bytes start with a zip local file header.
 *
 * @param {Uint8Array} bytes
 *
 * @example
 * checkZipMagic(saveProject(project)) // no error
 * checkZipMagic(new Uint8Array(4))    // throws Error('Not a Penguin Audio project: the file is not a zip archive')
 */
function checkZipMagic(bytes) {
  if (!ZIP_MAGIC.every((b, i) => bytes[i] === b)) throw new Error('Not a Penguin Audio project: the file is not a zip archive');
}

/**
 * Pure function. The Error for a zip fflate cannot read.
 *
 * @param {Error} err  fflate's error
 * @returns {Error}
 *
 * @example
 * damagedZip(new Error('invalid zip data')).message // 'Damaged Penguin Audio project: cannot unzip it (invalid zip data)'
 */
function damagedZip(err) {
  return new Error(`Damaged Penguin Audio project: cannot unzip it (${err.message})`, {cause: err});
}

/**
 * Pure function. Validates unzipped entries and rebuilds the Project.
 *
 * @param {Record<string, Uint8Array>} files
 * @returns {import('../types.js').Project}
 *
 * @example
 * projectFromEntries(unzipSync(saveProject(project))) // deep-equal to project
 */
export function projectFromEntries(files) {
  if (!files[PROJECT_JSON]) throw new Error(`Not a Penguin Audio project: the zip has no ${PROJECT_JSON}`);
  let json;
  try {
    json = JSON.parse(strFromU8(files[PROJECT_JSON]));
  } catch (err) {
    throw new Error(`Damaged Penguin Audio project: ${PROJECT_JSON} is not valid JSON (${err.message})`, {cause: err});
  }
  if (json?.format !== FORMAT_ID) throw new Error(`Not a Penguin Audio project: ${PROJECT_JSON} has no "format": "${FORMAT_ID}"`);
  if (!Number.isInteger(json.version) || json.version < 1) throw new Error(`Damaged Penguin Audio project: bad version ${JSON.stringify(json.version)}`);
  if (json.version > PROJECT_VERSION) throw new Error(`This project was saved by a newer Penguin Audio (file version ${json.version}; this app reads up to version ${PROJECT_VERSION}). Update the app to open it.`);
  if (!(json.sampleRate > 0)) throw new Error(`Damaged Penguin Audio project: bad sample rate ${JSON.stringify(json.sampleRate)}`);
  if (!Array.isArray(json.tracks) || !Array.isArray(json.labels)) throw new Error('Damaged Penguin Audio project: tracks or labels are missing');

  const {format, ...project} = json;
  project.tracks = json.tracks.map((track, t) => {
    if (!Array.isArray(track.clips)) throw new Error(`Damaged Penguin Audio project: track ${t + 1} has no clip list`);
    return {...track, clips: track.clips.map((clip, c) => loadClip(clip, files, `track ${t + 1} clip ${c + 1}`))};
  });
  return project;
}

/**
 * Pure function. Rebuilds one clip from its project.json entry and the zip's audio entry.
 *
 * @param {object} clip    project.json clip ({...fields, audio: {path, channels, length}})
 * @param {Record<string, Uint8Array>} files  unzipped entries
 * @param {string} where   e.g. 'track 1 clip 2', for error messages
 * @returns {import('../types.js').Clip}
 *
 * @example
 * loadClip({id: 'c1', start: 0, audio: {path: 'audio/t0c0.f32', channels: 1, length: 1}}, {'audio/t0c0.f32': Uint8Array.of(0, 0, 128, 63)}, 'track 1 clip 1')
 * // {id: 'c1', start: 0, channels: [Float32Array [1]]}
 */
function loadClip(clip, files, where) {
  const {audio, ...rest} = clip;
  if (!audio || typeof audio.path !== 'string') throw new Error(`Damaged Penguin Audio project: ${where} has no audio reference`);
  const data = files[audio.path];
  if (!data) throw new Error(`Damaged Penguin Audio project: ${where} audio "${audio.path}" is missing from the file`);
  const expected = audio.channels * audio.length * FLOAT32_BYTES;
  if (!(audio.channels >= 1) || data.length !== expected) throw new Error(`Damaged Penguin Audio project: ${where} audio "${audio.path}" has ${data.length} bytes, expected ${expected} (${audio.channels} ch x ${audio.length} samples)`);
  return {...rest, channels: bytesToChannels(data, audio.channels, audio.length)};
}
