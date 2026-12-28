/**
 * The places of the races (bestiary/races.js; owner playtest msg 267: "more races (orcs, elves)"; msg 305: things stay in their own biomes). Each is a wild place: it spawns
 * only its own people, stands only in its own biomes, and has a Places row and a Demos row.
 *
 *   Orc Camp    dry rocky country (mesa, peaks, crater, hollow): a ring of sharpened stakes with a gap for a gate, a fire with log seats, hide tents, a crate and a chest, three orcs.
 *   Elf Glade   forest (woods, needle, glade, weald, bloom): a moss circle with a lantern on each of four posts, a plank platform with a rail, flowers, two elves.
 */
import {ID, BIOME, unit, turnsOf} from "../structures/finds/wonders/shared.js";
import {yardPlan, woodOf, biomeAt} from "./common.js";

/** Pure function. The cells (local u, v) of a ring of radius `r`, with a gap of `gap` cells on the side v > 0 for the gate. @example ringCells(2, 1).length // 12 */
export function ringCells(r, gap) {
  const cells = [];
  for (let u = -r; u <= r; u++) for (let v = -r; v <= r; v++) {
    const d = Math.hypot(u, v);
    if (d > r - 0.5 && d <= r + 0.5 && !(v > 0 && Math.abs(u) < gap)) cells.push([u, v]);
  }
  return cells;
}

/**
 * Pure function. A plan part that spawns one creature at an offset from the middle of a place. Its rectangle is the creature's own cell: a part is drawn only in the chunk columns
 * its rectangle touches, so a spawn offset into the next column would be lost if the part's rectangle stayed on the middle.
 * @example spawnPart("orc", {x: 10, z: 20, L: 40}, 3, -1).rect // [13, 19, 13, 19]
 */
export const spawnPart = (kind, spec, u, v) => ({rect: [spec.x + u, spec.z + v, spec.x + u, spec.z + v], draw: b => b.spawn(kind, spec.x + u, spec.L + 1, spec.z + v)});

/* ---------------- orc camp ---------------- */

const CAMP = {reach: 16, yard: 12, ring: 10, gate: 2, stakeHeight: 3, fire: [0, -1], seats: [[2, -1], [-2, -2], [1, 2]], tents: [[-6, -4], [6, -4], [-6, 3]], orcs: [[3, 0], [-3, 1], [0, -5]], chestShare: 0.6};

/** Query. Plans the Orc Camp: a ring of stakes (a gate on one side), a fire with log seats, hide tents, a crate, a chest and three orcs. */
function planOrcCamp(gen, spec) {
  const C = CAMP, post = woodOf(biomeAt(gen, spec)), rot = turnsOf(spec);
  const made = yardPlan(spec, C.yard, rot, (f, L) => {
    for (const [u, v] of ringCells(C.ring, C.gate)) f.fill(u, L + 1, v, u, L + C.stakeHeight, v, post);
    f.set(C.fire[0], L, C.fire[1], ID.gravel); f.set(C.fire[0], L + 1, C.fire[1], ID.campfire);
    for (const [u, v] of C.seats) f.set(u, L + 1, v, post);
    for (const [u, v] of C.tents) { f.fill(u - 1, L + 1, v - 1, u + 1, L + 1, v + 1, ID.fluff_red); f.fill(u, L + 2, v - 1, u, L + 2, v + 1, ID.fluff_red); }
    f.set(-8, L + 1, 6, ID.crate); f.set(-7, L + 1, 6, ID.barrel);
    if (unit(spec, 71, 0) < C.chestShare) f.set(7, L + 1, 5, ID.vault_chest);
  }, C.orcs.map(([u, v]) => spawnPart("orc", spec, u, v)));
  return made;
}

/* ---------------- elf glade ---------------- */

const GLADE = {reach: 13, yard: 10, ring: 7, posts: [[-5, -5], [5, -5], [-5, 5], [5, 5]], platform: [-1, 1], flowers: ["flower_daisy", "flower_bluebell", "flower_lavender", "flower_violet"], elves: [[1, 2], [-3, -2]]};

/** Query. Plans the Elf Glade: a moss circle, four lantern posts, a small plank platform with a rail, flowers, and two elves. */
function planElfGlade(gen, spec) {
  const G = GLADE, rot = turnsOf(spec);
  return yardPlan(spec, G.yard, rot, (f, L) => {
    for (let u = -G.ring; u <= G.ring; u++) for (let v = -G.ring; v <= G.ring; v++) if (Math.hypot(u, v) <= G.ring) f.set(u, L, v, ID.mossstone);
    for (const [u, v] of G.posts) { f.fill(u, L + 1, v, u, L + 3, v, ID.oak_log); f.set(u, L + 4, v, ID.hang_lantern); }
    f.fill(G.platform[0], L + 1, G.platform[0], G.platform[1], L + 1, G.platform[1], ID.oak_planks);
    for (const [u, v] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) f.set(u, L + 2, v, ID.fence);
    for (const [i, [u, v]] of [[3, -5], [-6, 2], [4, 4], [-2, -6], [6, 0]].entries()) f.set(u, L + 1, v, ID[G.flowers[(spec.seed + i) % G.flowers.length]]);
  }, G.elves.map(([u, v]) => spawnPart("elf", spec, u, v)));
}

const {MESA, PEAKS, CRATER, HOLLOW, WOODS, NEEDLE, GLADE: GLADE_BIOME, WEALD, BLOOM} = BIOME;

/** The race places, in the shape of the finds registries (structures/finds/kinds.js). */
export const RACE_WILD = [
  {key: "orc_camp", name: "Orc Camp", weight: 3, reach: CAMP.reach, range: 7, biomes: [MESA, PEAKS, CRATER, HOLLOW], plan: planOrcCamp,
    blurb: "A ring of sharpened stakes on dry rocky ground with a fire, hide tents and three orcs. They shout when they see you, then the camp comes with axes."},
  {key: "elf_glade", name: "Elf Glade", weight: 3, reach: GLADE.reach, range: 7, biomes: [WOODS, NEEDLE, GLADE_BIOME, WEALD, BLOOM], plan: planElfGlade,
    blurb: "A moss circle in the forest with four lantern posts, a small plank platform and two elves. They keep their distance; hit one and they shoot."},
];

/** What each says when you right click it (merged into wild/text.js). */
export const RACE_LINES = {
  orc_camp: ["Stakes, ash, and a lot of boot prints. The orcs are not far.", "It smells of smoke and hide. Keep your hand off the chest."],
  elf_glade: ["A ring of moss under four lanterns. Someone sweeps it.", "The elves left a flower on the platform. They left it for no one in particular."],
};
