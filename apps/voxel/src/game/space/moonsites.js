/**
 * Space hardware on the Moon (owner msg 277: "actual space probes and stuff"): block structures left on the plains, in the same site system as the portal
 * pedestals (pedestals.js): each is a SITE, a middle cell {u, v} in canonical face cells, a level `h` the land is flattened to, and a flat radius `flat`
 * with a blend `blend` beyond it. terrain.js asks this module for the sites of a face, flattens the land round them with the pedestals' own flatten and
 * stamps the blocks of `siteBlocks` into the columns. Pure functions only (no DOM, no three.js): the world workers and the node tests import them.
 *
 * Kinds (all original designs, inspired by real hardware): lander (descent stage on four legs with a crew cabin, ladder, flag, footprints, an instrument
 * case, and sometimes a rover parked beside it), probe (a small landed probe on three legs), derelict (an early probe half buried and tilted), dish
 * (a row of stepped square dishes and a control hut), solar (rows of panels on posts, a junction box and a cable), capsule (a sample capsule in a scorch
 * dent, its hatch a chest), rover (a parking pad with a moon buggy). Rarity: one slot per face quarter, filled from a fixed plan (PLAN) shifted by the
 * seed, so a world holds a few of each kind, never in every quarter and never wallpaper.
 *
 * Glossary: site = the middle cell, level and kind of one structure; stamp = the cells of a kind, built once as {"du,dv" -> [[dy, block key], ...]} in the
 * site's own frame (+dv is its "south"); quarter turn f = how far the site is turned in face coordinates; dy 0 = the flattened ground block itself
 * (replaced), 1 = the first block above it, negative = buried; dh = how much the ground there lies over or under the flat level.
 */
import {hash3} from "../noise.js";
import {siteAnchors} from "./pedestals.js";
import {turnCell} from "../vignettes/worlds.js";
import {GATE_KIND, GATE_SPEC, gateRuin} from "./gatesite.js";

/** Salt of the site anchors (own hashes: no anchor of a pedestal), of the plan's shift, of a site's turn and of its variant. */
const ANCHOR_SALT = 0x6d31, SALT_SHIFT = 0x6d33, SALT_TURN = 0x6d34, SALT_VARIANT = 0x6d35;
/** Facings of ladders and furniture, in turn (blocks.js FACING_STEP order: north is -z). */
const FACING = "nesw";

/** Per kind: `flat` and `blend` (blocks: the land is level out to `flat` from the middle, then blends back over `blend`), `range` (the most the land may differ in height over the flat part) and the menu `label`. */
export const SITE_KINDS = {
  lander: {flat: 13, blend: 14, range: 5, label: "Lander site"},
  probe: {flat: 8, blend: 12, range: 4, label: "Landed probe"},
  derelict: {flat: 9, blend: 12, range: 5, label: "Derelict probe"},
  dish: {flat: 23, blend: 16, range: 6, label: "Dish array"},
  solar: {flat: 13, blend: 14, range: 5, label: "Solar field"},
  capsule: {flat: 8, blend: 12, range: 4, label: "Sample capsule"},
  rover: {flat: 9, blend: 12, range: 4, label: "Rover"},
};
/** Every kind a site can be: the Moon's hardware and the ring gate ruin of the cube worlds (gatesite.js; it is no Moon hardware, so it is not in SITE_KINDS and has no Moon Places row). */
export const HARDWARE_KINDS = {...SITE_KINDS, [GATE_KIND]: GATE_SPEC};
/**
 * The plan of the slots, one entry per face quarter (24 slots in a world, so it runs twice): null leaves a quarter empty. Landers, probes and derelicts are the
 * common finds, solar fields, capsules, dish arrays and rover bays the rarer ones. A seed shifts where in the plan a world starts.
 */
export const PLAN = ["lander", "probe", null, "derelict", "solar", "capsule", "lander", null, "dish", "probe", "rover", "derelict"];
/** Anchors tried in a quarter before it stays empty: the land there must be flat enough and clear of everything else. */
export const SITE_TRIES = 24;
/** Blocks a visit stands from the middle of a site, looking at it from its south side. */
export const VISIT_BACK = 22;

