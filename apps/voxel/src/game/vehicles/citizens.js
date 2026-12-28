/**
 * People on the sidewalks of a Lantern City (owner msg 144: "people on it ... we can have less people"; review289 idea 20). Citizens walk the sidewalks of the street grid
 * of lanes.js (the same network the cars use), cross the streets at the crossings when no car is coming, turn corners, stop now and then to look at the shops, walk
 * faster at rush hour and in rain, and thin out at night and in bad weather. Cars stop for a citizen on the road (`onRoad` is read by traffic.js).
 *
 * They are drawn figures like the farmers and lamplighters (finds/figures.js): box parts, no health, no collision, not saved. They exist only within DESPAWN of the player
 * and appear in a ring round them, so the cost follows the player. How many: one per BLOCKS_PER_PERSON blocks of sidewalk within sight, times `presence` (a density, not a cap).
 * Each figure is 7 meshes; the figures are pooled, never rebuilt. Per frame a citizen costs one `stepWalker` (plain numbers, no allocation) and one pose.
 *
 * Simple routines: at rush hours the walk is fast and goes on; by day citizens stroll and window-shop; at night and in rain the number falls, and those too many walk on
 * ("leaving") until they are out of sight, then go. Nobody keeps a home: this is a walk, not a life.
 */
import {cellLightAt} from "../shaders/mob.js";
import * as THREE from "three";
import {personFigure, disposeFigure, poseGnome} from "../finds/figures.js";
import {figureAppearance} from "../people/index.js";
import {turnBetween} from "../finds/people.js";
import {skyState} from "../render.js";
import {atLeast, ERA_PRIDE} from "../world/era.js";
import {themedFlagOf, themeOfFlag} from "../people/themes.js";
import {PITCH, RADIUS_BLOCKS} from "../structures/city.js";
import {EXIT_MARGIN, BOX_HALF, ringSpot, visibleLength, yawOf} from "./lanes.js";

/** Blocks from a street's lane to the middle of its sidewalk cells (city.js STREET_HALF). */
export const WALK = 2;
/** A road counts as under a citizen's feet this far (blocks) either side of the crossing's middle: the road is BOX_HALF either side, plus the width of a body. */
export const ROAD_EDGE = BOX_HALF + 0.25;
/** A citizen waits this far (blocks) from the middle of the street it crosses: the corner cell (WALK) and the swing of a turning car, whose body reaches over the corner (a car turning in the box reaches about 4 blocks). */
export const KERB = WALK + 2;
/** A walker on its way to the corner keeps cars out of the crossing box this far (blocks) from its middle: a turning car swings that wide (lanes.js `inBox` reach). */
export const SWING_REACH = BOX_HALF + 2.6;
/** A car this near (blocks, along its street, before the citizen's line) is too close to step in front of, and after PATIENCE seconds of waiting only the nearer PATIENT_DANGER is. */
export const DANGER = 14, PATIENT_DANGER = 7, PATIENCE = 10;
/** A walker that has waited this many seconds at a kerb (a jam sits across the crossing) gives up and walks the other way. */
export const GIVE_UP = 30;
/** A car that has already passed the citizen's line by less than this (blocks) is still in the way (its length). */
const CAR_PASSING = 4;
/** Share of citizens that turn a corner rather than cross the street, and sideways spread (blocks) so two citizens meeting on a sidewalk pass side by side. */
export const TURN_CHANCE = 0.3, LANE_SPREAD = 0.3;
/** Walking speeds (blocks per second): a stroll (low, high) and the factor at rush hour and in rain. */
export const STROLL = [1.1, 1.7], HURRY = 1.45;
/** Window-shopping: chance per second of stopping, how long (low, high seconds), and the least walk between two stops. A citizen does not stop within STOP_FREE blocks of a crossing. */
export const LOOK_RATE = 0.05, LOOK_TIME = [3, 8], LOOK_GAP = 14, STOP_FREE = 6;
/** Rush hours of the day clock (0..1): the middle and the half width of each. */
export const RUSH_HOURS = [[0.08, 0.04], [0.42, 0.04]];
/** A walker stops for the player this near ahead (blocks): along its way, and to the side. */
const PLAYER_AHEAD = 1.4, PLAYER_SIDE = 0.7;
/** Stride (radians of the leg swing cycle per block walked), leg swing amplitude (radians) and how fast the amplitude follows the walk (per second). */
const STRIDE = 2.4, SWING = 0.55, SWING_EASE = 8;
/** How fast a citizen turns to its heading (share of the angle left per second), the height of its talking box and how often its light is read (seconds). */
const TURN_RATE = 8, LIGHT_EVERY = 0.5;
/** Citizens are made and removed in the ring round the player: how far (blocks) they appear (nearest, farthest), when they go (DESPAWN) and where a leaving one vanishes (VANISH). */
export const SPAWN_RING = [26, 62], DESPAWN = 85, VANISH = 30;
/** One citizen per this many blocks of sidewalk (both sides together) within the farthest spawn ring. */
export const BLOCKS_PER_PERSON = 55;
/** The streets of a district reach this far from its middle (city.js). */
const REACH = (RADIUS_BLOCKS + 0.5) * PITCH;
/** Seconds between spawn tries. */
const SPAWN_EVERY = 0.3;
/** A district's paving ends here: a citizen turns back this far (blocks) before the end of a street. */
const TURN_BACK = EXIT_MARGIN + 4;

