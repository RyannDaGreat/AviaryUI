/**
 * Light along a coaster (owner R276: "many of the tunnels are totally black poorly lit"; "the hoops in one of the coasters"): lamps in a bore at a spacing worked out from how
 * block light falls off, and hoops, rings of glowing blocks round the track that the cart rides through.
 * Block light falls one level a block (light.js flood fill) from an emitter's level.
 */
import {ID, blocks} from "../blocks.js";

/** The block light level (0..15) a rider should have at the least lit place of a bore: about half of full light, where the faces of the rails and walls read clearly. The tests count 2 or less as black. */
export const READABLE_LIGHT = 7;

/**
 * Pure function. Blocks between two lamps so that the place midway between them, `drop` blocks under the lamps' height, still has `floor` light: a lamp of level
 * `emit` gives `emit - distance` there, the distance being half the gap along the bore plus `drop`.
 *
 * @param {number} emit - the lamp's block light level
 * @param {number} drop - blocks from the lamp down to the rider's eye
 * @param {number} [floor] - the least level wanted midway
 * @returns {number} gap in blocks, at least 1
 *
 * @example lampSpacing(13, 2) // 8: 13 - (4 + 2) = 7 midway
 * @example lampSpacing(15, 2) // 12
 * @example lampSpacing(4, 2) // 1: a lamp too weak to reach the floor lights only its own cell
 */
export const lampSpacing = (emit, drop, floor = READABLE_LIGHT) => Math.max(1, 2 * (emit - floor - drop));

/**
 * One look for every glow block a coaster places (owner: "the hoops and the hell skycaster are fucked up because the lanterns are sometimes blocks and sometimes not").
 * Cause: moonlamp and emberlamp are joined lamp models (shapes/joined.js, MASS_ARMS): a small lamp with 0 or 1 lamp neighbour, a full cube with 2 or more; lumen and cap_glow are
 * always full cubes. A ring of cells has both kinds of cell, and a bore lamp row mixes lamp layers with cube layers. So the generators choose ONE look:
 *   "cube": only blocks that are always full cubes (a ring reads as one glowing ring). "lamp": only joined lamp models, and a ring is thinned so that no two lamps touch (a touching pair is a cube).
 * Not approved by owner either way: the owner has not said which look he wants. Change the two constants below to switch; nothing else changes.
 */
export const HOOP_LOOK = "cube", BORE_LAMP_LOOK = "cube";
/** Block id of the same colour in each look: ember and moon lamps have a cube of the same colour; lumen (gold) and cap_glow (green) have the lamp that is nearest in colour. */
const LOOK_OF_BLOCK = {
  cube: {[ID.emberlamp]: ID.cn_ember_cap, [ID.moonlamp]: ID.moonstone},
  lamp: {[ID.lumen]: ID.emberlamp, [ID.cap_glow]: ID.moonlamp},
};

/**
 * Pure function. The block id of `id` in a look: the block itself when it already has that look.
 * @param {number} id @param {"cube" | "lamp"} look
 * @returns {number}
 * @example inLook(ID.emberlamp, "cube") === ID.cn_ember_cap // the lamp becomes an opaque orange cube of the same light
 * @example inLook(ID.lumen, "cube") === ID.lumen // lumen is always a cube
 * @example inLook(ID.lumen, "lamp") === ID.emberlamp
 */
export const inLook = (id, look) => {
  if (!LOOK_OF_BLOCK[look]) throw new Error(`unknown glow look ${look}`);
  return LOOK_OF_BLOCK[look][id] ?? id;
};

/**
 * Pure function. The cells of a list that touch no earlier kept cell on a face (two lamps that touch on a face draw as cubes; shapes/joined.js), first come first kept.
 * @param {number[][]} cells - [[x, y, z]]
 * @returns {number[][]}
 * @example apart([[0, 0, 0], [1, 0, 0], [2, 0, 0], [2, 1, 0]]) // [[0, 0, 0], [2, 0, 0]]
 */
