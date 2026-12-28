/**
 * The People Gallery demo build (`spec.build: "people_gallery"`, run by the light engine once the world is playable, light/workshop.js BUILDS): one cage per outfit set
 * (people/outfits.js), each with its feminine and its masculine wearer, a sign with the outfit's name, and in front a plaza of ordinary villagers made by the real spawn path
 * (the same seeds a village uses), so the crowd shows the half-and-half split, the clans' hats, children, elders and the odd soldier.
 *
 * Everything is placed relative to where the player stands, facing north (-z). The cages are of cage bars so every side can be seen.
 */
import {ID} from "../blocks.js";
import {MAX_Y} from "../constants.js";
import {BUILDS} from "../light/workshop.js";
import {gradeSite, worldPainter} from "../structures/grounding.js";
import {OUTFITS} from "./outfits.js";
import {makeAppearance, CLANS} from "./appearance.js";

/** Cages per row, the width of a cage (outer, bars included), the distance from one cage to the next, and between rows (blocks). */
const PER_ROW = 10, CAGE = 5, CAGE_PITCH = 6, ROW_PITCH = 8;
/** Height of the bars, air cleared above the field (blocks), and the margin of the levelled field round the cages. */
/** How far (blocks) a wearer wanders from the cage centre: a gnome clears one block of rail, so the cage only holds them by this leash. */
const CAGE_WANDER = 1.2;
const BARS_HIGH = 1, // one block of rail: a gnome does not climb it, and the visitor can look over it at every wearer
  FIELD_AIR = 14, MARGIN = 6;
/** Where the first row starts, blocks ahead of the player (the plaza of villagers is between). */
const FIRST_ROW = 16;
/** The plaza: how many villagers, how wide, how deep (blocks), and the seeds' prefix. */
const PLAZA = {people: 48, width: 30, depth: 11, seed: "plaza"};

/** Pure function. The age an outfit is for (a schoolchild is a child, a grandparent an elder, the rest adults). @example ageOfOutfit({ages: ["child"]}) // "child"  @example ageOfOutfit({}) // "adult" */
export const ageOfOutfit = o => o.ages?.[0] ?? "adult";

/**
 * Pure function. The two wearers of an outfit in the gallery, one of each presentation, in a clan the outfit suits.
 *
 * @param {object} outfit - a row of OUTFITS
 * @param {number} index - the outfit's place in the table (picks the clan when the outfit allows several)
 * @returns {object[]} [feminine record, masculine record]
 * @example galleryPair({id: "baker", roles: [], wealth: [0, 1]}, 0).map(a => a.presentation) // ["feminine", "masculine"]
 */
export function galleryPair(outfit, index) {
  const clan = outfit.clans ? outfit.clans[index % outfit.clans.length] : CLANS[index % CLANS.length];
  const wealth = (outfit.wealth[0] + outfit.wealth[1]) / 2;
  return ["feminine", "masculine"].map(presentation => makeAppearance({seed: `gallery|${outfit.id}|${presentation}`, outfit: outfit.id, presentation, clan, wealth, age: ageOfOutfit(outfit)}));
}

/**
 * Command. Builds the gallery around the player and turns the player to face the plaza and the cages.
 *
 * @param {import("../light/index.js").Light} light
 * @param {{x: number, y: number, z: number}} origin - from light/workshop.js runBuild
 */
export function buildGallery(light, origin) {
  const g = light.g, w = g.world, b = g.player.body;
  const o = {x: Math.floor(b.x), y: origin.y, z: Math.floor(b.z)};
  const rows = Math.ceil(OUTFITS.length / PER_ROW), width = PER_ROW * CAGE_PITCH;
  const paint = worldPainter(w), set = (dx, dy, dz, id) => paint.set(o.x + dx, o.y + dy, o.z - dz, id); // dz counts blocks ahead (north)
  const rect = [o.x - MARGIN, o.z - FIRST_ROW - rows * ROW_PITCH - MARGIN, o.x + width + MARGIN, o.z + MARGIN];
  gradeSite(paint, (x, z) => w.terrain.surfaceY(x, z), {rect, level: o.y - 1, ground: ID.dirt, top: ID.grass, clearTo: Math.min(MAX_Y - 2, o.y + FIELD_AIR - 1)});
  for (let dx = -2; dx < width; dx++) for (let dz = -2; dz < FIRST_ROW + rows * ROW_PITCH; dz++) if (dx % CAGE_PITCH === CAGE_PITCH - 1 || dz % ROW_PITCH === 0) set(dx, -1, dz, ID.stone_brick); // paths between the cages
  OUTFITS.forEach((outfit, i) => {
    const x0 = (i % PER_ROW) * CAGE_PITCH, z0 = FIRST_ROW + Math.floor(i / PER_ROW) * ROW_PITCH;
    for (let dx = 0; dx < CAGE; dx++) for (let dz = 0; dz < CAGE; dz++) {
      set(x0 + dx, -1, z0 + dz, ID.plaster_white);
      if (dx === 0 || dz === 0 || dx === CAGE - 1 || dz === CAGE - 1) for (let dy = 0; dy < BARS_HIGH; dy++) set(x0 + dx, dy, z0 + dz, ID.cage_bars);
    }
    const sx = x0 + (CAGE >> 1), sz = z0 - 1;
    set(sx, 0, sz, ID.sign_post_s);
    g.signals.decor.setGenerated(o.x + sx, o.y, o.z - sz, [outfit.name, "left: feminine", "right: masculine"]);
    galleryPair(outfit, i).forEach((a, k) => { g.mobs.spawn("gnome", o.x + x0 + 1.5 + k * 2, o.y, o.z - z0 - CAGE / 2, {appearance: a, home: [o.x + x0 + 2.5, o.z - z0 - CAGE / 2]}).homeRadius = CAGE_WANDER; });
  });
  for (let i = 0; i < PLAZA.people; i++) { // villagers by the real spawn path: a gnome with a spawn point key is a resident (children, elders, soldiers by hash)
    const x = o.x + 2 + (i * 7) % PLAZA.width, z = o.z - 2 - Math.floor(i / 4) % PLAZA.depth;
    g.mobs.spawn("gnome", x, o.y, z, {spawnKey: `${PLAZA.seed}:${i},${o.y},${i * 3}`, home: [x, z]});
  }
  g.player.yaw = 0; g.player.pitch = 0;
}

/** Command. Adds the gallery to the light engine's demo builds. */
export function registerGalleryBuild() { BUILDS.people_gallery = buildGallery; }
registerGalleryBuild();
