/**
 * Great coasters, the blocks: what the world must hold for the rails of a long coaster (rails/track.js Track, flown by course.js). The rails themselves
 * are a spline drawn at run time (runtime.js); here are the posts under them, the tunnel and the cutting where they run into the ground, and the two stations.
 * A post stands from the ground to just under the rails and is left out where the rails are low or inside the ground, or where another pass of the track
 * (under a loop's top) is lower in that column. Posts of a whole course are decided once (`postsOf`), so every chunk column agrees.
 * Where the rails run through rock the bore is lined: stone brick walls, floor and roof, with a warm fairy light hanging from the roof every few blocks.
 */
import {blocks, ID} from "../blocks.js";
import {BODY, undersideAt} from "../themepark/coaster.js";
import {STATION} from "./course.js";
import {isBuildingBlock} from "./buildingblock.js";
import {ERA_COASTER_FIT} from "../world/era.js";

/** Lowest gap (blocks) between the ground and the underside of the rails that gets a post, and the horizontal reach (blocks) of the track's body that counts for a column. */
const POST_MIN = 2, POST_CLEAR = 0.7;
/** Posts of a low track every POST_GAP blocks; a high one needs fewer: a gap of a sixth of its height, no more than POST_GAP_MAX. Above TALL a post is chalk brick, below it oak. */
const POST_GAP = 4, POST_GAP_MAX = 24, TALL = 24;
/** Tunnel: horizontal radius of the bore, blocks of room over the rails' point, and the room over the top of the body (an inverted coaster's rails are higher: body.js). The floor is the lowest point of the body (undersideAt). */
const BORE = {radius: 2.4, over: 3.2, head: 1.5, side: 0.9};
/** A tunnel under ground that is at most this far over the bore's roof is cut open to the sky instead (a cutting), clearing this many blocks above the ground for trees. */
const CUTTING = {depth: 3, trees: 10};
/** Tunnel lining: how far (blocks) the brick wall reaches beyond the bore's radius, the blocks of track between two lights, and how far over the bore's usual roof a light looks for the actual roof (a climbing bore is cut higher in the column than this sample's own roof). */
export const LINING = {thick: 1.2, lamp: 10, roofSearch: 5};
/** Station deck: half width (blocks) either side of the track, and the gate arch: height of its legs and how far from the track's middle they stand. */
export const DECK_HALF = 2, GATE = {height: 7, side: 3};

/**
 * Pure function. The y of the lowest point of the body of a train at sample `i` when it reaches `track.flags.bodyUp` blocks over the track's point (the default is the cart's own: themepark/coaster.js undersideAt).
 * @example undersideOf({P: [[0, 10, 0]], T: [[0, 0, -1]], U: [[0, 1, 0]], flags: {}}, 0) // 9.78 (a flat, level track)
 */
export function undersideOf(track, i) {
  const up = track.flags?.bodyUp ?? BODY.over, T = track.T[i], U = track.U[i], Sy = T[2] * U[0] - T[0] * U[2];
  return track.P[i][1] - Math.abs(Sy) * BODY.across - Math.abs(T[1]) * BODY.along + Math.min(-BODY.under * U[1], up * U[1]);
}

/** Pure function. The horizontal radius of the bore: the usual BORE.radius, or wider where the body reaches far (an inverted coaster's rails over a cart that rolls on its side). */
export const boreRadius = track => Math.max(BORE.radius, (track.flags?.bodyUp ?? BODY.over) + BORE.side);

/** Pure function. The y over a point of the track that the bore's roof is cut to: the usual BORE.over, or higher over a taller body. */
export const roofOver = track => Math.max(BORE.over, (track.flags?.bodyUp ?? BODY.over) + BORE.head);

/**
 * Pure function. The posts under a whole course: [[x, z, top, bottom, brick]] (world cell, the highest block, the lowest block, and whether it is chalk brick).
 * Needs the course's Track (every sample's position, tangent and up) and `groundAt(x, z)`, the top ground block of a column.
 *
 * @param {import("../rails/track.js").Track} track @param {(x: number, z: number, y: number) => number} groundAt - the ground under a point at height y (a floating island under the rails counts)
 * @returns {number[][]}
 */
