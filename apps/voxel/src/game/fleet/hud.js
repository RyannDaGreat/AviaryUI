/**
 * The cockpit instruments: while you fly a plane (or sail a ship) the left column of the screen shows a radar, the speed, the height over the ground, the heading, the throttle and
 * the hull, and one line that warns of what is wrong (stall, fire, a lost wing, the ground coming). It is the space ship's panel (space/hud.js SpaceHud: framed column, square
 * radar, rows with bars) filled with flight numbers, so the two look the same. Everything that decides the text is a pure function here (tested in tests/fleet.mjs).
 */
import {SpaceHud} from "../space/hud.js";
import {SEA} from "../constants.js";

/** The radar sees this far (blocks) to the edge of its disc. */
export const RADAR_RANGE = 700;
/** Seconds between two readings of the instruments (the radar scans the craft list: a few dozen assemblies). */
const REFRESH = 0.1;
/** Below this many blocks over the ground a diving plane is warned; the warning needs this many blocks per second of sink. */
const GROUND_WARN = 45, SINK_WARN = 6;
/** The radar's dot colours: an enemy, a friend, a ship of the enemy, a ship of friends, a carrier. */
export const RADAR_COLOUR = {enemy: "#e5483c", friend: "#4aa3ff", enemyShip: "#e8913a", friendShip: "#5fd0a0", base: "#e8e8e8"};
/** The eight points of the compass, clockwise from north. */
const COMPASS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];

/**
 * Pure function. The compass heading in degrees (0 north, 90 east, clockwise) of a yaw (yaw 0 faces -z, which is north; a positive yaw turns toward the west).
 *
 * @param {number} yaw - radians
 * @returns {number} 0..359
 * @example headingDegrees(0) // 0
 * @example headingDegrees(Math.PI / 2) // 270
 * @example headingDegrees(-Math.PI / 2) // 90
 */
export const headingDegrees = yaw => ((Math.round(-yaw * 180 / Math.PI) % 360) + 360) % 360;

/**
 * Pure function. A heading as degrees and the nearest point of the compass.
 * @example headingText(90) // "090 E"
 * @example headingText(350) // "350 N"
 */
export const headingText = deg => `${String(deg).padStart(3, "0")} ${COMPASS[Math.round(deg / 45) % 8]}`;

/**
 * Pure function. Radar blips: each contact's place on a disc with the nose up (x right, y ahead, both -1..1, straight scale to `range`; a contact beyond the range sits on the rim),
 * and whether it is above the plane.
 *
 * @param {Array<{pos: number[], colour: string, name?: string}>} contacts - world [x, y, z]
 * @param {number[]} eye - the plane's world position @param {number} yaw - its heading
 * @param {number} [range] - blocks to the rim
 * @returns {Array<{colour: string, name?: string, x: number, y: number, above: boolean, dist: number}>}
 * @example radarContacts([{pos: [0, 0, -350], colour: "#f00"}], [0, 0, 0], 0, 700)[0].y // 0.5 (dead ahead, half way out)
 * @example radarContacts([{pos: [350, 0, 0], colour: "#f00"}], [0, 0, 0], 0, 700)[0].x // 0.5 (to the right)
 * @example radarContacts([{pos: [350, 0, 0], colour: "#f00"}], [0, 0, 0], -Math.PI / 2, 700)[0].y // 0.5 (the nose turned east: it is ahead)
 */
export function radarContacts(contacts, eye, yaw, range = RADAR_RANGE) {
  const s = Math.sin(yaw), c = Math.cos(yaw);
  return contacts.map(t => {
    const dx = t.pos[0] - eye[0], dy = t.pos[1] - eye[1], dz = t.pos[2] - eye[2];
    const right = dx * c - dz * s, ahead = -dx * s - dz * c, flat = Math.hypot(right, ahead), reach = Math.max(1, flat / range);
    return {colour: t.colour, name: t.name, x: right / range / reach, y: ahead / range / reach, above: dy > 0, dist: Math.hypot(dx, dy, dz)};
  });
}

