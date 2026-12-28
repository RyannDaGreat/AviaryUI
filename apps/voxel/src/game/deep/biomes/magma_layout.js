/**
 * The layout of the Magma Chamber (deep/biomes/nooks.js): a volcano heart. One big dome of rock holds a lake of lava with a cone volcano standing in it.
 * Obsidian bridges run from the shore to a ring road round the cone, a ledge winds up the cone to the crater, a working forge stands on the ring road,
 * lava falls come down the dome wall and run to the lake in channels, and three lava tubes lead in through the rock.
 *
 * Everything here is a pure function of a lens (the biome's blob: where it is, how big, its hash) and a world cell, so any slab of the world draws the
 * same chamber. Heights are RELATIVE to the lens middle (`mid`); the lava of the lake stands at D.lavaTop.
 *
 * Map, seen from above (not to scale):
 *
 *            fall      gate
 *     shore ....\ | /.... shore          B = bridge (obsidian, 3 wide, over the lava)
 *      ~~~~ lake ~~B~~~~                 P = ring road round the cone (plaza), F = the forge pad on it
 *      ~~  PPPPPPPP  B~~  fall rivers    C = the cone, with the ledge that spirals up to the crater and the hoard on its rim
 *      B~~ PP C(o) PP ~~~~
 *      ~~~~  PPFPPP  ~~B~~
 */
import {clamp, hash3, lerp, rand01, smoothstep} from "../../noise.js";
import {ID} from "../../blocks.js";

/** What a column of the chamber is. */
export const KIND = {none: 0, shore: 1, lake: 2, island: 3, cone: 4, plaza: 5, bridge: 6, path: 7, forge: 8, river: 9, fall: 10, crater: 11, gate: 12};

/** The pool top of a column with no lava at all (blocks under the lens middle: nothing is that low), and of a column that is lava from floor to roof. */
export const NO_LAVA = -999, ALL_LAVA = 999;

/** Numbers of the layout, in blocks unless said. Heights are relative to the lens middle. */
export const D = {
  domeShare: 0.72, // dome radius as a share of the lens radius: the rest of the lens is the rock round it, with the lava tubes
  roofHeight: 60, roofSharp: 4, roofWobble: 3, roofWobbleScale: 40, // the roof: height * sqrt(1 - u^sharp), u = distance / dome radius: round on top, steep at the wall
  lavaTop: -4, lakeShare: 0.62, bedDepth: [5, 14], bedBlend: 5, // the lake: radius as a share of the dome's, bed depth under the surface (shore to middle), blend into the shore
  shoreStart: -2, shoreTop: 14, shoreEdge: 0.93, shoreCurve: 1.3, shoreWobbles: [[16, 2], [6, 0.8]], // the shore rises from shoreStart to shoreTop; [scale, amplitude] of its two roughness noises
  coneR: 34, craterR: 8, coneTop: 30, coneCurve: 1.25, craterFloor: 24, craterLava: 25, // the cone: base radius, crater radius, rim height, profile exponent; the crater's floor and its lava surface
  plazaHalf: 3, plazaY: -1, // the ring road round the cone base: half width, floor
  islandScale: 10, islandFrom: 0.7, islandTo: 0.86, islandHeight: 6, islandKeepIn: 8, islandKeepOut: 3, // islets: noise scale, noise range that grows them, height over the lava, clearance from the road and from the shore
  bridges: 4, bridgeHalf: 1.5, deckY: -2, deckThick: 2, pierEvery: 8, lampEvery: 12, bridgeEnd: 3, gapLength: 4, // bridges: count, half width, deck floor and thickness, spacing of piers and lamps, how far they reach over the shore edge, the broken one's gap
  pathPerRad: 3, pathHalf: 1.8, pathStartR: 33, pathEndR: 9.5, pathLamps: 1.6, // the ledge up the cone: radius lost per radian, half width, where it starts and ends (radius), lamps per radian
  forgeR: 34, padR: 6.5, // the forge pad: its distance from the middle and its radius
  hoardPad: 2.5, // the flat of the hoard on the crater rim
  falls: 3, fallFrom: 0.9, fallTo: 0.985, fallHalf: 1.6, riverHalf: 0.9, // lava falls: count, the dome-radius shares they run between, half widths of a fall and of its river
  gates: 3, gateHalf: 3.2, gateHeight: 5, gateFrom: 0.9, gateTo: 0.97, // lava tubes in: count, half width, air height, and where they run (share of dome radius, share of lens radius)
};

