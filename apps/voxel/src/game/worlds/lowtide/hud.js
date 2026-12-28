/**
 * The brass tide clock: a small panel in the top-right corner while you are in Low Tide. A square dial of eight marks (one per day: five
 * sand-coloured Ebb days, the amber Turn, two blue Flood days) with a hand at the hour of the cycle, the day and phase, the water's height
 * against your feet, the time to the next Flood, your thirst (survival) and how much of the logbook you have found.
 *
 * Plain DOM over the canvas (no Svelte), like space/hud.js, so the world module stays self-contained; it uses the app's theme tokens where
 * they exist. Square shapes only: the dial is a square, its marks run round the square's edge.
 */
import {CYCLE_DAYS, EBB_DAYS} from "./tide.js";

/** Dial canvas size (CSS pixels, square), the width of its marks (pixels), and seconds between panel refreshes. */
const DIAL_PX = 64, MARK_PX = 6, REFRESH = 0.25;
/** Colours of the day marks: Ebb (wet sand), the Turn (brass), the Flood (sea), a mark not yet reached, and the hand. */
const COLOURS = {ebb: "#c8a96a", turn: "#e0a03a", flood: "#3f8ab0", dim: "rgba(120,120,120,0.35)", hand: "#f2ead6"};
/** Cells of a thirst bar. */
const THIRST_CELLS = 8;

/**
 * Pure function. The point at a share 0..1 of the way round a square's edge, clockwise from the top-left corner.
 *
 * @param {number} s - share of the perimeter
 * @param {number} lo @param {number} hi - the square's edges (pixels)
 * @returns {[number, number]}
 * @example squarePoint(0, 0, 10) // [0, 0]
 * @example squarePoint(0.25, 0, 10) // [10, 0]
 * @example squarePoint(0.625, 0, 10) // [5, 10]
 */
export function squarePoint(s, lo, hi) {
  const side = hi - lo, d = ((s % 1) + 1) % 1 * 4 * side;
  if (d < side) return [lo + d, lo];
  if (d < 2 * side) return [hi, lo + d - side];
  if (d < 3 * side) return [hi - (d - 2 * side), hi];
  return [lo, hi - (d - 3 * side)];
}

/**
 * Pure function. A thirst bar of square cells.
 * @example thirstBar(0.5) // "■■■■□□□□"
 */
export const thirstBar = share => { const n = Math.round(Math.max(0, Math.min(1, share)) * THIRST_CELLS); return "■".repeat(n) + "□".repeat(THIRST_CELLS - n); };

export class TideHud {
  /** @param {object} game */
  constructor(game) {
    this.clock = REFRESH;
    const el = this.el = document.createElement("div");
    el.className = "lowtide-hud";
    el.style.cssText = "position:absolute;right:8px;top:56px;display:flex;gap:8px;align-items:flex-start;pointer-events:none;z-index:5;font:inherit;color:var(--text, #e8e8e8);";
    const dial = this.dial = document.createElement("canvas");
    dial.width = DIAL_PX; dial.height = DIAL_PX;
    dial.style.cssText = `position:relative;inset:auto;flex:none;width:${DIAL_PX}px;height:${DIAL_PX}px;background:var(--surface, rgba(16,18,24,0.82));border:1px solid var(--line, #5a6070);image-rendering:pixelated;`;
    const panel = this.panel = document.createElement("div");
    panel.style.cssText = "background:var(--surface, rgba(16,18,24,0.82));border:1px solid var(--line, #5a6070);padding:4px 8px;line-height:1.2;white-space:pre;font-size:var(--font-size-small, 13px);"; // the pixel face is crisp at its one size
    el.append(panel, dial);
    (game.canvas.parentElement ?? document.body).appendChild(el);
  }

  /**
   * Command. Refreshes the panel (at most every REFRESH seconds).
   * @param {number} dt
   * @param {number} day - day position 0..8
   * @param {string[]} lines - text lines
   */
  show(dt, day, lines) {
    this.clock += dt;
    if (this.clock < REFRESH) return;
    this.clock = 0;
    this.panel.textContent = lines.join("\n");
    const c = this.dial.getContext("2d"), lo = MARK_PX / 2 + 1, hi = DIAL_PX - MARK_PX / 2 - 1, mid = DIAL_PX / 2;
    c.clearRect(0, 0, DIAL_PX, DIAL_PX);
    c.lineWidth = MARK_PX;
    for (let k = 0; k < CYCLE_DAYS; k++) { // eight marks round the edge, a gap between each
      const phase = k < EBB_DAYS ? "ebb" : k === EBB_DAYS ? "turn" : "flood";
      c.strokeStyle = k < Math.floor(day) || k === Math.floor(day) ? COLOURS[phase] : COLOURS.dim;
      const a = squarePoint((k + 0.08) / CYCLE_DAYS, lo, hi), b = squarePoint((k + 0.92) / CYCLE_DAYS, lo, hi);
      c.beginPath(); c.moveTo(...a);
      for (const corner of [0.25, 0.5, 0.75, 1]) if ((k + 0.08) / CYCLE_DAYS < corner && (k + 0.92) / CYCLE_DAYS > corner) c.lineTo(...squarePoint(corner, lo, hi));
      c.lineTo(...b); c.stroke();
    }
    const tip = squarePoint(day / CYCLE_DAYS, lo + MARK_PX, hi - MARK_PX);
    c.strokeStyle = COLOURS.hand; c.lineWidth = 2;
    c.beginPath(); c.moveTo(mid, mid); c.lineTo(...tip); c.stroke();
    c.fillStyle = COLOURS.hand; c.fillRect(mid - 2, mid - 2, 4, 4);
  }

  /** Command. Removes the panel. */
  dispose() { this.el.remove(); }
}
