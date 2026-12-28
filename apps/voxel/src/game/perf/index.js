/**
 * The performance panel: the debug key's second step (F3 cycles off, debug line, debug line with the panel). While the panel is on, the
 * profiler (profiler.js) times every system; when it is off nothing is timed (see profiler.js). One press makes the report: F4, the `/perfreport`
 * chat command or the Copy report button puts the plain-text report on the clipboard (measuring for a second first when the panel was closed, then
 * closing it again); the Save report button, or `/perfreport save`, downloads it as a text file. Where the browser refuses the clipboard the
 * report is saved as a file instead, and the message says so.
 */
import {Profiler} from "./profiler.js";
import {panelText, reportText, layerNameAt} from "./report.js";
import {memoryLines} from "../memory.js";
import {QUALITY_NAMES} from "../render.js";
import {VERSION_LABEL} from "../../version.js";

/** Debug levels: nothing, the debug line, the debug line and the performance panel. */
export const DEBUG_OFF = 0, DEBUG_LINE = 1, DEBUG_PANEL = 2;
/** Number of debug levels (F3 steps through them in a ring). */
export const DEBUG_LEVELS = 3;
/**
 * How long (seconds) a report waits for its first figures when the panel was closed, and how often it looks. The profiler publishes once a second
 * (profiler.js WINDOW_MS), but a hidden tab draws no frames, so without an end the wait would never finish.
 */
const FIRST_FIGURES_SECONDS = 10, FIRST_FIGURES_POLL_MS = 100;

/**
 * Command. Puts text on the clipboard. Uses the async clipboard where the page may (https, localhost) and a hidden text box with the
 * old copy command where it may not (plain http on a LAN address). Throws when neither works: the caller says so and prints the text.
 *
 * @param {string} text
 * @returns {Promise<string>} how it was copied: "clipboard" or "copy command"
 */
export async function copyText(text) {
  if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(text); return "clipboard"; }
  const box = document.createElement("textarea");
  box.value = text; box.style.position = "fixed"; box.style.opacity = "0";
  document.body.appendChild(box); box.select();
  const ok = document.execCommand("copy");
  box.remove();
  if (!ok) throw new Error("the browser refused to copy (no clipboard on this page)");
  return "copy command";
}

/**
 * Query. What the report says about where the player is, the settings and the browser.
 *
 * @param {object} game - the Game
 * @returns {{header: string[], where: string[], settings: string[], browser: string[], memory: string}}
 */
export function gatherContext(game) {
  const b = game.player.body, r = game.renderer, gl = r.gl, ctx = gl.getContext();
  const info = ctx.getExtension("WEBGL_debug_renderer_info");
  const {bindings, warp, ...settings} = game.settings;
  return {
    header: ["Penguin Voxel performance report", `version ${VERSION_LABEL}`, `taken ${new Date().toISOString()}`],
    where: [
      `position ${[b.x, b.y, b.z].map(v => v.toFixed(1)).join(" ")} (y is height; under 0 is the deep)`,
      `layer ${layerNameAt(b.y)}, biome ${game.biome()?.name ?? "none"}, region ${game.atlas.regionOf(b.x, b.z).name}`,
      `mode ${game.player.mode}, time of day ${game.timeOfDay.toFixed(2)}, underwater ${!!game.player.underwater}, age ${game.ages?.id ?? "none"}`,
    ],
    settings: [
      `quality tier ${QUALITY_NAMES[r.quality] ?? r.quality}; view distance ${game.world.viewDistance} columns; far view ${r.farView} blocks`,
      `graphics options ${JSON.stringify(r.options)}`,
      `pixel ratio ${gl.getPixelRatio()}; canvas ${r.canvas.width}x${r.canvas.height}`,
      `settings ${JSON.stringify(settings)}`,
    ],
    browser: [
      `${navigator.userAgent}`,
      `gpu ${info ? ctx.getParameter(info.UNMASKED_RENDERER_WEBGL) : "(hidden by the browser)"}; vendor ${info ? ctx.getParameter(info.UNMASKED_VENDOR_WEBGL) : "(hidden)"}`,
      `${ctx.getParameter(ctx.VERSION)}; max texture ${ctx.getParameter(ctx.MAX_TEXTURE_SIZE)}; timer queries ${game.perf.gpu?.available ? "yes" : "no"}`,
      `cpu threads ${navigator.hardwareConcurrency}; device memory ${navigator.deviceMemory ?? "unknown"} GB; window ${innerWidth}x${innerHeight} at device pixel ratio ${devicePixelRatio}; secure context ${isSecureContext}`,
    ],
    memory: memoryLines(game.memoryReport()),
  };
}

