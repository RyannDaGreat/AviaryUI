const MANIFEST = './previews/previews.json';  // written by scripts/previews.mjs next to the screenshots

/**
 * Query. The preview manifest written by scripts/previews.mjs, or null when no preview run has happened yet (404).
 * Any other failure throws, naming the status.
 *
 * @returns {Promise<{generated: string, apps: Object<string, {built: boolean, preview?: string, thumb?: string, width?: number, thumbWidth?: number, captured?: string}>}|null>}
 *
 * @example await loadPreviewManifest()  // {generated: '2026-12-21T…', apps: {beats: {built: true, preview: 'beats.png', thumb: 'beats.thumb.webp', …}}}
 */
export async function loadPreviewManifest() {
  const response = await fetch(MANIFEST, {cache: 'no-store'});
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Could not load ${MANIFEST}: HTTP ${response.status}`);
  return response.json();
}

/**
 * Pure function. What a card shows for one app: whether it links to a built app, and its preview image sources.
 * Without a manifest (no preview run yet) the app counts as built and has no preview, so its card links and shows the
 * placeholder.
 *
 * @param {string} id - App id
 * @param {object|null} manifest - loadPreviewManifest() result
 * @returns {{built: boolean, src: string|null, srcset: string|null}}
 *
 * @example previewOf('beats', {apps: {beats: {built: true, preview: 'beats.png', thumb: 'beats.thumb.webp', width: 1600, thumbWidth: 800, captured: '1'}}})
 *   // {built: true, src: './previews/beats.thumb.webp?v=1', srcset: './previews/beats.thumb.webp?v=1 800w, ./previews/beats.png?v=1 1600w'}
 * @example previewOf('cad', {apps: {cad: {built: false}}})  // {built: false, src: null, srcset: null}
 * @example previewOf('cad', null)  // {built: true, src: null, srcset: null}
 */
export function previewOf(id, manifest) {
  if (!manifest) return {built: true, src: null, srcset: null};
  const entry = manifest.apps[id] ?? {built: false};
  if (!entry.preview) return {built: entry.built, src: null, srcset: null};
  const url = file => `./previews/${file}?v=${encodeURIComponent(entry.captured)}`;  // a new capture is a new URL, so no stale cached screenshot
  const src = url(entry.thumb ?? entry.preview);
  return {built: entry.built, src, srcset: entry.thumb ? `${src} ${entry.thumbWidth}w, ${url(entry.preview)} ${entry.width}w` : null};
}
