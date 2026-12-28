import { app, assets, loadDeckObject, toast } from '../lib/store.svelte.js'

// Each demo module default-exports `build()` returning a full deck object (assets included).
// Metadata lives here so menus and the start screen do not need to load the heavy builders.
export const DEMOS = []

const loaders = {}
export function registerDemo(meta, build) {
  DEMOS.push(meta)
  loaders[meta.id] = build
}

export function buildDemo(id) {
  const b = loaders[id]
  if (!b) throw new Error('Unknown demo: ' + id)
  return b()
}

const cache = {}
/** a built deck for thumbnails (assets are registered in the global asset store) */
export function previewDeck(id) {
  if (!cache[id]) {
    const d = buildDemo(id)
    for (const k in d.assets || {}) assets[k] = d.assets[k]
    const { assets: _a, ...rest } = d
    cache[id] = rest
  }
  return cache[id]
}

export function openDemo(id) {
  if (app.mode === 'edit' && app.dirty && !confirm('Open the demo and discard unsaved changes to the current deck?')) return
  try {
    const deck = buildDemo(id)
    const meta = DEMOS.find((d) => d.id === id)
    loadDeckObject(deck, meta.name)
    app.dirty = false
    toast('Opened demo “' + meta.name + '”. Press F5 to present it.', 'ok', 3500)
  } catch (e) {
    console.error(e)
    toast('Could not open the demo: ' + e.message, 'error', 6000)
  }
}
