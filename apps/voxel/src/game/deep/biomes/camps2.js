/**
 * Hostile camps of the nooks (round 3 of the underground; the folk camps of deep/folk/ are the friendly ones). Three kinds, each a small prop built on a floor cell and holding a chest that
 * doubles as the marker its crew spawns round (deep/biomes/crews.js):
 *
 *  - bandit camp: a Bandit Strongbox, a fire, crates, two posts with lanterns and a plank screen. Bandits and slingers (bestiary/outlaws.js).
 *  - smuggler cove: a short dock of planks, a Smuggler Cache on it, barrels and crates, a lantern post. Pirates and gunners.
 *  - cult shrine: a platform of crypt brick, a Cult Altar, four pillars with red lanterns, skulls. Hollow cultists (bestiary/underground/cultists.js).
 *
 * Like nooks.js, a camp is a pure function of its first floor cell's hash (decorate.js slab independence): it reaches CAMP2_REACH cells from it and stays CAMP2_MARGIN cells inside the column.
 * `campify` adds them to the biomes in CAMP_RATES.
 */
import {ID} from "../../blocks.js";
import {hash3, rand01, rng} from "../../noise.js";
import {AIR, ROCK} from "./kit.js";
import {put, stackUp, inside} from "./nooks.js";

/** The farthest a camp reaches from its first cell (blocks); the camp's margin from the column edge is one more than that. */
export const CAMP2_REACH = 4, CAMP2_MARGIN = CAMP2_REACH + 1;
const SALT = {roll: 9420, rnd: 9421};
/** Height of a lantern post, and of a cult pillar (blocks). */
const POST = 2, PILLAR = 3;
/** Share of the ring cells of a bandit camp that hold a crate, and of those that stack a second. */
const CRATE_SHARE = 0.16, CRATE_STACK = 0.3;
/** Length and width of the smugglers' dock (blocks). */
const DOCK_LENGTH = 5, DOCK_WIDTH = 2;

/** How many floor cells grow one camp, for each biome that has camps: `{bandit, smuggler, cult}` rates as "one in N". A nook with few flat floors needs a smaller N. Only about 1 cell in 7 can start a camp (the margin from the column edge keeps it inside the column), so N is a seventh of the camps' spacing in floor cells; tests/caves290_camps.mjs counts the camps of each nook. */
export const CAMP_RATES = {
  root_caverns: {bandit: 350},
  flooded_cathedral: {smuggler: 100},
};

/**
 * Pure function. Which camp kind a roll in [0, 1) grows for a biome's rates, or null: the rolls are laid end to end, a kind taking 1/N of them.
 *
 * @param {number} roll @param {Record<string, number>} rates - kind to N
 * @returns {string|null}
 * @example campKindFor(0.0005, {bandit: 900, cult: 1800}) // "bandit"
 * @example campKindFor(0.0014, {bandit: 900, cult: 1800}) // "cult"
 * @example campKindFor(0.5, {bandit: 900}) // null
 */
export function campKindFor(roll, rates) {
  let from = 0;
  for (const [kind, oneIn] of Object.entries(rates)) {
    if (roll < from + 1 / oneIn) return kind;
    from += 1 / oneIn;
  }
  return null;
}

/** Query. Whether the cell under (x, y, z) is rock (a camp stands on rock only). */
const onRock = (env, x, y, z) => env.code(x, y - 1, z) >= ROCK;

