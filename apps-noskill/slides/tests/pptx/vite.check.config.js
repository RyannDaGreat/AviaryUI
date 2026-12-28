// Verifies that pptx.js bundles for the browser: npx vite build --config tests/pptx/vite.check.config.js
export default {
  root: new URL('../../', import.meta.url).pathname,
  logLevel: 'info',
  build: {
    outDir: '/tmp/pptx-vite-check', emptyOutDir: true,
    lib: { entry: 'src/lib/pptx.js', formats: ['es'], fileName: 'pptx' }
  }
}
