/**
 * The rules of the elevator, as functions of a block reader `get(x, y, z) -> id` (-1 = column not loaded). Nothing here touches the game: a test
 * hands in a fake world. What the player builds is a cab (car floor plates and consoles that touch), a shaft (a column of rails beside the cab)
 * and landings (doors beside the shaft). Everything is found again from the blocks each time it is needed, so no list of shafts is kept or saved.
 *
 * Vocabulary: `y` of a landing is the y of the car floor plate when the car stands there (the same level as the floor of the room); the doors
 * of that landing are on the rows above it.
 */
import {blocks, FACING_STEP} from "../blocks.js";
import {doorKey} from "./pieces.js";
import {ACCEL, MAX_SPEED, MIN_DOOR_ROWS, CAB_PARTS, DOOR_PARTS, UP_FROM, DOOR_REACH, RAIL_REACH} from "./constants.js";

/** The four horizontal neighbours as [dx, dz]. */
const AROUND = [[1, 0], [-1, 0], [0, 1], [0, -1]];
/** The six neighbours as [dx, dy, dz]. */
const SIX = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
/** Seed of a cell key. */
const key3 = (x, y, z) => `${x},${y},${z}`;

/** Pure function. The elevator part a block id is ("rail", "car", "console", "door", "open", "openTop"), or null. @example kindOf(0) // null */
export const kindOf = id => blocks[id]?.elev ?? null;
/** Pure function. Whether a block id is part of a cab. @example isCab(-1) // false */
export const isCab = id => CAB_PARTS.includes(kindOf(id));
/** Pure function. Whether a block id is a door, open or shut. @example isDoor(-1) // false */
export const isDoor = id => DOOR_PARTS.includes(kindOf(id));

/**
 * Pure function. How far a car has gone `t` seconds into a trip of `distance` blocks: it speeds up evenly, cruises at the top speed when the trip is long
 * enough to reach it, and slows down evenly, so it stops without a jolt.
 *
 * @param {number} distance - blocks, above 0
 * @param {number} [accel] - blocks per second squared
 * @param {number} [vmax] - blocks per second
 * @returns {{duration: number, along: (t: number) => number}} `along(t)` is the distance covered after t seconds (0 before the start, `distance` after the end)
 *
 * @example motionProfile(5).duration.toFixed(2) // "1.91"
 * @example motionProfile(5).along(motionProfile(5).duration / 2).toFixed(2) // "2.50"
 * @example motionProfile(100).along(0) // 0
 */
export function motionProfile(distance, accel = ACCEL, vmax = MAX_SPEED) {
  const rampDistance = vmax * vmax / accel; // speeding up and slowing down together
  if (distance <= rampDistance) {
    const half = Math.sqrt(distance / accel);
    return {duration: 2 * half, along: t => t <= 0 ? 0 : t >= 2 * half ? distance : t < half ? accel * t * t / 2 : distance - accel * (2 * half - t) ** 2 / 2};
  }
  const ramp = vmax / accel, cruise = (distance - rampDistance) / vmax, duration = 2 * ramp + cruise;
  return {duration, along: t => t <= 0 ? 0 : t >= duration ? distance : t < ramp ? accel * t * t / 2 : t < ramp + cruise ? rampDistance / 2 + vmax * (t - ramp) : distance - accel * (duration - t) ** 2 / 2};
}

/**
 * Pure function. Which half of a console face was aimed at: up (+1) from `UP_FROM` of the face's height, else down (-1).
 *
 * @param {number} fy - fraction of the cell height where the aim hit the block (0..1)
 * @example halfOf(0.7) // 1
 * @example halfOf(0.1) // -1
 */
export const halfOf = fy => fy >= UP_FROM ? 1 : -1;