/**
 * Pure function. How many citizens a street holds, relative to a busy noon: fewest at night, fewer still in rain.
 *
 * @param {number} day - daylight 0 (night) .. 1 (noon), render.js `skyState(tod).day`
 * @param {boolean} wet - rain or snow bad enough to seek cover
 * @returns {number} 0.1 .. 1
 *
 * @example presence(1, false) // 1
 * @example presence(0, false) // 0.1 (night: a few night owls)
 * @example presence(1, true) // 0.2 (noon in rain)
 */
export const presence = (day, wet) => (wet ? 0.2 : 1) * (0.1 + 0.9 * day);

/**
 * Pure function. Whether the day clock is inside a rush hour.
 *
 * @param {number} tod - time of day 0..1
 * @example isRush(0.08) // true
 * @example isRush(0.25) // false
 */
export const isRush = tod => RUSH_HOURS.some(([mid, half]) => Math.abs(tod - mid) < half);

/**
 * Pure function. World x and z of a point `s` along a street's sidewalk, written into `out` (no allocation).
 *
 * @param {{axis: string, lane: number}} line - lanes.js street
 * @param {number} side - +1 or -1: which sidewalk
 * @param {number} s - world coordinate along the street's axis
 * @param {number} lat - sideways offset on the sidewalk (blocks)
 * @param {number[]} out
 *
 * @example sidewalkXZ({axis: "z", lane: 11.5}, 1, 30, 0, []) // [13.5, 30]
 * @example sidewalkXZ({axis: "x", lane: 11.5}, -1, 30, 0, []) // [30, 9.5]
 */
export function sidewalkXZ(line, side, s, lat, out) {
  const across = line.lane + side * WALK + lat;
  if (line.axis === "x") { out[0] = s; out[1] = across; } else { out[0] = across; out[1] = s; }
  return out;
}

/**
 * Pure function. The first crossing on a street that a walker at `s` going `dir` has not left behind, or null: the one it stands on counts until it is clear of the road.
 *
 * @param {{crossings: {s: number}[]}} line - lanes.js street (crossings sorted by s)
 * @param {number} s @param {number} dir - +1 or -1
 *
 * @example const line = {crossings: [{s: 10}, {s: 32}]}; nextCrossing(line, 0, 1).s // 10
 * @example const line = {crossings: [{s: 10}, {s: 32}]}; nextCrossing(line, 11, 1).s // 10 (still on the road)
 * @example const line = {crossings: [{s: 10}, {s: 32}]}; nextCrossing(line, 13, 1).s // 32
 * @example const line = {crossings: [{s: 10}, {s: 32}]}; nextCrossing(line, 40, 1) // null
 * @example const line = {crossings: [{s: 10}, {s: 32}]}; nextCrossing(line, 40, -1).s // 32
 */
export function nextCrossing(line, s, dir) {
  const list = line.crossings;
  if (dir > 0) { for (let i = 0; i < list.length; i++) if (list[i].s - s > -ROAD_EDGE) return list[i]; return null; }
  for (let i = list.length - 1; i >= 0; i--) if (s - list[i].s > -ROAD_EDGE) return list[i];
  return null;
}

/**
 * Query. Whether a car is coming that a citizen at a kerb should wait for: a car in the crossing's box, or a car on the street being crossed that is yet to reach the
 * citizen's line (within `danger` blocks) or is just passing it, and is not stopped.
 *
 * @param {{box: {owner: object|null}, other: {axis: string, dir: number, cars: object[]}}} cr - a crossing of the citizen's street (lanes.js)
 * @param {number} across - the citizen's coordinate along the crossed street's axis (where its line meets that street)
 * @param {number} danger - blocks
 * @returns {boolean}
 *
 * @example carsComing({box: {owner: null}, other: {axis: "z", dir: 1, cars: [{z: -8, speed: 6}]}}, 0, 14) // true (8 blocks before the line, moving)
 * @example carsComing({box: {owner: null}, other: {axis: "z", dir: 1, cars: [{z: -30, speed: 6}]}}, 0, 14) // false
 * @example carsComing({box: {owner: null}, other: {axis: "z", dir: 1, cars: [{z: -3, speed: 0}]}}, 0, 14) // false (stopped at the line: it waits for the walker)
 */
