/**
 * House lots along lanes. Walks a lane and, on each side, tries to put a house facing the lane (the front turns toward the nearest lane
 * cell by quarter turns, so houses follow the bends of the road, not one fixed direction). A lot is accepted when it is inside the village,
 * clear of every other lot and lane cell, on dry ground that is level enough, and its front path can climb or drop to the lane.
 */
import {localRect, rectsOverlap, rotateOffset, STEP} from "../kit.js";
import {planSteps} from "./lanes.js";
import {MAX_YARD_ROWS} from "../../garden/front.js";

/** Most random cells the lane cursor skips after a failed try. */
const SKIP_AFTER_FAIL = 2;
/** Tries per cursor position (unless the caller asks for another number), each with a smaller house. */
const TRIES = 3;
/** A home is at least this deep: a front wall, a row to stand in (the door and the ladder column), a back wall. A shrunk lot gave homes two deep, a wall pair with a door in it. */
export const MIN_HOME_DEPTH = 3;
/** Cells of lane tangent window: the lane's direction at a cell is read from the cells this far before and after. */
const TANGENT_WINDOW = 3;
/** Most blocks the floor of a house in a row of attached houses differs from the one before it (the party wall steps up a hillside). */
const MAX_STEP_IN_ROW = 1;
/** How far past the wall width (cells of lane) the search for the lane cell of the next house of a row goes, and how many cells past the yard's top a house of a row may stand from the lane (the street frontage keeps one line while the lane drifts). */
const ROW_SEARCH = 3, ROW_YARD_SLACK = 1;
/** Neighbours tried for a row, each smaller than the one before (size(t)), before the row ends. */
const ROW_TRIES = 3;
/** Blocks more ground range the whole lot of an item with a yard (roughLot) may have than a body: the pad is cut and filled, and a court up to this much off level reads as a terrace in the ground. */
const ROUGH_LOT_EXTRA = 2;

/**
 * Pure function. The axis-aligned unit step (dx, dz) of a lane at index i, from the cells TANGENT_WINDOW before and after.
 *
 * @example tangentAt([[0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [5, 0], [6, 0]], 3) // [1, 0]
 * @example tangentAt([[0, 0], [0, 1], [0, 2], [0, 3]], 1) // [0, 1]
 */
export function tangentAt(cells, i) {
  const a = cells[Math.max(0, i - TANGENT_WINDOW)], b = cells[Math.min(cells.length - 1, i + TANGENT_WINDOW)];
  const dx = b[0] - a[0], dz = b[1] - a[1];
  return Math.abs(dx) >= Math.abs(dz) ? [Math.sign(dx) || 1, 0] : [0, Math.sign(dz)];
}

/**
 * Pure function. The facing (0 n, 1 e, 2 s, 3 w) of a unit step.
 * @example facingOfUnit(0, 1) // 2
 */
export const facingOfUnit = (dx, dz) => STEP.findIndex(([x, z]) => x === dx && z === dz);

/**
 * Pure function. The world rectangle a home and its margins need: the body, the margins left, right, back, and the front row.
 *
 * @param {{ox: number, oz: number, rot: number, hw: number, d: number, margins: object}} h - placed house
 * @param {number} gap - free cells around it
 * @returns {number[]} [x0, z0, x1, z1]
 */
export const lotOf = (h, gap = 0) => {
  const m = h.margins;
  return localRect(h.ox, h.oz, h.rot, -h.hw - 1 - m.l - gap, -1 - m.f, h.hw + 1 + m.r + gap, h.d - 1 + m.b + gap);
};

/**
 * Pure function. The lot of a house in a row of attached houses: like `lotOf`, but no overhang or gap on a side it shares with a neighbour, and the
 * shared wall column belongs to the house on its right (u > 0 side), so neighbouring lots never overlap. The pad (gap 0) levels the same rectangle.
 *
 * @param {object} h - placed house with margins
 * @param {{l: boolean, r: boolean}} party - sides shared with a neighbour
 * @param {number} gap - free cells round the free sides
 * @example partyLot({ox: 10, oz: 10, rot: 0, hw: 1, d: 4, margins: {l: 0, r: 0, f: 0, b: 0}}, {l: true, r: true}, 1) // [10, 9, 11, 14]
 */