/**
 * Pure function. The next stop of a car at height `y` travelling in direction `dir` (+1 up, -1 down, 0 idle): the nearest stop ahead, else (when
 * none is ahead) the nearest one behind, like a real elevator that clears one direction before it turns.
 *
 * @param {number[]} queue - stops (landing y)
 * @param {number} y
 * @param {number} dir
 * @returns {{next: number, dir: number, rest: number[]}|null} null when nothing is queued
 *
 * @example nextStop([20, 5, 30], 10, 1) // {next: 20, dir: 1, rest: [5, 30]}
 * @example nextStop([5], 10, 1) // {next: 5, dir: -1, rest: []}
 * @example nextStop([], 10, 1) // null
 */
export function nextStop(queue, y, dir) {
  if (!queue.length) return null;
  const ahead = queue.filter(s => (s - y) * dir > 0), pool = ahead.length ? ahead : queue;
  const next = pool.reduce((best, s) => (Math.abs(s - y) < Math.abs(best - y) ? s : best));
  return {next, dir: Math.sign(next - y) || dir, rest: queue.filter(s => s !== next)};
}

/**
 * Pure function. The stop an arrow press asks for: the first landing beyond the farthest stop already queued in that direction (or beyond the car,
 * when none is), so pressing up three times goes up three floors.
 *
 * @param {number[]} landings - landing y, ascending
 * @param {number[]} queue - stops already asked for
 * @param {number} y - where the car is (or will be, when it is moving: its target)
 * @param {number} half - +1 up, -1 down
 * @returns {number|null} the landing y, or null when the car is already at the end of the shaft
 *
 * @example pressStop([0, 5, 10], [], 0, 1) // 5
 * @example pressStop([0, 5, 10], [5], 0, 1) // 10
 * @example pressStop([0, 5, 10], [], 0, -1) // null
 */
export function pressStop(landings, queue, y, half) {
  const same = queue.filter(s => (s - y) * half > 0), base = same.length ? (half > 0 ? Math.max(...same) : Math.min(...same)) : y;
  const beyond = landings.filter(l => (l - base) * half > 0);
  return beyond.length ? (half > 0 ? beyond[0] : beyond[beyond.length - 1]) : null;
}

/**
 * Query. The connected cab around a block: every car plate and console reached over the six faces.
 *
 * @param {(x: number, y: number, z: number) => number} get
 * @param {number} x @param {number} y @param {number} z - a cab block
 * @returns {Array<{x: number, y: number, z: number, id: number}>} empty when the cell is no cab block
 */
export function collectCab(get, x, y, z) {
  if (!isCab(get(x, y, z))) return [];
  const seen = new Set([key3(x, y, z)]), out = [], todo = [[x, y, z]];
  while (todo.length) {
    const [cx, cy, cz] = todo.pop();
    out.push({x: cx, y: cy, z: cz, id: get(cx, cy, cz)});
    for (const [dx, dy, dz] of SIX) {
      const k = key3(cx + dx, cy + dy, cz + dz);
      if (!seen.has(k) && isCab(get(cx + dx, cy + dy, cz + dz))) { seen.add(k); todo.push([cx + dx, cy + dy, cz + dz]); }
    }
  }
  return out;
}

/**
 * Pure function. The shape of a cab: lowest and highest y, its rows, and the columns [x, z] it covers (the footprint).
 *
 * @param {Array<{x: number, y: number, z: number}>} cab
 * @returns {{minY: number, maxY: number, rows: number, cols: number[][]}}
 *
 * @example cabShape([{x: 1, y: 5, z: 2}, {x: 1, y: 6, z: 2}, {x: 2, y: 5, z: 2}]) // {minY: 5, maxY: 6, rows: 2, cols: [[1, 2], [2, 2]]}
 */
export function cabShape(cab) {
  const ys = cab.map(c => c.y), cols = new Map();
  for (const c of cab) cols.set(`${c.x},${c.z}`, [c.x, c.z]);
  const minY = Math.min(...ys), maxY = Math.max(...ys);
  return {minY, maxY, rows: maxY - minY + 1, cols: [...cols.values()].sort((a, b) => a[0] - b[0] || a[1] - b[1])};
}

