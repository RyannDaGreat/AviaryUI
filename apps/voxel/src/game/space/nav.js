/**
 * The navigation computer of the Pilot Console: a small framed card with a star map (the worlds round the ship, each with a number) and a list of
 * the worlds with their distances. The pilot opens it with the nav key (M) out in space, presses a world's number to send the ship there (the cruise
 * drive, flight.js), and closes it with the nav key or Escape (the card is a layer of the Escape stack, aviary/javascript/escape.js, given by the
 * caller as `layer`; it is also closed whenever the pointer lock is lost). The card is plain DOM over the canvas in the same theme tokens as the ship's panel (hud.js).
 *
 * `navEntries` is the pure part (what the list says); `NavPanel` draws it.
 */
import {bindingLabel} from "../input.js";
import {distanceText, IN_FLOW} from "./hud.js";

/** The star map is this many toolbar units wide (a square), at most this share of the window's height. */
const MAP_UNITS = 6, MAP_MAX_VH = 34;
/** The card is this many toolbar units wide (the map beside the list; on a narrow window the list wraps under the map), at most this share of the window's width. */
const CARD_UNITS = 22, CARD_MAX_VW = 92;
/** The list is at least this many toolbar units wide before it wraps under the map. */
const LIST_MIN_UNITS = 10;
/** The card stands between the top bar (1 toolbar unit) and the hotbar rows (5 toolbar units from the bottom, as the hint card), so it never covers them. */
const BAR_UNITS_TOP = 1, HUD_UNITS_BOTTOM = 5;
/** A blip on the map is this share of the map's width. */
const BLIP_SHARE = 1 / 22;

/**
 * Pure function. The list of worlds the computer offers: numbered 1 up, nearest first, with the distance to each one's surface.
 *
 * @param {Array<{id: string, name: string, colour: string, h: number}>} worlds - h: blocks from the ship to the world's surface
 * @returns {Array<{number: number, id: string, name: string, colour: string, h: number}>}
 * @example navEntries([{id: "b", name: "B", colour: "#fff", h: 900}, {id: "a", name: "A", colour: "#000", h: 50}])[0].id // "a" (nearest first)
 * @example navEntries([{id: "a", name: "The Moon", colour: "#fff", h: 31000}])[0].number // 1
 */
export function navEntries(worlds) {
  return [...worlds].sort((a, b) => a.h - b.h).map((w, i) => ({number: i + 1, ...w}));
}

export class NavPanel {
  /**
   * @param {object} game
   * @param {(close: () => void) => (() => void)} layer - adds the card to the Escape stack: takes the function that closes the card, returns the one that removes the layer
   */
  constructor(game, layer) {
    this.g = game; this.layer = layer; this.unlayer = null; this.entries = []; this.shown = false;
    const el = this.el = document.createElement("div");
    el.className = "space-nav";
    const box = "background:var(--panel, #222);box-shadow:var(--frame-notch), var(--frame-bevel);";
    el.style.cssText = `position:absolute;left:50%;top:calc(${BAR_UNITS_TOP} * var(--toolbar-height, 40px) + var(--hud-gap, 16px));bottom:calc(var(--hud-gap, 16px) + ${HUD_UNITS_BOTTOM} * var(--toolbar-height, 40px));transform:translateX(-50%);justify-content:center;display:none;flex-direction:column;gap:var(--space-small, 6px);width:min(calc(${CARD_UNITS} * var(--toolbar-height, 40px)), ${CARD_MAX_VW}vw);pointer-events:none;z-index:7;color:var(--text, #eee);font-size:var(--font-size-normal, 22px);`;
    this.title = document.createElement("div");
    this.title.style.cssText = `${box}display:flex;align-items:center;min-height:var(--toolbar-height, 40px);padding:0 var(--space-large, 16px);`;
    this.map = document.createElement("canvas");
    this.map.style.cssText = `${box}width:min(calc(${MAP_UNITS} * var(--toolbar-height, 40px)), ${MAP_MAX_VH}vh);aspect-ratio:1;image-rendering:pixelated;flex:none;${IN_FLOW}`;
    this.list = document.createElement("div");
    this.list.style.cssText = `${box}display:flex;flex-direction:column;flex:1 1 calc(${LIST_MIN_UNITS} * var(--toolbar-height, 40px));`;
    const body = document.createElement("div");
    body.style.cssText = "display:flex;flex-wrap:wrap;align-items:flex-start;gap:var(--space-small, 6px);";
    body.append(this.map, this.list);
    this.foot = document.createElement("div");
    this.foot.style.cssText = `${box}padding:var(--space-small, 6px) var(--space-large, 16px);font-size:var(--font-size-small, 22px);color:var(--muted, #aaa);line-height:1.2;`;
    el.append(this.title, body, this.foot);
    (game.canvas.parentElement ?? document.body).appendChild(el);
  }

