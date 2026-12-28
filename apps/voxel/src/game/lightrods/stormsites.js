/**
 * The places that use lightning (a natural structure kind, "stormwork", new worlds only: ERA_STORMS):
 *
 *   lab         a gnome scientist's laboratory: a brick hall with coils, a rod mast down through the roof, a Patched Table and a gnome scientist. A strike on the rod
 *               brings the figure on the table to life (lightrods/works.js, lightrods/patchwork.js).
 *   stormtower  a stone tower with a rod on the roof and a Storm Orb in the top room that fills with light when the rod is struck.
 *   rodfield    a field of lightning rods of every height on a levelled square, with a small hut to watch from: bolts land on the rods one after another.
 *
 * Each is drawn in a frame turned a hashed quarter turn on a levelled plateau that blends back into the land (finds/vaults/shared.js `planFixed`: the
 * ground is filled under the pad and feathered out over BLEND blocks), on dry fairly flat ground, rare. The notes are in lore.js; a plan keeps a table of them
 * (`notes`, position -> {title, text}) that the story blocks read (landmarks/story.js).
 */
import {ID} from "../blocks.js";
import {atLeast, ERA_STORMS} from "../world/era.js";
import {planFixed} from "../structures/finds/vaults/shared.js";
import {blocked, boxAround, dryFlatSite, insideCell, pickWeighted, poiPart, siteRng} from "../structures/finds/common.js";
import {slabId, ladderId, rotateOffset} from "../structures/kit.js";
import {noteKey} from "../landmarks/common.js";
import {hash3} from "../noise.js";
import {NOTES, NAMES, BLURBS} from "./lore.js";

/** The grid of the kind: one cell is this many blocks wide and holds a place with this chance, so there is about one in every second cell, one place every 1,000 blocks or so. Its own salt keeps every other plan where it was. */
export const STORM_GRID = {cell: 768, chance: 0.5, tries: 10, salt: 7940, avoid: ["wonder", "vault", "works"]};
/** Tallest half size of any of the three plans (the cell margin keeps a plan inside its cell). */
const MAX_REACH = 24;
/** The most the ground may rise or fall over a site (blocks): the pad is levelled, so a gentle slope is the most it is asked to hide. */
const SITE_RANGE = 5;

/** The stack of a rod: `poles` Rod Poles from y0 up, then the Lightning Rod. Returns the y of the rod. @example rodTopOf(10, 3) // 13 */
export const rodTopOf = (y0, poles) => y0 + poles;

/** Command. A mast: Rod Poles from y0 for `poles` blocks, then a Lightning Rod. @returns {number} the y of the rod */
function mast(f, u, v, y0, poles) {
  for (let y = y0; y < y0 + poles; y++) f.set(u, y, v, ID.rod_pole);
  f.set(u, y0 + poles, v, ID.lightning_rod);
  return y0 + poles;
}

/* ---------------- the laboratory ---------------- */

/** The hall: half width, depth, wall height. The table stands at v = TABLE_V; the mast at (MAST_U, MAST_V), rising MAST_POLES blocks over the roof. */
const LAB = {half: 7, depth: 10, wall: 5, tableV: 6, mastU: 5, mastV: 8, mastPoles: 9, coilU: 3};
/** Local spots of the lab's notes: [u, y above ground, v, note key]. */
const LAB_NOTES = [[-5, 2, 2, "labBench"], [-1, 2, 1, "labDoor"]];

