import { defineConfig } from 'vite'
import { svelte } from '@sveltejs/vite-plugin-svelte'

// Editor surfaces (canvas, thumbnails) are pointer-driven by design; keep real warnings, drop style-only a11y/deprecation noise.
const QUIET = new Set(['class_directive_deprecated', 'const_tag_deprecated', 'action_deprecated'])

export default defineConfig({
  base: './',
  plugins: [
    svelte({
      onwarn(warning, defaultHandler) {
        if (warning.code && (warning.code.startsWith('a11y') || QUIET.has(warning.code))) return
        defaultHandler(warning)
      }
    })
  ],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    chunkSizeWarningLimit: 2500,
    assetsInlineLimit: 0
  }
})
