/** The words of a freeze report: for the console, the clipboard and the banner. All pure. */

const SECOND = 1000;

/**
 * Pure function. Milliseconds as "12.3 s".
 *
 * @param {number} ms
 * @returns {string}
 *
 * @example seconds(5234) // "5.2 s"
 */
export const seconds = ms => `${(ms / SECOND).toFixed(1)} s`;

/**
 * Pure function. The one line the banner and the console say.
 *
 * @param {{phase: string, stalledMs: number, recovered: boolean, ctx: object|null}} r - a report (detector.js buildReport) with `at`
 * @returns {string}
 *
 * @example headline({phase: "creatures", stalledMs: 31000, recovered: false, ctx: {world: "Demo", pos: [10, 64, -3]}}) // "The game froze in creatures for 31.0 s and never came back, in Demo at 10, 64, -3."
 */
export function headline(r) {
  const place = r.ctx ? `, in ${r.ctx.world ?? "no world"}${r.ctx.pos ? ` at ${r.ctx.pos.join(", ")}` : ""}` : "";
  return `The game froze in ${r.phase} for ${seconds(r.stalledMs)} ${r.recovered ? "and then came back" : "and never came back"}${place}.`;
}

/**
 * Pure function. The whole report as text to paste into a message: headline, version and seed, the page's last position, the phase trail (newest last) and the last events.
 *
 * @param {object} r - a report with `at` (ISO time) and `userAgent`
 * @returns {string}
 *
 * @example reportText({phase: "render", stalledMs: 6000, recovered: false, at: "2026-12-26T20:00:00Z", meta: {version: "2.3.21"}, ctx: null, trail: [{phase: "render", agoMs: 6000}], events: []}).split("\n")[0] // "The game froze in render for 6.0 s and never came back."
 */
export function reportText(r) {
  const lines = [headline(r), `Time: ${r.at}`, `Version: ${r.meta?.version ?? "?"}`, `Browser: ${r.userAgent ?? "?"}`];
  if (r.ctx) lines.push(`Where: ${JSON.stringify(r.ctx)}`);
  lines.push("Last steps (newest last):", ...r.trail.map(t => `  ${seconds(t.agoMs)} before the stall was noticed: ${t.phase}`));
  lines.push("Last events (newest last):", ...(r.events.length ? r.events.map(e => `  ${seconds(e.agoMs)} before: ${e.text}`) : ["  none"]));
  return lines.join("\n");
}