/** The angles that place the set pieces, from the lens hash `h` (radians). */
const SALT = {bridge: 1, gate: 2, fall: 3, jitter: 20};
const TAU = 2 * Math.PI;

/**
 * Pure function. The angles of a lens's set pieces: four bridges a quarter turn apart, the forge between the first two, three gates a third of a turn apart, a lava fall
 * halfway between each pair of gates, and the ledge up the cone starting opposite the forge.
 *
 * @param {number} h - the lens hash
 * @returns {{bridges: number[], forge: number, gates: number[], falls: number[], path: number}}
 * @example anglesOf(7).bridges.length // 4
 * @example anglesOf(7).gates.length // 3
 * @example Math.abs(anglesOf(7).path - anglesOf(7).forge - Math.PI) < 1e-9 // true
 */
export function anglesOf(h) {
  const roll = (salt, k) => rand01(hash3(h, salt, k, 7)), jitter = (k, spread) => (roll(SALT.jitter, k) - 0.5) * spread;
  const b0 = roll(SALT.bridge, 0) * TAU, g0 = roll(SALT.gate, 0) * TAU, f0 = TAU / D.falls / 2;
  const forge = b0 + Math.PI / 4 + jitter(1, 0.2);
  return {
    bridges: Array.from({length: D.bridges}, (_, j) => b0 + (j * TAU) / D.bridges + jitter(10 + j, 0.35)),
    forge,
    gates: Array.from({length: D.gates}, (_, j) => g0 + (j * TAU) / D.gates + jitter(20 + j, 0.4)),
    falls: Array.from({length: D.falls}, (_, j) => g0 + f0 + (j * TAU) / D.falls + jitter(30 + j, 0.3)),
    path: forge + Math.PI,
  };
}

/**
 * Pure function. The lens of a chamber: the blob's world middle, its sizes and angles, and the world cells of its two set pieces.
 *
 * @param {{x: number, z: number, r: number, y: number, h: number}} blob - the lens (deep/biomes/index.js lensesNear: x and z already moved back from the warp)
 * @returns {{x: number, z: number, R: number, Rd: number, lakeR: number, mid: number, h: number, A: object, forge: {x: number, z: number, face: number}, hoard: {x: number, z: number, floor: number}}}
 * @example makeLens({x: 0, z: 0, r: 140, y: -700, h: 7}).Rd // 100.8
 * @example makeLens({x: 0, z: 0, r: 140, y: -700, h: 7}).mid // -700
 */
export function makeLens({x, z, r, y, h}) {
  const A = anglesOf(h), Rd = r * D.domeShare, ring = (ang, d) => [Math.round(x + Math.cos(ang) * d), Math.round(z + Math.sin(ang) * d)];
  const [fx, fz] = ring(A.forge, D.forgeR), end = A.path + pathSpan(), [hx, hz] = ring(end, D.pathEndR);
  return {x, z, R: r, Rd, lakeR: Rd * D.lakeShare, mid: Math.round(y), h, A, forge: {x: fx, z: fz, face: Math.round(A.forge / (Math.PI / 2)) & 3}, hoard: {x: hx, z: hz, floor: Math.round(coneAt(D.pathEndR))}};
}

/** Pure function. The angle (radians) the ledge up the cone turns through. @example pathSpan() // 7.833333333333333 */
export const pathSpan = () => (D.pathStartR - D.pathEndR) / D.pathPerRad;

