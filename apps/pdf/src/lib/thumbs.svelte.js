/**
 * Page thumbnails: small renders, made one at a time in the background and cached per page picture (source page and
 * rotation), so the side pane, Organize, the minimap and the start screen share them.
 */
import {SvelteMap} from "svelte/reactivity";
import {thumbnailUrl} from "./render.js";

export const THUMB_PX = 360;  // longer side in device px: sharp at the largest tile (Organize) on a 2x screen
const urls = new SvelteMap();  // "src:index:rotate" → object URL
const queue = [];
let running = false;

/**
 * Pure function. The cache key of a page picture.
 * @param {object} page - Page
 * @returns {string}
 * @example thumbKey({src: "s1", index: 3, rotate: 90}) // "s1:3:90"
 */
export const thumbKey = page => `${page.src}:${page.index}:${page.rotate}`;

/** Command. Render queued thumbnails one by one, so they never crowd out the main view's renders for long. */
async function drain() {
  if (running) return;
  running = true;
  while (queue.length) {
    const {key, getPage, rotate} = queue.shift();
    if (urls.has(key)) continue;
    urls.set(key, await thumbnailUrl(await getPage(), rotate, THUMB_PX));
  }
  running = false;
}

/**
 * Command (queues a render on a miss). The thumbnail URL of a page, or null until it is ready; reactive.
 *
 * @param {object} doc - PdfDoc
 * @param {object} page - Page
 * @returns {string|null}
 */
export function thumbOf(doc, page) {
  const key = thumbKey(page);
  const url = urls.get(key);
  if (url) return url;
  if (!queue.some(item => item.key === key)) {
    queue.push({key, rotate: page.rotate, getPage: () => doc.pdfPage(page)});
    queueMicrotask(drain);
  }
  return null;
}