export const partyLot = (h, party, gap) => {
  const m = h.margins;
  return localRect(h.ox, h.oz, h.rot, party.l ? -h.hw + 1 : -h.hw - 1 - m.l - gap, -1 - m.f, party.r ? h.hw : h.hw + 1 + m.r + gap, h.d - 1 + m.b + gap);
};

/**
 * Query. Places houses along a lane.
 *
 * @param {object} o
 * @param {object} o.survey - makeSurvey result
 * @param {() => number} o.rnd - random floats
 * @param {number[][]} o.cells - lane centre cells in order
 * @param {object} o.laneSet - cellSet of {y, stair}: every lane cell; spur paths are added to it
 * @param {number[][]} o.taken - rectangles that are already used; accepted lots are appended
 * @param {(rect: number[]) => boolean} o.fits - whether a rectangle is inside the village
 * @param {() => {hw: number, d: number}} o.size - a random house size
 * @param {(size: object) => object} o.spec - makes a home spec for a size (spec.homeSpec bound to a vocabulary and a random stream)
 * @param {object} [o.opt] - endHouse (true: after the sides, one house at the far end of the lane, facing back down the lane), attach (a row of attached houses: `{next(row, t), join(house, party)}`; after a house is placed `next(row, t)` gives `{sz, h}` for a neighbour (t: attempt number; the first decides whether the row goes on) that shares its wall, or null to end the row; `join` marks the sides a house shares and returns the house), gap (free cells between lots), yard [min, max] cells between lane edge and door, step [min, max] cursor advance,
 *   sideOn (chance 0..1 that a home stands gable-end to the lane, its door facing along the lane with the path along its wall: it has no front garden (yard 0), the garden fence would cross the path; needs a straight lane), maxRange (largest ground height range under a body), max (most houses), dry (true: reject wet ground), skipWet, levelOf(rect) -> L, start (first cursor index), sides, tries (sizes tried at a position, 3 by default), growYard (true: a front that meets a lane or a lot is moved out one cell at a time up to yard[1])
 * @returns {object[]} houses: spec plus {ox, oz, rot, body, lot, front: [x, z]}
 */
