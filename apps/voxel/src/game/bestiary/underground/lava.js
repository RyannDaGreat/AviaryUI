/**
 * What the lava creatures share (delta.js): the dawn run of the school, a way to cruise through lava, and the search for the lava cell nearest the
 * player's bank. A lava cell is a block whose `liquid` is "lava" (blocks.js); ground.js `lavaAt` tests one.
 */
import {steer, drive, go, hover, heading, angleDiff} from "../kit.js";
import {lavaAt} from "./ground.js";

/** The dawn run of the school: it peaks at this time of day (0 = dawn, 0.25 = noon; deep/biomes/lava_delta.js `time` puts the Places row here), and lasts this share of a day each side of it. */
export const RUN_CENTER = 0.02, RUN_HALF = 0.06;

/**
 * Pure function. How strongly the school runs at a time of day: 1 at the peak, falling in a straight line to 0 at RUN_HALF of a day either side,
 * and 0 for the rest of the day. The day wraps (0.99 is just before 0.01).
 *
 * @param {number} t - time of day, 0 to 1
 * @returns {number} 0 to 1
 * @example schoolRuns(0.02) // 1
 * @example schoolRuns(0.98) // 0.333 (four hundredths of a day before the peak)
 * @example schoolRuns(0.25) // 0 (noon)
 */
export const schoolRuns = t => { const d = Math.abs((((t - RUN_CENTER + 0.5) % 1) + 1) % 1 - 0.5); return Math.max(0, 1 - d / RUN_HALF); };

/** How far (blocks) up and down a cruising lava swimmer looks for the top and the floor of the lava under it. */
const LAVA_SPAN = 40;

/**
 * Command. Cruises through lava: round its home, at a depth range under the surface, turning back at the edge. Out of lava it drags toward home
 * and flops. Like bestiary/kit.js `swimmer`, for lava.
 *
 * @param {object} a - an AI step @param {object} o - {speed (blocks per second), roam (blocks round home), depth: [min, max] blocks under the surface, turn: seconds per heading}
 * @returns {true}
 */
export function lavaSwim(a, o) {
  const {m, mobs} = a, b = m.body, w = mobs.world;
  if (!lavaAt(w, b.x, b.y + b.h * 0.5, b.z)) { // stranded on a bank: back toward home
    steer(a, heading(m.home[0] - b.x, m.home[1] - b.z), 0.8);
    if (b.onGround && Math.random() < a.dt * 2) b.vy = 3;
    return drive(a, {jump: 0});
  }
  if (m.timer <= 0) {
    go(m, "walk", o.turn * (0.6 + Math.random() * 0.8));
    m.dir = Math.hypot(b.x - m.home[0], b.z - m.home[1]) > o.roam ? heading(m.home[0] - b.x, m.home[1] - b.z) : m.dir + (Math.random() - 0.5) * 2.4;
    let top = Math.floor(b.y); while (top - b.y < LAVA_SPAN && lavaAt(w, b.x, top + 1, b.z)) top++;
    let floor = Math.floor(b.y); while (b.y - floor < LAVA_SPAN && lavaAt(w, b.x, floor - 1, b.z)) floor--;
    const d = o.depth[0] + Math.random() * (o.depth[1] - o.depth[0]);
    m.bst.swimY = Math.max(floor + 0.3, Math.min(top + 1 - b.h - 0.2, top + 1 - d));
  }
  const ahead = [b.x - Math.sin(m.dir) * (b.w + 0.6), b.z - Math.cos(m.dir) * (b.w + 0.6)];
  if (!lavaAt(w, ahead[0], b.y + b.h * 0.5, ahead[1])) { m.dir += Math.PI * (0.6 + Math.random() * 0.4); m.timer = Math.min(m.timer, 1); }
  steer(a, m.dir, o.speed, {fly: true});
  hover(a, m.bst.swimY ?? b.y, {gain: 1, max: 1.5});
  return drive(a, {gravity: 0, jump: 0, drag: 0.5});
}

/**
 * Query. The lava cell nearest to a player on a bank that an eel could leap from: a lava cell with no lava above it (the surface) within `reach`
 * blocks horizontally and no more than `rise` blocks under the player's feet, and in front of the player (within `cone` radians of where they face).
 * An eel never comes at a player from behind, so a lava cell behind them does not count.
 *
 * @param {{getBlock: Function}} world @param {{x: number, y: number, z: number, yaw: number}} p - the player
 * @param {number} reach @param {number} rise @param {number} cone
 * @returns {{x: number, y: number, z: number}|null} the cell's middle, y the lava surface
 */
export function bankSpot(world, p, reach, rise, cone) {
  const px = Math.floor(p.x), pz = Math.floor(p.z), feet = Math.floor(p.y);
  let best = null, bestD = Infinity;
  for (let dz = -reach; dz <= reach; dz++) for (let dx = -reach; dx <= reach; dx++) {
    const d = Math.hypot(dx, dz);
    if (d > reach || d >= bestD) continue;
    if (d > 0 && Math.abs(angleDiff(p.yaw, heading(dx, dz))) > cone) continue;
    for (let y = feet; y >= feet - 1 - rise; y--) { // the cell under the feet is feet - 1: a surface `rise` blocks under them has its lava cell at feet - 1 - rise
      if (!lavaAt(world, px + dx, y, pz + dz)) continue;
      if (!lavaAt(world, px + dx, y + 1, pz + dz)) { best = {x: px + dx + 0.5, y: y + 1, z: pz + dz + 0.5}; bestD = d; }
      break; // the first lava from above in this column
    }
  }
  return best;
}
