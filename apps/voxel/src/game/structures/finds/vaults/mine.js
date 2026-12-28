/**
 * The old mine (owner msg 282: the rails of a mine go to useful places). On the surface: a timber headframe with a creaking wheel round the hoist house of a lift,
 * a plank shed, a spoil heap. Below, 14 blocks down, a mine that works: the lift lands in a hall at the shaft bottom, where the main haulage line ends at an ore bin;
 * the line runs 36 blocks to a working face, with a passing loop, two side drifts to two more faces, timber frames and lanterns on the way (rails/lay.js), and a
 * chest in the loop's niche. A gnome miner swings a pick at each face and loads a cart that rides the real rails to the bin (finds/propkinds.js `cart`,
 * rails/haul.js). Layout in a frame turned a hashed quarter turn: local u across, v along the main line, which runs toward -v from the hoist at (0, 0).
 */
import {ID} from "../../../blocks.js";
import {SEA} from "../../../constants.js";
import {drawShaft as drawLift, shaftRect} from "../../../elevator/shaft.js";
import {routeTrack} from "../../../rails/lay.js";
import {routeParts} from "../../../rails/lines.js";
import {railCells, joinHaul, haulProp, oreFace, oreBin, oreWall, BIN} from "../../../rails/haul.js";
import {dirTo} from "../../../rails/route.js";
import {makeFrame, levelTerrain, rotateOffset, growRect} from "../../kit.js";
import {dryFlatSite, boxAround} from "../common.js";
import {roll, localTarget, BLEND, CLEAR_ABOVE} from "./shared.js";

/**
 * Deepest the haulage floor lies below the ground, and the highest y cave water reaches where the ground is at least SEA + 2 (terrain.js caveLevels: a lake field fills caves
 * to LAKE_LOW + LAKE_SPAN = 25; the coast's water sinks COAST_SINK = 3 per block above the sea, so 26 at SEA + 2). The generator plugs a gallery that meets cave water with
 * stone, which would cut the rails, so the floor stays above it. SEMANTIC BINDING: cave-water-top.
 */
const DEPTH = 14, CAVE_WATER_TOP = 26;
/** The headframe's post spread (u) and height, and the wheel on its top (radius, width, turns per second). */
const POST_AT = 4, FRAME_HEIGHT = 11, WHEEL = {r: 1.5, width: 1.0, rate: 0.8};
/** The surface: spoil heap centre (u, v) and radius, shed half size and its distance from the hoist. */
const HEAP = [8, 1], HEAP_RADIUS = 3, SHED_HALF = 2, SHED_AT = -8;
/** The lift: middle u and back row v of its cab. The bin station of the main line stands BIN_AT blocks in front of the lift's front wall. */
const LIFT = {cu: 0, vBack: 1}, BIN_AT = 3;
/** The main line runs this many cells from the bin to its face. The loop: v of its two switches and how far across it bulges. The side drifts: v of the switch, side (u sign), cells across, cells along. */
const MAIN_LENGTH = 36, LOOP = {from: -18, to: -22, across: 4};
const DRIFTS = [{at: -14, side: -1, across: 17, along: 12}, {at: -28, side: 1, across: 15, along: 10}];
/** Where the chest stands: inside the loop, beside its rail. Where the miners' neighbours, the slag mites, stand (v along the main line). */
const CHEST = {u: 3, v: -20}, MITES = [-10, -24, -34];
/** The surface works are levelled to this local rectangle; the half size of the part that draws them. */
const LEVEL = [-12, -6, 12, 8], SURFACE_HALF = 16;
/** Half size of the plan's rectangle (at most MAX_REACH, finds/kinds.js). */
const REACH = 42;
/** The ground at these distances from the site (on the four axes and the diagonals, the diagonals scaled by PROBE_DIAGONAL) must be no lower than MAX_DROP blocks under the site level, or a gallery would break through a hillside. */
const PROBE_RINGS = [20, 38], MAX_DROP = 6, PROBE_DIAGONAL = 0.7;
/** The site is judged flat over this half size (the surface works only); every probe must stand this far above the sea (inland: the cave water there is under CAVE_WATER_TOP). */
const SURFACE_REACH = 12, DRY_MARGIN = 2;
/** Cells of the hall in front of the lift (along v, across u half width, air height). */
const HALL = {length: BIN_AT + 2, half: 2, height: 4};

