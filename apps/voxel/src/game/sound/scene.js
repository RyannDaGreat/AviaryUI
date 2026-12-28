/**
 * What is around the listener that makes sound: sea water, waterfalls, campfires, glass towers. The scans read blocks through `getBlock`
 * and run about once a second; the rest of this file turns counts into levels and event rates (pure functions, tested in node).
 */
import {blocks, ID} from "../blocks.js";
import {SEA} from "../constants.js";
import {clamp, smoothstep} from "./analysis.js";

/** Near scan box: radius around the listener in x and z, blocks up and down. Every cell is read (a campfire is one block, a coarser grid would miss it). */
export const NEAR_RADIUS = 14, NEAR_UP = 8, NEAR_DOWN = 5;
/** Sea scan: radius in blocks and grid step. Sea surface cells are wide, so a 4-block grid finds them. */
export const SEA_RADIUS = 48, SEA_STEP = 4;
/** Sea cells at which waves are at full level, and the distance (blocks) to the nearest one where they are full / gone. */
const SEA_FULL = 40, SEA_NEAR = 18, SEA_FAR = 44;
/** Water cells in a falling column (water above and below, air beside) needed for a waterfall emitter. */
export const FALL_MIN = 4;
/** Glass blocks in the near box at which the city hum is at full level. */
const GLASS_FULL = 60;

/** Block ids that count as city glass (towers, windows, panes); ice is not city. */
const CITY_GLASS = new Set(blocks.filter(b => /^glass|window_lit|glass_tower/.test(b.key)).map(b => b.id));

/**
 * Pure function. Level of the waves from the sea cells found and the distance to the nearest.
 *
 * @param {number} count - sea surface cells found in the scan
 * @param {number} nearest - distance in blocks to the nearest one
 * @returns {number} 0..1
 * @example surfLevel(40, 10) // 1 (on the beach)
 * @example surfLevel(40, 44) // 0 (far inland)
 * @example surfLevel(0, 5) // 0 (no sea)
 */
export const surfLevel = (count, nearest) => clamp(count / SEA_FULL, 0, 1) * (1 - smoothstep(SEA_NEAR, SEA_FAR, nearest));

/**
 * Pure function. City hum level from the number of glass blocks near the listener.
 *
 * @example humLevel(0) // 0
 * @example humLevel(30) // 0.5
 */
export const humLevel = glass => clamp(glass / GLASS_FULL, 0, 1);

/**
 * Pure function. Birds per minute from the time, place and weather.
 *
 * @param {object} s - {daylight 0..1, dawn: 1 in the early morning, sky: sky exposure 0..1, leaf: share of rays on leaves, birdy: biome factor 0..1, rain: 0..1}
 * @returns {number} events per minute
 * @example birdRate({daylight: 1, dawn: 0, sky: 1, leaf: 0.3, birdy: 1, rain: 0}) // about 13
 * @example birdRate({daylight: 0, dawn: 0, sky: 1, leaf: 0.3, birdy: 1, rain: 0}) // 0 (night)
 * @example birdRate({daylight: 1, dawn: 0, sky: 0, leaf: 0, birdy: 1, rain: 0}) // about 0.5 (indoors or in a cave: only the faintest)
 */
export function birdRate({daylight, dawn, sky, leaf, birdy, rain}) {
  const foliage = clamp(0.35 + leaf * 2, 0, 1.4), openness = 0.4 + 0.6 * clamp(sky, 0, 1);
  return BIRDS_PER_MINUTE * birdy * daylight ** 1.5 * (1 + DAWN_BOOST * dawn) * foliage * openness * (1 - rain) * (sky < 0.1 ? 0.25 : 1);
}
/** Birds per minute at full strength (a rich wood at midday), and how much louder the dawn chorus is. */
const BIRDS_PER_MINUTE = 14, DAWN_BOOST = 0.6;

