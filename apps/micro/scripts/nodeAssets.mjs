/** Node-side asset loader: the same assets the browser fetches, read from src/compiler. Used by tests and the pack script. */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadAssetsFrom } from '../src/compiler/assetLoader.js';

export const APP_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const COMPILER_DIR = path.join(APP_ROOT, 'src/compiler');

/**
 * Pure function. Path of an asset on disk.
 *
 * @param {string} name - 'pack' or a tool name such as 'cc1plus'
 * @returns {string}
 *
 * @example assetPath('pack') // '<app>/src/compiler/assets/toolchain.pack.gz'
 */
export const assetPath = (name) => (name === 'pack' ? path.join(COMPILER_DIR, 'assets/toolchain.pack.gz') : path.join(COMPILER_DIR, 'tools', `${name}.wasm.gz`));

/**
 * Command (reads files, compiles wasm). Loads the shipped toolchain for headless use.
 *
 * @returns {Promise<{pack:Uint8Array, modules:Object<string, WebAssembly.Module>}>}
 *
 * @example const assets = await loadNodeAssets()
 */
export const loadNodeAssets = () => loadAssetsFrom(async (name) => new Uint8Array(await readFile(assetPath(name))));