export function carsComing(cr, across, danger) {
  if (cr.box.owner) return true;
  const other = cr.other, cars = other.cars;
  for (let i = 0; i < cars.length; i++) {
    const c = cars[i], ahead = (across - (other.axis === "x" ? c.x : c.z)) * other.dir;
    if (ahead < -CAR_PASSING || ahead > danger) continue;
    if (c.speed > 0.5 || ahead < 2) return true;
  }
  return false;
}

/**
 * Command. The state of one citizen: a plain record the figures and the step read and write.
 *
 * @param {object} city - traffic.js district {plan, net, y}
 * @param {object} line - lanes.js street
 * @param {number} s - world coordinate along the street
 * @param {number} side @param {number} dir - +1 or -1
 * @param {() => number} roll - random numbers in [0, 1)
 * @returns {object}
 */
export function newWalker(city, line, s, side, dir, roll) {
  const speed = STROLL[0] + roll() * (STROLL[1] - STROLL[0]);
  return {
    city, line, s, side, dir, speed, lat: (roll() - 0.5) * 2 * LANE_SPREAD, x: 0, y: city.y, z: 0, mode: "walk", timer: 0, waited: 0, sinceLook: roll() * LOOK_GAP,
    reach: SWING_REACH, cross: null, gated: null, turnedAt: null, wantTurn: false, leaving: false, onRoad: false, moving: true, amp: 0, phase: roll() * 6.28, yaw: 0, lightT: roll() * LIGHT_EVERY, fig: null,
  };
}

/**
 * Command. Turns a walker standing on a corner cell on to the sidewalk of the street it was about to cross, walking away from the street it left (the way the corner
 * leads: it does not double back over the road it just left): the same spot, a new street.
 *
 * @param {object} w - walker (newWalker) on the corner cell before crossing `cr`
 * @param {object} cr - the crossing
 */
export function turnCorner(w, cr) {
  const across = w.line.lane + w.side * WALK + w.lat, was = w.dir;
  w.line = cr.other; w.s = across; w.dir = w.side; w.side = -was;
  w.cross = null; w.gated = null; w.waited = 0; w.turnedAt = cr.box;
}

/**
 * Command. One step of one citizen (see the file header): walk, stop at a kerb until the street is clear, cross, turn corners, stop to look, turn back at the end of the
 * street. It writes `x`, `z`, `onRoad`, `moving`, `mode` and the heading `hx`, `hz`; no allocation.
 *
 * @param {object} w - walker (newWalker)
 * @param {number} dt - seconds
 * @param {{roll: () => number, hurry: boolean, stroll: boolean, player: {x: number, y: number, z: number}}} ctx - `stroll`: they may stop to look
 */
