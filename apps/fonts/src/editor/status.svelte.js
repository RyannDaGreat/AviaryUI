/**
 * What the app shell shows about the editor: whether a font is open, whether it has unsaved changes, and its name.
 * Runes live in this `.svelte.js` module; `api.js` re-exports it.
 */
export const editorStatus = $state({hasFont: false, dirty: false, name: ""});
