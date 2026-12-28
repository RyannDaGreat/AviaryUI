/**
 * Shared pieces of the Buddy gyms (agents/plans/buddyballs.md, Phase 4). Every gym is built the same way, facing north (-z) from the door:
 *
 *   yard (dz -6..0) | front wall with the door (dz 1) | hall (dz 2..9) | route (dz 10..ROUTE_END) | gate | arena (ARENA_START..END)
 *
 * The gym file paints each part in its own palette and adds its puzzle. Coordinates are blocks from the origin: dx east, dy up from the
 * floor, dz ahead (north). This file holds the plan (pure functions: the maze, the plan of parts) and the painting commands.
 */
import {ID} from "../../blocks.js";
import {CS} from "../../constants.js";
import {gradeSite, worldPainter} from "../../structures/grounding.js";

/** The gym's plan in blocks: half width (dx -W..W), the parts along dz, and the inside height of the hall and route, and of the arena. */
export const PLAN = {half: 18, yard: -6, front: 1, hallEnd: 9, routeStart: 10, routeEnd: 42, gate: 43, arenaStart: 44, arenaEnd: 72, height: 9, arenaHeight: 15};
/** Music boxes under the floor: one every this many blocks each way (a box is heard within 12 blocks sideways, music/index.js BOX_RANGE). */
const BOX_STEP = 16;
/** The maze grid: cell size in blocks (corridor plus one wall). */
export const MAZE_CELL = 4;

/**
 * Pure function. A seeded random number generator (mulberry32): the same seed gives the same gym every time.
 * @param {number} seed
 * @returns {function(): number} numbers in [0, 1)
 * @example rng(7)() === rng(7)() // true
 */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Pure function. A perfect maze (one path between any two cells) by the recursive backtracker, plus the path from the entrance cell (bottom
 * middle) to the exit cell (top middle). Cells are [col, row]; row 0 is nearest the door.
 *
 * @param {number} cols @param {number} rows @param {function(): number} rand
 * @returns {{open: Set<string>, path: number[][]}} open: "c,r|c2,r2" keys of the passages between neighbouring cells (both orders)
 * @example const m = maze(3, 3, rng(1)); m.path[0] // [1, 0]
 * @example const m = maze(3, 3, rng(1)); m.path.at(-1) // [1, 2]
 * @example maze(4, 4, rng(2)).open.size // 30 (15 passages of a 16-cell tree, each stored both ways)
 */
export function maze(cols, rows, rand) {
  const key = (a, b) => `${a[0]},${a[1]}|${b[0]},${b[1]}`, open = new Set(), seen = new Set(), parent = new Map();
  const start = [Math.floor(cols / 2), 0], stack = [start];
  seen.add(start.join());
  while (stack.length) {
    const c = stack.at(-1);
    const next = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => [c[0] + dx, c[1] + dy])
      .filter(n => n[0] >= 0 && n[1] >= 0 && n[0] < cols && n[1] < rows && !seen.has(n.join()));
    if (!next.length) { stack.pop(); continue; }
    const n = next[Math.floor(rand() * next.length)];
    open.add(key(c, n)); open.add(key(n, c)); seen.add(n.join()); parent.set(n.join(), c);
    stack.push(n);
  }
  const path = [];
  for (let c = [Math.floor(cols / 2), rows - 1]; c; c = parent.get(c.join())) path.unshift(c);
  return {open, path};
}

/**
 * Command. A painter for one gym: `set(dx, dy, dz, id)` with dz counting blocks ahead (north), and box helpers. A gym is longer than a
 * short view distance, so a cell whose column has not loaded yet is written into the world's edits, which the world lays down when that
 * column loads (as a saved world's edits are), and `get` reads it back from there.
 * @param {object} world @param {{x: number, y: number, z: number}} o - the origin (door middle, floor level)
 */
export function painter(world, o) {
  const w = worldPainter(world);
  const set = (dx, dy, dz, id) => w.set(o.x + dx, o.y + dy, o.z - dz, id);
  const get = (dx, dy, dz) => w.get(o.x + dx, o.y + dy, o.z - dz);
  /** Fills the box between two corners (inclusive) with a block, or with `pick(dx, dy, dz)` when a function is given. */
  const box = (x0, y0, z0, x1, y1, z1, id) => {
    for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++)
      for (let z = Math.min(z0, z1); z <= Math.max(z0, z1); z++) { const b = typeof id === "function" ? id(x, y, z) : id; if (b !== null) set(x, y, z, b); }
  };
  /** Where the world is: the block position of a gym point. */
  const at = (dx, dy, dz) => [o.x + dx, o.y + dy, o.z - dz];
  /** Query. The natural ground height at a gym point, as dy from the floor level (terrain.surfaceY: trees and plants ignored, loaded or not). */
  const heightAt = (dx, dz) => world.terrain.surfaceY(o.x + dx, o.z - dz) - o.y;
  return {set, get, box, at, heightAt, o};
}

