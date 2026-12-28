/**
 * Drawing of a dungeon site (plan.js gives the site, layout.js its rooms). `drawDungeon(site, w, gen)` writes every block of the site that
 * falls in the writer w (vast/kit.js columnWriter: one surface column or one deep slab) and the writer drops the rest. Rooms whose box misses
 * the writer are skipped, so a column pays only for the rooms over it.
 *
 * Order: room shells and their contents (rooms/), then the doorways (so a neighbour's wall never closes one), then the stair shafts, the
 * entrance shrine and the exit hatch.
 */
import {ID} from "../blocks.js";
import {kindById} from "./kinds.js";
import {FACINGS, rngOf, hashInts} from "./geometry.js";
import {DOOR_W, DOOR_H, STAIR_SIDE, GRID, PIT_DEPTH} from "./constants.js";
import {toWorld, toLocal} from "./layout.js";
import {TEMPLATE_BY_ID} from "./rooms/index.js";
import {drawShrineBase, drawShrine, drawHatch} from "./surface.js";

const LETTER = "nesw";
/** A wall lamp every this many blocks along a room's walls, at this height over the floor. */
const LAMP_EVERY = 4, LAMP_ROW = 3;
/** The carved band runs round the walls at this height over the floor. */
const BAND_ROW = 4;

const idCache = new Map();
/** Query (memoized). Block id by key; throws on a missing key so a typo shows at once. */
export function bid(key) {
  let v = idCache.get(key);
  if (v === undefined) { v = ID[key]; if (v === undefined) throw new Error(`dungeons: unknown block "${key}"`); idCache.set(key, v); }
  return v;
}

/**
 * Query. A painter in a room's local frame (layout.js): a across, b along, dy over the floor (the floor block is dy 0).
 *
 * @param {object} w - columnWriter
 * @param {object} room - layout room
 * @param {object} kind - kinds.js entry
 * @param {object} site
 * @param {object[]} doors - the site's doors
 * @returns {object} painter
 */
export function painter(w, room, kind, site, doors) {
  const y = room.y, f = room.facing, s = kind.short;
  const at = (a, b) => toWorld(room, a, b);
  const P = {
    room, kind, site, A: room.A, L: room.L, h: room.h, y, w,
    rnd: rngOf(room.seed),
    /** Query. Id of the kind's block of a role ("wall", "plate" ...). */
    id: role => bid(`dg_${s}_${role}`),
    /** Query. Id of a four-facing kind block facing the local direction lf (0 forward, 1 right, 2 back, 3 left). */
    faced: (role, lf) => bid(`dg_${s}_${role}_${LETTER[(lf + f) & 3]}`),
    /** Query. Id of a stair of any key facing local lf. */
    stair: (key, lf) => bid(`${key}_${LETTER[(lf + f) & 3]}`),
    /** Query. Id of a blade pivot that swings across (lf 1) or along (lf 0) the room. */
    blade: lf => bid(`dg_${s}_blade_${FACINGS[(lf + f) & 3][0] !== 0 ? "x" : "z"}`),
    /** Query. World facing of a local direction. */
    world: lf => (lf + f) & 3,
    set: (a, dy, b, id) => { const [x, z] = at(a, b); w.set(x, y + dy, z, id); },
    get: (a, dy, b) => { const [x, z] = at(a, b); return w.get(x, y + dy, z); },
    fill: (a0, dy0, b0, a1, dy1, b1, id) => { const [xa, za] = at(a0, b0), [xb, zb] = at(a1, b1); w.fill(xa, y + dy0, za, xb, y + dy1, zb, id); },
    doors: [],
  };
  for (const d of doors) {
    if (!d.rooms.includes(room.index)) continue;
    const [a, b] = toLocal(room, d.x, d.z);
    const side = b < 0 ? "back" : b >= room.L ? "front" : a < 0 ? "left" : "right";
    P.doors.push({side, at: side === "back" || side === "front" ? a : b, kind: d.kind});
  }
  /** Query. The first door on a side, or null. */
  P.door = side => P.doors.find(d => d.side === side) ?? null;
  /** Query. Whether a local cell lies in a doorway's walking lane (the door's width, any distance into the room up to `depth`). */
  P.inLane = (a, b, depth = 2) => P.doors.some(d => {
    const half = (DOOR_W - 1) / 2;
    if (d.side === "back") return b < depth && Math.abs(a - d.at) <= half;
    if (d.side === "front") return b >= P.L - depth && Math.abs(a - d.at) <= half;
    if (d.side === "left") return a < depth && Math.abs(b - d.at) <= half;
    return a >= P.A - depth && Math.abs(b - d.at) <= half;
  });
  return P;
}

