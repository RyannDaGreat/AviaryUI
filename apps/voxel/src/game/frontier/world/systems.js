/**
 * Runs the Frontier's systems for one frame so that one system's failure does not stop the ones after it. A failure is not hidden: it is
 * reported loudly, once for each cause (the system and the message), then the frame goes on.
 *
 * Glossary: step = [name, function] one system's update of a frame; cause = a system name plus an error message (the same cause repeats
 * every frame until the bug is fixed, so it is reported once).
 */

/**
 * Command. The loud report of a failed system: the error goes to the console with the system's name and is thrown again from a timer, so
 * it reaches the page's uncaught-error handler (the overlay, the headless page-error count) without cutting the frame short.
 *
 * @param {string} name - the system that failed @param {Error} error
 * @example reportLoudly("wayfarers", new Error("no open cell")) // console.error("frontier wayfarers failed:", error), then throws from a timer
 */
export function reportLoudly(name, error) {
  console.error(`frontier ${name} failed:`, error);
  setTimeout(() => { throw error; });
}

/**
 * Command. Runs every step in order. A step that throws does not stop the others; its error goes to `report` once per cause (`seen` keeps the causes already reported).
 *
 * @param {Array<[string, () => void]>} steps - [system name, run it]
 * @param {Set<string>} seen - causes reported so far, added to here
 * @param {(name: string, error: Error) => void} [report] - what to do with a new cause (default: reportLoudly)
 * @returns {number} how many steps threw (reported or not)
 * @example
 * const seen = new Set(), log = [];
 * runSteps([["a", () => { throw new Error("x"); }], ["b", () => log.push("b ran")]], seen, (name, e) => log.push(name + ": " + e.message)); // 1; log is ["a: x", "b ran"]
 * runSteps([["a", () => { throw new Error("x"); }]], seen, () => log.push("again")); // 1; log is unchanged: the cause "a: x" was reported already
 */
export function runSteps(steps, seen, report = reportLoudly) {
  let failed = 0;
  for (const [name, run] of steps) {
    try { run(); } catch (error) {
      failed++;
      const cause = `${name}: ${error?.message ?? error}`;
      if (!seen.has(cause)) { seen.add(cause); report(name, error); }
    }
  }
  return failed;
}
