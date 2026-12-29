/**
 * The Frontier's small corner panel and loading screen, plain DOM over the canvas (like worlds/lowtide/hud.js): the date and speed, the
 * town you stand in, your coins and standing there, and a button for the debug panel. The loading screen covers the world while the
 * pre-sim runs in its worker. Square shapes and the app's theme tokens only.
 */
/** Seconds between corner panel refreshes (the text changes slowly; a refresh rebuilds a few strings). */
const REFRESH_SECONDS = 0.25;
/** Corner offsets (pixels) under the top bar, and the panel's layer over the canvas. */
const TOP_PX = 56, RIGHT_PX = 8, LAYER = 5, LOADING_LAYER = 50;
const PANEL_CSS = "background:var(--surface, rgba(16,18,24,0.82));border:1px solid var(--line, #5a6070);padding:4px 8px;line-height:1.3;white-space:pre;font-size:var(--font-size-small, 13px);";

/** Command. Makes an element with a style string and text. */
const el = (tag, css, text = "") => Object.assign(document.createElement(tag), {textContent: text, style: css});

export class FrontierHud {
  /** @param {object} game @param {{onPanel: () => void}} hooks */
  constructor(game, hooks) {
    this.clock = 0;
    const host = game.canvas.parentElement ?? document.body;
    this.root = el("div", `position:absolute;right:${RIGHT_PX}px;top:${TOP_PX}px;display:flex;flex-direction:column;align-items:flex-end;gap:4px;z-index:${LAYER};color:var(--text, #e8e8e8);`);
    this.date = el("div", PANEL_CSS + "pointer-events:none;");
    this.where = el("div", PANEL_CSS + "pointer-events:none;");
    this.button = el("button", PANEL_CSS + "cursor:pointer;color:inherit;font:inherit;", "Frontier panel (F8)");
    this.button.type = "button";
    this.button.onclick = hooks.onPanel;
    this.root.append(this.date, this.where, this.button);
    host.appendChild(this.root);
    this.loading = el("div", `position:absolute;inset:0;z-index:${LOADING_LAYER};display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;background:var(--bg, #14161c);color:var(--text, #e8e8e8);font-size:var(--font-size, 16px);`);
    this.loadText = el("div", "", "Simulating the Frontier");
    const bar = el("div", "width:min(60vw, 320px);height:16px;border:1px solid var(--line, #5a6070);");
    this.loadFill = el("div", "height:100%;width:0;background:var(--accent, #c8a96a);");
    bar.appendChild(this.loadFill);
    this.loading.append(this.loadText, bar);
    host.appendChild(this.loading);
  }

  /** Command. Shows the pre-sim's progress. */
  progress(year, years) {
    this.loadText.textContent = `Simulating the Frontier: year ${year} of ${years}`;
    this.loadFill.style.width = `${Math.round(year / years * 100)}%`;
  }

  /** Command. Takes the loading screen away (the sim is ready). */
  ready() { this.loading.remove(); }

  /** Command. Shows an error where the loading screen was (a failed sim must not look like a world that is still loading). */
  fail(text) {
    this.loadText.textContent = `The Frontier sim failed: ${text.split("\n")[0]}`;
    this.loadFill.style.background = "var(--danger, #c0504d)";
  }

  /**
   * Command. Refreshes the panel (at most every REFRESH_SECONDS).
   * @param {number} dt @param {{date: string, where: string}} lines
   */
  update(dt, lines) {
    this.clock -= dt;
    if (this.clock > 0) return;
    this.clock = REFRESH_SECONDS;
    this.date.textContent = lines.date;
    this.where.textContent = lines.where;
  }

  /** Command. Removes the panel and loading screen. */
  dispose() { this.root.remove(); this.loading.remove(); }
}