export function stepWalker(w, dt, ctx) {
  const line = w.line;
  w.onRoad = false;
  w.sinceLook += dt;
  if (w.mode === "look") {
    w.timer -= dt; w.moving = false;
    if (w.timer <= 0) w.mode = "walk";
    return place(w);
  }
  const dir = w.dir, cr = nextCrossing(line, w.s, dir), a = cr ? (cr.s - w.s) * dir : Infinity;
  if (w.waited > GIVE_UP) { w.dir = -dir; w.waited = 0; w.cross = w.gated = null; return stepWalker(w, 0, ctx); }
  let go = true;
  if (cr && w.cross !== cr && w.gated !== cr && a <= KERB) { // at the kerb: wait while a car holds the crossing (its body swings over the corner), then walk on to the corner
    w.s = cr.s - dir * KERB;
    if (cr.box.owner) { w.waited += dt; go = false; } else { w.gated = cr; w.wantTurn = ctx.roll() < TURN_CHANCE; }
  }
  if (go && cr && w.gated === cr && w.cross !== cr && a > WALK && cr.box.owner) go = false; // a car took the crossing while it walked up: stay back from the swing
  if (go && cr && w.gated === cr && w.cross !== cr && a <= WALK) { // on the corner cell: turn the corner, or cross once no car is coming
    if (w.wantTurn) { turnCorner(w, cr); return stepWalker(w, 0, ctx); }
    w.s = cr.s - dir * WALK;
    if (carsComing(cr, line.lane + w.side * WALK + w.lat, w.waited > PATIENCE ? PATIENT_DANGER : DANGER)) { w.waited += dt; go = false; }
    else { w.cross = cr; w.waited = 0; }
  } else if (go && w.mode === "walk" && ctx.stroll && !w.leaving && !w.turnedAt && w.sinceLook > LOOK_GAP && a > STOP_FREE && ctx.roll() < LOOK_RATE * dt) {
    w.mode = "look"; w.timer = LOOK_TIME[0] + ctx.roll() * (LOOK_TIME[1] - LOOK_TIME[0]); w.sinceLook = 0; w.moving = false;
    return place(w);
  }
  const p = ctx.player, hx = line.axis === "x" ? dir : 0, hz = line.axis === "z" ? dir : 0, pd = (p.x - w.x) * hx + (p.z - w.z) * hz, side = Math.abs((p.x - w.x) * hz - (p.z - w.z) * hx);
  if (go && pd > 0 && pd < PLAYER_AHEAD && side < PLAYER_SIDE && Math.abs(p.y - w.y) < 2) go = false; // someone stands in the way
  w.moving = go;
  if (go) {
    w.s += dir * w.speed * (ctx.hurry || w.leaving ? HURRY : 1) * dt;
    if (Math.abs(w.s - line.centre) > line.half - TURN_BACK) { w.dir = -dir; w.s = line.centre + Math.sign(w.s - line.centre) * (line.half - TURN_BACK); w.cross = w.gated = null; }
  }
  const gate = w.gated;
  if (gate && !w.cross && (gate.s - w.s) * w.dir <= KERB + 0.05 && (gate.s - w.s) * w.dir > 0) w.onRoad = true; // up to the corner cell: cars keep out of the crossing
  if (w.cross) {
    const ahead = (w.cross.s - w.s) * w.dir;
    if (ahead < -ROAD_EDGE) { w.turnedAt = w.cross.box; w.cross = w.gated = null; } else if (ahead < ROAD_EDGE) w.onRoad = true;
  }
  place(w);
  const tb = w.turnedAt;
  if (tb) { if (Math.abs(w.x - tb.x) >= SWING_REACH || Math.abs(w.z - tb.z) >= SWING_REACH) w.turnedAt = null; else w.onRoad = true; } // just across a street or round a corner: still in a turning car's swing
}

/** Command. Writes the world x and z of a walker from its street position. */
function place(w) {
  const line = w.line, across = line.lane + w.side * WALK + w.lat;
  if (line.axis === "x") { w.x = w.s; w.z = across; } else { w.x = across; w.z = w.s; }
}

export class Citizens {
  /**
   * @param {object} game
   * @param {import("./traffic.js").Traffic} traffic - owner of the districts (its `cities`); citizens walk their lanes network
   */
  constructor(game, traffic) {
    this.g = game; this.traffic = traffic;
    this.walkers = []; this.onRoad = []; this.free = []; this.made = 0;
    this.group = new THREE.Group(); this.group.name = "citizens";
    game.renderer.scene.add(this.group);
    this.spawnClock = 0; this.count = new Map();
    this.ctx = {roll: Math.random, hurry: false, stroll: true, player: null};
  }

  /** Command. One frame: step every citizen, pose the figures, spawn and remove citizens in the ring round the player. Call once a frame, before the traffic. */
  update(dt) {
    const g = this.g, p = g.player.body, tod = g.timeOfDay, day = skyState(tod).day, wet = !!g.weather?.wet, ctx = this.ctx;
    ctx.hurry = isRush(tod) || wet; ctx.stroll = day > 0.5 && !wet; ctx.player = p;
    this.onRoad.length = 0;
    for (let i = this.walkers.length - 1; i >= 0; i--) {
      const w = this.walkers[i], dx = w.x - p.x, dz = w.z - p.z, d2 = dx * dx + dz * dz;
      if (d2 > DESPAWN * DESPAWN || (w.leaving && d2 > VANISH * VANISH)) { this.remove(i); continue; }
      stepWalker(w, dt, ctx);
      if (w.onRoad) this.onRoad.push(w);
      this.pose(w, dt);
    }
    this.spawnClock -= dt;
    if (this.spawnClock > 0) return;
    this.spawnClock = SPAWN_EVERY;
    const target = presence(day, wet);
    for (const city of this.traffic.cities.values()) this.fill(city, p, target);
  }

