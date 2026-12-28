/**
 * Nooks (owner msg 293: the underground was "not nearly as diverse as the surface", and the mushroom caves went on for ever): six small, rare places that
 * each look and sound like nothing else down here. They sit in their own placement group (kit.js mo_nook, the last one), so they only appear where no larger
 * region claims the ground, and a player who finds one has found it. All of them are lenses of 100 to 300 blocks across.
 *
 *  - Fossil Gallery (Crystal Depths): walls of fossil stone, bones in the dust, spines standing out of the floor.
 *  - Rime Hollows (Flooded Deep): an ice cave with a glowing lake, a frozen waterfall and a mammoth frozen in the ice (rime_hollows.js).
 *  - Ossuary (Glowcap Deep): a catacomb, see ossuary.js (a bone-walled maze round a great hall of skulls with a bone throne).
 *  - Buried Halls (halls.js): a lost city under the rock, drawn once and turned by the lens: gate, streets, great hall, throne, forge, vault. Not a scatter like the rest.
 *  - Silk Warren (Crystal to Glowcap): a huge web cavern with a silk dome, giant spiders and a matron (silk_warren.js).
 *  - Magma Chamber (Basalt Deep): a volcano heart, see magma_layout.js (a dome 300 blocks across with a lava lake, a crater cone, obsidian bridges, lava falls and a forge house).
 *
 * Every decoration is a pure function of the cell's hash (decorate.js slab independence): a stack or a camp is grown from its first floor cell, never
 * reaches farther than NOOK_REACH cells, and stays inside its column.
 */
import {ID} from "../../blocks.js";
import {hash3, rand01, rng} from "../../noise.js";
import {columnContext, growCluster} from "../../formations/gen.js";
import {makeRimeHollows} from "./rime_hollows.js";
import {CS, colIndex} from "../../constants.js";
import {AIR, ROCK, AREA, SIDE, PAD, FORCE_AIR, FORCE_ROCK, GROUPS, bigPlace, biomeNoise, columnPos, spanRoom} from "./kit.js";
import {eachSpan, warpFor, warpedOrigin} from "./field.js";
import {KIND, NO_LAVA, makeLens, layoutAt, forgeCells} from "./magma_layout.js";
import {NOOK_REACH, put, stackUp, inside} from "./nook_props.js";
import {OSSUARY} from "./ossuary.js";
import {BURIED_HALLS} from "./halls.js";
import {SILK_WARREN} from "./silk_warren.js";
import {fossilPlan, fossilShaper, fossilWall, decorateFossil, bonesNear} from "./fossil_site.js";

export {NOOK_REACH, put, stackUp, inside, BURIED_HALLS};

/** Hash salts of the nooks' own rolls (decorate.js has 6101 to 6107, the other biomes 9211 and 9307). */
const SALT = {stack: 9411, camp: 9412, kind: 9413, spine: 9414, lair: 9415, lairRing: 9416, tomb: 9417};
/** A camp is grown at one floor cell in CAMP_ONE_IN; it must stand at least CAMP_MARGIN cells from the column edge so its ring stays in the column. */
const CAMP_ONE_IN = 1400, CAMP_MARGIN = 3, CAMP_RING = 2;
/** A lair (a hoard chest in a ring of bones, with its keeper near) is grown at one floor cell in LAIR_ONE_IN: rarer than a camp, so a nook has a few. It keeps CAMP_MARGIN cells from the column edge. */
const LAIR_ONE_IN = 2000, LAIR_RING = 2, LAIR_PILLAR = 3;

/**
 * Command. A camp on the floor: a fire in the middle, a ring of crates, bones and a skull round it.
 *
 * @param {object} env @param {number} x @param {number} y @param {number} z - the cell of the fire @param {() => number} rnd
 */