export function postsOf(track, groundAt) {
  const under = track.P.map((_, i) => undersideAt(track, i)), columns = new Map(), posts = new Map();
  const reach = (p, x, z) => Math.hypot(Math.max(x - p[0], 0, p[0] - (x + 1)), Math.max(z - p[2], 0, p[2] - (z + 1))) < POST_CLEAR;
  for (let i = 0; i < track.n; i++) { // which samples' bodies reach which columns
    const p = track.P[i];
    for (let x = Math.floor(p[0] - POST_CLEAR); x <= Math.floor(p[0] + POST_CLEAR); x++) for (let z = Math.floor(p[2] - POST_CLEAR); z <= Math.floor(p[2] + POST_CLEAR); z++) {
      if (!reach(p, x, z)) continue;
      const key = `${x},${z}`;
      if (!columns.has(key)) columns.set(key, []);
      columns.get(key).push(i);
    }
  }
  let next = 0;
  for (let i = 0; i < track.n; i++) {
    const s = i * track.h;
    if (s < next) continue;
    const x = Math.floor(track.P[i][0]), z = Math.floor(track.P[i][2]), key = `${x},${z}`, ground = groundAt(x, z, under[i]), height = under[i] - ground;
    next = s + Math.min(POST_GAP_MAX, Math.max(POST_GAP, height / 6));
    if (posts.has(key) || height < POST_MIN + 1) continue;
    const here = columns.get(key) ?? [];
    let low = Infinity, other = Infinity;
    for (const j of here) if (Math.abs(j - i) * track.h <= 6) low = Math.min(low, under[j]); else other = Math.min(other, under[j]);
    const top = Math.floor(low) - 1;
    if (!Number.isFinite(low) || top - ground < POST_MIN || other < low + 0.5) continue; // too low, or another pass of the track is under this one
    posts.set(key, [x, z, top, ground - 2, top - ground > TALL]);
  }
  return [...posts.values()];
}

/** Query. Whether a column holds a block of a building between y0 and y1: a post there would replace a wall or a floor (a post stands on free ground only). */
const standsInBuilding = (b, x, z, y0, y1) => { for (let y = y0; y <= y1; y++) if (isBuildingBlock(b.get(x, y, z))) return true; return false; };

/** Command. Draws the posts of a list that stand in this column (not where a building stands: era 14). */
export function drawPosts(b, posts) {
  for (const [x, z, top, bottom, brick] of posts) if (b.inside(x, z) && !(b.era >= ERA_COASTER_FIT && standsInBuilding(b, x, z, bottom, top))) b.fill(x, bottom, z, x, top, z, brick ? ID.chalk_brick : ID.oak_log);
}

/**
 * Command. Bores the tunnel and cuts the cuttings of a stretch of track in this column: every 0.5 blocks of track, the cells within BORE.radius
 * of its point (horizontally) from just under the ties to over the rider are cleared; where the ground is that near over the roof the cell is cleared up to
 * the sky. Water and lava stay (a tunnel never drains a lake). Then the rock around the bore is lined (`lineBore`). Posts are drawn after, in other cells.
 *
 * @param {object} b - column builder @param {import("../rails/track.js").Track} track - a stretch (a segment) of the course
 * @param {(x: number, z: number) => number} groundAt - the top ground block of any column (terrain, or a floating island): a bore with rock over it is a tunnel and gets lined
 */
export function carve(b, track, groundAt) {
  const R = boreRadius(track), every = Math.max(1, Math.round(0.5 / track.h));
  for (let i = 0; i < track.n; i += every) {
    const p = track.P[i];
    if (p[0] + R < b.x0 || p[0] - R > b.x1 + 1 || p[2] + R < b.z0 || p[2] - R > b.z1 + 1) continue;
    const y0 = Math.floor(undersideOf(track, i)), y1 = Math.floor(p[1] + roofOver(track)); // from the lowest point of the ties (or of a rider hanging in a loop)
    for (let z = Math.max(b.z0, Math.floor(p[2] - R)); z <= Math.min(b.z1, Math.floor(p[2] + R)); z++) for (let x = Math.max(b.x0, Math.floor(p[0] - R)); x <= Math.min(b.x1, Math.floor(p[0] + R)); x++) {
      if ((x + 0.5 - p[0]) ** 2 + (z + 0.5 - p[2]) ** 2 > R * R) continue;
      const ground = b.groundAt(x, z);
      const top = ground >= y0 - 1 && ground <= y1 + CUTTING.depth ? ground + CUTTING.trees : y1; // trees and plants over the bore go too
      for (let y = y0; y <= top; y++) { const id = b.get(x, y, z); if (id > 0 && !blocks[id].liquid) b.set(x, y, z, 0); }
    }
  }
  lineBore(b, track, groundAt);
}

/** Pure function. Whether a block may be turned into lining: solid, not a liquid, and not what the course builds itself (posts, decks) or lining already. @param {number} id @example liningFits(ID.stone) // true */
export const liningFits = id => id > 0 && blocks[id].solid && !blocks[id].liquid && id !== ID.stone_brick && id !== ID.oak_log && id !== ID.oak_planks && id !== ID.chalk_brick;

/** Command. Hangs a warm light under the brick roof of the column (x, z): the first non-air cell from y1 up (within LINING.roofSearch) must be lining; nothing is done otherwise. */
function hangLamp(b, x, z, y1) {
  if (!b.inside(x, z)) return;
  for (let y = y1; y <= y1 + LINING.roofSearch; y++) {
    const id = b.get(x, y, z);
    if (id === 0) continue;
    if (id === ID.stone_brick && y > y1) b.set(x, y - 1, z, ID.fairy_warm);
    return;
  }
}