/** Query. The unbroken run of rails in a column that holds y: {bottom, top}, or null when (x, y, z) is no rail. */
export function railRun(get, x, y, z) {
  if (kindOf(get(x, y, z)) !== "rail") return null;
  let bottom = y, top = y;
  while (kindOf(get(x, bottom - 1, z)) === "rail") bottom--;
  while (kindOf(get(x, top + 1, z)) === "rail") top++;
  return {bottom, top};
}

/**
 * Query. The shaft of a cab: the rail column right beside it (at any of its rows; the lowest [x, z] when several), and the run of rails in it.
 *
 * @returns {{x: number, z: number, bottom: number, top: number}|null} null when no rail touches the cab
 */
export function railFor(get, shape) {
  const found = [];
  for (let y = shape.minY; y <= shape.maxY; y++) for (const [x, z] of shape.cols) for (const [dx, dz] of AROUND) {
    if (kindOf(get(x + dx, y, z + dz)) === "rail") found.push([x + dx, y, z + dz]);
  }
  if (!found.length) return null;
  const [x, y, z] = found.reduce((a, b) => (b[0] < a[0] || (b[0] === a[0] && b[2] < a[2]) ? b : a));
  return {x, z, ...railRun(get, x, y, z)};
}

/** Pure function. The key of a shaft: its rail column. @example shaftKey({x: 3, z: -4}) // "3,-4" */
export const shaftKey = shaft => `${shaft.x},${shaft.z}`;

/**
 * Query. The doors beside a cab footprint on the rows above a landing: the cells next to the footprint (not inside it) that hold a door.
 *
 * @param {number[][]} cols - footprint [x, z]
 * @param {number} y - landing y (the floor plate row)
 * @param {number} rows - cab rows (the doors cover at least MIN_DOOR_ROWS rows)
 * @returns {Array<{x: number, y: number, z: number, id: number, face: number}>} `face` is the facing of the door's front: away from the cab (0 north, 1 east, 2 south, 3 west)
 */
export function doorCells(get, cols, y, rows) {
  const inside = new Set(cols.map(([x, z]) => `${x},${z}`)), out = new Map();
  for (let r = 1; r <= Math.max(MIN_DOOR_ROWS, rows); r++) for (const [x, z] of cols) for (const [dx, dz] of AROUND) {
    const nx = x + dx, nz = z + dz, id = get(nx, y + r, nz);
    if (!inside.has(`${nx},${nz}`) && isDoor(id)) out.set(key3(nx, y + r, nz), {x: nx, y: y + r, z: nz, id, face: faceOf(dx, dz)});
  }
  return [...out.values()];
}

/**
 * Query. The landings of a shaft: every y between the lowest and highest rail where the lowest row of a door stands beside the footprint, on the first row above the floor plate (the upper row of a door is not a landing).
 *
 * @param {number[][]} cols - footprint [x, z]
 * @param {{bottom: number, top: number}} run
 * @returns {number[]} landing y, ascending
 */
export function landingsOf(get, cols, run) {
  const out = [], inside = new Set(cols.map(([x, z]) => `${x},${z}`));
  for (let y = run.bottom; y <= run.top; y++) {
    const lowestDoorRow = ([x, z]) => AROUND.some(([dx, dz]) => !inside.has(`${x + dx},${z + dz}`) && isDoor(get(x + dx, y + 1, z + dz)) && !isDoor(get(x + dx, y, z + dz)));
    if (cols.some(lowestDoorRow)) out.push(y);
  }
  return out;
}

/**
 * Pure function. The facing (0 north, 1 east, 2 south, 3 west) of a step [dx, dz].
 *
 * @example faceOf(0, -1) // 0
 * @example faceOf(-1, 0) // 3
 */
export const faceOf = (dx, dz) => FACING_STEP.findIndex(([sx, sz]) => sx === dx && sz === dz);

/** The states of a door, in the order it goes through them when it opens. */
export const DOOR_STATES = ["closed", "half", "open"];

