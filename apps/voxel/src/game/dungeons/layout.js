/**
 * Layout of a dungeon (agents/plans/dungeons.md section 7): where every room of every level goes. Pure: the same site always gives the same
 * layout, in every worker and on the main thread (the trap works read it too).
 *
 * A level is a grid of LEVEL_CELLS x LEVEL_CELLS cells of GRID blocks. Walls stand on the grid lines, so a room of n cells is n * GRID - 1
 * blocks inside. The main path alternates junctions (one cell, doors on any side) and challenge rooms (straight: entered at the back wall,
 * left by the front wall, one or two cells wide, one to three long). Side rooms (loot, secret, key) hang off junctions. The last junction of a
 * level holds the stair down; the first junction of the next level is the cell under it. The last level ends in an escape run whose front
 * wall opens onto the exit cell, one ring outside the grid, where a ladder climbs back to the surface.
 *
 * Local frame of a room (geometry.js localToWorld): a runs across (to the right of its facing), b runs along (forward, toward its front door).
 */
import {FACINGS, localToWorld, rngOf, hashInts} from "./geometry.js";
import {GRID, LEVEL_CELLS, FIRST_DEPTH, LEVEL_STRIDE} from "./constants.js";
import {templatesFor, JUNCTION, TEMPLATE_BY_ID} from "./rooms/index.js";

/** Search steps of one level's main path before the layout gives up and the site tries another seed. Technical reason: layout runs in the
 * chunk worker while a column waits on it, and the depth-first search could take exponential time on an unlucky grid. */
const SEARCH_BUDGET = 20000;
/** Layout attempts (each with a new seed) before a site is dropped. Same reason as SEARCH_BUDGET. */
const LAYOUT_TRIES = 6;
/** Loot rooms per level: at least LOOT_MIN, plus up to LOOT_EXTRA more by chance. */
const LOOT_MIN = 1, LOOT_EXTRA = 2;

/**
 * Pure function. The challenges of one level, in order: teach the level's new trap, test it, mix it with the older ones; the last level adds
 * the kind's set piece, the treasure vault (a long hall: a sealed boss in its first half, the relic's dais in its second) and the escape run.
 *
 * @param {object} kind - kinds.js entry
 * @param {number} level - 0 for the first
 * @param {number} levels - how many the dungeon has
 * @returns {{role: string, trap?: string, traps?: string[]}[]}
 * @example beatsOf({traps: ["darts", "crumble", "boulder"], setPiece: "chasm"}, 0, 2).map(b => b.role) // ["teach", "test"]
 * @example beatsOf({traps: ["darts", "crumble", "boulder"], setPiece: "chasm"}, 1, 2).map(b => b.role) // ["teach", "test", "mix", "setpiece", "treasure", "escape"]
 */
export function beatsOf(kind, level, levels) {
  const trap = kind.traps[Math.min(level, kind.traps.length - 1)], known = kind.traps.slice(0, level + 1);
  const out = [{role: "teach", trap}, {role: "test", trap}];
  if (level > 0) out.push({role: "mix", traps: known});
  if (level === levels - 1) out.push({role: "setpiece", trap: kind.setPiece}, {role: "treasure"}, {role: "escape"});
  return out;
}

/**
 * Pure function. The interior box and frame of a room on its grid cells.
 *
 * @param {number} gx0 @param {number} gz0 - world x, z of the grid's corner line
 * @param {number[]} cells - [i0, j0, i1, j1] inclusive
 * @param {number} facing - 0 n .. 3 w (forward)
 * @returns {{x0: number, z0: number, x1: number, z1: number, A: number, L: number, ox: number, oz: number}} interior (inclusive), size across
 *   and along, and the world cell of local (0, 0)
 * @example roomBox(0, 0, [0, 0, 1, 0], 1) // {x0: 1, z0: 1, x1: 23, z1: 11, A: 11, L: 23, ox: 1, oz: 1}
 */
export function roomBox(gx0, gz0, cells, facing) {
  const [i0, j0, i1, j1] = cells;
  const x0 = gx0 + i0 * GRID + 1, z0 = gz0 + j0 * GRID + 1, x1 = gx0 + (i1 + 1) * GRID - 1, z1 = gz0 + (j1 + 1) * GRID - 1;
  const [fx, fz] = FACINGS[facing], [rx, rz] = FACINGS[(facing + 1) & 3];
  const along = fx !== 0 ? x1 - x0 + 1 : z1 - z0 + 1, across = fx !== 0 ? z1 - z0 + 1 : x1 - x0 + 1;
  return {x0, z0, x1, z1, A: across, L: along, ox: fx > 0 || rx > 0 ? x0 : x1, oz: fz > 0 || rz > 0 ? z0 : z1};
}

/**
 * Pure function. World x, z of a room's local (a, b).
 *
 * @example toWorld({ox: 10, oz: 20, facing: 0}, 2, 3) // [12, 17]
 */
export function toWorld(room, a, b) {
  const [dx, dz] = localToWorld(a, b, room.facing);
  return [room.ox + dx, room.oz + dz];
}

