// Solid kernel loader (manifold-3d compiled to WASM, bundled by Vite).
let K = null;
let loading = null;

export function setKernel(k) { K = k; }
export function getKernel() {
  if (!K) throw new Error('Solid kernel is not loaded yet');
  return K;
}

export async function initKernel() {
  if (K) return K;
  if (!loading) {
    loading = (async () => {
      const [{ default: Module }, wasmMod] = await Promise.all([
        import('manifold-3d'),
        import('manifold-3d/manifold.wasm?url'),
      ]);
      const url = wasmMod.default;
      const wasm = await Module({ locateFile: (f) => (f.endsWith('.wasm') ? url : f) });
      wasm.setup();
      K = wasm;
      return K;
    })();
  }
  return loading;
}