/** Biome keys by how much bird life they have (0 none .. 1 a chorus). Others count 0.3. */
export const BIRDY = {woods: 1, weald: 1, glade: 1, dell: 1, bloom: 0.8, oasis: 0.7, flats: 0.6, sinkhole: 0.6, crater: 0.5, savanna: 0.5, taiga: 0.5, needle: 0.5, bog: 0.4, peaks: 0.1, mesa: 0.1, frost: 0.05, bay: 0, dunes: 0, hollow: 0};

/** Biomes that croak at night (frogs). */
export const FROGGY = new Set(["bog", "sinkhole", "oasis"]);
/** Biomes of woods where owls call at night. */
export const OWLISH = new Set(["woods", "needle", "taiga", "weald", "glade"]);
/** Biomes with no crickets (too cold, too high, or nothing grows). */
export const NO_CRICKETS = new Set(["frost", "peaks", "mesa", "dunes", "hollow"]);

/**
 * Query (reads blocks). Scans the box around the listener for campfires, falling water and glass.
 *
 * @param {(x: number, y: number, z: number) => number} getBlock
 * @param {Uint8Array} liquid - 1 per block id that is water
 * @returns {{campfires: number[][], fall: {n: number, x: number, y: number, z: number}, glass: number}} campfires: [[x, y, z]] block centres; fall: count and centroid of falling-water cells
 */
export function scanNear(getBlock, liquid, px, py, pz) {
  const x0 = Math.floor(px), y0 = Math.floor(py), z0 = Math.floor(pz), campfires = [], fall = {n: 0, x: 0, y: 0, z: 0};
  let glass = 0;
  const water = (x, y, z) => { const id = getBlock(x, y, z); return id > 0 && liquid[id] === 1; };
  for (let y = y0 - NEAR_DOWN; y <= y0 + NEAR_UP; y++) for (let z = z0 - NEAR_RADIUS; z <= z0 + NEAR_RADIUS; z++) for (let x = x0 - NEAR_RADIUS; x <= x0 + NEAR_RADIUS; x++) {
    const id = getBlock(x, y, z);
    if (id <= 0) continue;
    if (id === ID.campfire) campfires.push([x + 0.5, y + 0.5, z + 0.5]);
    else if (CITY_GLASS.has(id)) glass++;
    else if (liquid[id] === 1 && water(x, y + 1, z) && water(x, y - 1, z) && water(x, y + 2, z) && (getBlock(x + 1, y, z) === 0 || getBlock(x - 1, y, z) === 0 || getBlock(x, y, z + 1) === 0 || getBlock(x, y, z - 1) === 0)) {
      fall.n++; fall.x += x + 0.5; fall.y += y + 0.5; fall.z += z + 0.5;
    }
  }
  if (fall.n) { fall.x /= fall.n; fall.y /= fall.n; fall.z /= fall.n; }
  return {campfires, fall, glass};
}

/**
 * Query (reads blocks). Finds open sea surface (water at sea level with air above) on a grid around the listener.
 *
 * @returns {{count: number, nearest: number, dx: number, dz: number}} cells found, distance to the nearest, and the unit direction to their centroid (0, 0 when none)
 */
export function scanSea(getBlock, liquid, px, pz) {
  let count = 0, nearest = Infinity, sx = 0, sz = 0;
  const x0 = Math.floor(px / SEA_STEP) * SEA_STEP, z0 = Math.floor(pz / SEA_STEP) * SEA_STEP;
  for (let z = z0 - SEA_RADIUS; z <= z0 + SEA_RADIUS; z += SEA_STEP) for (let x = x0 - SEA_RADIUS; x <= x0 + SEA_RADIUS; x += SEA_STEP) {
    const d = Math.hypot(x - px, z - pz);
    if (d > SEA_RADIUS) continue;
    const id = getBlock(x, SEA, z);
    if (id <= 0 || liquid[id] !== 1 || getBlock(x, SEA + 1, z) !== 0) continue;
    count++; sx += x - px; sz += z - pz;
    if (d < nearest) nearest = d;
  }
  const len = Math.hypot(sx, sz);
  return {count, nearest, dx: len > 0 ? sx / len : 0, dz: len > 0 ? sz / len : 0};
}
