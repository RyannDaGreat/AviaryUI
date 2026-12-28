/**
 * Public compile API (main thread, browser). One module Worker per compile, terminated afterwards.
 * The toolchain assets are fetched on the first call and kept (compiled wasm modules are posted to each worker).
 */

/**
 * Command (spawns a Worker, loads assets on first use). Compiles sketch tabs to Intel HEX in the browser.
 * User-code errors resolve with `ok:false` and diagnostics; toolchain faults (failed asset fetch, worker crash) reject.
 *
 * @param {{files:{name:string, text:string}[], onStage?:(name:string)=>void}} job
 *   `files`: all tabs, e.g. [{name: 'sketch.ino', text}, {name: 'util.h', text}, {name: 'util.cpp', text}].
 *   `onStage`: called with "Preprocessing", "Compiling sketch.ino", "Assembling", "Linking", "Making HEX".
 * @returns {Promise<{ok:boolean, hex:string|null,
 *   diagnostics:{file:string|null, line:number, col:number, severity:'error'|'warning'|'note', message:string}[],
 *   log:string, stages:{name:string, ms:number}[],
 *   size:{flashUsed:number, flashMax:number, ramUsed:number, ramMax:number}|null}>}
 *
 * @example const r = await compileSketch({files: [{name: 'sketch.ino', text: 'void setup(){} void loop(){}'}], onStage: console.log}) // r.ok === true
 */
export async function compileSketch({ files, onStage = () => {} }) {
  const { getAssets } = await import('./assets.js');
  onStage('Loading toolchain');
  const assets = await getAssets();
  const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
  try {
    return await new Promise((resolve, reject) => {
      worker.addEventListener('message', ({ data }) => {
        if (data.type === 'stage') onStage(data.name);
        else if (data.type === 'result') resolve(data.result);
        else reject(Object.assign(new Error(data.message), { stack: data.stack }));
      });
      worker.addEventListener('error', (event) => reject(new Error(`Compiler worker failed: ${event.message || 'unknown error'}`)));
      worker.postMessage({ files, assets });
    });
  } finally {
    worker.terminate();
  }
}