/**
 * Pure function. The cells [u, v] of a straight local run from one cell to another (inclusive; along one axis).
 *
 * @example run([0, -3], [0, -1]) // [[0, -3], [0, -2], [0, -1]]
 * @example run([2, 5], [-1, 5]) // [[2, 5], [1, 5], [0, 5], [-1, 5]]
 */
const run = ([u0, v0], [u1, v1]) => Array.from({length: Math.max(Math.abs(u1 - u0), Math.abs(v1 - v0)) + 1}, (_, i) => [u0 + Math.sign(u1 - u0) * i, v0 + Math.sign(v1 - v0) * i]);

/**
 * Pure function. The network of the mine in local cells: the main line (its face first, its bin last), the loop and the drifts (each from its switch on the main line out to its face).
 *
 * @returns {{main: number[][], loop: number[][], drifts: number[][][], at: Record<number, number>}} `at` maps the v of each switch to its index in the main line
 * @example localNetwork().main.length // 36
 * @example localNetwork().drifts[0][0] // [0, -14] (a drift starts at its switch)
 * @example localNetwork().loop.length // 13
 */
export function localNetwork() {
  const end = -BIN_AT - 1, main = run([0, end - MAIN_LENGTH + 1], [0, end]), at = v => main.findIndex(c => c[1] === v);
  const {across, from, to} = LOOP;
  const loop = [main[at(to)], ...run([1, to], [across, to]), ...run([across, to + 1], [across, from]), ...run([across - 1, from], [1, from]), main[at(from)]];
  const drifts = DRIFTS.map(d => [main[at(d.at)], ...run([d.side, d.at], [d.side * d.across, d.at]), ...run([d.side * d.across, d.at - 1], [d.side * d.across, d.at - d.along])]);
  return {main, loop, drifts, at: Object.fromEntries([...DRIFTS.map(d => d.at), from, to].map(v => [v, at(v)]))};
}

/** Pure function. The haulage floor y of a mine under ground level L: DEPTH down, but never under the cave water. @example floorOf(40) // 27 @example floorOf(60) // 46 */
export const floorOf = L => Math.max(L - DEPTH, CAVE_WATER_TOP + 1);

/** Pure function. The direction (0 n, 1 e, 2 s, 3 w) a local step [du, dv] has in the world of a frame turned `rot` quarter turns. @example worldDir([0, -1], 0) // 0 */
const worldDir = ([du, dv], rot) => dirTo([0, 0], rotateOffset(du, dv, rot));

/**
 * Query. The routed tracks of the mine in world cells: the main line (a switch for the loop's two ends and each drift, a station at the bin), the loop, the drifts.
 * Every route has `on` preset with the cells of all of them, so the cut of one never clears the rail of another.
 *
 * @param {number} x @param {number} z - world cell of the hoist @param {number} rot - quarter turns of the frame @param {number} y - rail block y
 * @returns {{main: object, loop: object, drifts: object[]}}
 */
export function routesOf(x, z, rot, y) {
  const net = localNetwork(), world = cells => cells.map(([u, v]) => { const [dx, dz] = rotateOffset(u, v, rot); return [x + dx, z + dz]; });
  const [main, loop, ...drifts] = [net.main, net.loop, ...net.drifts].map(world), flat = path => path.map(() => y);
  const switches = [[net.at[LOOP.to], worldDir([1, 0], rot)], [net.at[LOOP.from], worldDir([1, 0], rot)], ...DRIFTS.map(d => [net.at[d.at], worldDir([d.side, 0], rot)])];
  const mainRoute = routeTrack(main, {target: flat(main), fixed: new Map([[0, y]]), flat: new Set([...switches.map(s => s[0]), main.length - 1]), joins: new Map(switches), special: new Map([[main.length - 1, "station"]])});
  const branch = path => routeTrack(path, {target: flat(path), fixed: new Map([[0, y]]), flat: new Set([0, path.length - 1])});
  const routes = {main: mainRoute, loop: branch(loop), drifts: drifts.map(branch)}, on = new Set([mainRoute, routes.loop, ...routes.drifts].flatMap(r => r.path.map(c => c.join()))); // c.join() is "x,z", the key of lay.js cellSet
  for (const r of [mainRoute, routes.loop, ...routes.drifts]) r.on = on;
  return routes;
}

