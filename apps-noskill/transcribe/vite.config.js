import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import fs from 'node:fs';
import path from 'node:path';

// SHARED WITH docs/transcribe (the published Penguin Transcribe app): the published site is size-capped (GitHub Pages, 1 GB),
// and this build used to carry its own copy of the Whisper models and the ONNX Runtime wasm (about 140 MB of byte-identical files).
// A production build now keeps neither: it loads them from ../../transcribe/ on the same site. docs/transcribe/models is built from
// apps/transcribe/public/models, which also holds the files only this app uses (whisper-tiny and the q4f16 decoder).
const MAIN_DOCS = path.resolve(import.meta.dirname, '../../docs/transcribe');
const SHARED_MODELS_PATH = '../../transcribe/models/';  // from this app's page (docs/noskill/transcribe/) to docs/transcribe/models/
const SHARED_ASSETS_PATH = '../../../transcribe/assets/';  // from this app's worker (docs/noskill/transcribe/assets/) to docs/transcribe/assets/

/** Query. Every file under a folder, as paths relative to it with "/" separators. */
const filesUnder = (folder) => fs.readdirSync(folder, { recursive: true, withFileTypes: true })
  .filter(entry => entry.isFile())
  .map(entry => path.relative(folder, path.join(entry.parentPath, entry.name)).split(path.sep).join('/'));

/** Query. True if both files exist and hold the same bytes. */
const sameBytes = (a, b) => fs.existsSync(a) && fs.existsSync(b) && fs.statSync(a).size === fs.statSync(b).size && fs.readFileSync(a).equals(fs.readFileSync(b));

/**
 * Command (build only). Deletes dist/models and the ONNX wasm files that are byte-identical to the ones in docs/transcribe, and points
 * the worker at those. Throws if a model file is missing or different there (the page would 404 at run time), so build apps/transcribe first.
 */
const shareWithMainTranscribe = () => {
  let outDir;
  return {
    name: 'share-with-main-transcribe',
    apply: 'build',
    configResolved(config) { outDir = path.resolve(config.root, config.build.outDir); },
    closeBundle() {
      const models = path.join(outDir, 'models');
      const different = filesUnder(models).filter(file => !sameBytes(path.join(models, file), path.join(MAIN_DOCS, 'models', file)));
      if (different.length) throw new Error(`docs/transcribe/models lacks or differs on: ${different.join(', ')} (build apps/transcribe first)`);
      fs.rmSync(models, { recursive: true });
      const assets = path.join(outDir, 'assets');
      const sharedWasm = fs.readdirSync(assets).filter(name => name.endsWith('.wasm') && sameBytes(path.join(assets, name), path.join(MAIN_DOCS, 'assets', name)));
      for (const worker of fs.readdirSync(assets).filter(name => name.startsWith('asr.worker') && name.endsWith('.js'))) {
        let code = fs.readFileSync(path.join(assets, worker), 'utf8');
        for (const name of sharedWasm) code = code.replaceAll('`' + name + '`', '`' + SHARED_ASSETS_PATH + name + '`');
        fs.writeFileSync(path.join(assets, worker), code);
      }
      for (const name of sharedWasm) fs.rmSync(path.join(assets, name));
      console.log(`share-with-main-transcribe: dist/models and ${sharedWasm.length} wasm file(s) now come from docs/transcribe`);
    },
  };
};

export default defineConfig(({ command }) => ({
  base: './',
  plugins: [svelte(), shareWithMainTranscribe()],
  define: { __MODELS_PATH__: JSON.stringify(command === 'build' ? SHARED_MODELS_PATH : 'models/') },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2022',
    chunkSizeWarningLimit: 3000,
  },
  worker: { format: 'es' },
  server: { host: '0.0.0.0', port: 49590, strictPort: true },
}));