/**
 * Pure function. Local (a, b) of a world x, z in a room's frame (the inverse of toWorld).
 *
 * @example toLocal({ox: 10, oz: 20, facing: 0}, 12, 17) // [2, 3]
 */
export function toLocal(room, x, z) {
  const [fx, fz] = FACINGS[room.facing], [rx, rz] = FACINGS[(room.facing + 1) & 3], dx = x - room.ox, dz = z - room.oz;
  return [dx * rx + dz * rz, dx * fx + dz * fz];
}

/** Pure function. Grid cells [i, j] of an inclusive cell box. @example cellsOf([0, 0, 1, 0]) // [[0, 0], [1, 0]] */
const cellsOf = ([i0, j0, i1, j1]) => { const out = []; for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) out.push([i, j]); return out; };
const inGrid = (i, j) => i >= 0 && j >= 0 && i < LEVEL_CELLS && j < LEVEL_CELLS;
const key = (i, j) => `${i},${j}`;

/**
 * Pure function. The doorway between two rooms that meet across a grid line, through the middle of the cell edge between cell (i, j) and its
 * neighbour in direction d: {x, z} of the middle wall cell and the wall's axis ("x": the wall runs along x).
 *
 * @example doorBetween(0, 0, 0, 0, 1) // {x: 12, z: 6, axis: "z"}
 */
export function doorBetween(gx0, gz0, i, j, d) {
  const [dx, dz] = FACINGS[d], mid = GRID / 2;
  if (dx !== 0) return {x: gx0 + (dx > 0 ? i + 1 : i) * GRID, z: gz0 + j * GRID + mid, axis: "z"};
  return {x: gx0 + i * GRID + mid, z: gz0 + (dz > 0 ? j + 1 : j) * GRID, axis: "x"};
}

/**
 * Near-pure function (advances rnd). Shuffles a copy of a list.
 */