function camp(env, x, y, z, rnd) {
  put(env, x, y, z, ID.campfire);
  for (let dz = -CAMP_RING; dz <= CAMP_RING; dz++) for (let dx = -CAMP_RING; dx <= CAMP_RING; dx++) {
    if (!dx && !dz) continue;
    if (env.code(x + dx, y - 1, z + dz) < ROCK) continue; // the ring stands on rock only
    const roll = rnd();
    put(env, x + dx, y, z + dz, roll < 0.12 ? ID.crate : roll < 0.3 ? ID.dg_bones : roll < 0.34 ? ID.dg_skull : 0);
  }
}

/** A tomb (a sarcophagus of crypt brick with a skull at its head) is grown at one floor cell in TOMB_ONE_IN; it is TOMB_LENGTH cells long, along +x, and needs that much flat floor. */
const TOMB_ONE_IN = 300, TOMB_LENGTH = 3;

/**
 * Command. A tomb: a raised sarcophagus of crypt brick, `TOMB_LENGTH` cells long along +x, with a skull on the lid at its head. It is built only where all of its cells are free air over rock.
 *
 * @param {object} env @param {number} x @param {number} y @param {number} z - the first cell of the sarcophagus
 * @returns {boolean} whether it was built
 */
export function tomb(env, x, y, z) {
  if (!inside(x, z, TOMB_LENGTH + 1)) return false;
  for (let k = 0; k < TOMB_LENGTH; k++) if (env.code(x + k, y, z) !== AIR || env.code(x + k, y + 1, z) !== AIR || env.code(x + k, y - 1, z) < ROCK) return false;
  for (let k = 0; k < TOMB_LENGTH; k++) put(env, x + k, y, z, ID.dg_crypt_brick);
  put(env, x, y + 1, z, ID.dg_skull);
  return true;
}

/** Command. Grows a tomb at a floor cell when its hash says so (one in TOMB_ONE_IN). */
export function maybeTomb(env, {x, y, z, wx, wz}) {
  if (rand01(hash3(env.seed + SALT.tomb, wx, y, wz)) < 1 / TOMB_ONE_IN) tomb(env, x, y, z);
}

/**
 * Pure function. Whether a floor cell grows a lair: one in `oneIn` (LAIR_ONE_IN when not given), by the cell's hash. @example isLair(0.00001) // true @example isLair(0.5) // false @example isLair(0.001, 400) // true
 */
export const isLair = (roll, oneIn = LAIR_ONE_IN) => roll < 1 / oneIn;

/**
 * Command. A lair on the floor: a hoard chest in the middle, a ring of bones and skulls round it, and two short pillars at its corners. Its keeper (the nook's `boss`) comes when you are near it
 * (deep/biomes/lairs.js).
 *
 * @param {object} env @param {number} x @param {number} y @param {number} z - the cell of the chest @param {() => number} rnd
 */
export function lair(env, x, y, z, rnd) {
  put(env, x, y, z, ID.hoard_chest);
  for (let dz = -LAIR_RING; dz <= LAIR_RING; dz++) for (let dx = -LAIR_RING; dx <= LAIR_RING; dx++) {
    if (!dx && !dz) continue;
    if (env.code(x + dx, y - 1, z + dz) < ROCK) continue;
    const corner = Math.abs(dx) === LAIR_RING && Math.abs(dz) === LAIR_RING;
    if (corner) { if (dx * dz > 0) stackUp(env, x + dx, y, z + dz, ID.pillar, LAIR_PILLAR, false); continue; }
    const roll = rnd();
    put(env, x + dx, y, z + dz, roll < 0.3 ? ID.dg_bones : roll < 0.4 ? ID.dg_skull : 0);
  }
}

/** Command. Grows a lair at a floor cell when its hash says so (one in LAIR_ONE_IN) and the ring fits inside the column. */
export function maybeLair(env, {x, y, z, wx, wz}, oneIn = LAIR_ONE_IN) {
  if (isLair(rand01(hash3(env.seed + SALT.lair, wx, y, wz)), oneIn) && inside(x, z, CAMP_MARGIN)) lair(env, x, y, z, rng(hash3(env.seed + SALT.lairRing, wx, y, wz)));
}