export function lotsAlong({survey, rnd, cells, laneSet, taken, fits, size, spec, opt = {}}) {
  const {gap = 1, yard = [1, 2], maxRange = 3, max = 99, dry = true, levelOf, start = 2, sides = [-1, 1]} = opt;
  const houses = [], cursor = {};
  for (const s of sides) cursor[s] = start;
  let endTried = false;
  while (houses.length < max) {
    let side = sides.filter(s => cursor[s] < cells.length - 1).sort((a, b) => cursor[a] - cursor[b])[0], i, tx, tz, out;
    if (side !== undefined) { i = cursor[side]; [tx, tz] = tangentAt(cells, i); out = [-tz * side, tx * side]; } // out: from the lane toward the house
    else if (opt.endHouse && !endTried) { endTried = true; side = 0; i = cells.length - 1; [tx, tz] = tangentAt(cells, i); out = [tx, tz]; } // a house at the end of the lane, facing back down it
    else break;
    let placed = null;
    const why = r => { if (opt.why) opt.why[r] = (opt.why[r] ?? 0) + 1; };
    /**
     * Command (on success). Tries the house `h` of size `sz` with its front `y` cells past the lane edge: the placed house, or null. `turn` 0 faces the lane; -1 or 1
     * stands the house gable-end to the lane with its door facing back or forward along it (the front path runs along the wall to the lane: `opt.sideOn`, era 20).
     */
    const tryAt = (h, sz, y, at = i, party = null, nearL = null, turn = 0) => {
      const sideOn = turn !== 0, laneEdge = 2 + y; // the lane is two cells wide: the front cell lies this far from the centre cell
      if (sideOn && h.kind !== "home") return null;
      const jat = sideOn && turn > 0 ? at + sz.d + 1 : at, junction = cells[jat]; // the lane cell the front path ends at (a side-on house facing forward has its door past the far end of its wall)
      if (!junction) { why("outside"); return null; }
      const [cx0, cz0] = junction, reach = sideOn ? laneEdge + sz.hw + 1 : laneEdge, face = sideOn ? [tx * turn, tz * turn] : [-out[0], -out[1]];
      if (sideOn && turn > 0 && (cx0 !== cells[at][0] + tx * (sz.d + 1) || cz0 !== cells[at][1] + tz * (sz.d + 1))) { why("bend"); return null; }
      const fx = cx0 + out[0] * reach, fz = cz0 + out[1] * reach, rot = facingOfUnit(face[0], face[1]);
      const ox = fx - face[0], oz = fz - face[1], body = localRect(ox, oz, rot, -sz.hw, 0, sz.hw, sz.d - 1), cand = {...h, ox, oz, rot, body}, lot = party ? partyLot(cand, party, gap) : lotOf(cand, gap);
      if (!fits(lot)) { why("outside"); return null; }
      if (taken.some(r => rectsOverlap(lot, r)) || cellsIn(lot).some(([x, z]) => laneSet.has(x, z))) { why("overlap"); return null; }
      if (dry && cellsIn(body).some(([x, z]) => survey.wet(x, z))) { why("wet"); return null; }
      if (cand.roughLot) { // an item with a big yard behind it (the arch house and its court): the whole lot must be dry and not much rougher than a body
        const [lo2, hi2] = survey.range(lot);
        if (hi2 - lo2 > maxRange + ROUGH_LOT_EXTRA || cellsIn(lot).some(([x, z]) => survey.wet(x, z))) { why("rough"); return null; }
      }
      const [lo, hi] = survey.range(body), ly = laneSet.get(cx0, cz0)?.y;
      if (hi - lo > maxRange || ly === undefined) { why("rough"); return null; }
      let L = levelOf ? levelOf(body, [fx, fz]) : Math.round((lo + hi) / 2);
      if (nearL !== null) L = Math.max(nearL - MAX_STEP_IN_ROW, Math.min(nearL + MAX_STEP_IN_ROW, L)); // a row steps up or down a block at a time
      if (Math.abs(L - ly) > reach) { why("steep"); return null; } // the front path climbs or drops one block per cell
      const spur = Array.from({length: reach}, (_, k) => [fx - out[0] * k, fz - out[1] * k]);
      planSteps(laneSet, spur, L, ly);
      return {...cand, L, lot, front: [fx, fz], laneIndex: at, sideOn, yardOut: y, spur, yard: sideOn ? 0 : yardRows(laneSet, spur, cand, MAX_YARD_ROWS)};
    };
    /** Command. Adds houses to a row that shares walls with `first`, for as long as `opt.attach.next` gives neighbours that fit; returns the last house of the row. */
    const extendRow = first => {
      const row = [first];
      /** Command (on success). The neighbour `want` of the house `prev` of the row, sharing its wall: the placed house, or null (then nothing has changed). */
      const neighbour = (prev, want) => {
        const step = prev.hw + want.sz.hw, [px, pz] = cells[prev.laneIndex], target = [px + tx * step, pz + tz * step];
        let at = -1, yardNext = 0; // the lane cell the neighbour hangs on: as far along as the wall is, at any distance across, which only moves the yard: the fronts stay in one line
        for (let k = prev.laneIndex + 1; k < cells.length && k <= prev.laneIndex + step + ROW_SEARCH && at < 0; k++) {
          const dx = cells[k][0] - target[0], dz = cells[k][1] - target[1], y2 = prev.yardOut - (dx * out[0] + dz * out[1]);
          if (dx * tx + dz * tz === 0 && y2 >= 0 && y2 <= yard[1] + ROW_YARD_SLACK) { at = k; yardNext = y2; }
        }
        if (at < 0) return null;
        const [ax, az] = tangentAt(cells, at);
        if (ax !== tx || az !== tz) return null; // the lane bends here
        const [ux, uz] = rotateOffset(1, 0, prev.rot), toRight = ux * tx + uz * tz > 0; // is the neighbour on the local +u side of the house before it
        const partyPrev = toRight ? {l: !!prev.party?.l, r: true} : {l: true, r: !!prev.party?.r}, partyNext = toRight ? {l: true, r: false} : {l: false, r: true};
        const saved = {party: prev.party, lot: prev.lot, padRect: prev.padRect, leanTo: prev.leanTo, stairs: prev.stairs, margins: prev.margins, roof: prev.roof};
        opt.attach.join(prev, partyPrev);
        prev.lot = partyLot(prev, prev.party, gap); prev.padRect = partyLot(prev, prev.party, 0); taken[taken.indexOf(saved.lot)] = prev.lot;
        const next = tryAt(opt.attach.join({...want.h}, partyNext), want.sz, yardNext, at, partyNext, prev.L);
        if (next) { next.padRect = partyLot(next, next.party, 0); return next; }
        const cur = prev.lot; Object.assign(prev, saved); if (!saved.padRect) delete prev.padRect; taken[taken.indexOf(cur)] = prev.lot;
        return null;
      };
      for (;;) {
        const prev = row[row.length - 1];
        let next = null;
        for (let t = 0; t < ROW_TRIES && !next; t++) { const want = opt.attach.next(row, t); if (!want) break; next = neighbour(prev, want); } // a smaller neighbour when the first does not fit
        if (!next) break;
        houses.push(next); taken.push(next.lot); row.push(next);
      }
      return row[row.length - 1];
    };
    const turn0 = opt.sideOn && side !== 0 && rnd() < opt.sideOn ? (rnd() < 0.5 ? -1 : 1) : 0; // this try stands gable-end to the lane (era 20); a house that does not fit that way is tried facing the lane
    for (const turn of turn0 ? [turn0, 0] : [0]) for (let t = 0; t < (opt.tries ?? TRIES) && !placed; t++) {
      const sz = size(t), y0 = yard[0] + Math.floor(rnd() * (yard[1] - yard[0] + 1)), h = spec(sz);
      for (let y = y0; y <= (opt.growYard ? yard[1] : y0) && !placed; y++) placed = tryAt(h, sz, y, i, null, null, turn); // growYard: a front that hits a lane is moved out, up to the yard's top
    }
    if (placed) {
      if (side === 0) placed.laneEnd = true;
      houses.push(placed); taken.push(placed.lot);
      if (opt.attach && side !== 0 && !placed.sideOn) placed = extendRow(placed);
      cursor[side] = placed.laneIndex + (placed.sideOn ? placed.d + 1 : placed.hw * 2 + 1) + (placed.gapAfter ?? gap) + Math.floor(rnd() * 2);
    } else cursor[side] = i + 1 + Math.floor(rnd() * SKIP_AFTER_FAIL);
  }
  return houses;
}

