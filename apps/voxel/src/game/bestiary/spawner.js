/**
 * Wild spawning of the bestiary: herds and flocks appear in their own biomes, out of sight round the player, only where the zone's rating
 * (bestiary/zones.js) allows the kind. A kind says where it lives in its definition: `habitat` rows [biome, ground, weight] (ground "land",
 * "shallow" water a body can stand in, or open "water") and `herd` [least, most] for the group size; `hues` {biome: look key} gives a kind
 * the coat of a biome (a white fox on the frost shelf); `seas` [sea look keys, waters/seas.js] keeps a water kind to those seas. Hostile kinds also need the dark
 * (enemies/night.js, the same rule as every other hostile). Like the game's own random spawning it runs in survival only.
 */
import {blocks} from "../blocks.js";
import {isWaterId} from "../animals.js";
import {spawnDark} from "../enemies/night.js";
import {zoneAt} from "./zones.js";
import {DANGER_GAIN} from "./kit.js";
import {groundCellAt} from "../footing.js";
import {SEAS, seaOf} from "../waters/seas.js";

/** One spawn try every SPAWN_EVERY seconds, on a ring SPAWN_RING blocks round the player (beyond sight of a close look, inside the despawn range).
 *  Each kind's `cap` (within mobs.js DENSITY_RADIUS) bounds how many live round you; the rate only sets how fast an area fills (owner msg 200). */
export const SPAWN_EVERY = 0.5, SPAWN_RING = [30, 60];
/** Herd mates stand within this many blocks of the first, tried this many times each. */
const SPREAD = 4, SPOT_TRIES = 6;
/** Water a body can stand in: at most this deep (blocks). Open water is sounded down to DEEP_LOOK blocks (a kind's `deep` asks for at least that much). */
const SHALLOW = 2, DEEP_LOOK = 16;
/** Pure function. Whether a time of day (0..1) is night, the window mobs.js uses. @example isNight(0.75) // true @example isNight(0.3) // false */
export const isNight = t => t > 0.5 && t < 0.98;

/**
 * Pure function. Whether a kind lives in a sea look: a kind without `seas` lives in every one (and on land, where there is no sea: seaKey null).
 *
 * @param {{seas?: string[]}} def - kind definition (a list of waters/seas.js look keys)
 * @param {string|null} seaKey - the look key of the spot, or null on land
 * @returns {boolean}
 * @example inSea({seas: ["lagoon", "open"]}, "lagoon") // true
 * @example inSea({seas: ["lagoon", "open"]}, "grey") // false
 * @example inSea({}, "grey") // true
 * @example inSea({seas: ["kelp"]}, null) // false
 */
export const inSea = (def, seaKey) => !def.seas || def.seas.includes(seaKey);

/**
 * Pure function. The habitat table of a set of kinds: per biome and ground, the [kind, weight] rows.
 *
 * @param {Record<string, {def: object}>} kinds - bestiary entries
 * @returns {Record<number, Record<string, Array<[string, number]>>>}
 * @example habitatTable({zebra: {def: {habitat: [[7, "land", 5]]}}, owl: {def: {}}}) // {7: {land: [["zebra", 5]]}}
 */
export function habitatTable(kinds) {
  const table = {};
  for (const [kind, e] of Object.entries(kinds)) for (const [biome, ground, weight] of e.def.habitat ?? []) {
    table[biome] ??= {};
    (table[biome][ground] ??= []).push([kind, weight]);
  }
  return table;
}

/**
 * Pure function. A weighted pick from [item, weight] rows with a random number in 0..1.
 * @example pickWeighted([["a", 1], ["b", 3]], 0.1) // "a"
 * @example pickWeighted([["a", 1], ["b", 3]], 0.5) // "b"
 */
export function pickWeighted(rows, r) {
  let t = r * rows.reduce((s, [, w]) => s + w, 0);
  for (const [item, w] of rows) if ((t -= w) < 0) return item;
  return rows[rows.length - 1][0];
}

/**
 * Pure function. The strength a spawn gives a creature in a zone rougher than its own least rating: health and damage x this.
 * @example powerIn(2, 2) // 1
 * @example powerIn(2, 4) // 1.5
 */
export const powerIn = (kindDanger, zoneDanger) => 1 + DANGER_GAIN * Math.max(0, zoneDanger - kindDanger);

/**
 * Query. The ground of a column: {ground: "land" | "shallow" | "water", y: feet height, depth?: water blocks} or null (not loaded, lava, or land that is not natural ground: footing.js).
 * Shallow water gives the floor under it, open water the surface.
 */