function shuffled(rnd, list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/**
 * Near-pure function (advances rnd). The main path of one level by depth-first search: rooms [{cells, facing, beat, template}] with junctions
 * between, starting with a junction at `start`, or null when no path fits within SEARCH_BUDGET.
 */
function mainPath(rnd, kind, beats, start, last) {
  const used = new Set([key(...start)]), rooms = [{cells: [...start, ...start], facing: 0, junction: true}];
  let budget = SEARCH_BUDGET;
  const place = (k, cell, from) => {
    if (k === beats.length) return true;
    if (--budget < 0) return false;
    const beat = beats[k], options = shuffled(rnd, templatesFor(kind, beat));
    for (const d of shuffled(rnd, [0, 1, 2, 3])) {
      if (d === ((from + 2) & 3) && from >= 0) continue;
      for (const t of options) {
        const [dx, dz] = FACINGS[d], [rx, rz] = FACINGS[(d + 1) & 3];
        for (const shift of t.wide > 1 ? shuffled(rnd, [0, -1]) : [0]) {
          const cells = [];
          for (let s = 1; s <= t.len; s++) for (let w = 0; w < t.wide; w++) cells.push([cell[0] + dx * s + rx * (w + shift), cell[1] + dz * s + rz * (w + shift)]);
          if (!cells.every(([i, j]) => inGrid(i, j) && !used.has(key(i, j)))) continue;
          const next = [cell[0] + dx * (t.len + 1), cell[1] + dz * (t.len + 1)];
          const isExit = beat.role === "escape";
          if (isExit ? inGrid(...next) : !inGrid(...next) || used.has(key(...next))) continue;
          const box = [Math.min(...cells.map(c => c[0])), Math.min(...cells.map(c => c[1])), Math.max(...cells.map(c => c[0])), Math.max(...cells.map(c => c[1]))];
          cells.forEach(([i, j]) => used.add(key(i, j))); used.add(key(...next));
          rooms.push({cells: box, facing: d, beat, template: t.id, enter: cell, leave: next});
          rooms.push({cells: [...next, ...next], facing: d, junction: !isExit, exit: isExit});
          if (place(k + 1, next, d)) return true;
          rooms.length -= 2;
          cells.forEach(([i, j]) => used.delete(key(i, j))); used.delete(key(...next));
          if (budget < 0) return false;
        }
      }
    }
    return false;
  };
  return place(0, start, -1) ? {rooms, used} : null;
}

/**
 * Near-pure function (advances rnd). Side rooms off the junctions of a level: loot rooms, a secret room (behind a false wall), and the key room
 * when the level has a locked door (it hangs off a junction before that door). Mutates `used`.
 *
 * @returns {object[]} side rooms [{cells, facing, side, junctionIndex}]
 */
function sideRooms(rnd, rooms, used, roles) {
  const out = [];
  const junctions = rooms.map((r, i) => [r, i]).filter(([r]) => r.junction);
  for (const role of roles) {
    const pool = role.before === undefined ? junctions : junctions.filter(([, i]) => i < role.before);
    for (const [r, idx] of shuffled(rnd, pool)) {
      const [i, j] = r.cells, d = shuffled(rnd, [0, 1, 2, 3]).find(d => { const [dx, dz] = FACINGS[d]; return inGrid(i + dx, j + dz) && !used.has(key(i + dx, j + dz)); });
      if (d === undefined) continue;
      const [dx, dz] = FACINGS[d], c = [i + dx, j + dz];
      used.add(key(...c));
      out.push({cells: [...c, ...c], facing: d, side: role.role, enter: [i, j], junctionIndex: idx});
      break;
    }
  }
  return out;
}

/**
 * Pure function. The whole layout of a site: levels of rooms with world boxes, doors, floor heights and the exit.
 *
 * @param {object} site - {x, z, seed, kind (kinds.js entry), levels, floor0 (level 1's floor y)}
 * @returns {{rooms: object[], doors: object[], gx0: number, gz0: number, shafts: object[], exit: object}|null}
 * @example // const L = layoutSite({x: 0, z: 0, seed: 1, kind: KINDS[0], levels: 2, floor0: 40}); L.rooms[0].role // "entry"
 */
export function layoutSite(site) {
  for (let t = 0; t < LAYOUT_TRIES; t++) {
    const out = tryLayout(site, rngOf(hashInts(site.seed, site.x, site.z, t)));
    if (out) return out;
  }
  return null;
}

/** Near-pure function (advances rnd). One attempt at layoutSite. */
function tryLayout(site, rnd) {
  const half = (LEVEL_CELLS * GRID) / 2, gx0 = site.x - half, gz0 = site.z - half, mid = Math.floor(LEVEL_CELLS / 2);
  const rooms = [], doors = [], shafts = [];
  let start = [mid, mid];
  for (let level = 0; level < site.levels; level++) {
    const last = level === site.levels - 1, y = site.floor0 - level * LEVEL_STRIDE;
    const path = mainPath(rnd, site.kind, beatsOf(site.kind, level, site.levels), start, last);
    if (!path) return null;
    const mains = path.rooms;
    const lockAt = level > 0 && mains.length > 4 ? 3 + 2 * Math.floor(rnd() * ((mains.length - 3) / 2)) : -1; // a challenge room's index
    const roles = [{role: "secret"}];
    for (let n = LOOT_MIN + Math.floor(rnd() * (LOOT_EXTRA + 1)); n > 0; n--) roles.push({role: "loot"});
    if (lockAt > 0) roles.unshift({role: "key", before: lockAt});
    const sides = sideRooms(rnd, mains, path.used, roles);
    const hasKey = sides.some(s => s.side === "key");
    const base = rooms.length;
    mains.forEach((r, i) => {
      const role = r.exit ? "exit" : r.junction ? (i === 0 ? (level === 0 ? "entry" : "landing") : i === mains.length - 1 && !last ? "stair" : "junction") : r.beat.role;
      const template = r.template ?? JUNCTION[role];
      rooms.push(finishRoom(gx0, gz0, {...r, role, template, level, y, seed: hashInts(site.seed, level, i, 77)}));
    });
    for (const s of sides) rooms.push(finishRoom(gx0, gz0, {...s, role: s.side, template: JUNCTION[s.side], level, y, seed: hashInts(site.seed, level, s.cells[0], s.cells[1], 91)}));
    // doors along the main path, then into the side rooms
    for (let i = 1; i < mains.length; i++) {
      const r = mains[i];
      if (!r.enter) continue;
      const a = doorBetween(gx0, gz0, r.enter[0], r.enter[1], r.facing), b = doorBetween(gx0, gz0, r.leave[0] - FACINGS[r.facing][0], r.leave[1] - FACINGS[r.facing][1], r.facing);
      doors.push({...a, y, kind: i === lockAt && hasKey ? "key" : "open", rooms: [base + i - 1, base + i]});
      doors.push({...b, y, kind: "open", rooms: [base + i, base + i + 1]});
    }
    sides.forEach((s, k) => doors.push({...doorBetween(gx0, gz0, s.enter[0], s.enter[1], s.facing), y, kind: s.side === "secret" ? "false" : "open", rooms: [base + s.junctionIndex, base + mains.length + k]}));
    if (!last) {
      const stair = mains[mains.length - 1].cells;
      shafts.push({i: stair[0], j: stair[1], yTop: y, yBot: y - LEVEL_STRIDE, level});
      start = [stair[0], stair[1]];
    }
  }
  const exit = rooms.find(r => r.role === "exit");
  shafts.unshift({i: mid, j: mid, yTop: null, yBot: site.floor0, level: -1}); // the way in from the surface (its top is the shrine floor)
  rooms.forEach((r, i) => { r.index = i; });
  return {rooms, doors, shafts, gx0, gz0, exit, entryFacing: Math.floor(rnd() * 4)};
}

/**
 * Pure function. A room record with its world box, frame and height.
 */
function finishRoom(gx0, gz0, r) {
  const box = roomBox(gx0, gz0, r.cells, r.facing);
  return {...r, ...box, h: TEMPLATE_BY_ID[r.template].h};
}

export {FIRST_DEPTH};
