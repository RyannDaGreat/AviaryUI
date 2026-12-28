/**
 * Keeper huts: the one wild place of each vivid biome (owner msg 295: the more vibrant a thing looks, the rarer and the more useful it should be). The biome itself is rare
 * (regions.js BLOB_RARITY); the hut is why to go there. A small hut, a barrel with a lantern, plants round it, four lamp posts, and a keeper at the door: right click to trade
 * (trades.js SHOPS, stock in keeper_shops.js). Each keeper sells and buys what only that biome gives. All of them share this one plan; a `keeper` config is only materials, plants,
 * people and words. The plan lists the keeper in `entities` (vignettes/runtime.js PLAN_KINDS reads them), so nothing is saved.
 */
import {ID, turnsOf} from "../structures/finds/wonders/shared.js";
import {rotateOffset, turnFacing} from "../structures/kit.js";
import {yardPlan, groundCritters as critters} from "./common.js";
import {smallHut} from "./more_places.js";
import {dryFlatSite} from "../structures/finds/common.js";

/** The hut and its yard in local cells (u east, v south): reach and yard half sizes, the hut (centre, half size, wall height, door side), the lamp posts (u, v), their height, the barrel, the plants, where the keeper stands and which way he faces (quarter turns). */
const LAYOUT = {reach: 12, yard: 8, hut: {u: -3, v: -3, half: 1, wallHeight: 3, door: "south"}, posts: [[1, -5], [5, -1], [-6, 1], [1, 4]], postHeight: 2,
  barrel: [-1, -1], plants: [[-6, -4], [-5, 3], [3, 2], [4, -5], [-1, 5]], stands: [-3, -1], face: 2};
/** The height spread (blocks) of the ground a hut accepts. */
const HUT_RANGE = 12;
/** The model of a person (vignettes/models.js): an entity prop of the vignette runtime, like a campfire teller (wild/camp.js), not a find prop record. */
const PERSON_MODEL = "vg_person";
/** Size of the box a click on the keeper must hit: [half u, half height, half v, centre height] (the same as a campfire teller). */
const KEEPER_HIT = [0.5, 1.0, 0.5, 0.9];
/**
 * How rare a hut is. It stands inside its biome, DEPTH blocks from its edge (the five points of `deepIn` are all that biome: a rim or a thin arm has none), on dry flat land. The
 * biome itself is rare, so a hut is a landmark; the wild grid finds the biome by its anchors and `seekSpot` walks from the anchor to such a spot within SEEK_REACH blocks.
 */
const DEPTH = 8, SEEK_REACH = 64, SEEK_STEP = 8, SEEK_DIRECTIONS = 8;

/**
 * @typedef {object} Keeper
 * @property {string} key - wild place key and Places row id suffix
 * @property {string} tag - short word that ends the keeper's entity id
 * @property {string} name - place name
 * @property {number} biome - BIOME id the hut stands in
 * @property {number} weight - weight among the wild types allowed in that biome (types with no biome list are allowed everywhere, so a low weight loses most tries to them)
 * @property {string} shop - SHOPS key (keeper_shops.js)
 * @property {string} title - what the keeper is called on the trade card
 * @property {string} look - person look (vignettes/models.js LOOKS)
 * @property {string[]} lines - what the keeper says on the card
 * @property {number} wall @property {number} roof - block ids of the hut
 * @property {number} post - block id of the lamp post stem
 * @property {number[]} tops - block ids on top of the four posts
 * @property {number[]} plants - block ids planted round the hut, alternating
 * @property {Array<[number, number, number]>} [extras] - [u, v, block id] more things standing on the ground (hives, bales)
 * @property {string} blurb - the Places row text
 * @property {string[]} hutLines - what right clicking the hut says
 */

/** Query. Whether a point is deep in a biome: it and the four points DEPTH blocks away (east, west, south, north) are all that biome. */
const deepIn = (gen, biome, x, z) => [[0, 0], [DEPTH, 0], [-DEPTH, 0], [0, DEPTH], [0, -DEPTH]].every(([dx, dz]) => gen.biomeAt(x + dx, z + dz) === biome);

/**
 * Query. The spot of a hut near an anchor: the anchor itself, else the nearest of rings of SEEK_DIRECTIONS points every SEEK_STEP blocks out to SEEK_REACH that is deep in the
 * biome and dry flat land. Returns the spec's extras ({x, z, L}) or null.
 */