/**
 * Pure function. What a door cell becomes when its landing goes to a state: the sliding door of the cell's style, facing away from the cab, in its row (the top row has the header,
 * the others the sill). A cage gate keeps its own pair (closed it is a door, open it carries the cage's rail through the wall).
 *
 * @param {{x: number, y: number, z: number, id: number, face?: number}[]} cells - the door cells of one landing (from `doorCells`)
 * @param {"closed"|"half"|"open"|boolean} state - a boolean is the old call: true open, false closed
 * @param {Record<string, number>} ID - block ids by key
 * @returns {Array<{x: number, y: number, z: number, id: number, face?: number}>}
 */
export function doorStates(cells, state, ID) {
  const target = state === true ? "open" : state === false ? "closed" : state, top = Math.max(...cells.map(c => c.y));
  return cells.map(c => {
    const d = blocks[c.id], axis = d.gateAxis; // a cage gate: closed it is a door, open it carries the cage's rail through the wall (rails/pieces.js `gate_rail_<axis>`)
    if (axis) return {...c, id: ID[target !== "closed" ? `gate_rail_${axis}` : `elevator_gate_${axis}`]};
    const key = doorKey(d.elevStyle ?? "steel", target, c.y === top ? "top" : "bot", c.face ?? d.facing ?? 0);
    if (ID[key] === undefined) throw new Error(`doorStates: no block ${key}`);
    return {...c, id: ID[key]};
  });
}

/**
 * Query. The hall lanterns of a landing: the cell over the top row of each door cell, when it holds a lantern.
 *
 * @param {Array<{x: number, y: number, z: number}>} cells - the door cells of one landing
 * @returns {Array<{x: number, y: number, z: number, id: number}>}
 */
export function lanternsAbove(get, cells) {
  const top = Math.max(...cells.map(c => c.y)), out = [];
  for (const c of cells) if (c.y === top) { const id = get(c.x, top + 1, c.z); if (kindOf(id) === "lantern") out.push({x: c.x, y: top + 1, z: c.z, id}); }
  return out;
}

/**
 * Pure function. The lanterns turned lit or unlit, keeping their facing.
 *
 * @param {Array<{x: number, y: number, z: number, id: number}>} lanterns
 * @param {boolean} lit
 * @param {Record<string, number>} ID
 * @returns {Array<{x: number, y: number, z: number, id: number}>}
 */
export const lanternStates = (lanterns, lit, ID) => lanterns.map(l => ({...l, id: ID[`elevator_lantern_${lit ? "lit" : "off"}${blocks[l.id].facing ? `@${blocks[l.id].facing}` : ""}`]}));

/**
 * Pure function. Whether every cell of a landing's doors is open (false for no doors).
 * @example doorsOpen([]) // false
 */
export const doorsOpen = cells => cells.length > 0 && cells.every(c => kindOf(c.id) !== "door");

/**
 * Query. The first place a cab cannot go on its way from landing `fromY` to `toY`: a solid block (other than the cab's own) or a column that is not loaded.
 *
 * @param {Array<{x: number, y: number, z: number}>} cells - the cab cells at `fromY`
 * @returns {{y: number, reason: "solid"|"unloaded"}|null} y is the cab floor y that does not fit; null when the way is free
 */
export function pathBlocked(get, cells, fromY, toY) {
  const own = new Set(cells.map(c => key3(c.x, c.y, c.z))), dir = Math.sign(toY - fromY);
  for (let y = fromY + dir; dir && (y - toY) * dir <= 0; y += dir) {
    for (const c of cells) {
      const id = get(c.x, c.y + (y - fromY), c.z);
      if (own.has(key3(c.x, c.y + (y - fromY), c.z))) continue;
      if (id < 0) return {y, reason: "unloaded"};
      if (blocks[id].solid) return {y, reason: "solid"};
    }
  }
  return null;
}

/**
 * Query. Finds the car a rail column belongs to: scans the neighbours of the column over the run for a car plate and collects its cab.
 *
 * @param {{x: number, z: number, bottom: number, top: number}} shaft
 * @returns {Array<{x: number, y: number, z: number, id: number}>} empty when no car stands in the world beside the rails (it may be moving)
 */
