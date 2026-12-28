/**
 * The ship's instruments while you fly a spaceship (or stand in one in space): one framed column on the left edge, at the middle of the screen's
 * height, so it never sits on the hotbar (bottom middle), the toasts and banners (top middle), the pills (bottom right) or the debug line (top
 * left). Top to bottom: a radar of the belt, rows of numbers (the regime and speed, the height with a bar toward space, the nearest world), the
 * next thing to do, and a small key legend. The radar is the hook for later systems (traders, pirates): anything that pushes a target
 * {id, name, colour, pos} into `Space.radarTargets` shows up on it.
 *
 * The panel is plain DOM over the canvas (no Svelte), so the game module stays self-contained. Every size comes from the app's theme tokens (the
 * toolbar unit and the spaces), so it follows the interface size and sits on the same grid as the rest of the HUD.
 */
import {qrot, qconj, sub, len} from "./belt.js";

/** The radar is this many toolbar units wide (a square), at most this share of the window's height; a blip is this share of the radar. */
const RADAR_UNITS = 4, RADAR_MAX_VH = 24, BLIP_SHARE = 1 / 26;
/** The column is this many toolbar units wide, at most this share of the window's width. */
const COLUMN_UNITS = 9, COLUMN_MAX_VW = 34;
/** The column's width as a CSS length (the hint card keeps clear of it, hints.js). */
export const COLUMN_WIDTH = `min(calc(${COLUMN_UNITS} * var(--toolbar-height, 40px)), ${COLUMN_MAX_VW}vw)`;
/** Radar range: a blip's distance from the middle grows with the logarithm of its distance, reaching the edge at this many blocks. */
const RADAR_FAR = 400000, RADAR_NEAR = 200;
/** The stage's rule `.stage canvas` (ui/voxel.css) pins every canvas inside it to the whole stage (absolute, inset 0, height 100%); a card's own canvas undoes that. */
export const IN_FLOW = "position:static;inset:auto;height:auto;";
/** Seconds between panel refreshes (the radar is redrawn at the same rate). */
const REFRESH = 0.1;

/**
 * Pure function. Radar blips: each target's place on a disc seen from above the ship (x right, y forward, both -1..1, log distance), whether it
 * is above or below the ship's plane, and its distance.
 *
 * @param {Array<{id: string, name: string, colour: string, pos: number[]}>} targets - belt positions
 * @param {number[]} eye - the ship's belt position
 * @param {number[]} quat - the ship's belt orientation
 * @returns {Array<{id: string, name: string, colour: string, x: number, y: number, above: boolean, dist: number}>}
 * @example radarBlips([{id: "a", name: "A", colour: "#fff", pos: [0, 0, -1000]}], [0, 0, 0], [0, 0, 0, 1])[0].y > 0 // true (straight ahead)
 */
export function radarBlips(targets, eye, quat) {
  const inv = qconj(quat), span = Math.log(RADAR_FAR / RADAR_NEAR);
  return targets.map(t => {
    const rel = sub(t.pos, eye), local = qrot(inv, rel), dist = len(rel), flat = Math.hypot(local[0], local[2]) || 1;
    const r = Math.max(0, Math.min(1, Math.log(Math.max(dist, RADAR_NEAR) / RADAR_NEAR) / span));
    return {id: t.id, name: t.name, colour: t.colour, x: local[0] / flat * r, y: -local[2] / flat * r, above: local[1] > 0, dist};
  });
}

/**
 * Pure function. A distance in words: blocks below ten thousand, else thousands.
 * @example distanceText(950) // "950 blocks"
 * @example distanceText(123456) // "123k blocks"
 */
export const distanceText = d => d < 10000 ? `${Math.round(d)} blocks` : `${Math.round(d / 1000)}k blocks`;

/**
 * Pure function. Seconds until a ship at a speed over a world reaches the height at which it comes down into it, or null when it is not closing on it.
 *
 * @param {number} h - blocks over the world's surface
 * @param {number} entry - the world's entry height (blocks over its surface)
 * @param {number} closing - blocks per second toward the world (negative: moving away)
 * @returns {number|null}
 * @example etaSeconds(13000, 1200, 400) // 29.5
 * @example etaSeconds(13000, 1200, -50) // null (moving away)
 */