/**
 * Pure function. The kind of site a face quarter is meant to hold, or null.
 *
 * @param {number} seed - the world's integer seed
 * @param {number} face - 0..5
 * @param {number} quarter - 0..3
 * @returns {string|null}
 *
 * @example siteKindAt(7, 2, 0) // null (a quarter left empty)
 * @example [0, 1, 2, 3].map(q => siteKindAt(7, 5, q)).join(",") // ",dish,probe,rover"
 */
export const siteKindAt = (seed, face, quarter) => PLAN[(face * 4 + quarter + hash3(seed, 0, 0, SALT_SHIFT)) % PLAN.length];

/**
 * Pure function. The anchors tried for the site of a quarter, in order (hashed, clear of the quarter's edges; pedestals.js `siteAnchors` with this module's salt).
 *
 * @example siteAnchorsOf(7, 2, 0, 2048).length // 24
 */
export const siteAnchorsOf = (seed, face, quarter, N, tries = SITE_TRIES) => siteAnchors(seed, face, quarter, N, tries, ANCHOR_SALT);

/**
 * Pure function. Turn and variant of a site, hashed from where it is: quarter turns 0..3 and a number 0..255 the designs read (rover or not, how many dishes).
 *
 * @example siteLook(7, 2, 500, 600) // {f: 3, variant: 48}
 */
export const siteLook = (seed, face, u, v) => ({f: hash3(seed, face * 4096 + u, v, SALT_TURN) & 3, variant: hash3(seed, face * 4096 + u, v, SALT_VARIANT) & 255});

/**
 * Pure function. The reach of a site (blocks from its middle where the land is still changed): flat part plus blend.
 * @example siteReach({kind: "lander"}) // 27
 * @example siteReach({kind: "gate"}) // 22
 */
export const siteReach = site => HARDWARE_KINDS[site.kind].flat + HARDWARE_KINDS[site.kind].blend;

/* ---------- stamps: the cells of every kind, in the site's frame ---------- */

/** Pure function (builds a drawing tool). A stamp under construction: `put(du, dy, dv, key)`, `fill(du0, dy0, dv0, du1, dy1, dv1, key)` (inclusive), `ring(du, dy, dv, r, key)` (the square ring of cells at Chebyshev distance r), and the result `cells`. */
function drawing() {
  const cells = new Map();
  const put = (du, dy, dv, key) => { const k = `${du},${dv}`; if (!cells.has(k)) cells.set(k, new Map()); cells.get(k).set(dy, key); };
  const fill = (du0, dy0, dv0, du1, dy1, dv1, key) => { for (let dv = dv0; dv <= dv1; dv++) for (let du = du0; du <= du1; du++) for (let dy = dy0; dy <= dy1; dy++) put(du, dy, dv, key); };
  const ring = (du, dy, dv, r, key) => { for (let b = -r; b <= r; b++) for (const [a, c] of [[-r, b], [r, b], [b, -r], [b, r]]) put(du + a, dy, dv + c, key); };
  return {cells, put, fill, ring};
}

/** The footprints of the astronaut who climbed down from a lander: dark regolith, in two lines of alternate steps leading to the flag (cells [du, dv], dy 0). */
const FOOTPRINTS = [[1, 5], [2, 6], [3, 5], [4, 6], [5, 4], [6, 5], [6, 2], [7, 3], [7, 0], [8, 1]];
/** The lander's flag: a pole at this cell, a rod and two rows of cloth reaching toward +du from its top. */
const FLAG_AT = [9, -2], FLAG_POLE = 6, FLAG_CLOTH = 3;