/**
 * Query. How many rows in front of a house are free yard for a garden (garden/front.js): from the front row (v = -1) outward, every cell from one cell past
 * the house on each side holds no lane cell (the house's own front path, `spur`, does not count). The last row holds the garden gate, so it must be a
 * level cell of the front path, not a stair: the count stops at the farthest free row whose path cell is not a stair (1 when there is none).
 *
 * @param {object} laneSet - cellSet of {y, stair}: every lane cell, with the front path already planned (planSteps)
 * @param {number[][]} spur - the front path cells [x, z], from the front row toward the lane
 * @param {{ox: number, oz: number, rot: number, hw: number}} h - the house
 * @param {number} most - rows to look at
 * @returns {number} 1..most
 */
function yardRows(laneSet, spur, h, most) {
  const onPath = (x, z) => spur.some(([sx, sz]) => sx === x && sz === z);
  const free = r => cellsIn(localRect(h.ox, h.oz, h.rot, -h.hw - 1, -r, h.hw + 1, -r)).every(([x, z]) => !laneSet.has(x, z) || onPath(x, z));
  let rows = 1;
  for (let r = 1; r <= most && free(r); r++) if (r === 1 || laneSet.get(...spur[r - 1]).stair < 0) rows = r;
  return rows;
}

/**
 * Pure function. Every [x, z] cell of an inclusive rectangle.
 * @example cellsIn([0, 0, 1, 1]) // [[0, 0], [1, 0], [0, 1], [1, 1]]
 */
export const cellsIn = r => {
  const out = [];
  for (let z = r[1]; z <= r[3]; z++) for (let x = r[0]; x <= r[2]; x++) out.push([x, z]);
  return out;
};

