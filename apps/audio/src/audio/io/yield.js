/**
 * Cooperative yielding, so long encodes on the main thread keep the UI alive.
 */

// One 60 Hz frame. Encoders work this long, then give the event loop a turn (input, paint, progress bar).
const FRAME_BUDGET_MS = 16;

/**
 * Command. Resolves on the next macrotask, so pending input and rendering run first.
 *
 * Uses scheduler.yield() where it exists (Chrome 129+). Else a MessageChannel message: unlike setTimeout(0) it is not
 * clamped to 4 ms after nesting and not throttled to 1 s in background tabs.
 *
 * @returns {Promise<void>}
 */
export function yieldToEventLoop() {
  if (globalThis.scheduler?.yield) return globalThis.scheduler.yield();
  return new Promise((resolve) => {
    const {port1, port2} = new MessageChannel();
    port1.onmessage = () => {
      port1.close();
      resolve();
    };
    port2.postMessage(null);
  });
}

/**
 * Command (reads the clock; the returned function yields to the event loop). Makes a function to call often in a
 * long loop: it yields only when the last yield was more than budgetMs ago, so short loops pay almost nothing.
 *
 * @param {number} [budgetMs] Work time between yields
 * @returns {() => Promise<void>}
 *
 * @example
 * const maybeYield = makeYielder();
 * for (const chunk of chunks) { work(chunk); await maybeYield(); }
 */
export function makeYielder(budgetMs = FRAME_BUDGET_MS) {
  let last = performance.now();
  return async () => {
    if (performance.now() - last < budgetMs) return;
    await yieldToEventLoop();
    last = performance.now();
  };
}
