// The media pool's reactive counter. engine/media.js is plain JS (no runes), so its `pool.version` getter reads this $state:
// a component or effect that reads pool.version re-runs when an async load (a decoded file, a seek, a thumbnail) finishes.
export const mediaState = $state({version: 0});
