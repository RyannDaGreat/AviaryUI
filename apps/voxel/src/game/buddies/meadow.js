/**
 * The Buddy Meadow build (`spec.build: "buddy_meadow"`, run by the light engine once the world is playable, light/workshop.js BUILDS):
 * a levelled, fenced meadow at sundown with gentle creatures to catch (frogs, fluffbacks, waddlers, sheep), a gap in the far fence where the
 * zombies of the dusk come through, two training dummies by the start, a Buddy Box beside you, and a ranger on a yellow mat who battles you. Everything is placed relative to where the player stands, facing north (-z).
 */
import {ID} from "../blocks.js";
import {MAX_Y} from "../constants.js";
import {BUILDS} from "../light/workshop.js";
import {gradeSite, worldPainter} from "../structures/grounding.js";

/** The meadow around the player: blocks west, east, north (ahead) and south (behind). */
const FIELD = {west: 18, east: 18, north: 34, south: 6};
/** Air cleared above the meadow. */
const FIELD_AIR = 12;
/** The gap in the far fence (blocks either side of the middle) where zombies come in, and the zombies waiting beyond it (blocks ahead). */
const GATE_HALF = 2, ZOMBIES = [[-1, 30], [2, 31]];
/** The meadow's trainer: where the mat is (blocks east, blocks ahead), and the card battle.js runs (buddies/battle.js `add`). */
const RANGER_AT = [-12, 22];
export const RANGER = {id: "meadow_ranger", name: "Ranger Wren", party: [{kind: "puddlehop", level: 2}, {kind: "fluffback", level: 2}],
  lines: {hello: "You have a Buddy? Let's see it fight!", next: "Not done yet!", win: "Good battle. Take these.", lose: "Come back when your Buddies have rested."},
  reward: [["copper_ball", 3], ["trail_loaf", 2]], ring: [1, 0.85, 0.35]};
/** Training dummies near the start for a new Buddy to practise on (buddies/creatures.js): [blocks east, blocks ahead]. */
const DUMMIES = [[6, 4], [8, 4]];
/** The Buddy Box (blocks.js) just left of the start: [blocks east, blocks ahead]. */
const BOX_AT = [-2, 1];
/** Gentle creatures to catch: [kind, blocks east, blocks ahead]. */
const CREATURES = [["puddlehop", -5, 7], ["puddlehop", -7, 9], ["fluffback", 5, 9], ["fluffback", 7, 11], ["waddler", -3, 13], ["waddler", 0, 12], ["sheep", 9, 15], ["glowmoth", -9, 14]];
/** Flower patches on the meadow: [blocks east, blocks ahead]. */
const FLOWERS = [[-6, 4], [4, 5], [-10, 10], [11, 8], [-2, 17], [6, 19], [-12, 22], [13, 24]];
/** What grows in the patches. */
const PLANTS = [ID.flower_sunpoppy, ID.flower_bluebell, ID.tallgrass, ID.flower_pinkwhorl];

/**
 * Command. Builds the meadow around the player and turns the player to face across it.
 *
 * @param {import("../light/index.js").Light} light
 * @param {{x: number, y: number, z: number}} origin - from light/workshop.js runBuild (its y is the player's feet)
 */
export function buildMeadow(light, origin) {
  const g = light.g, w = g.world, b = g.player.body;
  const o = {x: Math.floor(b.x), y: origin.y, z: Math.floor(b.z)};
  const set = (dx, dy, dz, id) => w.setBlock(o.x + dx, o.y + dy, o.z - dz, id); // dz counts blocks ahead (north)
  // the field sits in the land: filled down to the real ground, the hill cut, an apron ramped out to the land (structures/grounding.js)
  const rect = [o.x - FIELD.west - 1, o.z - FIELD.north - 1, o.x + FIELD.east + 1, o.z + FIELD.south + 1];
  gradeSite(worldPainter(w), (x, z) => w.terrain.surfaceY(x, z), {rect, level: o.y - 1, ground: ID.dirt, top: ID.grass, clearTo: Math.min(MAX_Y - 2, o.y + FIELD_AIR - 1)});
  for (let dx = -FIELD.west - 1; dx <= FIELD.east + 1; dx++) for (let dz = -FIELD.south - 1; dz <= FIELD.north + 1; dz++) {
    const edge = dx === -FIELD.west - 1 || dx === FIELD.east + 1 || dz === -FIELD.south - 1 || dz === FIELD.north + 1;
    if (edge && !(dz === FIELD.north + 1 && Math.abs(dx) <= GATE_HALF)) set(dx, 0, dz, ID.fence);
  }
  FLOWERS.forEach(([dx, dz], i) => { for (const [fx, fz] of [[0, 0], [1, 0], [0, 1]]) set(dx + fx, 0, dz + fz, PLANTS[(i + fx + fz) % PLANTS.length]); });
  for (const [kind, dx, dz] of CREATURES) g.mobs.spawn(kind, o.x + dx + 0.5, o.y + (kind === "glowmoth" ? 1.5 : 0), o.z - dz + 0.5);
  for (const [dx, dz] of ZOMBIES) g.mobs.spawn("zombie", o.x + dx + 0.5, o.y, o.z - dz - 3 + 0.5);
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) set(RANGER_AT[0] + dx, -1, RANGER_AT[1] + dz, ID.plaster_yellow);
  const ranger = g.mobs.spawn("buddy_trainer_meadow", o.x + RANGER_AT[0] + 0.5, o.y, o.z - RANGER_AT[1] + 0.5);
  g.buddies.battles.add(ranger, RANGER);
  set(BOX_AT[0], 0, BOX_AT[1], ID.buddy_box);
  for (const [dx, dz] of DUMMIES) g.mobs.spawn("buddy_dummy", o.x + dx + 0.5, o.y, o.z - dz + 0.5).yaw = Math.PI / 2;
  g.player.yaw = 0; g.player.pitch = 0;
}

/** Command. Adds the meadow to the light engine's demo builds. */
export function registerMeadowBuild() { BUILDS.buddy_meadow = buildMeadow; }