/** Pure function. The height of the cone at a distance from its axis. @example coneAt(0) // 24 @example coneAt(8) // 30 @example coneAt(34) // 0 */
export const coneAt = r => r < D.craterR ? D.craterFloor : D.coneTop * Math.max(0, 1 - (r - D.craterR) / (D.coneR - D.craterR)) ** D.coneCurve;

/** Pure function. The distance of a point (polar r, th) to the ray from the origin at angle `ang`, or Infinity behind the origin. @example rayDistance(10, 0.1, 0.1) // 0 @example rayDistance(10, Math.PI, 0) // Infinity */
export const rayDistance = (r, th, ang) => Math.cos(th - ang) > 0 ? Math.abs(Math.sin(th - ang)) * r : Infinity;

/** Pure function. The lake bed under the surface at a distance from the middle (relative height): deepest in the middle of the lake. */
const bedAt = (lens, r) => D.lavaTop - lerp(D.bedDepth[0], D.bedDepth[1], smoothstep(lens.lakeR, lens.lakeR * 0.4, r));

/** Pure function. The ground (lake bed joined to the shore) before the set pieces. `n` is a noise with `n2`. */
function groundAt(lens, n, x, z, r) {
  const s = clamp((r - lens.lakeR) / (lens.Rd * D.shoreEdge - lens.lakeR), 0, 1);
  const rough = D.shoreWobbles.reduce((sum, [scale, amp], i) => sum + amp * n.n2(x / scale + 3 * i, z / scale + 5 * i), 0);
  const shore = D.shoreStart + (D.shoreTop - D.shoreStart) * s ** D.shoreCurve + rough * s;
  return lerp(bedAt(lens, r), shore, smoothstep(lens.lakeR - D.bedBlend, lens.lakeR + 2, r));
}

/**
 * Pure function. A lava tube column beyond the dome: a flat floor at the shore's top, a few blocks of air, in a sector along a gate angle. Null where there is none.
 *
 * @example gateAt(makeLens({x: 0, z: 0, r: 140, y: -700, h: 7}), 110, anglesOf(7).gates[0]).kind // 12
 */
export function gateAt(lens, r, th) {
  if (r < lens.Rd * D.gateFrom || r > lens.R * D.gateTo || !lens.A.gates.some(g => rayDistance(r, th, g) < D.gateHalf)) return null;
  return {kind: KIND.gate, floor: D.shoreTop, roof: D.shoreTop + D.gateHeight, top: NO_LAVA, bed: D.shoreTop - 3, deck: 0, lamp: 0, hoard: 0};
}

/**
 * Pure function. The ledge up the cone at a cell: the radius of the ledge there and the turn along it, or null off the ledge.
 *
 * @param {number} r @param {number} th - polar position of the cell
 * @returns {{a: number, rp: number}|null}
 * @example ledgeAt(makeLens({x: 0, z: 0, r: 140, y: -700, h: 7}), 33, anglesOf(7).path) // {a: 0, rp: 33}
 */
export function ledgeAt(lens, r, th) {
  const span = pathSpan(), phase = (((th - lens.A.path) % TAU) + TAU) % TAU;
  for (let a = phase; a <= span; a += TAU) { const rp = D.pathStartR - D.pathPerRad * a; if (Math.abs(r - rp) <= D.pathHalf) return {a, rp}; }
  return null;
}