/**
 * Pure function. The file name of a saved report: the moment it was made, with no characters a file name dislikes.
 *
 * @param {Date} when
 * @returns {string}
 *
 * @example reportFileName(new Date("2026-12-24T10:30:15.250Z")) // "penguin-voxel-report-2026-12-24T10-30-15-250Z.txt"
 */
export const reportFileName = when => `penguin-voxel-report-${when.toISOString().replaceAll(/[:.]/g, "-")}.txt`;

/**
 * Command. Hands text to the browser as a download (works on plain http too).
 *
 * @param {string} text
 * @param {string} name - file name
 */
export function downloadText(text, name) {
  const url = URL.createObjectURL(new Blob([text], {type: "text/plain"})), link = Object.assign(document.createElement("a"), {href: url, download: name});
  document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000); // the browser has taken the file by then
}

export class PerfPanel {
  /** @param {object} game - the Game */
  constructor(game) {
    this.game = game;
    this.profiler = new Profiler(game);
    this.level = DEBUG_OFF;
    this.shownSnapshot = undefined; this.text = "";
  }

  /** Query. The profiler (the report reads its GPU timer). */
  get gpu() { return this.profiler.gpu; }

  /** Query. The newest published figures, or null. */
  get snapshot() { return this.profiler.snapshot; }

  /**
   * Command. Sets the debug level; the panel level starts the profiler and the others stop it.
   * @param {number} level - DEBUG_OFF, DEBUG_LINE or DEBUG_PANEL
   */
  setLevel(level) {
    this.level = level;
    if (level === DEBUG_PANEL) this.profiler.start(); else this.profiler.stop();
  }

  /** Command. The next debug level (F3). */
  cycle() { this.setLevel((this.level + 1) % DEBUG_LEVELS); }

  /** Query. The panel text for the HUD ("" unless the panel is on); worked out again only when a new snapshot came. */
  panel() {
    if (this.level !== DEBUG_PANEL) return "";
    if (this.profiler.snapshot !== this.shownSnapshot) { this.shownSnapshot = this.profiler.snapshot; this.text = panelText(this.shownSnapshot); }
    return this.text;
  }

  /** Query. The report text for the figures of the last second. */
  report() { return reportText(this.profiler.snapshot, gatherContext(this.game)); }

  /**
   * Command. The report text, with figures measured now: when the panel is closed it opens for the first second of figures and closes again.
   * Throws when the game draws no frames (a hidden tab) so no figures come.
   * @returns {Promise<string>}
   */
  async measuredReport() {
    const was = this.level;
    if (was !== DEBUG_PANEL) this.setLevel(DEBUG_PANEL);
    try {
      const giveUp = performance.now() + FIRST_FIGURES_SECONDS * 1000;
      while (!this.profiler.snapshot) {
        if (performance.now() > giveUp) throw new Error(`no figures after ${FIRST_FIGURES_SECONDS} seconds: the game is not drawing frames (is this tab hidden?)`);
        await new Promise(resolve => setTimeout(resolve, FIRST_FIGURES_POLL_MS));
      }
      return this.report();
    } finally {
      if (was !== DEBUG_PANEL) this.setLevel(was);
    }
  }

  /**
   * Command. One press: measures if needed and copies the report. Where the clipboard is refused it saves the report as a file instead.
   * @returns {Promise<string>} the message shown to the player
   */
  async copy() {
    const text = await this.measuredReport(), lines = text.split("\n").length;
    try {
      const how = await copyText(text);
      return `Report copied (${lines} lines, by ${how}). Paste it into the chat with Claude.`;
    } catch (err) {
      console.error("Copying the performance report failed:", err);
      const name = reportFileName(new Date());
      downloadText(text, name);
      return `Could not copy the report (${err.message}), so it was saved as ${name} (${lines} lines).`;
    }
  }

  /**
   * Command. One press: measures if needed and saves the report as a text file.
   * @returns {Promise<string>} the message shown to the player
   */
  async save() {
    const text = await this.measuredReport(), name = reportFileName(new Date());
    downloadText(text, name);
    return `Report saved as ${name} (${text.split("\n").length} lines).`;
  }
}