/** Command. The laboratory. */
function drawLab(f, b, {L}) {
  const {half, depth, wall} = LAB, top = L + wall;
  f.fill(-half - 2, L, -4, half + 2, L, depth + 2, ID.gravel); // a yard of gravel round the hall
  f.fill(-half, L, 0, half, L, depth, ID.slate_tile);
  for (let y = L + 1; y <= top; y++) {
    const wallBlock = y - L <= 1 ? ID.basalt_brick : ID.red_brick;
    f.fill(-half, y, 0, half, y, 0, wallBlock); f.fill(-half, y, depth, half, y, depth, wallBlock);
    f.fill(-half, y, 0, -half, y, depth, wallBlock); f.fill(half, y, 0, half, y, depth, wallBlock);
    f.fill(-half + 1, y, 1, half - 1, y, depth - 1, 0);
  }
  f.fill(-half - 1, top + 1, -1, half + 1, top + 1, depth + 1, slabId("slate_tile")); // flat roof
  f.fill(-2, top + 1, 3, 2, top + 1, 8, ID.glass); // a skylight over the table
  f.fill(0, L + 1, 0, 0, L + 2, 0, 0); // the door
  for (const u of [-5, -3, 3, 5]) f.set(u, L + 3, 0, ID.glass_amber);
  for (const v of [3, 6, 9]) for (const s of [-1, 1]) f.set(s * half, L + 3, v, ID.glass_amber);
  // the table and the coils round it
  f.set(0, L + 1, LAB.tableV, ID.patch_table);
  for (const s of [-1, 1]) { f.set(s, L + 1, LAB.tableV, ID.lab_table); f.set(s * LAB.coilU, L + 1, LAB.tableV, ID.lab_coil); }
  for (const u of [-6, 6]) { f.set(u, L + 1, 3, ID.workbench); f.set(u, L + 1, 9, ID.barrel); f.set(u, L + 2, 9, ID.crate); }
  f.fill(-6, L + 1, 5, -6, L + 2, 5, ID.bookshelf); f.fill(-6, L + 1, 7, -6, L + 2, 7, ID.bookshelf);
  for (const [u, v] of [[-3, 3], [3, 3], [0, 9]]) { f.set(u, top, v, ID.rope); f.set(u, top - 1, v, ID.lantern); }
  f.set(-5, L + 1, 2, ID.crate); f.set(-1, L + 1, 1, ID.crate); // the desks that carry the notes
  for (const [u, dy, v] of LAB_NOTES) f.set(u, L + dy, v, ID.story_note);
  // the rod mast: Rod Poles from the floor, through the roof, and a Lightning Rod at the top (the highest point for a long way)
  mast(f, LAB.mastU, LAB.mastV, L + 1, wall + LAB.mastPoles);
  f.spawn("gnome", 0, L + 1, 3, {role: "scientist", home: [f.wx(0, 3) + 0.5, f.wz(0, 3) + 0.5]});
}

/* ---------------- the storm tower ---------------- */

/** The tower: outer half width, height to the roof slab, floors, and poles of the mast over the roof. */
const TOWER = {half: 2, height: 15, floors: [5, 10], poles: 3};
/** Local spot of the tower's note. */
const TOWER_NOTE = [1, 11, -1, "tower"];

/** Command. The tower, the orb room on top and the rod over it. */
function drawTower(f, b, {L}) {
  const {half, height, floors, poles} = TOWER;
  f.fill(-half - 2, L, -half - 2, half + 2, L, half + 2, ID.gravel);
  for (let y = L + 1; y <= L + height; y++) {
    const wall = y - L <= 2 ? ID.basalt_brick : y % 5 === 0 ? ID.stone_brick : ID.mossy_brick;
    f.fill(-half, y, -half, half, y, half, wall); f.fill(-half + 1, y, -half + 1, half - 1, y, half - 1, 0);
  }
  f.fill(-half, L, -half, half, L, half, ID.slate_tile);
  for (const dy of floors) { f.fill(-half + 1, L + dy, -half + 1, half - 1, L + dy, half - 1, ID.oak_planks); f.set(0, L + dy, half - 1, 0); } // a hole for the ladder
  for (let y = L + 1; y < L + height; y++) f.set(0, y, half - 1, ladderId(f.face(0)));
  f.fill(0, L + 1, -half, 0, L + 2, -half, 0); // the door
  for (const [du, dv] of [[0, half], [half, 0], [-half, 0], [0, -half]]) for (const dy of [3, 8, 13]) if (!(dy === 3 && du === 0 && dv === -half)) f.set(du, L + dy, dv, ID.glass_amber);
  // the orb room (above the second floor): the orb on a copper plinth, a lantern, a bookshelf and the note
  f.set(0, L + floors[1] + 1, 0, ID.copper_fresh); f.set(0, L + floors[1] + 2, 0, ID.storm_orb);
  f.set(-1, L + floors[1] + 1, 1, ID.bookshelf); f.set(-1, L + floors[1] + 1, -1, ID.lantern);
  f.set(TOWER_NOTE[0], L + TOWER_NOTE[1], TOWER_NOTE[2], ID.story_note); // a desk-shaped block on the floor
  // the roof: a slab with a parapet, a mast through it right over the orb
  f.fill(-half - 1, L + height + 1, -half - 1, half + 1, L + height + 1, half + 1, slabId("stone_brick"));
  f.fill(-half - 1, L + height + 2, -half - 1, half + 1, L + height + 2, half + 1, ID.stone_wall); f.fill(-half, L + height + 2, -half, half, L + height + 2, half, 0);
  mast(f, 0, 0, L + height + 1, poles);
  f.fill(0, L + floors[1] + 3, 0, 0, L + height, 0, ID.rod_pole); // the conductor down through the ceiling to the orb
  f.spawn("gnome", 0, L + floors[1] + 1, -1, {home: [f.wx(0, -1) + 0.5, f.wz(0, -1) + 0.5]});
}