/**
 * Command. The cell hook shared by the hall nooks: bones and skulls on the floor at `bones` and `skulls` chances, columns of `columnId` from floor to roof at
 * `columns`, a camp now and then when `camps`.
 *
 * @param {{bones: number, skulls: number, columns: number, columnId: number, camps: boolean, toRoof: boolean, height: number}} o
 * @param {object} env @param {{x, y, z, wx, wz, c, floor, r}} cell
 */
function hallCell(o, env, {x, y, z, wx, wz, c, floor, r}) {
  if (c !== AIR || !floor) return;
  if (o.lairs) maybeLair(env, {x, y, z, wx, wz});
  if (o.tombs) maybeTomb(env, {x, y, z, wx, wz});
  if (r < o.skulls) { put(env, x, y, z, ID.dg_skull); return; }
  if (r < o.bones) { put(env, x, y, z, ID.dg_bones); return; }
  const roll = rand01(hash3(env.seed + SALT.stack, wx, y, wz));
  if (roll < o.columns) { stackUp(env, x, y, z, o.columnId, o.toRoof ? o.height : Math.max(1, Math.round(roll / o.columns * o.height)), o.toRoof); return; }
  if (o.camps && roll > 1 - 1 / CAMP_ONE_IN && inside(x, z, CAMP_MARGIN)) camp(env, x, y, z, rng(hash3(env.seed + SALT.camp, wx, y, wz)));
}

/** The Fossil Gallery's factor on the deep band's least light (see probe.js ambient). */
const AMBIENT = 3;

export const FOSSIL_GALLERY = {
  id: "fossil_gallery", name: "Fossil Gallery", layer: "crystal", danger: 1,
  place: bigPlace(GROUPS.mo_nook.id, [100, 165], 70, [-225, -320], [-168, -378]),
  cave: 0.34, tunnel: 0.08,
  dry: true,
  plan: fossilPlan,
  shaper: fossilShaper,
  wall: fossilWall,
  decorateColumn: decorateFossil,
  /** Command. The rest of the lens keeps its bones and the odd lair: the skeleton hall is fossil_site.js. */
  decorate: (env, cell) => hallCell({bones: 0.012, skulls: 0.002, columns: 0.002, columnId: ID.bone_block, camps: false, lairs: true, toRoof: false, height: 3}, env, cell),
  spot: bonesNear,
  boss: "bone_warden",
  fog: [0.028, 0.024, 0.018], // sandy
  ambient: AMBIENT, // the hall is 60 blocks long and its lamps reach 14: more of the least light lets the whole skeleton read from the rim instead of fogging out
  flicker: {amp: 0.05, hz: 2.2}, // lantern light, a slow wobble
  bed: "fossil_hum",
  spawns: [["giant_trilobite", 4], ["cave_crawler", 3], ["mudmaw", 2], ["gloombat", 2], ["delver_worm", 1]],
  blurb: "A fossil dig site under the rock: a whole dinosaur skeleton lying in an excavation pit, in a hall with a plank walkway, a bridge over the bones, lanterns, crates and dig tools. Brush the buried fossils with a Dig Brush, look for amber with a beetle in it, and watch for the Bone Warden at the chest.",
  inspect: [
    "A skull as long as a cart, in a pit. Its eyes are amber and they catch your lamp.",
    "Ribs, in rows, higher than a house. Somebody has been digging round them with a brush.",
    "A pick, a brush and a trowel on a stake. The dig stopped in a hurry.",
    "Amber, clear as honey, with a beetle in it. It has been there a hundred million years.",
  ],
};

export const RIME_HOLLOWS = makeRimeHollows(maybeLair); // the ice cave: its own file (rime_hollows.js)

