/**
 * The Combat Range demo build (`spec.build: "combat_range"`, run by the light engine once the world is playable, light/workshop.js BUILDS):
 * a firing line on a levelled field, distance stripes at 10, 20, 30 and 45 blocks, a target wall of red and white rings to the right,
 * two trees and a log wall to nail creatures to, a pen of hostile creatures behind cage bars, a fold of sheep for the gauntlet, two
 * mirrors for the beam, and crates of armour sets beside the line.
 *
 * Everything is placed relative to where the player stands (facing north, -z).
 */
import {ID} from "../blocks.js";
import {ITEM} from "../items.js";
import {newStack} from "../inventory.js";
import {MAX_Y} from "../constants.js";
import {BUILDS, placePart} from "../light/workshop.js";
import {gradeSite, worldPainter} from "../structures/grounding.js";
import {tierSet} from "../armor/catalog.js";

/** The levelled field around the player: blocks west, east, north (ahead) and south (behind). */
const FIELD = {west: 24, east: 24, north: 52, south: 8};
/** Air cleared above the field. */
const FIELD_AIR = 14;
/** Distance stripes across the field (blocks ahead of the line) and their colours. */
const STRIPES = [[10, ID.plaster_white], [20, ID.plaster_yellow], [30, ID.plaster_red], [45, ID.plaster_blue]];
/** The target wall: its left edge (blocks east), its distance, width and height; rings alternate red and white from the outside in. */
const TARGET = {x: 8, z: 30, w: 9, h: 7};
/** The pen of hostile creatures: west and east edges (blocks), near and far edges (blocks ahead), and its wall height. */
const PEN = {x0: -20, x1: -6, z0: 22, z1: 34, h: 3};
/** Who waits in the pen, and in the fold of sheep. */
const PEN_CREATURES = ["sentinel", "sentinel", "mudmaw", "hollowarmor", "wickimp", "shardhopper"];
const FOLD = {x0: 4, x1: 12, z0: 12, z1: 18}, FOLD_SHEEP = 3;
/** Trees to nail things to: [blocks east, blocks ahead, trunk height]. */
const TREES = [[-2, 26, 6], [3, 24, 5]];
/** Mirrors for the beam: [blocks east, blocks ahead]. */
const MIRRORS = [[18, 14], [20, 22]];
/** Crates of armour beside the firing line: [blocks east, tier]. */
const ARMOR_CRATES = [[3, "hide"], [4, "copper"], [5, "iron"], [6, "slag"], [7, "crystal"]];
/** The special pieces, in one more crate. */
const SPECIAL_CRATE = [8, ["glow_visor", "diving_helm", "ember_coat", "spring_boots", "fin_boots"]];

/**
 * Command. Builds the range around the player and turns the player to face down it.
 *
 * @param {import("../light/index.js").Light} light
 * @param {{x: number, y: number, z: number}} origin - from light/workshop.js runBuild (the player stands at a fixed offset from it)
 */
