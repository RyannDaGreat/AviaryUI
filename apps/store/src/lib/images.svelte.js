/**
 * Uploaded product images. A product lists image ids; the data URLs live in IndexedDB (no small quota, unlike
 * localStorage) and in the reactive `images` map once loaded.
 */
import {get, set, entries} from "idb-keyval";
import {hashString} from "../art/kit.js";
import {readAsDataUrl} from "./files.js";
import {notify} from "./state.svelte.js";

/** id -> data URL, for every image loaded or added in this session. */
export const images = $state({});

/** Command. Load every saved image into `images` (once at startup); a failure is reported in the status bar. */
export async function loadImages() {
  try { for (const [id, url] of await entries()) images[id] = url; }
  catch (error) { notify(`Could not read saved images: ${error.message}`, "error"); }  // IndexedDB blocked (private window): uploads still work this session
}

/**
 * Command. Store a data URL under its content hash and return the id (the same image twice gets the same id).
 *
 * Examples:
 *     await addImageUrl("data:image/png;base64,…")  // "img-1x2y3z"
 */
export async function addImageUrl(url) {
  const id = `img-${hashString(url).toString(36)}-${url.length.toString(36)}`;
  images[id] = url;
  await set(id, url);
  return id;
}

/** Command. Store an image File; returns its id. */
export async function addImageFile(file) {
  return addImageUrl(await readAsDataUrl(file));
}

/** Query. The data URL of an image id (from memory, else IndexedDB); null when unknown. */
export async function imageUrl(id) {
  return images[id] ?? (images[id] = await get(id)) ?? null;
}