/**
 * Command. Grades the ground (structures/grounding.js: fills under the gym down to the real ground, cuts the hill, ramps an apron out to the land),
 * clears the gym volume, lays the yard, and hides music boxes under the floors: `music` under the hall and route, `arenaMusic` under the arena.
 */
export function groundwork(p, {ground, yard, music, arenaMusic}) {
  const {box} = p, W = PLAN.half + 2;
  gradeSite(p, p.heightAt, {rect: [-W, PLAN.yard - 1, W, PLAN.arenaEnd + 2], ground, top: yard, clearTo: PLAN.arenaHeight + 2}); // fill to the real ground, cut the hill, ramp the apron
  box(-W, -1, PLAN.yard, W, -1, 0, yard);
  for (let x = -PLAN.half; x <= PLAN.half; x += BOX_STEP) for (let z = PLAN.routeStart - 6; z <= PLAN.arenaEnd; z += BOX_STEP)
    p.set(x, -2, z, z >= PLAN.arenaStart ? arenaMusic : music);
}

/**
 * Command. The gym's shell: walls (with `trim` columns every `ribEvery` blocks), floors, flat roofs over the hall and route and a higher one
 * over the arena, the front door (3 wide, 4 high) and the inner door from the hall to the route. `roof` may be a function of (dx, dz).
 */
export function shell(p, {wall, trim, floor, arenaFloor, roof, arenaRoof, ribEvery = 4}) {
  const {box, set} = p, W = PLAN.half;
  const wallAt = (x, z) => (Math.abs(x) % ribEvery === 0 && Math.abs(x) !== W) || z % ribEvery === 0 ? trim : wall;
  // front, side and back walls
  box(-W, 0, PLAN.front, W, PLAN.height, PLAN.front, (x, y, z) => wallAt(x, z));
  for (const s of [-1, 1]) {
    box(s * W, 0, PLAN.front, s * W, PLAN.height, PLAN.arenaStart - 1, (x, y, z) => z % ribEvery === 0 ? trim : wall);
    box(s * W, 0, PLAN.arenaStart - 1, s * W, PLAN.arenaHeight, PLAN.arenaEnd, (x, y, z) => z % ribEvery === 0 ? trim : wall);
  }
  box(-W, PLAN.height, PLAN.arenaStart - 1, W, PLAN.arenaHeight, PLAN.arenaStart - 1, (x, y, z) => wallAt(x, z)); // the arena's taller front
  box(-W, 0, PLAN.arenaEnd, W, PLAN.arenaHeight, PLAN.arenaEnd, (x, y, z) => wallAt(x, z));
  // floors and roofs
  box(-W + 1, -1, PLAN.front + 1, W - 1, -1, PLAN.arenaStart - 2, floor);
  box(-W + 1, -1, PLAN.arenaStart - 1, W - 1, -1, PLAN.arenaEnd - 1, arenaFloor);
  box(-W, PLAN.height + 1, PLAN.front, W, PLAN.height + 1, PLAN.arenaStart - 1, (x, y, z) => typeof roof === "function" ? roof(x, z) : roof);
  box(-W, PLAN.arenaHeight + 1, PLAN.arenaStart - 1, W, PLAN.arenaHeight + 1, PLAN.arenaEnd, (x, y, z) => typeof arenaRoof === "function" ? arenaRoof(x, z) : arenaRoof);
  // doors: the front door and the hall's back wall with its inner door
  box(-1, 0, PLAN.front, 1, 3, PLAN.front, 0);
  box(-W + 1, 0, PLAN.hallEnd + 1, W - 1, PLAN.height, PLAN.hallEnd + 1, (x, y, z) => wallAt(x, z));
  box(-1, 0, PLAN.hallEnd + 1, 1, 3, PLAN.hallEnd + 1, 0);
  set(0, 4, PLAN.front, trim); set(0, 4, PLAN.hallEnd + 1, trim);
}

/** The gate's cells between the route and the arena, as [dx, dy, dz]: 3 wide, 4 high, in the middle. */
export const GATE_CELLS = [-1, 0, 1].flatMap(x => [0, 1, 2, 3].map(y => [x, y, PLAN.gate]));