/** Command. The lander: four gold-foil legs on iron pads, a foil descent stage with radiator panels, a deck, a cabin with a hatch on the ladder side, a flag, footprints, a case. (A rover parked beside it is a vehicle, not blocks: see siteVehicles.) */
function lander(s) {
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { s.put(5 * sx, 0, 5 * sz, "iron_plate"); s.put(4 * sx, 1, 4 * sz, "gold_foil"); s.put(3 * sx, 2, 3 * sz, "gold_foil"); }
  s.fill(-3, 3, -3, 3, 4, 3, "gold_foil");
  for (const dz of [-1, 0, 1]) for (const dy of [3, 4]) { s.put(-3, dy, dz, "radiator_panel"); s.put(3, dy, dz, "radiator_panel"); }
  for (const dx of [-1, 0, 1]) s.put(dx, 4, -3, "lander_panel");
  s.fill(-3, 5, -3, 3, 5, 3, "lander_panel"); // the deck
  s.fill(-2, 6, -2, 2, 8, 2, "lander_panel"); // the cabin: a shell round a 3 by 3 room two blocks high
  s.fill(-1, 6, -1, 1, 7, 1, "air");
  s.put(0, 6, 2, "air"); s.put(0, 7, 2, "air"); // the hatch, on the ladder side
  for (const dz of [-1, 0, 1]) { s.put(-2, 7, dz, "glass"); s.put(2, 7, dz, "glass"); } // windows east and west
  s.put(0, 6, -1, "hull_console"); s.put(1, 6, -1, "lantern");
  s.fill(0, 1, 3, 0, 2, 3, "gold_foil"); // the ladder leg: a stub under the stage, then the stage, then the deck
  for (let dy = 1; dy <= 5; dy++) s.put(0, dy, 4, "ladder_s");
  s.fill(-1, 9, -1, -1, 11, -1, "cage_bars"); s.put(-1, 12, -1, "gold_foil"); // the antenna
  const [fx, fz] = FLAG_AT;
  s.fill(fx, 1, fz, fx, FLAG_POLE, fz, "cage_bars"); s.put(fx, 0, fz, "iron_plate");
  for (let i = 1; i <= FLAG_CLOTH; i++) { s.put(fx + i, FLAG_POLE, fz, "cage_bars"); s.put(fx + i, FLAG_POLE - 1, fz, "fluff_orange"); s.put(fx + i, FLAG_POLE - 2, fz, "fluff_white"); }
  for (const [du, dv] of FOOTPRINTS) s.put(du, 0, dv, "regolith_dark");
  s.put(-4, 1, 6, "hull_console"); s.put(-5, 1, 6, "iron_plate"); // the instrument case: two blocks beside the ladder
}

/** Command. A landed probe: foil body on three legs, white deck, a square dish on a mast, a side mast, and two solar wings folded against the body. */
function probe(s) {
  for (const [a, b] of [[-1, -1], [1, -1], [0, 1]]) { s.put(2 * a, 2, 2 * b, "gold_foil"); s.put(3 * a, 1, 3 * b, "gold_foil"); s.put(4 * a, 0, 4 * b, "iron_plate"); } // legs splayed out to pads
  s.fill(-1, 3, -1, 1, 4, 1, "gold_foil");
  s.fill(-1, 5, -1, 1, 5, 1, "lander_panel");
  s.fill(0, 6, 0, 0, 7, 0, "cage_bars");
  s.put(0, 8, 0, "lander_panel"); // the dish: a stepped square bowl on the mast, a feed rising from its floor
  for (const [du, dv] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) s.put(du, 8, dv, "lander_panel");
  s.fill(-1, 9, -1, 1, 9, 1, "lander_panel"); s.fill(0, 9, 0, 0, 10, 0, "cage_bars");
  for (const sx of [-2, 2]) { s.put(sx, 3, 0, "solar_cell"); s.put(sx, 4, 0, "solar_cell"); } // wings folded against the body
  s.fill(-1, 6, 1, -1, 7, 1, "cage_bars"); s.put(-1, 8, 1, "gold_foil"); // the side mast
}

/** Command. A derelict probe: tilted, half buried, its hull worn dark, a dish and a solar wing broken off beside it, one leg and a mast still standing. */
function derelict(s) {
  for (let dv = -1; dv <= 1; dv++) for (let du = -1; du <= 1; du++) s.fill(du, -1, dv, du, 3 - (du + 1), dv, "old_probe_hull"); // tops 3, 2, 1: the tilt
  s.put(-1, 4, 0, "old_probe_hull");
  for (const [du, dv] of [[-5, 2], [-4, 2], [-3, 2], [-5, 3], [-3, 3], [-5, 4], [-4, 4]]) s.put(du, 1, dv, "old_probe_hull"); // the dish, lying, a piece of its rim gone
  s.put(-4, 0, 3, "old_probe_hull");
  for (const [du, dv] of [[3, -2], [4, -2], [5, -2], [4, -3]]) s.put(du, 1, dv, "solar_cell"); // a wing, fallen flat
  s.put(5, 2, -2, "solar_cell");
  s.fill(2, 0, 2, 2, 1, 2, "cage_bars"); s.put(3, 2, 2, "cage_bars"); // a leg, bent
  s.fill(-1, 4, -1, -1, 5, -1, "cage_bars"); s.put(-2, 6, -1, "cage_bars"); // the mast, leaning
}