/** Command. A bandit camp: strongbox at the first cell, a fire two cells east, crates round, two lantern posts, a plank screen on the north side. */
function banditCamp(env, x, y, z, rnd) {
  put(env, x, y, z, ID.bandit_strongbox);
  put(env, x + 2, y, z, ID.campfire);
  for (let dz = -CAMP2_REACH + 1; dz <= CAMP2_REACH - 1; dz++) for (let dx = -CAMP2_REACH + 1; dx <= CAMP2_REACH - 1; dx++) {
    if ((!dx && !dz) || (dx === 2 && !dz) || !onRock(env, x + dx, y, z + dz) || rnd() > CRATE_SHARE) continue;
    put(env, x + dx, y, z + dz, ID.crate);
    if (rnd() < CRATE_STACK) put(env, x + dx, y + 1, z + dz, ID.crate);
  }
  for (const [dx, dz] of [[-2, 2], [2, 2]]) { stackUp(env, x + dx, y, z + dz, ID.oak_log, POST, false); put(env, x + dx, y + POST, z + dz, ID.lantern); }
  for (let dx = -1; dx <= 1; dx++) put(env, x + dx, y, z - 2, ID.oak_planks);
}

/** Command. A smuggler cove: a plank dock `DOCK_LENGTH` long and `DOCK_WIDTH` wide, the cache on it, barrels and crates at its ends, a lantern post at the corner. */
function smugglerCove(env, x, y, z, rnd) {
  for (let dz = 0; dz < DOCK_WIDTH; dz++) for (let dx = 0; dx < DOCK_LENGTH; dx++) if (onRock(env, x + dx, y, z + dz)) put(env, x + dx, y, z + dz, ID.oak_planks);
  put(env, x + 2, y + 1, z, ID.smuggler_cache);
  put(env, x, y + 1, z + 1, rnd() < 0.5 ? ID.barrel : ID.crate);
  put(env, x + DOCK_LENGTH - 1, y + 1, z, rnd() < 0.5 ? ID.barrel : ID.crate);
  put(env, x + DOCK_LENGTH - 1, y + 1, z + 1, ID.barrel);
  stackUp(env, x - 1, y, z, ID.oak_log, POST, false); put(env, x - 1, y + POST, z, ID.lantern);
}

/** Command. A cult shrine: a 3x3 platform of crypt brick, the altar on its middle, pillars at the corners of a 5x5 ring with red lanterns on top, skulls on the floor between. */
function cultShrine(env, x, y, z, rnd) {
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) put(env, x + dx, y, z + dz, ID.dg_crypt_brick);
  put(env, x, y + 1, z, ID.cult_altar);
  for (const [dx, dz] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) { stackUp(env, x + dx, y, z + dz, ID.pillar, PILLAR, false); put(env, x + dx, y + PILLAR, z + dz, ID.lantern_paper_red); }
  for (const [dx, dz] of [[0, -2], [-2, 0], [2, 0], [0, 2]]) if (rnd() < 0.7) put(env, x + dx, y, z + dz, ID.dg_skull);
}

const BUILDERS = {bandit: banditCamp, smuggler: smugglerCove, cult: cultShrine};

/**
 * Command. Grows the camp a floor cell's hash picks, when there is one: only on an air cell over rock, away from the column edge. The camp's own detail comes from a second hash.
 *
 * @param {object} env - decorate.js env @param {{x, y, z, wx, wz, c, floor}} cell @param {Record<string, number>} rates - `CAMP_RATES` row
 */
export function maybeCamp(env, {x, y, z, wx, wz, c, floor}, rates) {
  if (c !== AIR || !floor || !inside(x, z, CAMP2_MARGIN)) return;
  const kind = campKindFor(rand01(hash3(env.seed + SALT.roll, wx, y, wz)), rates);
  if (kind) BUILDERS[kind](env, x, y, z, rng(hash3(env.seed + SALT.rnd, wx, y, wz)));
}

/**
 * Command (replaces `biome.decorate`). Gives a biome its camps: its own decoration runs first, then a camp may grow on the cell.
 *
 * @param {object} biome - a biome record whose id is a key of CAMP_RATES; its optional `campCell(env, cell)` says whether a camp may start on a cell
 */
export function campify(biome) {
  const rates = CAMP_RATES[biome.id], own = biome.decorate;
  biome.decorate = (env, cell) => { if (own) own(env, cell); if (!biome.campCell || biome.campCell(env, cell)) maybeCamp(env, cell, rates); }; // a biome may keep camps off cells that are not plain floor (`campCell`)
}