export const etaSeconds = (h, entry, closing) => closing > 1 && h > entry ? (h - entry) / closing : null;

/**
 * Pure function. A time in words: seconds below a minute, else minutes and seconds.
 * @example timeText(29.5) // "30 s"
 * @example timeText(95) // "1 min 35 s"
 */
export const timeText = s => s < 60 ? `${Math.round(s)} s` : `${Math.floor(s / 60)} min ${Math.round(s % 60)} s`;

/** Share of the way to space (the entry height) from which the goal says the air is nearly out. */
const NEARLY_OUT = 0.8;
/** A world this many entry heights away or nearer counts as close enough to tell the player how to land on it. */
const LAND_HINT_RANGE = 3;

/**
 * Pure function. The shield and hull rows of the panel while a fight is on or the ship is hurt (none at full defences with no raiders about).
 * @param {{shield: number, hull: number, limp: boolean, hunting: number}} combat
 * @returns {Array<[string, string, number]>}
 * @example combatRows({shield: 0.5, hull: 1, limp: false, hunting: 1}) // [["Shield", "50%", 0.5], ["Hull", "100%", 1]]
 * @example combatRows({shield: 1, hull: 1, limp: false, hunting: 0}) // []
 */
export function combatRows({shield, hull, hunting}) {
  if (!hunting && shield >= 1 && hull >= 1) return [];
  return [["Shield", `${Math.round(shield * 100)}%`, shield], ["Hull", `${Math.round(hull * 100)}%`, hull]];
}

/**
 * Pure function. The text of the instrument panel: rows (label, value, optional bar share), the one next thing to do, and the key legend.
 *
 * @param {object} s
 * @param {"air"|"space"} s.mode
 * @param {boolean} s.landed - on the ground (air only)
 * @param {boolean} s.descending - the landing assist is bringing the ship down (air only)
 * @param {number} s.sea - height over sea level (blocks, air only)
 * @param {number|null} s.entry - height over sea at which the air ends (air only; null when there is no way to space from here)
 * @param {number} s.speed - blocks per second
 * @param {{name: string, h: number, entry: number}|null} s.near - nearest world and the height over it (space only)
 * @param {string} [s.cruise] - the name of the world the cruise drive is taking the ship to (space only)
 * @param {{name: string, seconds: number}|null} [s.eta] - a spectator's arrival time at a world (space only; ghost ships)
 * @param {{shield: number, hull: number, limp: boolean, hunting: number}} [s.combat] - the ship's defences, 0..1 each, and the raiders after it (space only; combat.js)
 * @param {boolean} [s.ghost] - a spectator's ghost ship: its own keys and legend, no pilot console
 * @param {boolean} [s.passenger] - the player sits in a passenger seat (crew/ride.js): the ship flies itself, the legend says how to stand up (air only)
 * @param {(action: string) => string} s.key - readable key name of an action
 * @returns {{rows: Array<[string, string, number?]>, goal: string, legend: string}}
 * @example panelInfo({mode: "air", landed: true, descending: false, sea: 60, entry: 13000, speed: 0, near: null, key: a => ({jump: "Space"})[a]}).goal // "Hold Space to lift off"
 * @example panelInfo({mode: "air", landed: false, descending: false, sea: 800, entry: 13000, speed: 90, near: null, key: a => a, passenger: true}).goal // "A passenger: the ship flies itself"
 * @example panelInfo({mode: "air", landed: false, descending: false, sea: 6500, entry: 13000, speed: 80, near: null, key: a => a}).rows[1] // ["Altitude", "6500 of 13000", 0.5]
 */