/** Dishes in a row: how many (3 to 5) for a variant, how far apart (blocks; a dish is 7 wide), and the offsets of the hut. */
const dishCount = variant => 3 + (variant % 3), DISH_GAP = 9, HUT = {dv: 8, depth: 5, half: 3};

/** Command. A dish array: dishes on plinths in a row (stepped square bowls with a feed on a mast), a cable duct along the row, and a control hut with a bench, a lamp and a console. */
function dishes(s, variant) {
  const n = dishCount(variant);
  for (let i = 0; i < n; i++) {
    const cu = Math.round((i - (n - 1) / 2) * DISH_GAP);
    s.fill(cu - 2, 0, -2, cu + 2, 0, 2, "hull_plate"); // foundation
    s.fill(cu - 1, 1, -1, cu + 1, 2, 1, "iron_plate"); // plinth
    s.fill(cu - 1, 3, -1, cu + 1, 3, 1, "lander_panel"); // the bowl: floor, then two rings stepping out and up
    s.ring(cu, 4, 0, 2, "lander_panel"); s.ring(cu, 5, 0, 3, "lander_panel");
    s.fill(cu, 4, 0, cu, 6, 0, "cage_bars"); s.put(cu, 7, 0, "gold_foil"); // the feed
    s.fill(cu, 0, 3, cu, 0, 4, "iron_grating"); // the cable from the foundation
  }
  const reach = Math.round(((n - 1) / 2) * DISH_GAP);
  s.fill(-reach, 0, 4, reach, 0, 4, "iron_grating"); s.fill(0, 0, 5, 0, 0, HUT.dv - 1, "iron_grating");
  const {dv, depth, half} = HUT, south = dv + depth - 1;
  s.fill(-half, 0, dv, half, 0, south, "hull_floor");
  s.fill(-half, 1, dv, half, 3, south, "lander_panel"); s.fill(-half + 1, 1, dv + 1, half - 1, 3, south - 1, "air");
  s.fill(-half, 4, dv, half, 4, south, "hull_plate");
  s.put(0, 1, dv, "air"); s.put(0, 2, dv, "air"); s.put(0, 0, dv - 1, "hull_floor"); // the door faces the cable path; floor inside and out
  s.put(-half, 2, dv + 2, "glass"); s.put(half, 2, dv + 2, "glass");
  s.put(0, 1, south - 1, "hull_console"); s.put(2, 1, south - 1, "lantern"); s.put(-2, 1, south - 1, "lantern"); // the console on the far wall
  s.put(-2, 1, dv + 1, "bench_cushion@2"); s.put(2, 1, dv + 1, "bench_cushion@2");
  s.fill(-2, 5, dv + 1, -2, 7, dv + 1, "cage_bars"); s.put(-2, 8, dv + 1, "gold_foil");
}

/** The solar field: panel units (5 wide, 4 deep) in 3 rows of 3; the cable ducts run in the gaps. */
const SOLAR_UNIT_U = [-8, -2, 4], SOLAR_ROW_V = [-10, -3, 4], SOLAR_BOX_AT = [0, 10];

/** Command. A solar field: panels as rows of plates stepping up (a tilt toward the low sun) on posts, a cable duct in each gap, a junction box. */
function solar(s) {
  for (const v0 of SOLAR_ROW_V) for (const u0 of SOLAR_UNIT_U) for (let du = u0; du < u0 + 5; du++) {
    for (const dv of [v0, v0 + 1]) s.put(du, 2, dv, "solar_cell");
    for (const dv of [v0 + 2, v0 + 3]) s.put(du, 3, dv, "solar_cell");
    if (du === u0 || du === u0 + 4) { s.put(du, 1, v0, "cage_bars"); s.fill(du, 1, v0 + 3, du, 2, v0 + 3, "cage_bars"); }
  }
  for (const gap of [-3, 3]) s.fill(gap, 0, SOLAR_ROW_V[0], gap, 0, SOLAR_BOX_AT[1] - 1, "iron_grating");
  s.fill(-3, 0, SOLAR_BOX_AT[1] - 1, 3, 0, SOLAR_BOX_AT[1] - 1, "iron_grating");
  s.put(SOLAR_BOX_AT[0], 1, SOLAR_BOX_AT[1], "hull_console"); s.put(SOLAR_BOX_AT[0], 0, SOLAR_BOX_AT[1], "iron_plate");
}