/** Command. The wall between the route and the arena with its gate: bars (`bars`) that `openGate` takes away once the route's trainers are beaten. */
export function gateWall(p, {wall, trim, bars}) {
  const W = PLAN.half;
  p.box(-W + 1, 0, PLAN.gate, W - 1, PLAN.height, PLAN.gate, (x, y, z) => Math.abs(x) % 4 === 0 ? trim : wall);
  for (const [x, y, z] of GATE_CELLS) p.set(x, y, z, bars);
}

/** Command. Takes the gate's bars away with a puff and a sound (nothing when they are gone already). */
export function openGate(g, p, rgb) {
  if (GATE_CELLS.every(([x, y, z]) => p.get(x, y, z) === 0)) return;
  for (const [x, y, z] of GATE_CELLS) p.set(x, y, z, 0);
  const [wx, wy, wz] = p.at(0, 2, PLAN.gate);
  g.particles.burst([wx + 0.5, wy, wz + 0.5], rgb, 40, 3, 0.12, 0.8, 2);
  g.sound("buddy_caught", wx + 0.5, wy, wz + 0.5);
  g.say("The gate to the arena opens.");
}

/**
 * Pure function. The maze of a gym's route: the cells and the true path (`maze`), the middle of a cell in gym blocks (`mid`), and the middles of
 * the clearings (`rooms`, from shares 0..1 along the path; the 3x3 block of cells round that path cell is opened for a battle).
 *
 * @param {number} seed @param {number[]} clearings
 * @returns {{maze: {open: Set<string>, path: number[][]}, mid: function(number[]): number[], rooms: number[][], cols: number, rows: number, x0: number, z0: number, clear: number[][]}}
 * @example mazePlan(1, [0.5]).rooms.length // 1
 * @example mazePlan(1, []).cols // 8
 */
export function mazePlan(seed, clearings) {
  const cols = Math.floor((2 * PLAN.half - 1) / MAZE_CELL), rows = Math.floor((PLAN.routeEnd - PLAN.routeStart) / MAZE_CELL);
  const x0 = -Math.floor(cols * MAZE_CELL / 2), z0 = PLAN.routeStart, m = maze(cols, rows, rng(seed));
  const mid = ([c, r]) => [x0 + c * MAZE_CELL + MAZE_CELL / 2, z0 + r * MAZE_CELL + MAZE_CELL / 2];
  const clear = clearings.map(share => m.path[Math.floor(share * (m.path.length - 1))]);
  return {maze: m, mid, rooms: clear.map(mid), cols, rows, x0, z0, clear};
}

/**
 * Command. Paints a maze plan (mazePlan) into the route: walls `wall(dx, dy, dz)` (a block id or a function), `height` high, corridors and
 * clearings left open, and `mark(dx, dz, i)` called at each path cell's middle (i counts from the entrance).
 */
export function paintMaze(p, plan, {wall, height, mark}) {
  const {maze: m, mid, cols, rows, x0, z0} = plan;
  const pick = (x, y, z) => typeof wall === "function" ? wall(x, y, z) : wall;
  // every wall line first, then carve the open cells and passages
  for (let c = 0; c <= cols; c++) p.box(x0 + c * MAZE_CELL, 0, z0, x0 + c * MAZE_CELL, height - 1, z0 + rows * MAZE_CELL, pick);
  for (let r = 0; r <= rows; r++) p.box(x0, 0, z0 + r * MAZE_CELL, x0 + cols * MAZE_CELL, height - 1, z0 + r * MAZE_CELL, pick);
  p.box(-PLAN.half + 1, 0, z0, x0 - 1, height - 1, z0 + rows * MAZE_CELL, pick); // no way round the maze along the side walls
  p.box(x0 + cols * MAZE_CELL + 1, 0, z0, PLAN.half - 1, height - 1, z0 + rows * MAZE_CELL, pick);
  const carve = (x, z) => p.box(x, 0, z, x + MAZE_CELL - 2, height - 1, z + MAZE_CELL - 2, 0);
  for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
    const x = x0 + c * MAZE_CELL + 1, z = z0 + r * MAZE_CELL + 1;
    carve(x, z);
    if (m.open.has(`${c},${r}|${c + 1},${r}`)) p.box(x + MAZE_CELL - 1, 0, z, x + MAZE_CELL - 1, height - 1, z + MAZE_CELL - 2, 0);
    if (m.open.has(`${c},${r}|${c},${r + 1}`)) p.box(x, 0, z + MAZE_CELL - 1, x + MAZE_CELL - 2, height - 1, z + MAZE_CELL - 1, 0);
  }
  for (const [c, r] of plan.clear) {
    const cx = x0 + Math.max(0, c - 1) * MAZE_CELL + 1, cz = z0 + Math.max(0, r - 1) * MAZE_CELL + 1;
    p.box(cx, 0, cz, Math.min(x0 + cols * MAZE_CELL - 1, cx + 3 * MAZE_CELL - 2), height - 1, Math.min(z0 + rows * MAZE_CELL - 1, cz + 3 * MAZE_CELL - 2), 0);
  }
  // the way in from the hall door and out to the gate
  const [ex] = mid(m.path[0]), [gx] = mid(m.path.at(-1));
  p.box(-1, 0, PLAN.routeStart, 1, height - 1, z0, 0); p.box(Math.min(-1, ex - 1), 0, z0, Math.max(1, ex + 1), height - 1, z0 + 1, 0);
  p.box(Math.min(-1, gx - 1), 0, z0 + rows * MAZE_CELL - 1, Math.max(1, gx + 1), height - 1, PLAN.gate - 1, 0);
  m.path.forEach((cell, i) => mark(...mid(cell), i));
}