/**
 * Pure function. The panel's rows and its one line of warning from a reading of the craft.
 *
 * @param {object} r - the reading
 * @param {number} r.speed - blocks per second @param {number} r.top - the top speed now (damage lowers it) @param {number|null} r.ground - blocks over the ground (null: the ground is not loaded)
 * @param {number} r.sea - blocks over sea level @param {number} r.vy - climb in blocks per second @param {number} r.yaw @param {number} r.throttle - 0..1 @param {number} r.hp @param {number} r.maxHp
 * @param {boolean} r.landed @param {boolean} r.stalling - under the stall speed in the air @param {boolean} r.rotor - a helicopter or airship (no stall)
 * @param {boolean} r.fire - an engine fire @param {number} r.wing - the side of a lost wing: -1 left, 1 right, 0 none @param {boolean} r.dying @param {number} [r.takeoff] - speed to lift off at
 * @param {(action: string) => string} key - readable key name of an action
 * @returns {{rows: Array<[string, string, number?]>, goal: string, legend: string}}
 * @example flightInfo({speed: 30, top: 60, ground: 120, sea: 150, vy: 0, yaw: 0, throttle: 0.5, hp: 30, maxHp: 60, landed: false, stalling: false, rotor: false, fire: false, wing: 0, dying: false}, a => a).rows[0] // ["Speed", "30 blocks/s", 0.5]
 * @example flightInfo({speed: 30, top: 60, ground: 120, sea: 150, vy: 0, yaw: 0, throttle: 0.5, hp: 30, maxHp: 60, landed: false, stalling: false, rotor: false, fire: true, wing: 0, dying: false}, a => a).goal // "ENGINE FIRE: dive to put it out, or hold jump to bail out"
 */
export function flightInfo(r, key) {
  const bail = `hold ${key("jump")} to bail out`;
  const goal = r.dying ? `Going down: ${bail}`
    : r.fire ? `ENGINE FIRE: dive to put it out, or ${bail}`
    : r.wing ? `${r.wing < 0 ? "Left" : "Right"} wing lost: the plane yaws and sinks. ${bail}`
    : r.stalling && !r.rotor ? "STALL: nose down and add throttle"
    : !r.landed && r.ground !== null && r.ground < GROUND_WARN && r.vy < -SINK_WARN ? "PULL UP"
    : r.landed && r.rotor ? `Hold ${key("jump")} to lift off`
    : r.landed ? `Throttle up and pull the nose up above ${Math.round(r.takeoff ?? 0)} blocks/s`
    : "";
  return {
    rows: [
      ["Speed", `${Math.round(r.speed)} blocks/s`, r.top > 0 ? r.speed / r.top : 0],
      ["Height", r.ground === null ? `${Math.round(r.sea)} over the sea` : `${Math.round(r.ground)} over ground`],
      ["Heading", headingText(headingDegrees(r.yaw))],
      ["Throttle", `${Math.round(r.throttle * 100)}%`, r.throttle],
      ["Hull", `${Math.round(r.hp / r.maxHp * 100)}%`, r.hp / r.maxHp],
    ],
    goal,
    legend: `Mouse steers   ${key("forward")}/${key("back")} throttle   ${key("sprint")} boost   Click fire   ${key("drop")} bomb   ${key("reload")} rockets   Hold ${key("jump")} bail out`,
  };
}

/** Pure function. The radar colour of a craft of a team: friends blue, enemies red; ships are tinted differently. @example craftColour("enemy", false) // "#e5483c" @example craftColour("ally", true) // "#5fd0a0" */
export const craftColour = (team, ship) => team === "enemy" ? (ship ? RADAR_COLOUR.enemyShip : RADAR_COLOUR.enemy) : (ship ? RADAR_COLOUR.friendShip : RADAR_COLOUR.friend);

/** The instrument column while the player has the controls of a craft. */
export class FleetHud {
  /** @param {object} game */
  constructor(game) { this.g = game; this.hud = null; this.acc = 0; }

  /**
   * Command. Shows the panel for the craft the player flies (or hides it when none). Reads the world a few times a second, not every frame.
   * @param {number} dt @param {object|null} craft - the plane assembly or null
   */
  update(dt, craft) {
    if (!craft) { this.hide(); return; }
    this.acc += dt;
    if (this.acc < REFRESH && this.hud?.shown) return;
    const lag = this.acc; this.acc = 0;
    const g = this.g, c = craft.controller, [x, y, z] = craft.pos, ground = g.world.topY(Math.floor(x), Math.floor(z));
    const key = g.space.hints.key;
    this.hud ??= new SpaceHud(g);
    g.space.hints.avoidColumn(true);
    const info = flightInfo(c.reading(craft, ground < 0 ? null : y - ground), key);
    const contacts = [
      ...g.fleet.planes().filter(a => a !== craft).map(a => ({pos: a.pos, colour: craftColour(a.controller.team, false)})),
      ...g.fleet.ships().filter(a => a !== craft).map(a => ({pos: a.pos, colour: craftColour(a.controller.team, true)})),
    ];
    this.hud.show(lag, info, radarContacts(contacts, craft.pos, c.yaw));
    this.hud.goal.style.display = info.goal ? "flex" : "none"; // an empty warning box is only noise
  }

  /** Command. Hides the panel (and lets the hint card use the whole width again). */
  hide() { if (!this.hud?.shown) return; this.hud.hide(); this.g.space.hints.avoidColumn(false); }

  /** Command. Removes the panel. */
  dispose() { this.hud?.dispose(); this.hud = null; }
}