/** Under this height the Magma Chamber is its deepest part: its lairs keep the cinder colossus, and one floor cell in DEEP_LAIR_ONE_IN grows one (the shore there is thin, and a lens that deep has to hold a few). */
const DEEP_BOSS_BELOW = -740, DEEP_LAIR_ONE_IN = 1500;
/** A lair on the dome's shore is grown at one floor cell in SHORE_LAIR_ONE_IN (the dome has about 15000 shore cells: two or three lairs, besides the hoard on the crater rim). */
const SHORE_LAIR_ONE_IN = 5000;
/** The rock kept over the dome's roof and under its bed so the province's caves do not open into it, and the least air a dome column must hold to be carved. */
const ROOF_SEAL = 4, BED_SEAL = 3;
/** Shares (cumulative thresholds on one roll) of the blocks of the chamber: a cone flank is magma rock, then slagrock, else basalt; the shore floor and the lava's banks; the wall and the roof. */
const CONE_MAGMA = 0.12, CONE_SLAG = 0.25, SHORE_MAGMA = 0.04, SHORE_SLAG = 0.12, BANK_OBSIDIAN = 0.6, BANK_MAGMA = 0.85, WALL_MAGMA = 0.03, WALL_SLAG = 0.15, ROOF_MAGMA = 0.02; // the roof is 300 blocks across: its glowing seams stay few, or it reads as speckle (owner)
/** Hash salt of the surface block of a column. */
const SALT_SURFACE = 9418;
/** Kinds of column whose top block is obsidian, and those whose top block is basalt brick (the ring road, the forge pad, the ledge up the cone). */
const OBSIDIAN_KINDS = new Set([KIND.bridge, KIND.island]), BRICK_KINDS = new Set([KIND.plaza, KIND.forge, KIND.path]);

/** Pure function. The index of a column of the context that holds window cell (x, z). @example ctxK(0, 0) // SIDE + 1 */
const ctxK = (x, z) => (z + PAD) * SIDE + x + PAD;

/** Pure function. The lens of a list nearest to a world cell, or undefined for an empty list. @example nearestLens([{x: 0, z: 0}, {x: 9, z: 9}], 8, 8).x // 9 */
const nearestLens = (lenses, x, z) => lenses.reduce((best, l) => !best || Math.hypot(l.x - x, l.z - z) < Math.hypot(best.x - x, best.z - z) ? l : best, undefined);

/**
 * Pure function of the noise. The chamber lenses a column holds, ready for the layout: each distinct blob of the biome among the column's spans, its middle moved from warped space back to the world.
 *
 * @param {object} col - ctx.bio (field.js biomeColumn) @param {number} code @param {{a: Function, b: Function}} warp
 */
function lensesOf(col, code, warp) {
  const seen = new Map();
  eachSpan(col, code, (k, i) => { const b = col.blob[i]; if (!seen.has(b.h)) { const [x, z] = warpedOrigin(warp, b.x, b.z); seen.set(b.h, makeLens({x, z, r: b.r, y: b.y, h: b.h})); } });
  return [...seen.values()];
}

/** Query. The Magma Chamber plan of a window's column context (the plans array is indexed by biome code), or undefined. */
const chamberPlan = env => env.chamber ??= env.ctx.plans.find(p => p?.owner === "magma_chamber");