export function panelInfo({mode, landed, descending, sea, entry, speed, near, key, cruise, eta, ghost, passenger, combat}) {
  const rate = `${Math.round(speed)} blocks/s`, keys = (...actions) => actions.map(key).join("/");
  if (mode === "space") {
    const close = near.h < near.entry * LAND_HINT_RANGE;
    return {
      rows: [["Space", rate], [`Over ${near.name}`, distanceText(Math.max(0, near.h))], ...(eta ? [[`Arrive at ${eta.name}`, timeText(eta.seconds)]] : []), ...(combat ? combatRows(combat) : [])],
      goal: combat?.limp ? "Systems down. The ship drifts on a trickle of power until it is mended" : combat?.hunting ? `Raiders on the radar. Hold ${key("attack")} to fire` : cruise ? `Cruising to ${cruise}. Move the mouse to stop` : close ? `Sink below ${near.entry} blocks to land on ${near.name}` : `Press ${key("nav")} to pick a world, or point the nose and hold ${key("forward")}`,
      legend: ghost ? `Mouse turn   ${key("forward")} fly   ${keys("left", "right")} strafe   ${keys("jump", "sneak")} up/down   ${key("sprint")} warp   ${key("nav")} map   Alt look`
        : `Mouse turn   ${key("forward")} thrust   ${keys("left", "right")} roll   ${keys("jump", "sneak")} up/down   ${key("sprint")} boost   Click fire   ${key("rocket")} rocket   ${key("nav")} map   Alt look`,
    };
  }
  const height = entry === null ? ["Altitude", `${Math.round(sea)} blocks`] : ["Altitude", `${Math.round(sea)} of ${entry}`, sea / entry];
  const goal = entry === null ? "No way to space from here" : landed ? `Hold ${key("jump")} to lift off` : descending ? `Landing. ${key("jump")} takes the controls` :
    sea > NEARLY_OUT * entry ? "Almost out of the air" : "Keep climbing to leave the sky";
  if (passenger) return {rows: [["Flying", rate], height], goal: "A passenger: the ship flies itself", legend: `${key("sneak")} or any move key stands you up`};
  return {
    rows: [[landed ? "Landed" : "Flying", rate], height], goal,
    legend: ghost ? `Mouse look   ${key("forward")} fly   ${key("jump")} up   ${key("sneak")} down   ${key("sprint")} warp` : `Mouse steer   ${key("forward")} fly   ${key("jump")} up   ${key("sneak")} down   ${key("sprint")} boost   Alt look`,
  };
}

export class SpaceHud {
  /** @param {object} game */
  constructor(game) {
    this.g = game; this.clock = 0; this.shown = false; this.rows = [];
    const el = this.el = document.createElement("div");
    el.className = "space-hud";
    el.style.cssText = `position:absolute;left:var(--hud-gap, 16px);top:50%;transform:translateY(-50%);display:none;flex-direction:column;gap:var(--space-small, 6px);width:min(calc(${COLUMN_UNITS} * var(--toolbar-height, 40px)), ${COLUMN_MAX_VW}vw);pointer-events:none;z-index:5;color:var(--text, #eee);font-size:var(--font-size-normal, 22px);`;
    const box = "background:var(--panel, #222);box-shadow:var(--frame-notch), var(--frame-bevel);";
    const radar = this.radar = document.createElement("canvas");
    radar.style.cssText = `${box}width:min(calc(${RADAR_UNITS} * var(--toolbar-height, 40px)), ${RADAR_MAX_VH}vh);aspect-ratio:1;image-rendering:pixelated;align-self:flex-start;${IN_FLOW}`;
    const panel = this.panel = document.createElement("div");
    panel.style.cssText = `${box}display:flex;flex-direction:column;`;
    const goal = this.goal = document.createElement("div");
    goal.style.cssText = `${box}display:flex;align-items:center;min-height:var(--toolbar-height, 40px);padding:var(--space-medium, 12px) var(--space-large, 16px);box-sizing:border-box;color:var(--accent, #c5d4e3);`;
    const legend = this.legend = document.createElement("div");
    legend.style.cssText = `${box}padding:var(--space-small, 6px) var(--space-large, 16px);font-size:var(--font-size-small, 22px);color:var(--muted, #aaa);line-height:1.2;`;
    el.append(radar, panel, goal, legend);
    (game.canvas.parentElement ?? document.body).appendChild(el);
  }

