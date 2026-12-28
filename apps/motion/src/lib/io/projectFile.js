// The .pmotion file: a zip holding project.json and media/<key> for each file media (video, audio, image bytes).
// Generator and music media store only their recipe in project.json: they are rebuilt on open.
import {zip, unzip, strToU8, strFromU8} from "fflate";
import {pool} from "../engine/media.js";
import {PROJECT_VERSION} from "../model/project.js";

export const PROJECT_EXTENSION = ".pmotion";
export const PROJECT_TYPES = [{description: "Penguin Motion project", accept: {"application/zip": [PROJECT_EXTENSION]}}];
const PROJECT_JSON = "project.json";
const JSON_LEVEL = 6, MEDIA_LEVEL = 0;  // deflate the JSON; store media as is (video, audio and images are already compressed)

/**
 * Pure function. The zip path of a file media's bytes.
 *
 * @param {string} key
 * @returns {string}
 *
 * @example mediaPath("blob-1a2b") // "media/blob-1a2b"
 */
export const mediaPath = key => `media/${key}`;

/**
 * Pure function. The file media of a project (those whose bytes go into the zip).
 *
 * @param {object} project
 * @returns {object[]}
 *
 * @example fileMedia({media: {a: {source: {type: "file", key: "k"}}, b: {source: {type: "music"}}}}).length // 1
 */
export const fileMedia = project => Object.values(project.media).filter(media => media.source.type === "file");

/**
 * Query (reads the media pool). Packs a project and its media bytes into a .pmotion zip.
 *
 * @param {object} project
 * @returns {Promise<Blob>}
 *
 * @example (await saveProject(app.project)).type // "application/zip"
 */
export async function saveProject(project) {
  const entries = {[PROJECT_JSON]: [strToU8(JSON.stringify(project)), {level: JSON_LEVEL}]};
  await Promise.all(fileMedia(project).map(async media => {
    const blob = pool.blob(media.source.key);
    if (!blob) throw new Error(`The bytes of "${media.name}" are missing`);
    entries[mediaPath(media.source.key)] = [new Uint8Array(await blob.arrayBuffer()), {level: MEDIA_LEVEL}];
  }));
  const bytes = await new Promise((resolve, reject) => zip(entries, (error, data) => error ? reject(error) : resolve(data)));
  return new Blob([bytes], {type: "application/zip"});
}

/**
 * Command (registers media bytes in the pool). Reads a .pmotion zip back into a project.
 *
 * @param {Blob} blob
 * @returns {Promise<object>} Project
 *
 * @example (await openProject(file)).name // "Neon Nights"
 */
export async function openProject(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const name = blob.name ?? "That file";
  const files = await new Promise((resolve, reject) => unzip(bytes, (error, data) => error ? reject(new Error(`"${name}" is not a Penguin Motion project (${error.message})`)) : resolve(data)));
  if (!files[PROJECT_JSON]) throw new Error(`"${name}" is not a Penguin Motion project (no ${PROJECT_JSON} inside)`);
  const project = JSON.parse(strFromU8(files[PROJECT_JSON]));
  if (!(project.version <= PROJECT_VERSION)) throw new Error(`Project version ${project.version} is newer than this app (${PROJECT_VERSION})`);
  for (const media of fileMedia(project)) {
    const bytes = files[mediaPath(media.source.key)];
    if (!bytes) throw new Error(`The file has no bytes for "${media.name}"`);
    pool.setBlob(media.source.key, new Blob([bytes], {type: media.source.mime}));
  }
  return project;
}