/** Command. The surface works: a headframe with its wheel round the hoist house, a shed, a spoil heap. */
function drawSurface(f, L, seed) {
  const top = L + FRAME_HEIGHT + 1, rect = shaftRect(LIFT.cu, LIFT.vBack), vs = [rect[1] - 2, rect[3] + 2];
  for (const su of [-1, 1]) for (const v of vs) f.fill(su * POST_AT, L + 1, v, su * POST_AT, top - 1, v, ID.oak_log);
  for (const v of vs) f.fill(-POST_AT, top, v, POST_AT, top, v, ID.oak_planks);
  for (const su of [-1, 1]) f.fill(su * POST_AT, top, vs[0], su * POST_AT, top, vs[1], ID.oak_planks);
  f.prop("wheel", 0, top - WHEEL.r, 0, {axis: "x", ...WHEEL});
  const sx = SHED_AT;
  f.fill(sx - SHED_HALF, L, -SHED_HALF, sx + SHED_HALF, L, SHED_HALF, ID.oak_planks);
  f.fill(sx - SHED_HALF, L + 1, -SHED_HALF, sx + SHED_HALF, L + 3, SHED_HALF, ID.oak_planks);
  f.fill(sx - SHED_HALF + 1, L + 1, -SHED_HALF + 1, sx + SHED_HALF - 1, L + 3, SHED_HALF - 1, 0);
  f.fill(sx + SHED_HALF, L + 1, 0, sx + SHED_HALF, L + 2, 0, 0);
  f.fill(sx - SHED_HALF - 1, L + 4, -SHED_HALF - 1, sx + SHED_HALF + 1, L + 4, SHED_HALF + 1, ID.thatch);
  f.set(sx, L + 1, -SHED_HALF + 1, ID.workbench); f.set(sx + 1, L + 1, SHED_HALF - 1, ID.crate); f.set(sx - 1, L + 1, SHED_HALF - 1, ID.barrel);
  f.set(sx, L + 3, 0, ID.lantern); f.set(sx - SHED_HALF, L + 2, 0, ID.glass);
  for (let u = HEAP[0] - HEAP_RADIUS; u <= HEAP[0] + HEAP_RADIUS; u++) for (let v = HEAP[1] - HEAP_RADIUS; v <= HEAP[1] + HEAP_RADIUS; v++) {
    const d = Math.hypot(u - HEAP[0], v - HEAP[1]);
    if (d > HEAP_RADIUS) continue;
    const h = Math.round((HEAP_RADIUS - d) * 0.9 + roll(seed, u, v, L, 41));
    for (let y = L + 1; y <= L + h; y++) f.set(u, y, v, roll(seed, u, v, y, 42) < 0.25 ? ID.coal_ore : roll(seed, u, v, y, 43) < 0.5 ? ID.gravel : ID.rubble);
  }
}

/** Command. The lift shaft from the haulage floor F up to the ground L, and the hall in front of it where the main line ends. */
function drawHoist(f, L, F) {
  drawLift(f, {cu: LIFT.cu, vBack: LIFT.vBack, L: F, step: L - F, count: 1, pier: ID.oak_planks});
  const front = shaftRect(LIFT.cu, LIFT.vBack)[1];
  f.fill(LIFT.cu - HALL.half, F + 1, front - HALL.length, LIFT.cu + HALL.half, F + HALL.height, front - 1, 0);
}

/**
 * Query. The parts that draw the mine for a plan at the hoist's world cell: the surface works and the hoist, the rails with their cuts and timbers, the faces with the
 * miners' hauls, the bin, the ore in the walls, and last the things the cuts must not clear (the chest, the mites).
 *
 * @param {{x: number, z: number, L: number, seed: number}} spec
 */
