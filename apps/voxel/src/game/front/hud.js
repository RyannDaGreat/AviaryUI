/**
 * The mission panel of the Front: a small box at the top left while you are in the world: the mission's name and number, the current objective, its progress and the last
 * checkpoint note. Plain DOM over the canvas (no Svelte), like worlds/lowtide/hud.js, so the world module stays self-contained; it uses the app's theme tokens where they exist.
 */

/** Seconds between panel refreshes, and the panel's offset from the top left corner (CSS pixels): under the region banner of the shared world (top 56, about 70 tall). */
const REFRESH = 0.25, OFFSET = {left: 8, top: 136};

/**
 * Pure function. The lines of the panel from a mission snapshot.
 * @param {{index: number, count: number, name: string, text: string, progress: string|null, note: string|null}} s
 * @returns {string[]}
 * @example panelLines({index: 0, count: 6, name: "Beach Landing", text: "Get off the beach", progress: null, note: null}) // ["MISSION 1 OF 6: BEACH LANDING", "> Get off the beach"]
 * @example panelLines({index: 1, count: 6, name: "Harrow Town", text: "Clear Harrow Town", progress: "4 of 12 down", note: "Checkpoint"}).length // 4
 */
export function panelLines(s) {
  const lines = [`MISSION ${s.index + 1} OF ${s.count}: ${s.name.toUpperCase()}`, `> ${s.text}`];
  if (s.progress) lines.push(`  ${s.progress}`);
  if (s.note) lines.push(`  ${s.note}`);
  return lines;
}

export class FrontHud {
  /** @param {object} game */
  constructor(game) {
    this.clock = REFRESH;
    const el = this.el = document.createElement("div");
    el.className = "front-hud";
    el.style.cssText = `position:absolute;left:${OFFSET.left}px;top:${OFFSET.top}px;pointer-events:none;z-index:5;font:inherit;color:var(--text, #e8e8e8);background:var(--surface, rgba(16,18,24,0.82));border:1px solid var(--line, #5a6070);padding:4px 8px;line-height:1.3;white-space:pre;font-size:var(--font-size-small, 13px);`;
    (game.canvas.parentElement ?? document.body).appendChild(el);
  }

  /**
   * Command. Refreshes the panel (at most every REFRESH seconds).
   * @param {number} dt @param {() => object} snapshot - the mission snapshot (see panelLines)
   */
  update(dt, snapshot) {
    this.clock += dt;
    if (this.clock < REFRESH) return;
    this.clock = 0;
    this.el.textContent = panelLines(snapshot()).join("\n");
  }

  /** Command. Removes the panel. */
  dispose() { this.el.remove(); }
}