export function apart(cells) {
  const kept = new Set(), out = [];
  for (const [x, y, z] of cells) {
    if ([[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].some(([dx, dy, dz]) => kept.has(`${x + dx},${y + dy},${z + dz}`))) continue;
    kept.add(`${x},${y},${z}`); out.push([x, y, z]);
  }
  return out;
}

/** Query. The block light level of a block id. @example blockLight(ID.emberlamp) // 13 */
export const blockLight = id => blocks[id].light;

/**
 * Pure function. The cells of a ring of `radius` blocks round a point of a track, in the plane across the track (the up vector and the side vector), each cell once.
 *
 * @param {number[]} p - [x, y, z] centre @param {number[]} T - unit tangent @param {number[]} U - unit up, across T @param {number} radius
 * @returns {number[][]} [[x, y, z]] cells
 *
 * @example ringCells([0.5, 10.5, 0.5], [0, 0, 1], [0, 1, 0], 3).length > 12 // a ring of 3 blocks is a dozen cells round and more
 * @example ringCells([0.5, 10.5, 0.5], [0, 0, 1], [0, 1, 0], 3).every(([x, y, z]) => z === 0) // flat across a track that runs along z
 */
export function ringCells(p, T, U, radius) {
  const N = [T[1] * U[2] - T[2] * U[1], T[2] * U[0] - T[0] * U[2], T[0] * U[1] - T[1] * U[0]], cells = new Map();
  const steps = Math.ceil(2 * Math.PI * radius / 0.5); // a step of half a block, so neighbours touch and the ring has no gaps
  for (let k = 0; k < steps; k++) {
    const a = 2 * Math.PI * k / steps, c = Math.cos(a) * radius, s = Math.sin(a) * radius, x = Math.floor(p[0] + U[0] * c + N[0] * s), y = Math.floor(p[1] + U[1] * c + N[1] * s), z = Math.floor(p[2] + U[2] * c + N[2] * s);
    cells.set(`${x},${y},${z}`, [x, y, z]);
  }
  return [...cells.values()];
}

/**
 * Pure function. Where the rings of a hoop run are: sample indexes of the track, one every `gap` blocks from block `from` for `count` rings.
 * @param {{n: number, h: number}} track @param {{from: number, count: number, gap: number}} run
 * @returns {number[]} sample indexes
 * @example hoopSamples({n: 100, h: 2}, {from: 10, count: 3, gap: 8}) // [5, 9, 13]
 */
export const hoopSamples = (track, {from, count, gap}) => Array.from({length: count}, (_, k) => Math.round((from + k * gap) / track.h)).filter(i => i >= 0 && i < track.n);

/**
 * Command. Draws a run of hoops into a column: at each ring of the run a ring of glowing blocks round the track, the block changing from ring to ring along `blocks`
 * (so a rider sees the colours run past). Only into air, so rock, rails, posts and lining are never replaced. Idempotent: a ring is drawn whole into every column it touches.
 *
 * @param {object} b - column builder @param {import("../rails/track.js").Track} track @param {{from: number, count: number, gap: number, radius: number, blocks: number[]}} run
 */
export function drawHoops(b, track, run) {
  const reach = Math.ceil(run.radius) + 1;
  for (const [k, i] of hoopSamples(track, run).entries()) {
    const p = track.P[i];
    if (p[0] + reach < b.x0 || p[0] - reach > b.x1 + 1 || p[2] + reach < b.z0 || p[2] - reach > b.z1 + 1) continue;
    const id = inLook(run.blocks[k % run.blocks.length], HOOP_LOOK), ring = ringCells(p, track.T[i], track.U[i], run.radius);
    for (const [x, y, z] of HOOP_LOOK === "lamp" ? apart(ring) : ring) if (b.inside(x, z) && b.get(x, y, z) === 0) b.set(x, y, z, id);
  }
}

/**
 * Command. Hangs a lamp every `lampSpacing` blocks of the stretch: under the roof of a bore (the first non-air cell above the rider must be the stone brick of the lining; the lamp replaces it, flush in the roof, so it is
 * never in the rails' clearance), or, where there is no roof and the rails are lower than `openBelow` (the lava hall, a cavern: dark all the same), under the rails. The lamp's own level gives the gap,
 * so a brighter lamp is hung farther apart; `block` may be a function of the height (the colour of the layer).
 *
 * @param {object} b - column builder @param {import("../rails/track.js").Track} track - the stretch
 * @param {number | ((y: number) => number)} block - lamp block id, or one for each height of the track
 * @param {number} drop - blocks from a lamp to the rider's eye (see lampSpacing)
 * @param {number} [openBelow] - rails under this y with no roof get a lamp under them (default: none)
 * @param {import("../rails/track.js").Track} [whole] - the whole course: no lamp goes in the clearance of any of its rails, also of another stretch (default: the stretch)
 */
export function lightBore(b, track, block, drop, openBelow = -Infinity, whole = track) {
  let next = 0;
  for (let i = 0; i < track.n; i++) {
    const p = track.P[i], s = i * track.h, id = inLook(typeof block === "function" ? block(p[1]) : block, BORE_LAMP_LOOK), gap = lampSpacing(blockLight(id), drop);
    if (s < next) continue;
    const U = track.U[i], x = Math.floor(p[0]), z = Math.floor(p[2]), rail = Math.floor(p[1]);
    if (!b.inside(x, z)) continue;
    let hung = false;
    for (let d = ROOF_FROM; d <= ROOF_FROM + LAMP_SEARCH; d++) { // up along the rider's up (on a steep drop the roof is not straight over the rail in the world)
      const lx = Math.floor(p[0] + U[0] * d), ly = Math.floor(p[1] + U[1] * d), lz = Math.floor(p[2] + U[2] * d);
      if (!b.inside(lx, lz)) break;
      const here = b.get(lx, ly, lz);
      if (here === 0) continue;
      if (here === ID.stone_brick && !nearRails(whole, [lx + 0.5, ly + 0.5, lz + 0.5])) { b.set(lx, ly, lz, id); hung = true; } // the lining of a tunnel (tunnels.js lineBore, hell_draw sealBore); anything else over the rails is not a bore's roof
      break;
    }
    if (!hung && p[1] < openBelow && b.get(x, rail - UNDER_RAIL, z) === 0 && !nearRails(whole, [x + 0.5, rail - UNDER_RAIL + 0.5, z + 0.5])) { b.set(x, rail - UNDER_RAIL, z, id); hung = true; } // not on a dive: there the cell under the rail is where the rails are a moment later
    if (hung) next = s + gap;
  }
}
/** Blocks under the rail's cell that a lamp hangs under the rails, clear of the ties (the bed is one block under the rail). */
const UNDER_RAIL = 2;
/** The space the cart needs round a rail sample (blocks): half the width across, from under the rail to over it. The coherence check of the same name (tests/coherence/coaster.mjs CLEARANCE) measures it; keep them equal. */
const CLEARANCE = {across: 0.65, under: -0.22, over: 1.2};
/**
 * Query. Whether a cell (its centre) touches the clearance of the rails of the stretch: a lamp there would sit in the cart's way, as on a tight helix where the roof of one coil is the rails of the
 * next, or on a dive where the cell under the rails is where they are a moment later. Looks at every sample (a column holds a few lamps, a stretch a few thousand samples).
 * @param {import("../rails/track.js").Track} track @param {number[]} c - centre of the cell [x, y, z]
 */
function nearRails(track, c) {
  const half = 0.87; // half a cell's diagonal: the cell touches the volume when its centre is this close to it
  for (let j = 0; j < track.n; j++) {
    const P = track.P[j], d = [c[0] - P[0], c[1] - P[1], c[2] - P[2]];
    if (Math.abs(d[0]) > MAX_NEAR || Math.abs(d[1]) > MAX_NEAR || Math.abs(d[2]) > MAX_NEAR) continue;
    const T = track.T[j], U = track.U[j], S = [T[1] * U[2] - T[2] * U[1], T[2] * U[0] - T[0] * U[2], T[0] * U[1] - T[1] * U[0]], dot = v => d[0] * v[0] + d[1] * v[1] + d[2] * v[2];
    if (Math.abs(dot(S)) <= CLEARANCE.across + half && dot(U) >= CLEARANCE.under - half && dot(U) <= CLEARANCE.over + half && Math.abs(dot(T)) <= track.h / 2 + half) return true;
  }
  return false;
}
/** A sample farther than this from a cell on any axis cannot reach it: the widest of the volume (across, over) plus half a cell's diagonal, rounded up. */
const MAX_NEAR = 3;

/** Blocks over the rail (along its up vector) where a lamp starts to look for the roof, past the rails' clearance (1.2 over the rail), and how many blocks farther it looks: the bore's roof is 3.2 over the rail, and rock beyond that is not this bore's. */
const ROOF_FROM = 2, LAMP_SEARCH = 3;
