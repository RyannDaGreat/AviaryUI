/**
 * UI state of the Playlist, Mixer and Inspector that is not part of the project: tool, snap, zoom, scroll, the clip
 * selection, the open automation editor, and which effect the inspector should show. Nothing here is saved or undone.
 */
export const view = $state({
  /** Playlist tool: "paint" (click paints, drag moves), "select", "split", "delete". */
  tool: "paint",
  /** Playlist snap id (playlistMath.js SNAPS). */
  snap: "beat",
  /** Playlist horizontal zoom in pixels per tick; fitted to the song when a project opens. */
  zoom: 0.1,
  /** Playlist scroll: pixels hidden left of and above the clip area. */
  scrollX: 0,
  scrollY: 0,
  /** Size in CSS pixels of the playlist's clip area (measured by the canvas component). */
  size: {width: 0, height: 0},
  /** Track row height as a fraction of one square (playlistMath.js ROW_SCALES). */
  rowScale: 0.75,
  /** Whether the playlist scrolls to keep the playhead in view while playing. */
  follow: true,
  /** Selected clip ids. */
  selection: [],
  /** Id of the automation clip open in the editor under the playlist, or null. */
  editorClipId: null,
  /** The effect the inspector should scroll to and highlight; `nonce` changes on every request, even for the same effect. */
  focus: {trackId: null, effectId: null, nonce: 0},
});

/**
 * Command. Ask the inspector to show an effect: it scrolls the effect's card into view and highlights it.
 *
 * @param {string} trackId - Mixer track id
 * @param {string} effectId - Effect id on that track
 */
export function focusEffect(trackId, effectId) {
  view.focus = {trackId, effectId, nonce: view.focus.nonce + 1};
}