/** The capsule's skid: it came in along -dv and scraped to a stop (cells of the dent's tail), and the recovery flag's place. */
const SKID = {from: -9, to: -4}, RECOVERY_FLAG = [5, 4];

/** Command. A sample capsule: a dark heat shield and a white shell in a scorch dent, the hatch on top, a skid mark behind it and a recovery flag. */
function capsule(s) {
  for (let dv = -4; dv <= 4; dv++) for (let du = -4; du <= 4; du++) if (Math.max(Math.abs(du), Math.abs(dv)) <= 4) s.put(du, 0, dv, "regolith_dark"); // scorched
  for (let dv = SKID.from; dv <= SKID.to; dv++) s.put(0, 0, dv, "regolith_dark");
  s.fill(-2, 1, -2, 2, 1, 2, "hull_dark"); // the heat shield, scorched
  s.fill(-1, 2, -1, 1, 3, 1, "lander_panel"); // the shell
  s.put(0, 4, 0, "sample_hatch");
  const [fx, fz] = RECOVERY_FLAG;
  s.fill(fx, 1, fz, fx, 4, fz, "cage_bars"); s.put(fx + 1, 4, fz, "fluff_orange"); s.put(fx + 1, 3, fz, "fluff_orange");
}

/** The rover bay: a paved pad, a charging post with a lamp, and the tracks of its wheels leading away (the buggy itself is a vehicle: see siteSpawns). */
function roverBay(s) {
  s.fill(-5, 0, -4, 5, 0, 4, "hull_floor");
  s.fill(-5, 1, 4, -5, 3, 4, "cage_bars"); s.put(-5, 4, 4, "hull_lit");
  for (let dv = -12; dv <= -5; dv++) { s.put(-2, 0, dv, "regolith_dark"); s.put(2, 0, dv, "regolith_dark"); }
}

const BUILDERS = {lander, probe, derelict, dish: dishes, solar, capsule, rover: roverBay, [GATE_KIND]: gateRuin};
const STAMPS = new Map();

/** Query (memoised). The stamp of a kind for a variant: {"du,dv" -> [[dy, key], ...]} sorted by dy. Only the dish array reads the variant. */
function stampOf(kind, variant) {
  const key = kind === "dish" ? `dish${dishCount(variant)}` : kind;
  if (!STAMPS.has(key)) {
    const d = drawing();
    BUILDERS[kind](d, variant);
    STAMPS.set(key, new Map([...d.cells].map(([k, col]) => [k, [...col].sort((a, b) => a[0] - b[0])])));
  }
  return STAMPS.get(key);
}

/**
 * Pure function. A block key turned by `q` quarter turns: ladders and furniture that face somewhere ("ladder_s", "bench_cushion@2") face the other way when
 * the site is turned or the chart is.
 *
 * @example turnKey("ladder_s", 1) // "ladder_w"
 * @example turnKey("bench_cushion@2", 3) // "bench_cushion@1"
 * @example turnKey("hull_plate", 3) // "hull_plate"
 */
export function turnKey(key, q) {
  const ladder = /^ladder_([nesw])$/.exec(key);
  if (ladder) return `ladder_${FACING[(FACING.indexOf(ladder[1]) + q) & 3]}`;
  const furniture = /^(.+)@([0-3])$/.exec(key);
  if (furniture) { const f = (Number(furniture[2]) + q) & 3; return f ? `${furniture[1]}@${f}` : furniture[1]; }
  return key;
}

/**
 * Pure function. The blocks of a site at a cell `du, dv` from its middle (face coordinates): [[dy, block key], ...] by rising dy, "air" for a cell a doorway or
 * a hollow clears; empty away from the structure.
 *
 * @param {{kind: string, f: number, variant: number}} site
 * @param {number} du @param {number} dv - cell offset from the middle, in canonical face cells
 * @param {number} [rot] - quarter turns of the chart's frame there (cube.js `rotOf`): ladders and furniture are turned to face right in the world
 * @returns {Array<[number, string]>}
 *
 * @example siteBlocks({kind: "capsule", f: 0, variant: 0}, 0, 0, 0) // [[0, "regolith_dark"], [1, "hull_dark"], [2, "hull_dark"], [3, "lander_panel"], [4, "sample_hatch"]]
 * @example siteBlocks({kind: "lander", f: 0, variant: 0}, 0, 4, 0).filter(([, k]) => k.startsWith("ladder")).length // 5
 * @example siteBlocks({kind: "lander", f: 0, variant: 0}, 40, 0, 0) // []
 */