/**
 * Pure function. The column of the chamber at a world cell: kind, floor and roof (first and last air cell, relative to the lens middle), the lava surface (`top`: cells at or under it
 * are lava; NO_LAVA for none, ALL_LAVA from floor to roof), the natural lake bed `bed`, the bridge deck thickness (0 when the ground is solid to `bed`), and flags for a lamp and the hoard.
 * Null outside the dome unless a lava tube runs there.
 *
 * @param {object} lens - makeLens(...) @param {{n2: function}} n - a noise @param {number} x @param {number} z - world cell
 * @returns {{kind: number, floor: number, roof: number, top: number, bed: number, deck: number, lamp: number, hoard: number}|null}
 * @example layoutAt(makeLens({x: 0, z: 0, r: 140, y: -700, h: 7}), {n2: () => 0}, 0, 0).kind // 11 (the crater)
 * @example layoutAt(makeLens({x: 0, z: 0, r: 140, y: -700, h: 7}), {n2: () => 0}, 60, 0).kind // 2 (the lake)
 * @example layoutAt(makeLens({x: 0, z: 0, r: 140, y: -700, h: 7}), {n2: () => 0}, 130, 0) // null
 */
export function layoutAt(lens, n, x, z) {
  const dx = x - lens.x, dz = z - lens.z, r = Math.hypot(dx, dz), th = Math.atan2(dz, dx), u = r / lens.Rd;
  if (u >= 1) return gateAt(lens, r, th);
  const roof = Math.round(D.roofHeight * Math.sqrt(1 - u ** D.roofSharp) + D.roofWobble * n.n2(x / D.roofWobbleScale, z / D.roofWobbleScale));
  const bed = Math.round(bedAt(lens, r)), c = {kind: r < lens.lakeR ? KIND.lake : KIND.shore, floor: Math.round(groundAt(lens, n, x, z, r)), roof, top: D.lavaTop, bed, deck: 0, lamp: 0, hoard: 0};
  if (r < lens.lakeR - D.islandKeepOut && r > D.coneR + D.plazaHalf + D.islandKeepIn) { // islets in the lake
    const q = smoothstep(D.islandFrom, D.islandTo, 0.5 + 0.5 * n.n2(x / D.islandScale + 11, z / D.islandScale));
    const top = Math.round(D.lavaTop + D.islandHeight * q - 1);
    if (q > 0 && top > c.floor) { c.floor = top; c.kind = KIND.island; }
  }
  coneAndRoad(lens, c, x, z, r, th);
  falls(lens, c, r, th);
  bridges(lens, c, r, th);
  return c;
}

/** Command. Writes the cone, the ring road, the forge pad, the ledge, the crater lava and the hoard pad into a column `c` (world cell x, z; polar r, th). */
function coneAndRoad(lens, c, x, z, r, th) {
  if (r < D.coneR) {
    const h = Math.round(coneAt(r));
    if (h > c.floor) { c.floor = h; c.kind = r < D.craterR ? KIND.crater : KIND.cone; }
    if (r < D.craterR) c.top = D.craterLava;
  }
  if (Math.abs(r - D.coneR) <= D.plazaHalf && r >= D.coneR - D.plazaHalf) { c.floor = D.plazaY; c.kind = KIND.plaza; }
  const ledge = ledgeAt(lens, r, th);
  if (ledge) {
    c.floor = Math.round(coneAt(ledge.rp)); c.kind = KIND.path;
    const edge = r >= ledge.rp + D.pathHalf - 1, step = Math.round(ledge.a * D.pathLamps);
    if (edge && Math.abs(r * (ledge.a - step / D.pathLamps)) < 0.5) c.lamp = 1;
  }
  const f = lens.forge, h = lens.hoard;
  if (Math.hypot(x - f.x, z - f.z) < D.padR) { c.floor = D.plazaY; c.kind = KIND.forge; }
  if (Math.hypot(x - h.x, z - h.z) < D.hoardPad) { c.floor = h.floor; c.kind = KIND.path; c.top = NO_LAVA; }
}

/** Command. Writes the lava falls on the dome wall and the rivers that carry them to the lake into a column `c`. */
function falls(lens, c, r, th) {
  for (const a of lens.A.falls) {
    const d = rayDistance(r, th, a);
    if (r >= lens.Rd * D.fallFrom && r <= lens.Rd * D.fallTo && d < D.fallHalf) { c.kind = KIND.fall; c.top = ALL_LAVA; }
    else if (r < lens.Rd * D.fallFrom && r > lens.lakeR - 2 && d < D.riverHalf) { c.kind = KIND.river; c.floor -= 1; c.top = c.floor; }
  }
}