/**
 * Command. Lines the bore of a stretch of track in this column with stone brick: the wall ring around the bore (LINING.thick thick), the floor under the ties and the roof,
 * wherever the cell is rock (cells that are air stay air: a bore that comes out of a hill is lined only where it is in the hill). A warm fairy light hangs from the roof every LINING.lamp blocks.
 * Only a tunnel is lined (rock over the roof deeper than a cutting, as in `carve`): the cuttings, the stations and the open air are left as they are.
 * Run after the bore is cleared (`carve`), so a cell that another sample of the track clears is never lined.
 *
 * @param {object} b - column builder @param {import("../rails/track.js").Track} track @param {(x: number, z: number) => number} groundAt
 */
function lineBore(b, track, groundAt) {
  const R = boreRadius(track), R2 = R + LINING.thick, every = Math.max(1, Math.round(0.5 / track.h)), lampEvery = Math.max(1, Math.round(LINING.lamp / (track.h * every)));
  const line = (x, y, z) => { if (liningFits(b.get(x, y, z))) b.set(x, y, z, ID.stone_brick); };
  for (let i = 0, k = 0; i < track.n; i += every, k++) {
    const p = track.P[i];
    if (p[0] + R2 < b.x0 || p[0] - R2 > b.x1 + 1 || p[2] + R2 < b.z0 || p[2] - R2 > b.z1 + 1) continue;
    const y0 = Math.floor(undersideOf(track, i)), y1 = Math.floor(p[1] + roofOver(track));
    if (groundAt(Math.floor(p[0]), Math.floor(p[2])) <= y1 + CUTTING.depth) continue;
    for (let z = Math.max(b.z0, Math.floor(p[2] - R2)); z <= Math.min(b.z1, Math.floor(p[2] + R2)); z++) for (let x = Math.max(b.x0, Math.floor(p[0] - R2)); x <= Math.min(b.x1, Math.floor(p[0] + R2)); x++) {
      const d2 = (x + 0.5 - p[0]) ** 2 + (z + 0.5 - p[2]) ** 2;
      if (d2 > R2 * R2) continue;
      if (d2 <= R * R) { line(x, y0 - 1, z); continue; } // the floor under the ties
      for (let y = y0; y <= y1; y++) line(x, y, z);
    }
    for (let z = Math.max(b.z0, Math.floor(p[2] - R2)); z <= Math.min(b.z1, Math.floor(p[2] + R2)); z++) for (let x = Math.max(b.x0, Math.floor(p[0] - R2)); x <= Math.min(b.x1, Math.floor(p[0] + R2)); x++) {
      if ((x + 0.5 - p[0]) ** 2 + (z + 0.5 - p[2]) ** 2 <= R2 * R2) line(x, y1 + 1, z); // the roof
    }
    if (k % lampEvery === 0) hangLamp(b, Math.floor(p[0]), Math.floor(p[2]), y1);
  }
}

/**
 * Command. A station deck and its gate: planks one block under the ties for DECK_HALF cells either side of the track along the station zone, filled
 * solid down to the ground where that is not far, on posts where it is, and a gate of two oak legs with a red board over the track at the station's start.
 *
 * @param {object} b - column builder @param {import("../rails/track.js").Track} track - the course
 * @param {{from: number, to: number}} zone - the station, blocks along the track @param {boolean} gate - whether to raise the gate
 */
export function drawStation(b, track, zone, gate) {
  const first = Math.floor(zone.from / track.h), last = Math.min(track.n - 1, Math.ceil(zone.to / track.h));
  for (let i = first; i <= last; i++) {
    const p = track.P[i], T = track.T[i], side = [-T[2], T[0]], y = Math.floor(p[1] - 0.25) - 1;
    for (let w = -DECK_HALF; w <= DECK_HALF; w++) {
      const x = Math.floor(p[0] + side[0] * w), z = Math.floor(p[2] + side[1] * w);
      if (!b.inside(x, z)) continue;
      const ground = b.groundAt(x, z);
      b.fill(x, Math.max(ground, y - 3), z, x, y, z, ID.oak_planks);
      if (y - ground > 3 && (x + z) % 3 === 0) b.fill(x, ground - 1, z, x, y - 1, z, ID.oak_log);
    }
  }
  if (!gate) return;
  const p = track.P[first], T = track.T[first], side = [-T[2], T[0]], y = Math.floor(p[1] - 0.25);
  for (const s of [-GATE.side, GATE.side]) {
    const x = Math.floor(p[0] + side[0] * s), z = Math.floor(p[2] + side[1] * s);
    b.fill(x, y, z, x, y + GATE.height, z, ID.oak_log);
    b.set(x, y + GATE.height + 1, z, ID.lantern);
  }
  for (let w = -GATE.side; w <= GATE.side; w++) b.set(Math.floor(p[0] + side[0] * w), y + GATE.height, Math.floor(p[2] + side[1] * w), ID.plaster_red);
}

/** Pure function. Where the stations are along a course of `length` blocks: [{from, to}] for the start and the end. @example stationZones(500) // [{from: 0, to: 12}, {from: 486, to: 500}] */
export const stationZones = length => [{from: 0, to: STATION}, {from: length - STATION - 2, to: length}];