export function siteBlocks(site, du, dv, rot = 0) {
  const [lu, lv] = turnCell(du, dv, (4 - site.f) & 3), col = stampOf(site.kind, site.variant).get(`${lu},${lv}`);
  if (!col) return [];
  const q = (site.f - rot) & 3;
  return q ? col.map(([dy, key]) => [dy, turnKey(key, q)]) : col;
}

/**
 * Pure function. How far the ground at a cell lies over (+) or under (-) the site's flat level, in blocks: the capsule's scorch dent and its skid, the dust
 * drifted round a derelict probe. Zero for every other kind.
 *
 * @param {{kind: string, f: number}} site
 * @param {number} du @param {number} dv
 * @returns {number}
 *
 * @example siteHeight({kind: "capsule", f: 0}, 0, 0) // -2
 * @example siteHeight({kind: "capsule", f: 0}, 3, 0) // -1
 * @example siteHeight({kind: "derelict", f: 0}, 2, 1) // 1
 * @example siteHeight({kind: "lander", f: 0}, 0, 0) // 0
 */
export function siteHeight(site, du, dv) {
  const [lu, lv] = turnCell(du, dv, (4 - site.f) & 3), d = Math.max(Math.abs(lu), Math.abs(lv));
  if (site.kind === "capsule") return d <= 1 ? -2 : d <= 3 || (lu === 0 && lv >= SKID.from && lv <= SKID.to) ? -1 : 0;
  if (site.kind === "derelict") return d <= 3 ? 1 : 0;
  return 0;
}

/** Where a rover stands for a site: the offset from the middle in the site's frame and its heading in the site's frame (quarter turns, 0 faces -dv). */
const ROVER_AT = {lander: {du: -10, dv: -1, turns: 0}, rover: {du: 0, dv: 0, turns: 0}};

/**
 * Pure function. The vehicles a site holds: [{vehicle, du, dv, turns}] with the offset in canonical face cells (turned with the site) and the heading as quarter
 * turns in the face frame (0 faces -dv). A lander holds a rover and so does a rover bay: the buggy is the way to cross a Moon face, so every landing site has one.
 *
 * @param {{kind: string, f: number, variant: number}} site
 * @returns {Array<{vehicle: string, du: number, dv: number, turns: number}>}
 *
 * @example siteVehicles({kind: "rover", f: 0, variant: 0}) // [{vehicle: "rover", du: 0, dv: 0, turns: 0}]
 * @example siteVehicles({kind: "lander", f: 0, variant: 2}).length // 1
 * @example siteVehicles({kind: "probe", f: 0, variant: 1}) // []
 * @example siteVehicles({kind: "lander", f: 1, variant: 1})[0].du // 1 (the offset turns with the site)
 */
export function siteVehicles(site) {
  const at = ROVER_AT[site.kind];
  if (!at) return [];
  const [du, dv] = turnCell(at.du, at.dv, site.f);
  return [{vehicle: "rover", du, dv, turns: (at.turns + site.f) & 3}];
}

/**
 * Pure function. A step in a site's frame (face cells) as a step in the chart's cells, for a chart frame turned `rot` quarter turns (cube.js `rotOf`):
 * face +u is chart +x when rot is 0, and the frame turns the other way round as rot grows.
 *
 * @param {number} du @param {number} dv - offset in canonical face cells
 * @param {number} rot - 0..3
 * @returns {[number, number]} [dx, dz] in chart cells
 *
 * @example chartOffset(1, 0, 0) // [1, 0]
 * @example chartOffset(1, 0, 1) // [0, -1]
 * @example chartOffset(0, 1, 2) // [0, -1]
 */
export const chartOffset = (du, dv, rot) => [[du, dv], [dv, -du], [-du, -dv], [-dv, du]][rot & 3];