/* ---------------- the rod field ---------------- */

/** The field: rows and columns of rods (local u and v), the poles under a rod (least and extra range), a hut at the front. */
const FIELD = {at: [-15, -5, 5, 15], poles: [2, 5], hutV: -19, half: 20};
/** Local spot of the field's note (inside the hut). */
const FIELD_NOTE = [2, 2, -19, "field"];

/** Pure function. The poles under the rod at grid cell (i, j) of a field with a seed: a hashed height in FIELD.poles. @example polesAt(1, 0, 0) >= 2 // true */
export const polesAt = (seed, i, j) => FIELD.poles[0] + hash3(seed, i, j, 7941) % FIELD.poles[1];

/** Command. The field: a footing, poles and a rod at every grid point, gravel walks between, and the hut. */
function drawField(f, b, {L, seed}) {
  const {at, hutV, half} = FIELD;
  f.fill(-half + 2, L, -half + 2, half - 2, L, half - 2, ID.gravel);
  f.fill(0, L, -half + 2, 0, L, half - 2, ID.stone_brick); f.fill(-half + 2, L, 0, half - 2, L, 0, ID.stone_brick);
  at.forEach((u, i) => at.forEach((v, j) => {
    f.set(u, L + 1, v, ID.stone_brick);
    mast(f, u, v, L + 2, polesAt(seed, i, j));
  }));
  // the hut: planks, a glass front toward the field, a bench, a lantern and the keeper's note
  f.fill(-3, L, hutV - 2, 3, L, hutV + 1, ID.oak_planks);
  for (let y = L + 1; y <= L + 3; y++) { f.fill(-3, y, hutV - 2, 3, y, hutV + 1, ID.oak_planks); f.fill(-2, y, hutV - 1, 2, y, hutV, 0); }
  f.fill(-3, L + 4, hutV - 2, 3, L + 4, hutV + 1, slabId("oak_planks"));
  f.fill(-1, L + 1, hutV + 1, 1, L + 2, hutV + 1, ID.glass); f.fill(0, L + 1, hutV - 2, 0, L + 2, hutV - 2, 0); // glass toward the field, the door at the back
  f.set(-2, L + 1, hutV, ID.workbench); f.set(2, L + 1, hutV, ID.crate); f.set(FIELD_NOTE[0], L + FIELD_NOTE[1], FIELD_NOTE[2], ID.story_note); f.set(0, L + 3, hutV - 1, ID.lantern);
}

/* ---------------- the kind ---------------- */