  /** Command. Spawns one citizen on the street of a district with most room, or sends one away when the district holds too many for the hour. */
  fill(city, p, target) {
    if (Math.hypot(p.x - city.plan.centre[0], p.z - city.plan.centre[1]) > REACH + SPAWN_RING[1]) return;
    const counts = this.count; counts.clear();
    let have = 0;
    for (const w of this.walkers) if (w.city === city) { counts.set(w.line, (counts.get(w.line) ?? 0) + 1); have++; }
    let best = null, most = 0, want = 0;
    for (const line of city.net.lines) {
      const room = 2 * visibleLength(line, p.x, p.z, SPAWN_RING[1]) / BLOCKS_PER_PERSON * target;
      want += room;
      if (room - (counts.get(line) ?? 0) > most) { most = room - (counts.get(line) ?? 0); best = line; }
    }
    if (have > want + 1) { for (const w of this.walkers) if (w.city === city && !w.leaving) { w.leaving = true; break; } return; }
    if (!best) return;
    const s = ringSpot(best, p.x, p.z, SPAWN_RING[0], SPAWN_RING[1], Math.random(), Math.random());
    if (Number.isNaN(s)) return;
    const w = newWalker(city, best, s, Math.random() < 0.5 ? -1 : 1, Math.random() < 0.5 ? -1 : 1, Math.random);
    w.fig = this.acquire(this.themeOf(city));
    place(w); w.yaw = yawOf(best.axis === "x" ? w.dir : 0, best.axis === "z" ? w.dir : 0);
    this.walkers.push(w);
  }

  /** Command. Takes a walker out, and gives its figure back to the pool. */
  remove(i) {
    const w = this.walkers[i];
    w.fig.group.visible = false; this.free.push(w.fig); w.fig = null;
    this.walkers[i] = this.walkers[this.walkers.length - 1]; this.walkers.pop();
  }

  /** Query. The theme key (people/themes.js) of a district's people, or null: era 7 worlds only, from the flags its plaza flies (people/themes.js themedFlagOf). */
  themeOf(city) {
    const flag = atLeast({era: this.g.world.era}, ERA_PRIDE) ? themedFlagOf(city.plan) : undefined;
    return themeOfFlag(flag)?.key ?? null;
  }

  /** Command (allocates only when the pool is empty). A figure for a new citizen of a district with `theme`: a free one of that theme, or a new one in a random look. */
  acquire(theme = null) {
    const at = this.free.findLastIndex(fig => fig.theme === theme), fig = at >= 0 ? this.free.splice(at, 1)[0] : this.build(theme);
    fig.group.visible = true;
    return fig;
  }

  /** Command (allocates). A new figure, added to the scene (hidden until used): a person of the human template, dressed by people/ (half feminine, half masculine, or all feminine in a themed district). Each walker is a new seed, so the street is a crowd of different people. */
  build(theme = null) {
    const fig = personFigure(figureAppearance("citizen", this.made++, {template: "human", theme: theme ?? undefined}), {tool: false});
    fig.theme = theme;
    this.group.add(fig.group);
    return fig;
  }

  /** Command. Poses one figure: place, heading (eased), leg swing, and the light of its spot now and then. */
  pose(w, dt) {
    const fig = w.fig, line = w.line, look = w.mode === "look";
    const want = look ? yawOf(line.axis === "z" ? w.side : 0, line.axis === "x" ? w.side : 0) : yawOf(line.axis === "x" ? w.dir : 0, line.axis === "z" ? w.dir : 0);
    w.yaw += turnBetween(w.yaw, want) * Math.min(1, dt * TURN_RATE);
    w.amp += ((w.moving ? SWING : 0) - w.amp) * Math.min(1, dt * SWING_EASE);
    if (w.moving) w.phase += w.speed * (this.ctx.hurry || w.leaving ? HURRY : 1) * STRIDE * dt;
    fig.group.position.set(w.x, w.y, w.z); fig.group.rotation.y = w.yaw;
    poseGnome(fig.parts, {swing: Math.sin(w.phase) * w.amp});
    w.lightT -= dt;
    if (w.lightT <= 0) { w.lightT = LIGHT_EVERY; cellLightAt(fig.lit, this.g.world, w.x, w.y + 1, w.z); }
  }

  /** Command. Removes every citizen and frees the figures (the world is closing or a new one starts). */
  stop() {
    this.group.removeFromParent();
    for (const fig of [...this.free, ...this.walkers.map(w => w.fig)]) disposeFigure(fig);
    this.walkers.length = 0; this.free.length = 0; this.onRoad.length = 0;
  }
}
