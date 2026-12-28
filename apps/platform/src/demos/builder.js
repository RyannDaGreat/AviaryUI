/* Helpers for writing demo levels as ASCII art. A level is a list of named segments laid side by side; every row of a
   segment must have the same width (checked, so a slipped column is an error naming the segment, not a crooked level).
   Segments are bottom-aligned: write only the rows that have something in them. `X*N` inside a row repeats X N times.
   Decoration (tufts, pines, icicles, cave walls) is grown on the back layer from the main layer with a seeded
   random generator, so a level is the same every time. */

import {asciiLevel} from "../game/level.js";
import {TILE_BY_CODE} from "../game/tiles.js";

/* Letters that stand for entities in the main rows (they must not collide with tile codes; uppercase S, I, B, U, X are tiles). */
export const BASE_LEGEND = {
  "@": {type: "start"}, G: {type: "goal"}, C: {type: "checkpoint"},
  W: {type: "waddler", dir: "left"}, E: {type: "waddler", dir: "right"}, L: {type: "waddler", dir: "left", ledges: true},
  Z: {type: "spikeback", dir: "left"}, V: {type: "spikeback", dir: "right"},
  H: {type: "hopper", dir: "left", height: 3}, J: {type: "hopper", dir: "left", height: 2},
  P: {type: "flutter", axis: "x", range: 4}, Y: {type: "flutter", axis: "y", range: 4},
  D: {type: "icicle"},
  N: {type: "cannon", dir: "left", interval: 3}, M: {type: "cannon", dir: "right", interval: 3},
  K: {type: "charger", dir: "left"}, R: {type: "charger", dir: "right"},
  Q: {type: "spring", power: "normal"}, T: {type: "spring", power: "super"},
  e: {type: "herring"}, F: {type: "frost"}, A: {type: "wing"}, O: {type: "shard"}, m: {type: "gem"},
  y: {type: "key", color: "gold"}, u: {type: "key", color: "teal"}, x: {type: "door", color: "gold"}, d: {type: "door", color: "teal"},
};

/**
 * Pure function. A row with `X*N` runs expanded.
 *
 * @example expandRow("#*4.*2o") // "####..o"
 */
export function expandRow(row) {
  return row.replace(/(.)\*(\d+)/g, (_, ch, count) => ch.repeat(Number(count)));
}

/**
 * Pure function. Segments placed side by side into rows of `height` (each segment bottom-aligned, empty above).
 * Throws when a segment's rows differ in width or it is taller than the level.
 *
 * @param {object} segments - {name: string[]} rows top to bottom
 * @returns {string[]} height rows
 *
 * @example joinSegments({a: ["#.", "##"], b: ["..", "##"]}, 3) // ["....", "#...", "####"]
 */
export function joinSegments(segments, height, layer = "main") {
  const rows = Array.from({length: height}, () => "");
  for (const [name, source] of Object.entries(segments)) {
    const seg = source.map(expandRow);
    if (seg.length > height) throw new Error(`segment "${name}" (${layer}) has ${seg.length} rows, the level has ${height}`);
    const width = seg.length ? seg[0].length : 0;
    seg.forEach((row, n) => { if (row.length !== width) throw new Error(`segment "${name}" (${layer}) row ${n}: width ${row.length}, expected ${width}: "${row}"`); });
    for (let y = 0; y < height; y++) rows[y] += seg[y - (height - seg.length)] ?? ".".repeat(width);
  }
  return rows;
}

/**
 * Pure function. A seeded random generator (mulberry32) returning numbers in [0, 1).
 *
 * @example (() => { const r = seededRandom(1); return r() === seededRandom(1)(); })() // true
 */
export function seededRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const isSolid = code => TILE_BY_CODE[code]?.solid === "solid";

/**
 * Pure function. Decoration for the back layer grown from the main rows: `surface` codes on top of solid ground (with
 * the given chances, rolled in order), `ceiling` codes hanging under solid tiles, and `wall` behind cells that have solid
 * tiles above and below them in the same column (the inside of a cave). Cells already holding decoration are kept.
 *
 * @param {string[]} main - rows with entity letters already removed (empty cells are ".")
 * @param {string[]} back - hand-placed decoration, same size
 * @param {{seed: number, surface?: [string, number][], ceiling?: [string, number][], wall?: boolean}} decor
 * @returns {string[]} back rows
 *
 * @example growDecor(["..", "##"], ["..", ".."], {seed: 1, surface: [["g", 1]]})[0] // "gg"
 */
export function growDecor(main, back, decor) {
  const random = seededRandom(decor.seed);
  const h = main.length, w = main[0].length;
  const out = back.map(row => row.split(""));
  const pick = table => { for (const [code, chance] of table) if (random() < chance) return code; return null; };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (out[y][x] !== "." || isSolid(main[y][x])) continue;
    const below = main[y + 1]?.[x], above = main[y - 1]?.[x];
    if (decor.wall && wallCell(main, x, y)) out[y][x] = "w";
    else if (decor.surface && below && isSolid(below) && main[y][x] === ".") out[y][x] = pick(decor.surface) ?? ".";
    else if (decor.ceiling && above && isSolid(above) && main[y][x] === ".") out[y][x] = pick(decor.ceiling) ?? ".";
  }
  return out.map(row => row.join(""));
}

/** Pure function. Whether a cell has solid tiles somewhere above and below it in its column (a cave interior). */
function wallCell(main, x, y) {
  let up = false, down = false;
  for (let k = y - 1; k >= 0 && !up; k--) up = isSolid(main[k][x]);
  for (let k = y + 1; k < main.length && !down; k++) down = isSolid(main[k][x]);
  return up && down;
}

/**
 * Pure function. A finished level from segments.
 *
 * @param {object} spec - {name, theme, music, timeLimit, height, legend (added to BASE_LEGEND), segments, back? (hand-placed
 *   decoration segments, same widths), front?, decor? (see growDecor)}
 * @returns {object} level in memory (asciiLevel)
 */
export function buildLevel(spec) {
  const legend = {...BASE_LEGEND, ...spec.legend};
  const main = joinSegments(spec.segments, spec.height);
  const bare = main.map(row => row.split("").map(ch => (legend[ch] ? "." : ch)).join(""));
  const hand = spec.back ? joinSegments(spec.back, spec.height, "back") : bare.map(row => ".".repeat(row.length));
  const back = spec.decor ? growDecor(bare, hand, spec.decor) : hand;
  const front = spec.front ? joinSegments(spec.front, spec.height, "front") : undefined;
  return asciiLevel({name: spec.name, theme: spec.theme, music: spec.music ?? "theme", timeLimit: spec.timeLimit, main, back, front, legend});
}