export function buildRange(light, origin) {
  const g = light.g, w = g.world, b = g.player.body;
  const o = {x: Math.floor(b.x), y: origin.y, z: Math.floor(b.z)};
  const set = (dx, dy, dz, id) => w.setBlock(o.x + dx, o.y + dy, o.z - dz, id);  // dz counts blocks ahead (north)
  // the field sits in the land: filled down to the real ground, the hill cut, an apron ramped out to the land (structures/grounding.js)
  const rect = [o.x - FIELD.west, o.z - FIELD.north, o.x + FIELD.east, o.z + FIELD.south];
  gradeSite(worldPainter(w), (x, z) => w.terrain.surfaceY(x, z), {rect, level: o.y - 1, ground: ID.dirt, top: ID.grass, clearTo: Math.min(MAX_Y - 2, o.y + FIELD_AIR - 1)});
  // the firing line and the distance stripes
  for (let dx = -6; dx <= 6; dx++) set(dx, 0, 1, ID.oak_planks);
  for (const [d, id] of STRIPES) for (let dx = -FIELD.west; dx <= FIELD.east; dx++) set(dx, -1, d, id);
  // the target wall: rings from the outside in
  const cx = TARGET.x + (TARGET.w - 1) / 2, cy = (TARGET.h - 1) / 2;
  for (let i = 0; i < TARGET.w; i++) for (let j = 0; j < TARGET.h; j++) {
    const ring = Math.max(Math.abs(TARGET.x + i - cx), Math.abs(j - cy));
    set(TARGET.x + i, j, TARGET.z, Math.round(ring) % 2 ? ID.plaster_white : ID.plaster_red);
    set(TARGET.x + i, j, TARGET.z + 1, ID.stone_brick);
  }
  // trees and the log wall behind the pen
  for (const [dx, dz, h] of TREES) {
    for (let dy = 0; dy < h; dy++) set(dx, dy, dz, ID.oak_log);
    for (let ly = h - 2; ly <= h; ly++) for (let lx = -2; lx <= 2; lx++) for (let lz = -2; lz <= 2; lz++) if (Math.abs(lx) + Math.abs(lz) < 4 && !(lx === 0 && lz === 0 && ly < h)) set(dx + lx, ly, dz + lz, ID.oak_leaves);
  }
  for (let dx = PEN.x0; dx <= PEN.x1; dx++) for (let dy = 0; dy < PEN.h + 3; dy++) set(dx, dy, PEN.z1 + 1, ID.oak_log);
  // the pen: stone sides, cage bars in front so you can shoot through
  for (let dy = 0; dy < PEN.h; dy++) {
    for (let dz = PEN.z0; dz <= PEN.z1; dz++) { set(PEN.x0 - 1, dy, dz, ID.stone_brick); set(PEN.x1 + 1, dy, dz, ID.stone_brick); }
    for (let dx = PEN.x0 - 1; dx <= PEN.x1 + 1; dx++) set(dx, dy, PEN.z0 - 1, ID.cage_bars);
  }
  for (let dx = FOLD.x0 - 1; dx <= FOLD.x1 + 1; dx++) for (let dz = FOLD.z0 - 1; dz <= FOLD.z1 + 1; dz++)
    if (dx === FOLD.x0 - 1 || dx === FOLD.x1 + 1 || dz === FOLD.z0 - 1 || dz === FOLD.z1 + 1) set(dx, 0, dz, ID.fence);
  for (const [dx, dz] of MIRRORS) placePart(light, "mirror", [o.x + dx, o.y, o.z - dz], 0);
  // crates of armour beside the line
  for (const [dx, tier] of ARMOR_CRATES) fillCrate(g, o, dx, tierSet(tier));
  fillCrate(g, o, SPECIAL_CRATE[0], SPECIAL_CRATE[1]);
  // the creatures
  PEN_CREATURES.forEach((kind, i) => g.mobs.spawn(kind, o.x + PEN.x0 + 2 + (i * 3) % (PEN.x1 - PEN.x0 - 2), o.y, o.z - PEN.z0 - 3 - (i % 3) * 3));
  for (let i = 0; i < FOLD_SHEEP; i++) g.mobs.spawn("sheep", o.x + FOLD.x0 + 1 + i * 3, o.y, o.z - FOLD.z0 - 2);
  g.player.yaw = 0; g.player.pitch = 0;
}

/** Command. A crate just behind the firing line (blocks east `dx` of the player's cell `o`) holding one of each item key. */
function fillCrate(g, o, dx, keys) {
  g.world.setBlock(o.x + dx, o.y, o.z + 1, ID.crate);
  const slots = g.crateSlots(o.x + dx, o.y, o.z + 1);
  slots.fill(null);
  keys.forEach((key, i) => { slots[i] = newStack(ITEM[key], 1); });
}

/** Command. Adds the range to the light engine's demo builds. */
export function registerRangeBuild() { BUILDS.combat_range = buildRange; }