function seekSpot(gen, biome, ax, az) {
  for (let r = 0; r <= SEEK_REACH; r += SEEK_STEP) for (let k = 0; k < (r ? SEEK_DIRECTIONS : 1); k++) {
    const a = (k / SEEK_DIRECTIONS) * Math.PI * 2, x = Math.round(ax + Math.cos(a) * r), z = Math.round(az + Math.sin(a) * r);
    if (!deepIn(gen, biome, x, z)) continue;
    const site = dryFlatSite(gen, x, z, LAYOUT.reach, HUT_RANGE);
    if (site) return {x, z, ...site};
  }
  return null;
}

/**
 * Pure function. The keeper as a vignette entity, standing at the door of the hut (local cell LAYOUT.stands, turned with the place).
 *
 * @param {Keeper} k @param {{x: number, z: number, L: number}} spec - the place @param {number} rot - quarter turns of the place's frame
 * @returns {object} entity in the shape the vignette runtime reads (world x, y, z and rot)
 * @example keeperAt({tag: "hermit", shop: "fen_hermit", title: "Spore Hermit", look: "hermit", lines: ["Hi."]}, {x: 100, z: 200, L: 40}, 0).act // "shop"
 * @example keeperAt({tag: "hermit", shop: "fen_hermit", title: "Spore Hermit", look: "hermit", lines: []}, {x: 100, z: 200, L: 40}, 0).y // 41
 */
export function keeperAt(k, spec, rot) {
  const [dx, dz] = rotateOffset(LAYOUT.stands[0], LAYOUT.stands[1], rot);
  return {prop: PERSON_MODEL, look: k.look, pose: "stand", act: "shop", shop: k.shop, title: k.title, lines: k.lines,
    hit: KEEPER_HIT, hint: "Right click to trade", x: spec.x + dx + 0.5, y: spec.L + 1, z: spec.z + dz + 0.5, rot: turnFacing(LAYOUT.face, rot), id: `${spec.x},${spec.z}#${k.tag}`};
}

/** Query. Plans one hut: walls under a roof, a barrel with a lantern, plants round it, lamp posts topped with the biome's glow, and creatures of the biome. */
function planHut(k, gen, spec) {
  const H = LAYOUT;
  const made = yardPlan(spec, H.yard, turnsOf(spec), (f, L) => {
    smallHut(f, L, {...H.hut, wall: k.wall, roof: k.roof});
    f.set(H.barrel[0], L + 1, H.barrel[1], ID.barrel); f.set(H.barrel[0], L + 2, H.barrel[1], ID.lantern);
    H.plants.forEach(([u, v], i) => f.set(u, L + 1, v, k.plants[i % k.plants.length]));
    H.posts.forEach(([u, v], i) => { f.fill(u, L + 1, v, u, L + H.postHeight, v, k.post); f.set(u, L + H.postHeight + 1, v, k.tops[i % k.tops.length]); });
    for (const [u, v, id] of k.extras ?? []) f.set(u, L + 1, v, id);
  }, critters(gen, spec, H.reach, 2));
  return {...made, entities: [keeperAt(k, spec, turnsOf(spec))]};
}

/**
 * Pure function. The wild place type of a keeper, in the shape of the finds registries.
 *
 * @param {Keeper} k
 * @returns {object} registry entry for wild/index.js WILD
 * @example keeperType({key: "x", name: "X", biome: 8, weight: 5, blurb: "b"}).biomes // [8]
 */
export const keeperType = k => ({key: k.key, name: k.name, weight: k.weight, reach: LAYOUT.reach, range: HUT_RANGE, biomes: [k.biome],
  seek: (gen, ax, az) => seekSpot(gen, k.biome, ax, az), plan: (gen, spec) => planHut(k, gen, spec), blurb: k.blurb});

/**
 * Pure function. What right clicking the huts says, by wild place key (merged into wild/text.js).
 *
 * @param {Keeper[]} keepers
 * @returns {Record<string, string[]>}
 * @example keeperLines([{key: "x", hutLines: ["a", "b"]}]) // {x: ["a", "b"]}
 */
export const keeperLines = keepers => Object.fromEntries(keepers.map(k => [k.key, k.hutLines]));