/**
 * Command. A room's shell: walls on its box's edge (bricks at the foot, a carved band, lamps), floor, ceiling, and solid rock under the floor
 * deep enough for pits.
 */
function shell(P) {
  const {A, L, h} = P, wall = P.id("wall"), brick = P.id("brick"), floor = P.id("floor"), lamp = P.id("lamp"), carved = P.id("carved");
  P.fill(-1, -PIT_DEPTH - 1, -1, A, h + 1, L, wall);
  P.fill(0, 1, 0, A - 1, h, L - 1, 0);
  P.fill(0, 0, 0, A - 1, 0, L - 1, floor);
  for (let a = -1; a <= A; a++) for (const b of [-1, L]) { P.set(a, 1, b, brick); P.set(a, BAND_ROW, b, carved); }
  for (let b = 0; b < L; b++) for (const a of [-1, A]) { P.set(a, 1, b, brick); P.set(a, BAND_ROW, b, carved); }
  for (let a = 2; a < A - 1; a += LAMP_EVERY) for (const b of [-1, L]) P.set(a, LAMP_ROW, b, lamp);
  for (let b = 2; b < L - 1; b += LAMP_EVERY) for (const a of [-1, A]) P.set(a, LAMP_ROW, b, lamp);
}

/**
 * Command. Carves a doorway through the wall (DOOR_W wide, DOOR_H high), with a trim lintel; a locked door gets a keyhole slab, a secret
 * door false-wall blocks that look like the wall.
 */
function doorway(w, d, kind) {
  const s = kind.short, half = (DOOR_W - 1) / 2, fill = d.kind === "key" ? bid(`dg_${s}_keydoor`) : d.kind === "false" ? bid(`dg_${s}_false`) : 0;
  for (let k = -half; k <= half; k++) {
    const x = d.axis === "x" ? d.x + k : d.x, z = d.axis === "x" ? d.z : d.z + k;
    w.fill(x, d.y + 1, z, x, d.y + DOOR_H, z, fill);
    w.set(x, d.y, z, bid(`dg_${s}_floor`));
    if (d.kind !== "false") w.set(x, d.y + DOOR_H + 1, z, bid(`dg_${s}_trim`));
  }
  if (d.kind === "false") return;
  for (const k of [-half - 1, half + 1]) {
    const x = d.axis === "x" ? d.x + k : d.x, z = d.axis === "x" ? d.z : d.z + k;
    w.fill(x, d.y + 1, z, x, d.y + DOOR_H, z, bid(`dg_${s}_pillar`));
  }
}

/**
 * Pure function. The cells [x, z] of the ring of a square stair shaft round its middle (cx, cz), clockwise from the north-west corner, and the
 * index of the ring cell in the middle of each side (n, e, s, w).
 *
 * @example shaftRing(0, 0).cells.length // 16
 * @example shaftRing(0, 0).cells[2] // [0, -2]
 */
export function shaftRing(cx, cz) {
  const r = (STAIR_SIDE - 1) / 2, cells = [];
  for (let x = cx - r; x < cx + r; x++) cells.push([x, cz - r]);
  for (let z = cz - r; z < cz + r; z++) cells.push([cx + r, z]);
  for (let x = cx + r; x > cx - r; x--) cells.push([x, cz + r]);
  for (let z = cz + r; z > cz - r; z--) cells.push([cx - r, z]);
  return {cells, side: [r, 3 * r, 5 * r, 7 * r]};
}

/**
 * Pure function. Facing (0 n .. 3 w) of the step from cell a to the neighbouring cell b.
 *
 * @example stepFacing([0, 0], [1, 0]) // 1
 */
const stepFacing = (a, b) => FACINGS.findIndex(([dx, dz]) => dx === b[0] - a[0] && dz === b[1] - a[1]);

/**
 * Command. A square spiral stair in a walled shaft from a top floor (yTop) down to a bottom floor (yBot): the steps run clockwise round a
 * solid core, one block down per step; a doorway at the top on side `topSide` and one at the bottom where the steps end.
 *
 * @param {object} w - writer @param {object} kind
 * @param {number} cx @param {number} cz - the shaft's middle
 * @param {number} yTop @param {number} yBot - floor ys
 * @param {number} roofY - the shaft's roof (the top room's ceiling, or the shrine roof)
 * @param {number} topSide - facing of the top doorway
 */