/**
 * Command. The arena's dressing shared by the gyms: tiered seats along both sides (`seat` stairs facing inward, `seatTop` behind), the
 * leader's dais at the far end, and an emblem ring on the floor (`emblem(ring)` gives the block for each ring from the middle).
 */
export function arena(p, {seatEast, seatWest, seatFill, dais, emblem, centreDz}) {
  const {box, set} = p, W = PLAN.half;
  for (let tier = 0; tier < 3; tier++) for (const [s, stair] of [[1, seatEast], [-1, seatWest]]) {
    const x = s * (W - 1 - tier);
    box(x, 0, PLAN.arenaStart + 2, x, tier - 1, PLAN.arenaEnd - 3, seatFill);
    box(x, tier, PLAN.arenaStart + 2, x, tier, PLAN.arenaEnd - 3, stair);
  }
  box(-4, 0, PLAN.arenaEnd - 4, 4, 0, PLAN.arenaEnd - 2, dais);
  for (let x = -9; x <= 9; x++) for (let z = centreDz - 9; z <= centreDz + 9; z++) {
    const ring = Math.round(Math.hypot(x, z - centreDz));
    const b = emblem(ring);
    if (b !== null) set(x, -1, z, b);
  }
}

/** The crest's lowest row (blocks above the arena floor): over the leader's head on the dais. */
const CREST_Y = 4;

/**
 * Command. Paints a gym's crest on the arena's back wall, one block out from it, behind the leader: `rows` are pixel rows top to bottom (equal
 * length, centred), each letter a block of `palette`, a space leaves the wall as it is. Throws on a letter the palette lacks.
 */
export function crest(p, rows, palette) {
  const z = PLAN.arenaEnd - 1, w = rows[0].length;
  rows.forEach((row, i) => {
    if (row.length !== w) throw new Error(`crest: row ${i} is ${row.length} wide, the first is ${w}`);
    [...row].forEach((ch, j) => {
      if (ch === " ") return;
      if (palette[ch] === undefined) throw new Error(`crest: no block for "${ch}"`);
      p.set(j - (w >> 1), CREST_Y + rows.length - 1 - i, z, palette[ch]);
    });
  });
}

/** Command. A trainer standing at a gym point with its card (battle.js). Returns the creature. */
export function placeTrainer(g, p, kind, [dx, dz], card, facing = 0) {
  const [x, y, z] = p.at(dx, 0, dz);
  const m = g.mobs.spawn(kind, x + 0.5, y, z + 0.5);
  m.yaw = facing;
  g.buddies.battles.add(m, card);
  return m;
}

/** Command. Gives the player a starting team when they have no Buddies yet (a gym visited first, as a demo). */
export function starterTeam(g, team) {
  if (Object.keys(g.buddies.roster.records).length) return;
  for (const [kind, level] of team) g.buddies.grant(kind, level);
  g.say("A team of Buddies waits in your pack for the gym.");
}

/**
 * Pure function. A boss hazard (battle.js `ticker`): every `every` seconds a circle of `radius` blocks is marked under you; after `warn`
 * seconds it bursts, hurting you and your Buddy if you stand in it. Readable: the mark shows where and when; step out of it.
 *
 * @param {{rgb: number[], every: number, warn: number, radius: number, damage: number, knock: number, sound: string, spread?: number}} o
 * @returns {function(object): function(number): void} given the battles, the step function
 * @example typeof spotHazard({rgb: [1, 1, 1], every: 1, warn: 1, radius: 1, damage: 1, knock: 1, sound: "x"}) // "function"
 */
