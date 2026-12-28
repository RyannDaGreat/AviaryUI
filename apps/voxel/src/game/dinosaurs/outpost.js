/**
 * The three buildings of the Dinosaur Valley's visitor side (all in valley coordinates u east, v south, from the valley's middle, on the levelled floor):
 *  - the ranger outpost: a small plank hall with a Buddy Box and a bench, a flag pole, and the ranger (dinosaurs/ranger.js) in the yard;
 *  - the stable: a fenced paddock with a lean-to and three saddled mounts (the valley's `role: "stabled"`, dinosaurs/valley.js);
 *  - the arena: a round stone floor with two Duel Pads (dinosaurs/arena.js) and lanterns round the rim.
 * Each one is flat ground: its `r` is the radius round its middle that the valley keeps level (site.js `featureGap`), and large enough to hold it.
 * Drawing is per column from world cells only, so columns agree. `rise` is site.js `floorRise` (0 inside a flat circle), passed in to keep the import one way.
 */
import {ID} from "../blocks.js";

/** The ranger outpost: middle, half width of the hall (a square), wall height, flat radius. The door is in the east wall, the yard in front of it. */
export const OUTPOST = {u: -31, v: -6, half: 4, wall: 3, r: 10, yard: 3};
/** The stable: middle, half widths along u and v of the fence, flat radius, and the gap (blocks either side of the middle) in its south fence. */
export const STABLE = {u: -22, v: 28, halfU: 5, halfV: 4, r: 9, gate: 1};
/** The arena: middle, radius of the stone floor, how far each pad lies from the middle along u, flat radius. A pad is 2x2. */
export const ARENA = {u: 30, v: 26, floor: 6, pad: 3, r: 9};
/** The mounts of the stable: [kind, u offset, v offset] from its middle. Each kind has a ride row (farm/uses.js). */
const MOUNTS = [["duckbill", -2, -1], ["threehorn", 2, 0], ["ankylosaur", 0, 2]];
/** Creature kinds the buildings add (the World Profile must declare them). */
export const FOLK_KINDS = ["buddy_trainer_dino"];

/**
 * Pure function. The spawn points of the three buildings: [{kind, x, y, z, role}]. `x`, `z` are cell middles, `y` the standing height.
 * @param {{x: number, z: number, L: number}} site
 * @returns {{kind: string, x: number, y: number, z: number, role: string}[]}
 * @example folkOf({x: 0, z: 0, L: 60}).map(s => s.role) // ["ranger", "stabled", "stabled", "stabled"]
 * @example folkOf({x: 100, z: 0, L: 60})[0].x // 100 + OUTPOST.u + OUTPOST.half + OUTPOST.yard + 0.5
 */
export function folkOf(site) {
  const y = site.L + 1;
  return [
    {kind: "buddy_trainer_dino", x: site.x + OUTPOST.u + OUTPOST.half + OUTPOST.yard + 0.5, y, z: site.z + OUTPOST.v + 0.5, role: "ranger"},
    ...MOUNTS.map(([kind, du, dv]) => ({kind, x: site.x + STABLE.u + du + 0.5, y, z: site.z + STABLE.v + dv + 0.5, role: "stabled"})),
  ];
}

/** Pure function. How far (blocks) a point is outside the flat circle of a building (negative inside). @example outside({u: 0, v: 0, r: 5}, 3, 4) // 0 */
export const outside = (b, u, v) => Math.hypot(u - b.u, v - b.v) - b.r;

/** Command. The writer for one column: `at(u, v)` is the world cell of a valley cell, `inCol` whether a world cell is in this column. */
function frame(b, site) {
  return {inCol: (x, z) => x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1, x: u => site.x + u, z: v => site.z + v};
}