export function drawShaft(w, kind, cx, cz, yTop, yBot, roofY, topSide) {
  const s = kind.short, wall = bid(`dg_${s}_wall`), r = (STAIR_SIDE + 1) / 2, lamp = bid(`dg_${s}_lamp`);
  w.fill(cx - r, yBot, cz - r, cx + r, roofY, cz + r, wall);
  w.fill(cx - r + 1, yBot + 1, cz - r + 1, cx + r - 1, roofY - 1, cz + r - 1, 0);
  w.fill(cx - 1, yBot, cz - 1, cx + 1, roofY - 1, cz + 1, bid(`dg_${s}_pillar`));
  const {cells, side} = shaftRing(cx, cz), k0 = side[topSide], n = yTop - yBot, N = cells.length;
  w.set(cells[k0][0], yTop, cells[k0][1], bid(`dg_${s}_floor`));
  for (let k = 1; k < n; k++) {
    const c = cells[(k0 + k) % N], prev = cells[(k0 + k - 1) % N];
    w.set(c[0], yTop - k, c[1], bid(`dg_${s}_stair_${LETTER[stepFacing(c, prev)]}`));
    if (k % 4 === 0) { const [dx, dz] = [Math.sign(cx - c[0]), Math.sign(cz - c[1])]; w.set(c[0] + dx, yTop - k + 2, c[1] + dz, lamp); }
  }
  const [tx, tz] = cells[k0], [fx, fz] = FACINGS[topSide];
  w.fill(tx + fx, yTop + 1, tz + fz, tx + fx, yTop + 3, tz + fz, 0);
  const end = cells[(k0 + n) % N], outward = FACINGS.findIndex(([dx, dz]) => Math.abs(end[0] + dx - cx) > r - 1 || Math.abs(end[1] + dz - cz) > r - 1);
  const [ox, oz] = FACINGS[outward];
  w.fill(end[0] + ox, yBot + 1, end[1] + oz, end[0] + ox, yBot + 3, end[1] + oz, 0);
}

/**
 * Command. Draws every block of a dungeon site that falls in the writer.
 *
 * @param {object} site - plan.js site
 * @param {object} w - vast/kit.js columnWriter
 * @param {object} gen - terrain queries
 */
export function drawDungeon(site, w, gen) {
  const kind = kindById(site.kind), {rooms, doors, shafts, gx0, gz0} = site.layout;
  rooms.forEach(room => {
    if (!w.hits([room.x0 - 1, room.z0 - 1, room.x1 + 1, room.z1 + 1]) || !w.rows(room.y - PIT_DEPTH - 1, room.y + room.h + 1)) return;
    const P = painter(w, room, kind, site, doors);
    shell(P);
    TEMPLATE_BY_ID[room.template].draw(P, gen);
  });
  for (const d of doors) if (w.hits([d.x - DOOR_W, d.z - DOOR_W, d.x + DOOR_W, d.z + DOOR_W])) doorway(w, d, kind);
  drawShrineBase(w, kind, site);
  const half = GRID / 2, r = (STAIR_SIDE + 1) / 2;
  for (const sh of shafts) {
    const cx = gx0 + sh.i * GRID + half, cz = gz0 + sh.j * GRID + half;
    if (!w.hits([cx - r, cz - r, cx + r, cz + r])) continue;
    if (sh.level < 0) { if (w.rows(sh.yBot, site.yg + 1 + SHRINE_ROOF)) drawShaft(w, kind, cx, cz, site.yg + 1, sh.yBot, site.yg + 1 + SHRINE_ROOF, site.layout.entryFacing); continue; }
    const top = rooms.find(q => q.role === "stair" && q.level === sh.level);
    if (w.rows(sh.yBot, sh.yTop + top.h + 1)) drawShaft(w, kind, cx, cz, sh.yTop, sh.yBot, sh.yTop + top.h + 1, (top.facing + 2) & 3);
  }
  drawShrine(w, kind, site);
  drawHatch(w, kind, site, gen);
}

/** Rows of the shaft over the shrine's floor (its roof). */
const SHRINE_ROOF = 6;
export {SHRINE_ROOF, hashInts};