export function spotHazard(o) {
  return battles => {
    const g = battles.g, rt = battles.rt, marks = [];
    let wait = o.every;
    return dt => {
      const p = g.player.body, spread = o.spread ?? 1.5;
      wait -= dt;
      if (wait <= 0) { wait = o.every; marks.push({x: p.x + (Math.random() - 0.5) * 2 * spread, y: p.y, z: p.z + (Math.random() - 0.5) * 2 * spread, left: o.warn}); }
      for (const mk of [...marks]) {
        mk.left -= dt;
        const a = Math.random() * Math.PI * 2;
        g.particles.add([mk.x + Math.sin(a) * o.radius, mk.y + 0.05, mk.z + Math.cos(a) * o.radius], [0, 0.4, 0], o.rgb, 0.1, 0.35, 0);
        if (mk.left > 0) continue;
        marks.splice(marks.indexOf(mk), 1);
        g.particles.burst([mk.x, mk.y + 0.4, mk.z], o.rgb, 30, 3.5, 0.12, 0.7, 4);
        g.sound(o.sound, mk.x, mk.y + 0.5, mk.z);
        if (Math.hypot(p.x - mk.x, p.z - mk.z) < o.radius) g.hurtPlayer(o.damage, mk.x, mk.z, o.knock, "hazard");
        const mine = rt.active?.mob;
        if (mine && Math.hypot(mine.body.x - mk.x, mine.body.z - mk.z) < o.radius) rt.hurtBuddy(mine, o.damage, mk.x, mk.z, o.knock, null);
      }
    };
  };
}

/** The hall's Buddy Box (buddies/blocks.js), against the west wall by the door, so you can change your team before the route. */
const BOX_SPOT = [-PLAN.half + 2, 0, PLAN.front + 2];

/** Where the leader's dais carries its gold bar (gym blocks): a gym whose world has this block here is built already. */
const BUILT_MARK = [0, 1, PLAN.arenaEnd - 2];

/**
 * Command. Builds a gym's blocks at an origin (the middle of its front door, floor level) and a Buddy Box in its hall, unless they stand
 * there already (a saved world, a second visit). Its people come later (sites.js), once all its land has loaded.
 *
 * @param {object} g - the game
 * @param {{x: number, y: number, z: number}} o - the origin, in whole blocks
 * @param {{blocks: function(object, object): void, mark: number}} gym - `mark`: the block id at BUILT_MARK
 * @returns {object} the gym's painter
 */
export function buildGym(g, o, gym) {
  const p = painter(g.world, o);
  if (p.get(...BUILT_MARK) !== gym.mark) { gym.blocks(p, g); p.set(...BOX_SPOT, ID.buddy_box); p.set(...BUILT_MARK, gym.mark); }
  return p;
}

/** Points of the gym's ground (dx, dz from the door) whose columns must be loaded before its people stand there: the corners and the middle line. */
const FOOTPRINT = [[-PLAN.half, PLAN.yard], [PLAN.half, PLAN.yard], [-PLAN.half, PLAN.arenaEnd], [PLAN.half, PLAN.arenaEnd], [0, PLAN.routeEnd], [0, PLAN.arenaStart]];

/** Query. Whether every column under a gym has loaded (a creature placed on land that has not loaded would fall through it). */
export const landReady = (world, o) => FOOTPRINT.every(([dx, dz]) => world.column(Math.floor((o.x + dx) / CS), Math.floor((o.z - dz) / CS))?.ready);

/**
 * Pure function. Whether a flat point lies on a gym's ground (the yard and the building) round its origin.
 * @example onGym({x: 0, z: 0}, 3, -30) // true   (30 blocks north of the door, in the route)
 * @example onGym({x: 0, z: 0}, 40, 0) // false
 */
export const onGym = (o, x, z) => Math.abs(x - o.x) <= PLAN.half + 2 && o.z - z >= PLAN.yard - 1 && o.z - z <= PLAN.arenaEnd + 2;

/**
 * Command. Places the two route trainers and the leader of a gym, opening the gate once both route trainers are beaten.
 * @param {{route: [string, number[], object][], leader: [string, object], ring: number[]}} who - [kind, [dx, dz], card] per trainer
 */
export function placePeople(g, p, who) {
  const beat = () => who.route.every(([, , card]) => card.id in g.buddies.roster.beaten);
  const won = () => { if (beat()) openGate(g, p, who.ring); };
  for (const [kind, at, card] of who.route) placeTrainer(g, p, kind, at, {...card, won}, Math.PI);
  placeTrainer(g, p, who.leader[0], [0, PLAN.arenaEnd - 3], who.leader[1], Math.PI);
  if (beat()) openGate(g, p, who.ring);
}

export {ID};