export function cabOnRail(get, shaft) {
  for (let y = shaft.bottom; y <= shaft.top; y++) for (const [dx, dz] of AROUND) {
    if (kindOf(get(shaft.x + dx, y, shaft.z + dz)) === "car") return collectCab(get, shaft.x + dx, y, shaft.z + dz);
  }
  return [];
}

/**
 * Query. The rail columns near a cell, nearest first, as {x, z, bottom, top} (one per column; a column is found at the rows y - 1 .. y + 1).
 *
 * @param {number} reach - blocks to look to each side
 */
export function railsNear(get, x, y, z, reach = RAIL_REACH) {
  const out = new Map();
  for (let dz = -reach; dz <= reach; dz++) for (let dx = -reach; dx <= reach; dx++) for (let dy = -1; dy <= 1; dy++) {
    const run = railRun(get, x + dx, y + dy, z + dz);
    if (run && !out.has(`${x + dx},${z + dz}`)) out.set(`${x + dx},${z + dz}`, {x: x + dx, z: z + dz, ...run, d: Math.hypot(dx, dz)});
  }
  return [...out.values()].sort((a, b) => a.d - b.d).map(({d, ...shaft}) => shaft);
}

/**
 * Query. The nearest door of the elevator around a cell: within DOOR_REACH blocks sideways and on this row or the row above.
 *
 * @returns {{x: number, y: number, z: number}|null}
 */
export function doorNear(get, x, y, z, reach = DOOR_REACH) {
  let best = null, bestD = Infinity;
  for (let dz = -reach; dz <= reach; dz++) for (let dx = -reach; dx <= reach; dx++) for (const dy of [0, 1]) {
    if (!isDoor(get(x + dx, y + dy, z + dz))) continue;
    const d = Math.hypot(dx, dz) + dy * 0.01;
    if (d < bestD) { bestD = d; best = {x: x + dx, y: y + dy, z: z + dz}; }
  }
  return best;
}

/**
 * Pure function. The name a floor goes by on the panel: the lowest landing is "Ground", the next "1", then "2" and so on.
 *
 * @param {number} index - position of the landing from the bottom, 0 based
 * @example floorLabel(0) // "Ground"
 * @example floorLabel(3) // "3"
 */
export function floorLabel(index) { return index === 0 ? "Ground" : String(index); }

/**
 * Pure function. The floors of a shaft as the panel lists them: highest first (as the buttons of a real car), each with its label and landing row,
 * and whether the car stands (or is headed) there.
 *
 * @param {number[]} landings - landing rows, lowest first
 * @param {number} at - the row the car is at, or is going to
 * @returns {{y: number, label: string, here: boolean}[]}
 * @example floorList([10, 15, 20], 15) // [{y: 20, label: "2", here: false}, {y: 15, label: "1", here: true}, {y: 10, label: "Ground", here: false}]
 */
export function floorList(landings, at) {
  return landings.map((y, i) => ({y, label: floorLabel(i), here: y === at})).reverse();
}

/**
 * Pure function. Which floor the digits typed so far name (floor 0 is Ground, so 0 picks it), and whether that is final: it is when no longer number
 * could still name a floor (typing "1" with 12 floors waits for a second digit; with 5 floors it goes at once).
 *
 * @param {number} count - floors in the shaft
 * @param {string} typed - the digits typed, e.g. "12"
 * @returns {{index: number, final: boolean}|null} null when the digits name no floor
 * @example typedFloor(5, "3") // {index: 3, final: true}
 * @example typedFloor(12, "1") // {index: 1, final: false}
 * @example typedFloor(12, "11") // {index: 11, final: true}
 * @example typedFloor(5, "9") // null
 */
export function typedFloor(count, typed) {
  const index = Number(typed);
  if (!/^\d+$/.test(typed) || index >= count) return null;
  return {index, final: index * 10 >= count || index === 0};
}
