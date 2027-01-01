/**
 * The Frontier's small corner panel and loading screen, plain DOM over the canvas (like worlds/lowtide/hud.js): the town you stand in.
 * The date, the speed and the time buttons are ui/FrontierTime.svelte (on the game's HUD, with the debug panel's button). The loading screen covers the world while the
 * pre-sim runs in its worker. Square shapes and the app's theme tokens only.
 */
/** Seconds between corner panel refreshes (the text changes slowly; a refresh rebuilds a few strings). */
const REFRESH_SECONDS = 0.25;
/** The panel's layer over the canvas; it stands left of the time control (ui/FrontierTime.svelte, --frontier-time-squares wide), two rows lower than the time control (not approved by owner): the game's toast (the Field Guide line, a camera mode) stands at the top centre and the town plate under it (ui/FrontierDock.svelte), and the panel used to print over the toast. */
const LAYER = 5, LOADING_LAYER = 50;
const PANEL_CSS = "background:var(--surface, rgba(16,18,24,0.82));border:1px solid var(--line, #5a6070);padding:4px 8px;line-height:1.3;white-space:pre;font-size:var(--font-size-small, 13px);";

/** Widest a warning line of the panel gets before it wraps: a sentence of two lines, not a bar across the screen. */
const WARN_WIDTH = "40vw";

/** Command. Makes an element with a style string and text. */
const el = (tag, css, text = "") => Object.assign(document.createElement(tag), {textContent: text, style: css});

export class FrontierHud {
  /** @param {object} game */
  constructor(game) {
    this.clock = 0;
    const host = game.canvas.parentElement ?? document.body;
    this.root = el("div", `position:absolute;right:calc(2 * var(--hud-gap) + var(--frontier-time-squares) * var(--toolbar-height));top:calc(var(--hud-gap) + 2 * var(--toolbar-height) + 2 * var(--space-medium));display:flex;flex-direction:column;align-items:flex-end;gap:4px;z-index:${LAYER};color:var(--text, #e8e8e8);`);
    this.where = el("div", PANEL_CSS + "pointer-events:none;");
    this.root.append(this.where);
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
   * Command. Adds a red line to the corner panel for a system that failed (one line for each cause, which stays): a world whose builders or road crew have stopped must not look healthy. Mutates the panel's DOM.
   * @param {string} name - the system @param {Error} error
   * @example hud.systemFailed("sitecrews", new Error("x")) // the panel shows "sitecrews has stopped: x"
   */
  systemFailed(name, error) { this.warn(`${name} has stopped: ${error?.message ?? error}`); }

  /**
   * Command. Adds a red line to the corner panel that stays (it wraps at WARN_WIDTH): something is wrong with the world and the player must be told in plain words. Mutates the panel's DOM.
   * @param {string} text
   * @example hud.warn("this start has no baked town plan") // the panel shows the red line
   */
  warn(text) { this.root.append(el("div", PANEL_CSS + `pointer-events:none;color:var(--danger, #e06060);white-space:pre-wrap;max-width:${WARN_WIDTH};`, text)); }

  /**
   * Command. Refreshes the panel (at most every REFRESH_SECONDS).
   * @param {number} dt @param {{where: string}} lines
   */
  update(dt, lines) {
    this.clock -= dt;
    if (this.clock > 0) return;
    this.clock = REFRESH_SECONDS;
    this.where.textContent = lines.where;
  }

  /** Command. Removes the panel and loading screen. */
  dispose() { this.root.remove(); this.loading.remove(); }
}
