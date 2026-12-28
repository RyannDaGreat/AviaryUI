/*
 * Output batching for the runtime workers: a program may print thousands of lines a second, and one postMessage per line
 * would flood the page. Writes are joined (keeping stdout/stderr order) and posted at most once per frame. Because a busy
 * program never yields to the worker's event loop, the time check also runs on every write, so output still streams live.
 */

const FLUSH_INTERVAL_MS = 16;  // one frame at 60 Hz: output appears as fast as the page can draw it
const scheduleLater = setTimeout;  // captured before the JS worker wraps the timer functions to track a program's timers

/**
 * Command. Create a batcher that posts {type: "out", segments: [[stream, text], ...]} through `post`.
 *
 * @param {(message: object) => void} post
 * @returns {{write: (stream: "stdout" | "stderr", text: string) => void, flush: () => void}}
 */
export function createOutputBatcher(post) {
  let segments = [], lastPost = 0, scheduled = false;
  const flush = () => {
    scheduled = false;
    if (!segments.length) return;
    post({type: "out", segments});
    segments = [];
    lastPost = performance.now();
  };
  const write = (stream, text) => {
    if (!text) return;
    const last = segments.at(-1);
    if (last && last[0] === stream) last[1] += text; else segments.push([stream, text]);
    if (performance.now() - lastPost >= FLUSH_INTERVAL_MS) flush();
    else if (!scheduled) { scheduled = true; scheduleLater(flush, FLUSH_INTERVAL_MS); }
  };
  return {write, flush};
}