/** Command. The ranger outpost: a plank hall (log corners, windows, a lantern, a bench and a Buddy Box inside, a door east), a flag pole in the yard. */
function drawOutpost(b, site) {
  const {u, v, half, wall, yard} = OUTPOST, f = frame(b, site), g = site.L;
  for (let dv = -half; dv <= half; dv++) for (let du = -half; du <= half; du++) {
    const x = f.x(u + du), z = f.z(v + dv);
    if (!f.inCol(x, z)) continue;
    const edge = Math.abs(du) === half || Math.abs(dv) === half, corner = Math.abs(du) === half && Math.abs(dv) === half, door = du === half && Math.abs(dv) <= 1;
    b.set(x, g, z, ID.oak_planks);
    for (let k = 1; k <= wall; k++) b.set(x, g + k, z, !edge || (door && k <= 2) ? 0 : corner ? ID.oak_log : k === 2 && (du + dv) % 3 === 0 ? ID.glass : ID.oak_planks);
    b.set(x, g + wall + 1, z, ID.oak_planks); // the roof
  }
  const put = (du, dv, id, dy = 1) => { const x = f.x(u + du), z = f.z(v + dv); if (f.inCol(x, z)) b.set(x, g + dy, z, id); };
  put(-3, -3, ID.buddy_box); put(-3, 0, ID.workbench); put(0, 0, ID.lantern, wall); put(3, 3, ID.hay_bale);
  for (let k = 1; k <= 4; k++) put(half + yard, -yard, ID.fence, k); // the flag pole
  put(half + yard, -yard, ID.lantern, 5);
}

/** Command. The stable: a fence all round with a gap in the south side, a lean-to roof over the north half, hay bales and lanterns. */
function drawStable(b, site) {
  const {u, v, halfU, halfV, gate} = STABLE, f = frame(b, site), g = site.L;
  const put = (du, dv, id, dy = 1) => { const x = f.x(u + du), z = f.z(v + dv); if (f.inCol(x, z)) b.set(x, g + dy, z, id); };
  for (let dv = -halfV; dv <= halfV; dv++) for (let du = -halfU; du <= halfU; du++) {
    const edge = Math.abs(du) === halfU || Math.abs(dv) === halfV;
    if (edge && !(dv === halfV && Math.abs(du) <= gate)) put(du, dv, ID.fence);
    if (dv <= -halfV + 1 && Math.abs(du) <= halfU - 1) put(du, dv, ID.thatch_slab, 4); // the lean-to over the north rows
  }
  for (const du of [-halfU + 1, halfU - 1]) for (let k = 1; k <= 3; k++) put(du, -halfV + 1, ID.oak_log, k);
  put(-halfU + 1, -halfV, ID.hay_bale); put(halfU - 1, -halfV, ID.hay_bale); put(0, -halfV, ID.hay_bale);
  put(-gate - 1, halfV, ID.lantern, 2); put(gate + 1, halfV, ID.lantern, 2);
}

/** Command. The arena: a round stone floor, a post with a lantern every few cells of the rim, and the two 2x2 Duel Pads facing each other. */
function drawArena(b, site) {
  const {u, v, floor, pad} = ARENA, f = frame(b, site), g = site.L;
  const put = (du, dv, id, dy = 0) => { const x = f.x(u + du), z = f.z(v + dv); if (f.inCol(x, z)) b.set(x, g + dy, z, id); };
  for (let dv = -floor - 1; dv <= floor + 1; dv++) for (let du = -floor - 1; du <= floor + 1; du++) {
    const d = Math.hypot(du, dv);
    if (d <= floor) { put(du, dv, ID.stone_brick); put(du, dv, 0, 1); put(du, dv, 0, 2); } // the floor, with the plants of the grass cleared off it
    if (d > floor - 0.5 && d <= floor + 0.5 && (du + dv + 2 * floor) % 4 === 0) { put(du, dv, ID.fence, 1); put(du, dv, ID.fence, 2); put(du, dv, ID.lantern, 3); }
  }
  for (const side of [-1, 1]) for (const dv of [0, 1]) for (const k of [0, 1]) put(side * pad + (side < 0 ? -k : k), dv, ID.fo_pad); // each pad: two cells outward of the 3rd, two cells deep
}

/** Command. Draws the parts of the three buildings that fall in a column. */
export function drawFolkBuildings(b, site) { drawOutpost(b, site); drawStable(b, site); drawArena(b, site); }