/** Command. Writes the obsidian bridges into a column `c`: a thin deck over the lava with a solid pier every few blocks; the third bridge is broken in the middle. */
function bridges(lens, c, r, th) {
  const from = D.coneR + D.plazaHalf + 1, to = lens.lakeR + D.bridgeEnd;
  if (r < from || r > to || c.kind === KIND.river) return;
  lens.A.bridges.forEach((a, j) => {
    if (rayDistance(r, th, a) >= D.bridgeHalf) return;
    const gap = lerp(from + 6, to - 10, rand01(hash3(lens.h, 40, j, 7)));
    if (j === 2 && r >= gap && r < gap + D.gapLength) return; // the broken one
    if (c.floor >= D.deckY) return; // an islet or the shore: the bridge walks onto it
    c.floor = D.deckY; c.kind = KIND.bridge;
    c.deck = Math.round(r) % D.pierEvery === 0 ? 0 : D.deckThick;
    if (Math.round(r) % D.lampEvery === 0 && rayDistance(r, th, a) > D.bridgeHalf - 1) c.lamp = 1;
  });
}

/* ---------- the forge ---------- */

/**
 * The forge house, as [a, b, dy, block key] in its own frame: `a` runs along the front, `b` from the back wall (-3) to the open front (2), `dy` is 0 for the pad's top block and 1 for the first air cell.
 * Built from keys, so a missing block throws when the cells are made.
 */
const FORGE_HOUSE = (() => {
  const cells = [];
  for (let a = -3; a <= 3; a++) for (let b = -3; b <= 2; b++) {
    cells.push([a, b, 0, b === 0 && a === 2 ? "water_8" : "basalt_brick"]); // the pad, and the quench trough set into it
    cells.push([a, b, 4, "basalt_brick"]); // the roof
    if (b === -3) for (let dy = 1; dy <= 3; dy++) cells.push([a, b, dy, "basalt_brick"]); // the back wall
    else if (Math.abs(a) === 3 && b <= 1) for (let dy = 1; dy <= 3; dy++) cells.push([a, b, dy, "basalt_brick"]); // the side walls
    else if (Math.abs(a) === 3) for (let dy = 1; dy <= 3; dy++) cells.push([a, b, dy, "pillar_basalt_brick"]); // the front posts
  }
  cells.push([-2, -2, 1, "kiln"], [0, -2, 1, "forge"], [2, -2, 1, "anvil"], [-2, 0, 1, "crate"], [-2, 1, 1, "barrel"], [0, 0, 3, "hang_lantern"], [0, -3, 5, "basalt_brick"], [0, -3, 6, "basalt_brick"], [0, -3, 7, "smokestack"]);
  return cells;
})();

/**
 * Pure function. The blocks of a lens's forge as world cells: [x, y, z, block id], with y relative to the lens middle. The house stands on the ring road with its back to the cone and
 * its open front toward the lake.
 *
 * @param {object} lens - makeLens(...)
 * @returns {number[][]}
 * @example forgeCells(makeLens({x: 0, z: 0, r: 140, y: -700, h: 7})).some(c => c[3] === ID.forge) // true
 */
export function forgeCells(lens) {
  const {x, z, face} = lens.forge, out = [[1, 0], [0, 1], [-1, 0], [0, -1]][face], tan = [-out[1], out[0]], top = D.plazaY - 1;
  return FORGE_HOUSE.map(([a, b, dy, key]) => {
    if (ID[key] === undefined) throw new Error(`magma_layout.js: the forge names the unknown block ${key}`);
    const id = key === "anvil" ? (face & 1 ? ID.anvil : ID.anvil_z) : ID[key];
    return [x + out[0] * b + tan[0] * a, top + dy, z + out[1] * b + tan[1] * a, id];
  });
}