  /** Command. Hides the panel. */
  hide() { if (this.shown) { this.el.style.display = "none"; this.shown = false; } }

  /** Command. Makes a numbers row: a label at the left, a value at the right, and an optional bar under them. Returns the parts to fill. */
  makeRow() {
    const row = document.createElement("div"), top = document.createElement("div"), label = document.createElement("span"), value = document.createElement("span"), bar = document.createElement("i");
    row.style.cssText = "display:flex;flex-direction:column;padding:0 var(--space-large, 16px);";
    top.style.cssText = "display:flex;justify-content:space-between;align-items:center;gap:var(--space-large, 16px);min-height:var(--toolbar-height, 40px);";
    label.style.cssText = "color:var(--muted, #aaa);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0;"; value.style.cssText = "text-align:right;white-space:nowrap;flex:none;"; // a long world name is cut, never pushes the value out of the box
    bar.style.cssText = "display:none;height:var(--space-small, 6px);margin-bottom:var(--space-small, 6px);background:var(--accent, #c5d4e3);transform-origin:left;";
    top.append(label, value); row.append(top, bar); this.panel.append(row);
    return {row, label, value, bar};
  }

  /**
   * Command. Shows the panel with these rows, the next step, the key legend and these blips (at most every REFRESH seconds).
   *
   * @param {number} dt
   * @param {{rows: Array<[string, string, number?]>, goal: string, legend: string}} info - rows of [label, value, bar share 0..1 or undefined]
   * @param {Array<object>} blips - radarBlips output
   */
  show(dt, info, blips) {
    this.clock += dt;
    if (!this.shown) { this.el.style.display = "flex"; this.shown = true; this.clock = REFRESH; }
    if (this.clock < REFRESH) return;
    this.clock = 0;
    this.drawRadar(blips); // first: it reads the canvas size, which forces a layout if the text below was written already (a layout every refresh)
    while (this.rows.length < info.rows.length) this.rows.push(this.makeRow());
    this.rows.forEach((r, i) => {
      const data = info.rows[i];
      r.row.style.display = data ? "flex" : "none";
      if (!data) return;
      r.label.textContent = data[0]; r.value.textContent = data[1];
      r.bar.style.display = data[2] === undefined ? "none" : "block"; if (data[2] !== undefined) r.bar.style.transform = `scaleX(${Math.max(0, Math.min(1, data[2]))})`;
    });
    this.goal.textContent = info.goal; this.legend.textContent = info.legend;
  }

  /** Command. Draws the radar (square rings and blips) at the canvas's current size. */
  drawRadar(blips) {
    const rc = this.radar, size = Math.round(rc.getBoundingClientRect().width) || 1;
    if (rc.width !== size) { rc.width = size; rc.height = size; }
    const c = rc.getContext("2d"), m = size / 2, blip = Math.max(4, Math.round(size * BLIP_SHARE) * 2), cs = getComputedStyle(this.el);
    c.clearRect(0, 0, size, size);
    c.strokeStyle = cs.getPropertyValue("--strong-line").trim() || "rgba(160,170,190,0.5)"; c.lineWidth = 1;
    for (const k of [0.33, 0.66, 1]) { const r = Math.floor(m * k) - 1; c.strokeRect(m - r + 0.5, m - r + 0.5, 2 * r, 2 * r); } // square rings: nothing round
    c.fillStyle = cs.color || "#e8e8e8"; c.fillRect(m - blip / 4, m - blip * 0.75, blip / 2, blip * 1.5); // the ship, nose up
    for (const b of blips) {
      const x = Math.round(m + b.x * (m - blip)), y = Math.round(m - b.y * (m - blip));
      c.fillStyle = b.colour; c.fillRect(x - blip / 2, y - blip / 2, blip, blip);
      c.fillStyle = b.above ? "#ffffff" : "#000000"; c.fillRect(x - 1, b.above ? y - blip / 2 - 3 : y + blip / 2 + 1, 2, 2); // a tick over (above) or under (below)
    }
  }

  /** Command. Removes the panel. */
  dispose() { this.el.remove(); }
}