export function groundAt(world, x, z) {
  const top = world.topY(x, z);
  if (top <= world.minY) return null;
  const id = world.getBlock(x, top, z);
  if (id <= 0) return null;
  if (isWaterId(id)) {
    let depth = 1;
    while (depth < DEEP_LOOK && isWaterId(world.getBlock(x, top - depth, z))) depth++;
    return depth <= SHALLOW ? {ground: "shallow", y: top - depth + 1, depth} : {ground: "water", y: top, depth};
  }
  const feet = groundCellAt(world, x, z); // natural ground only: no roof, tree top, vine or cloud (footing.js)
  return feet === null ? null : {ground: "land", y: feet};
}

/** Query. Whether a body of a kind fits standing at a cell (the cells it fills hold no solid block). */
function fits(world, def, x, y, z) {
  for (let k = 0; k < Math.ceil(def.size[1]); k++) {
    const id = world.getBlock(x, y + k, z);
    if (id < 0 || (id > 0 && !blocks[id].liquid)) return false;
  }
  return true;
}

/**
 * Command. One spawn try round the player: picks a spot on the ring, a kind of that biome and ground, checks zone, dark and density (the kind's `cap` within mobs.js DENSITY_RADIUS), and
 * spawns a herd. Returns what it made (empty when the try failed).
 *
 * @param {object} mobs - mobs.js Mobs (world, list, countNear, spawn, hooks.owns, nextGroup)
 * @param {object} ctx - mobs.js update context (player, day, spawning)
 * @param {Record<number, object>} table - habitatTable of the bestiary
 * @param {Record<string, {def: object}>} kinds - bestiary entries
 * @param {Iterable<object>} sites - reported sites (zones.js)
 * @returns {object[]}
 */
export function spawnTry(mobs, ctx, table, kinds, sites) {
  const w = mobs.world, a = Math.random() * Math.PI * 2, d = SPAWN_RING[0] + Math.random() * (SPAWN_RING[1] - SPAWN_RING[0]);
  const x = Math.floor(ctx.player.x + Math.cos(a) * d), z = Math.floor(ctx.player.z + Math.sin(a) * d);
  if (mobs.hooks.owns && !mobs.hooks.owns(x, z)) return []; // online: another player is nearer, their game spawns here
  const col = w.column(x >> 4, z >> 4);
  if (!col?.ready) return [];
  const biome = col.biomes[(z & 15) * 16 + (x & 15)], at = groundAt(w, x, z), allRows = at && table[biome]?.[at.ground];
  if (!allRows) return [];
  const seaKey = at.ground === "land" ? null : SEAS[seaOf(w.terrain, x, z)].key; // the sea look of the spot (waters/seas.js): a kind may live in some seas only
  const rows = allRows.filter(([k]) => inSea(kinds[k].def, seaKey));
  if (!rows.length) return [];
  const kind = pickWeighted(rows, Math.random()), def = kinds[kind].def, zone = zoneAt(w.terrain, sites, x, z);
  if (!mobs.mayLive(kind)) return []; // the world's profile (universe/profiles.js)
  if (!zone || zone.danger < def.danger) return [];
  if (def.hostile && !spawnDark(w.getLight(x, at.y, z), ctx.day)) return [];
  if (def.deep && !(at.depth >= def.deep)) return []; // a whale wants deep water
  if (def.when && def.when !== (isNight(ctx.timeOfDay) ? "night" : "day")) return []; // jellyfish come up at night
  const [least, most] = def.herd ?? [1, 1], room = def.cap - mobs.countNear(kind, x, z);
  const n = Math.min(room, least + Math.floor(Math.random() * (most - least + 1)));
  if (n <= 0 || !fits(w, def, x, at.y, z)) return [];
  const group = n > 1 ? mobs.nextGroup++ : undefined, home = [x + 0.5, z + 0.5], power = powerIn(def.danger, zone.danger), made = [];
  const hue = def.hues?.[biome], extra = hue ? {group, home, wild: true, variant: {hue}} : {group, home, wild: true};
  for (let i = 0; i < n; i++) {
    let spot = i ? null : [x, at.y, z];
    for (let t = 0; t < SPOT_TRIES && !spot; t++) {
      const sx = x + Math.round((Math.random() * 2 - 1) * SPREAD), sz = z + Math.round((Math.random() * 2 - 1) * SPREAD), g = groundAt(w, sx, sz);
      if (g && g.ground === at.ground && fits(w, def, sx, g.y, sz) && !made.some(m => Math.floor(m.body.x) === sx && Math.floor(m.body.z) === sz)) spot = [sx, g.y, sz];
    }
    if (!spot) continue;
    const m = mobs.spawn(kind, spot[0] + 0.5, spot[1], spot[2] + 0.5, extra);
    if (power > 1) { m.bst = {power}; m.health = def.health * power; }
    made.push(m);
  }
  return made;
}