export const MAGMA_CHAMBER = {
  id: "magma_chamber", name: "Magma Chamber", layer: "basalt", danger: 3, keepLayer: true, dry: true,
  place: {...bigPlace(GROUPS.mo_nook.id, [128, 150], 80, [-690, -770], [-590, -880]), down: 0.3, first: true}, // wins over every other region (field.js): the chamber is a set piece that needs its whole dome. A lens thin below its middle (the lake) and thick above it (the dome)
  cave: 0.7, tunnel: 0.16, // the rock round the dome: few caverns, some wide tubes
  pool: {liquid: "lava", top: (plan, k) => plan.top[k]},
  /**
   * Query (reads the seeded noise). The per-column plan: the layout of the chamber (magma_layout.js) at every column cell that lies in the lens: kind, floor, roof, lava surface,
   * lake bed, bridge deck, lamp and hoard flags, with the lens list for the set pieces (the forge).
   *
   * @param {object} ctx - column context @param {{seed: number}} D @param {number} code - this biome's code
   */
  plan(ctx, D, code) {
    const n = biomeNoise(D.seed, "magma"), col = ctx.bio, found = lensesOf(col, code, warpFor(D.seed));
    const p = {owner: MAGMA_CHAMBER.id, lenses: found, mid: new Int16Array(AREA), kind: new Uint8Array(AREA), floor: new Int8Array(AREA), roof: new Int8Array(AREA), top: new Int16Array(AREA).fill(NO_LAVA),
      bed: new Int8Array(AREA), deck: new Uint8Array(AREA), lamp: new Uint8Array(AREA), hoard: new Uint8Array(AREA)};
    eachSpan(col, code, (k, i) => {
      if (p.mid[k]) return; // two lenses over one column: the first one is the span that spanAt finds
      const [x, z] = columnPos(ctx, k), lens = nearestLens(found, x, z), cell = lens && layoutAt(lens, n, x, z);
      if (!cell) return;
      const room = spanRoom(col, i), bed = Math.max(cell.bed, BED_SEAL - room.down);
      p.mid[k] = col.mid[i]; p.kind[k] = cell.kind; p.bed[k] = bed; p.floor[k] = Math.max(cell.floor, bed); p.roof[k] = Math.min(cell.roof, room.up - ROOF_SEAL - 1);
      p.top[k] = cell.top; p.deck[k] = cell.deck; p.lamp[k] = cell.lamp; p.hoard[k] = cell.hoard;
    });
    return p;
  },
  /** Pure function. A new cave value: air from the floor to the roof, the ground solid down to the lake bed (a bridge: a thin deck over air), rock sealing the roof and the bed. Elsewhere the province's value. */
  shaper(v, x, y, z, w, col, i, D, plan, k) {
    if (!plan.kind[k] || col.mid[i] !== plan.mid[k]) return v;
    const rel = y - col.mid[i], floor = plan.floor[k], roof = plan.roof[k], bed = plan.bed[k], deck = plan.deck[k];
    if (rel >= floor) return rel <= roof ? FORCE_AIR : rel <= roof + ROOF_SEAL ? Math.min(v, FORCE_ROCK) : v;
    if (rel >= (deck ? floor - deck : bed)) return Math.min(v, FORCE_ROCK);
    if (deck && rel >= bed) return FORCE_AIR; // the lava under a bridge
    return rel >= bed - BED_SEAL ? Math.min(v, FORCE_ROCK) : v;
  },
  /**
   * Pure function. Wall block of an exposed cell (paint.js): obsidian and glowing magma rock where the lava touches the rock, glowing seams in the roof and the walls, a few on the floor.
   *
   * @example MAGMA_CHAMBER.wall({r: 0.1, lavaNear: true}) === ID.obsidian // true
   * @example MAGMA_CHAMBER.wall({r: 0.7, lavaNear: true}) === ID.magmarock // true
   * @example MAGMA_CHAMBER.wall({r: 0.9, lavaNear: false, floor: true}) === ID.basalt // true
   */
  wall(c) {
    if (c.lavaNear) return c.r < BANK_OBSIDIAN ? ID.obsidian : c.r < BANK_MAGMA ? ID.magmarock : 0;
    if (c.ceiling) return c.r < ROOF_MAGMA ? ID.magmarock : ID.basalt;
    if (c.floor) return c.r < SHORE_MAGMA ? ID.magmarock : c.r < SHORE_SLAG ? ID.slagrock : ID.basalt;
    return c.r < WALL_MAGMA ? ID.magmarock : c.r < WALL_SLAG ? ID.slagrock : ID.basalt;
  },
  /**
   * Command. The set pieces and the skin of the chamber, from the plan: the top block of each kind of column (obsidian bridges and islets, basalt brick road, ledge and pad, a glowing cone),
   * the bridge piers down to the lake bed, a lantern where the plan has a lamp, and the forge house. Every write is a function of the cell, so each slab draws its own part.
   */
  decorateColumn(env) {
    const plan = chamberPlan(env);
    if (!plan) return;
    const {w, wy0, wy1, x0, z0, seed} = env, set = (x, y, z, id) => { if (x >= 0 && z >= 0 && x < CS && z < CS && y > wy0 && y < wy1 - 1) w[colIndex(x, y - wy0, z)] = id; };
    for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
      const k = ctxK(x, z), kind = plan.kind[k];
      if (!kind) continue;
      const mid = plan.mid[k], top = mid + plan.floor[k] - 1, roll = rand01(hash3(seed + SALT_SURFACE, x0 + x, top, z0 + z));
      if (OBSIDIAN_KINDS.has(kind)) {
        const bottom = plan.deck[k] ? top - plan.deck[k] + 1 : mid + plan.bed[k]; // a deck is thin; an islet or a pier is obsidian down to the lake bed
        for (let y = top; y >= bottom; y--) set(x, y, z, ID.obsidian);
      } else if (BRICK_KINDS.has(kind)) set(x, top, z, ID.basalt_brick);
      else if (kind === KIND.cone) set(x, top, z, roll < CONE_MAGMA ? ID.magmarock : roll < CONE_SLAG ? ID.slagrock : ID.basalt);
      else if (kind === KIND.crater) set(x, top, z, ID.magmarock);
      if (plan.lamp[k]) set(x, top + 1, z, ID.lantern);
    }
    for (const lens of plan.lenses) for (const [fx, fy, fz, id] of forgeCells(lens)) set(fx - x0, lens.mid + fy, fz - z0, id);
  },
  /** Command. A lair now and then on the shore, and the hoard on the crater rim (the end of the ledge up the cone). */
  decorate(env, {x, y, z, wx, wz, c, floor}) {
    if (c !== AIR || !floor) return;
    const plan = chamberPlan(env), k = ctxK(x, z);
    if (!plan) return;
    if (plan.hoard[k] && plan.lenses.some(l => l.hoard.x === wx && l.hoard.z === wz)) lair(env, x, y, z, rng(hash3(env.seed + SALT.lairRing, wx, y, wz)));
    else if (plan.kind[k] === KIND.shore) maybeLair(env, {x, y, z, wx, wz}, y < DEEP_BOSS_BELOW ? DEEP_LAIR_ONE_IN : SHORE_LAIR_ONE_IN);
  },
  boss: "slagheart",
  deepBoss: {kind: "cinder_colossus", below: DEEP_BOSS_BELOW}, // the deepest part of the chamber: its lairs keep the colossus instead
  fog: [0.038, 0.014, 0.006], // red haze
  bed: "caldera_roar",
  flicker: {amp: 0.05, hz: 1.1}, // the lake breathing
  heat: 1, // the air shimmers over the lava (deep/biomes/probe.js, shaders/post.js)
  spawns: [["magmaleaper", 3], ["mite", 2], ["fire_elemental", 3, {lava: true}]],
  blurb: "The heart of a volcano: a dome as wide as a town with a lake of lava in it and a cone standing in the lake. Obsidian bridges cross to a forge on the ring road, a ledge winds up to the crater, and lava falls come down the wall.",
  inspect: [
    "The roof is a long way up and glows red from the lake.",
    "Obsidian: lava that cooled fast and glassy. It is warm through your boots.",
    "A forge, still hot. Somebody keeps it lit and keeps off the shore.",
    "The cone rumbles. It is not done.",
  ],
};

export const NOOKS = [FOSSIL_GALLERY, RIME_HOLLOWS, OSSUARY, BURIED_HALLS, SILK_WARREN, MAGMA_CHAMBER];