/** The three types: key, weight among them, half size (the plan's rectangle), the local rectangle levelled to the ground (with the sky cleared above it), the drawing, and the notes [u, y, v, key]. */
const TYPES = [
  {key: "lab", weight: 3, reach: 16, level: [-11, -6, 11, 13], draw: drawLab, notes: LAB_NOTES},
  {key: "stormtower", weight: 3, reach: 10, level: [-5, -5, 5, 5], draw: drawTower, notes: [TOWER_NOTE]},
  {key: "rodfield", weight: 2, reach: 23, level: [-21, -22, 21, 21], draw: drawField, notes: [FIELD_NOTE]},
];
export const STORM_TYPES = TYPES.map(t => ({key: t.key, name: NAMES[t.key], blurb: BLURBS[t.key]}));

/**
 * Pure function. The notes table of a plan: world position of each note spot (the frame turned `rot` quarter turns around (x, z)) -> {title, text}.
 *
 * @param {{notes: Array}} type @param {number} x @param {number} z @param {number} L @param {number} rot
 * @returns {Map<string, {title: string, text: string}>}
 *
 * @example notesOf({notes: [[1, 2, 0, "labDoor"]]}, 100, 100, 50, 0).get("101,52,100").title // "On the door"
 */
export function notesOf(type, x, z, L, rot) {
  const out = new Map();
  for (const [u, dy, v, key] of type.notes) {
    const [du, dv] = rotateOffset(u, v, rot);
    out.set(noteKey(x + du, L + dy, z + dv), {title: NOTES[key][0], text: NOTES[key][1]});
  }
  return out;
}

/** Query. The plan of one type at a site. */
function makePlan(gen, type, site) {
  const spec = {...site, seed: hash3(gen.seed, site.x, site.z, STORM_GRID.salt + 1), name: NAMES[type.key], type: type.key}, rot = spec.seed & 3;
  const made = planFixed(spec, type.reach, type.level, (f, b, ctx) => type.draw(f, b, ctx));
  return {kind: "stormwork", type: type.key, name: spec.name, pure: false, rect: made.rect, centre: [site.x, site.z], radius: type.reach, spec,
    parts: [...made.parts, poiPart(site.x, site.L + 1, site.z, "wonder", spec.name)], notes: notesOf(type, site.x, site.z, site.L, rot)};
}

/**
 * Query. The natural plan of one cell of the storm grid, or null (also null in every world older than ERA_STORMS).
 *
 * @param {object} gen @param {number} ix @param {number} iz - cell @param {Function} near - plans of earlier kinds touching a rectangle
 */
function planCell(gen, ix, iz, near) {
  if (!atLeast(gen, ERA_STORMS)) return null;
  const grid = STORM_GRID, rnd = siteRng(gen.seed, ix, iz, grid.salt);
  if (rnd() >= grid.chance) return null;
  const span = grid.cell - 2 * (MAX_REACH + 2);
  for (let t = 0; t < grid.tries; t++) {
    const x = ix * grid.cell + MAX_REACH + 2 + Math.floor(rnd() * (span + 1)), z = iz * grid.cell + MAX_REACH + 2 + Math.floor(rnd() * (span + 1));
    const key = pickWeighted(TYPES.map(ty => [ty.key, ty.weight]), rnd()), type = TYPES.find(ty => ty.key === key), rect = boxAround(x, z, type.reach);
    if (!insideCell(rect, ix, iz, grid.cell) || blocked(near, rect, type.reach, x, z, grid.avoid, gen.seed)) continue;
    const site = dryFlatSite(gen, x, z, type.reach, SITE_RANGE);
    if (site) return makePlan(gen, type, {x, z, ...site});
  }
  return null;
}

/** The natural kind for structures/kinds.js (after every earlier kind, so it can keep clear of them and no older plan moves). */
export const STORM_KIND = {name: "stormwork", cell: STORM_GRID.cell, plan: planCell};

/**
 * Query. A storm place forced at a spot (demos, the Places menu, tests): `{x, z, type}`.
 *
 * @param {object} gen @param {{x: number, z: number, type?: string}} req @param {number} L - ground level there
 * @throws {Error} for an unknown type
 */
export function forcedStorm(gen, req, L) {
  const type = TYPES.find(t => t.key === (req.type ?? "lab"));
  if (!type) throw new Error(`unknown stormwork type "${req.type}"`);
  return makePlan(gen, type, {x: req.x, z: req.z, L, ...(req.spec ?? {})});
}
