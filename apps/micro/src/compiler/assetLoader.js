/** Loads the toolchain assets (pack + 4 wasm tools) from any byte source: fetch in the browser, files in Node. */
import { gunzipIfNeeded } from './pack.js';
import { TOOL_NAMES } from './constants.js';

/** Asset names a byte source must answer: 'pack' and each tool name. */
export const ASSET_NAMES = ['pack', ...TOOL_NAMES];

/**
 * Command (reads assets through `readBytes`; compiles WebAssembly). Loads and prepares all toolchain assets.
 * The compiled modules can be posted to Workers and reused for every build.
 *
 * @param {(name:string) => Promise<Uint8Array>} readBytes - returns the (possibly gzipped) bytes of an asset
 * @returns {Promise<{pack:Uint8Array, modules:Object<string, WebAssembly.Module>}>}
 *
 * @example await loadAssetsFrom(async (name) => new Uint8Array(await (await fetch(urls[name])).arrayBuffer())) // {pack, modules: {cc1plus, ...}}
 */
export async function loadAssetsFrom(readBytes) {
  const [pack, ...modules] = await Promise.all(
    ASSET_NAMES.map(async (name) => {
      const bytes = await gunzipIfNeeded(await readBytes(name));
      return name === 'pack' ? bytes : WebAssembly.compile(bytes);
    }),
  );
  return { pack, modules: Object.fromEntries(TOOL_NAMES.map((name, i) => [name, modules[i]])) };
}
