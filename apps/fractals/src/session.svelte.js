/**
 * Interface state that is not part of a saved scene: which panel is open, dialogs, notices, and the handle to the
 * running engine. `handles` is plain (not reactive): it holds objects, not values the interface renders.
 */
export const session = $state({
  tab: "fractal",          // inspector section
  timeline: true,          // timeline pane shown
  notice: "",              // short message in the status bar (errors included)
  noticeIsError: false,
  backend: "",             // "webgl2" or "webgpu", once the renderer is up
  backendNote: "",         // why WebGPU is not used, when it is not
  exportKind: null,        // "image" or "video" while that dialog is open
  selectedKey: -1,         // selected keyframe index
  loading: true,           // first shader compile in progress
  fatal: "",               // renderer could not start
});

export const handles = {engine: null, canvas: null, restart: null};

let noticeTimer = 0;
const NOTICE_MS = 6000;  // how long a plain notice stays in the status bar; errors stay until replaced

/**
 * Command. Shows a message in the status bar. Errors stay; plain notices fade after a few seconds.
 *
 * @param {string} text - Message in plain words
 * @param {boolean} [isError] - Keep it until replaced
 */
export function notify(text, isError = false) {
  session.notice = text;
  session.noticeIsError = isError;
  clearTimeout(noticeTimer);
  if (!isError) noticeTimer = setTimeout(() => { session.notice = ""; }, NOTICE_MS);
}
