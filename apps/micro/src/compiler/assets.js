/**
 * Browser asset loader. Imported lazily by compile.js on the first Compile, so the ~4 MB of toolchain never
 * touches the app's main bundle. `?url` imports resolve to files next to the page (relative URLs, no CDN).
 */
import packUrl from './assets/toolchain.pack.gz?url';
import cc1plusUrl from './tools/cc1plus.wasm.gz?url';
import avrAsUrl from './tools/avr-as.wasm.gz?url';
import avrLdUrl from './tools/avr-ld.wasm.gz?url';
import objcopyUrl from './tools/avr-objcopy.wasm.gz?url';
import { loadAssetsFrom } from './assetLoader.js';

const URLS = { pack: packUrl, cc1plus: cc1plusUrl, 'avr-as': avrAsUrl, 'avr-ld': avrLdUrl, 'avr-objcopy': objcopyUrl };

/** Cached for the page's lifetime; a failed load is forgotten so the next Compile retries. */
let loading = null;

/**
 * Query (network). Fetches one asset's bytes; throws loudly on any HTTP failure.
 *
 * @param {string} name - 'pack' or a tool name
 * @returns {Promise<Uint8Array>}
 *
 * @example await fetchAsset('pack') // Uint8Array of the gzipped pack
 */
async function fetchAsset(name) {
  const response = await fetch(URLS[name]);
  if (!response.ok) throw new Error(`Could not load compiler asset '${name}' from ${URLS[name]}: HTTP ${response.status}`);
  return new Uint8Array(await response.arrayBuffer());
}

/**
 * Command (network, caches in a module variable). Loads the toolchain once per page.
 *
 * @returns {Promise<{pack:Uint8Array, modules:Object<string, WebAssembly.Module>}>}
 *
 * @example const {pack, modules} = await getAssets()
 */
export function getAssets() {
  loading ??= loadAssetsFrom(fetchAsset).catch((error) => {
    loading = null;
    throw error;
  });
  return loading;
}