function minePlan(spec) {
  const {x, z, L, seed} = spec, rot = seed & 3, F = floorOf(L), y = F + 1, routes = routesOf(x, z, rot, y), {main, loop, drifts} = routes;
  const parts = [{rect: boxAround(x, z, SURFACE_HALF), draw: b => {
    levelTerrain(b, localTarget(x, z, rot, LEVEL, L, BLEND), CLEAR_ABOVE);
    const f = makeFrame(b, x, z, rot);
    drawSurface(f, L, seed); drawHoist(f, L, F);
  }}];
  parts.push(...routeParts(main), ...routeParts(loop, 1, loop.path.length - 2), ...drifts.flatMap(d => routeParts(d, 1)));
  parts.push(...faceParts(routes, y, seed));
  parts.push({rect: boxAround(x, z, REACH), draw: b => {
    const f = makeFrame(b, x, z, rot);
    f.set(CHEST.u, y, CHEST.v, ID.vault_chest);
    for (const v of MITES) f.spawn("mite", 1, y, v);
  }});
  return {rect: boxAround(x, z, REACH), parts};
}

/** Pure function. The box [x0, z0, x1, z1] of a list of [x, z] cells. @example boundsOf([[1, 5], [4, 2]]) // [1, 2, 4, 5] */
const boundsOf = cells => [Math.min(...cells.map(c => c[0])), Math.min(...cells.map(c => c[1])), Math.max(...cells.map(c => c[0])), Math.max(...cells.map(c => c[1]))];

/** Margin (blocks) round a face, a bin and the ore studs in a wall: how far their drawing reaches past their cells. */
const FACE_MARGIN = 4, WALL_MARGIN = 3;

/**
 * Query. The parts that draw the working faces (the vein and the miner's cart prop), the ore bin and the ore in the walls. The main line's first cell is its face; a drift ends at its face.
 *
 * @param {{main: object, loop: object, drifts: object[]}} routes @param {number} y - rail block y @param {number} seed
 */
function faceParts(routes, y, seed) {
  const {main, drifts} = routes, mainCells = railCells(main), parts = [];
  const faces = [{cell: main.path[0], dir: dirTo(main.path[1], main.path[0]), haul: mainCells, toFace: main.path.slice().reverse()}];
  for (const d of drifts) {
    const at = main.path.findIndex(c => c[0] === d.path[0][0] && c[1] === d.path[0][1]), n = d.path.length;
    faces.push({cell: d.path[n - 1], dir: dirTo(d.path[n - 2], d.path[n - 1]), haul: joinHaul(railCells(d), mainCells, at), toFace: d.path});
  }
  faces.forEach((face, k) => {
    const [fx, fz] = face.cell;
    parts.push({rect: growRect([fx, fz, fx, fz], FACE_MARGIN), draw: b => { oreFace(b, face.cell, face.dir, y, seed + k); b.prop("cart", fx + 0.5, y, fz + 0.5, haulProp(face.haul)); }});
    parts.push({rect: growRect(boundsOf(face.toFace.slice(-8)), WALL_MARGIN), draw: b => oreWall(b, face.toFace, y, seed + k)});
  });
  parts.push({rect: growRect(boundsOf(main.path.slice(-BIN.length)), WALL_MARGIN), draw: b => oreBin(b, main)});
  return parts;
}

/** The mine type. */
export const MINE = {
  key: "mine", name: "Old Mine", weight: 3, reach: REACH, poi: "mine",
  site(gen, x, z) {
    const s = dryFlatSite(gen, x, z, SURFACE_REACH);
    if (!s) return null;
    const probes = PROBE_RINGS.flatMap(r => [[r, 0], [-r, 0], [0, r], [0, -r], ...[[1, 1], [-1, 1], [1, -1], [-1, -1]].map(([a, c]) => [Math.round(a * r * PROBE_DIAGONAL), Math.round(c * r * PROBE_DIAGONAL)])]);
    return probes.every(([dx, dz]) => gen.surfaceY(x + dx, z + dz) >= Math.max(s.L - MAX_DROP, SEA + DRY_MARGIN)) ? s : null;
  },
  plan: (gen, spec) => minePlan(spec),
};