  /** Query. Whether the card is open. */
  get open() { return this.shown; }

  /** Command. Opens the card. */
  openCard() { if (this.shown) return; this.shown = true; this.el.style.display = "flex"; this.unlayer = this.layer(() => this.close()); }

  /** Command. Closes the card. */
  close() { if (!this.shown) return; this.shown = false; this.el.style.display = "none"; this.unlayer?.(); this.unlayer = null; }

  /**
   * Command. Fills the card: the title, the list rows, the star map and the footer.
   *
   * @param {Array<object>} entries - navEntries output
   * @param {Array<object>} blips - radarBlips of the same worlds (by id)
   * @param {string} cruising - the name of the world the ship cruises to, or ""
   */
  show(entries, blips, cruising) {
    this.entries = entries;
    const key = bindingLabel(this.g.settings.bindings.nav);
    this.title.textContent = cruising ? `Navigation: cruising to ${cruising}` : "Navigation";
    this.list.replaceChildren(...entries.map(e => {
      const row = document.createElement("div"), name = document.createElement("span"), dist = document.createElement("span"), chip = document.createElement("i");
      row.style.cssText = "display:flex;align-items:center;gap:var(--space-medium, 12px);min-height:var(--toolbar-height, 40px);padding:0 var(--space-large, 16px);";
      chip.style.cssText = `width:var(--space-large, 16px);height:var(--space-large, 16px);background:${e.colour};flex:none;`;
      name.textContent = `${e.number}  ${e.name}`; name.style.flex = "1";
      dist.textContent = distanceText(Math.max(0, e.h)); dist.style.cssText = "color:var(--muted, #aaa);";
      row.append(chip, name, dist);
      return row;
    }));
    this.foot.textContent = `Press a number to cruise there. Move the mouse to stop. ${key} or Escape closes this`;
    this.drawMap(entries, blips);
  }

  /** Command. Draws the star map: square rings, the ship in the middle (nose up), each world as a coloured square with its number. */
  drawMap(entries, blips) {
    const mc = this.map, size = Math.round(mc.getBoundingClientRect().width) || 1;
    if (mc.width !== size) { mc.width = size; mc.height = size; }
    const c = mc.getContext("2d"), m = size / 2, blip = Math.max(6, Math.round(size * BLIP_SHARE) * 2), cs = getComputedStyle(this.el);
    c.clearRect(0, 0, size, size);
    c.strokeStyle = cs.getPropertyValue("--strong-line").trim() || "rgba(160,170,190,0.5)"; c.lineWidth = 1;
    for (const k of [0.33, 0.66, 1]) { const r = Math.floor(m * k) - 1; c.strokeRect(m - r + 0.5, m - r + 0.5, 2 * r, 2 * r); }
    c.fillStyle = cs.color || "#e8e8e8"; c.fillRect(m - blip / 4, m - blip * 0.75, blip / 2, blip * 1.5);
    c.font = `${Math.round(blip * 1.6)}px ${cs.fontFamily}`; c.textBaseline = "middle";
    for (const e of entries) {
      const b = blips.find(q => q.id === e.id);
      if (!b) continue;
      const x = Math.round(m + b.x * (m - blip * 2)), y = Math.round(m - b.y * (m - blip * 2));
      c.fillStyle = e.colour; c.fillRect(x - blip / 2, y - blip / 2, blip, blip);
      c.fillStyle = cs.color || "#e8e8e8"; c.fillText(String(e.number), x + blip, y);
    }
  }

  /** Command. Removes the card. */
  dispose() { this.el.remove(); }
}

