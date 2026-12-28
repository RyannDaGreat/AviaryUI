/**
 * The creatures of the Vein Terraces (agents/plans/underground_biomes.md C1, in the Crystal Depths): ledges of banded ore.
 *
 *  - orebeetle: a flat beetle flecked with ore. It grazes slowly; within 1.2 blocks of an `ore_lichen` plant it eats the plant (the cell becomes air)
 *    and leaves one `ore_pellet` at its feet in the same moment. It walks toward lichen it smells within 6 blocks. Passive.
 *  - packrat: a thief. It takes loose ore and gem items on the ground within 6 blocks (`takesKey`), runs to its nest (its spawn home) and keeps them there.
 *    Kill it and it drops what it carries. It runs from you while it carries something. Not hostile.
 *  - ledge goat: a herd animal that grazes and stays calm. Cornered (you within 2.5 blocks and no free cell behind it) or hit, it scrapes a hoof
 *    for 0.8 s (the tell), then butts along one straight line (damage 3, knock), then rests with its guard down.
 *
 * Dropped items are reached through `mobs.hooks.drops` (the game's `Drops` of effects.js: `list`, `remove`, `spawn`), the way the friend dog fetches (animals.js).
 */
import {blk, limb, deco, tail, pair, eyes, legs4, trot, stride, entry, grazer, wander, go, warn, say, steer, drive, heading, touching, hurtPlayer, power, glowLevel} from "../kit.js";
import {ID, blocks} from "../../blocks.js";
import {items} from "../../items.js";
import {move} from "../schema.js";

/* ---------- numbers ---------- */

/** Player speed (blocks per second) above which an approach scares a shy animal: the same number as bestiary/kit.js grazer (STILL). */
export const RUN_BY = 1.2;
/** A body's `y` may sit this far under its cell's floor line (physics rounding); cells are read from `floor(y + FEET_SLACK)`. */
export const FEET_SLACK = 0.05;

/**
 * The orebeetle's numbers. Distances in blocks, speeds in blocks per second, times in seconds. `shy`, `roam`, `stroll`, `run`, `rest`, `zigzag`, `call`:
 * the herd walk of bestiary/kit.js `grazer` (it is slow). `seek`: it walks toward lichen this far away; `reach`: it eats lichen this near (horizontal, to the
 * middle of the cell); `rows`: the cell rows it looks in, from the row of its feet (lichen grows on the floor, one row up or down covers steps).
 * `eat`: seconds it stays head down after a bite. `scan`, `scanSlots`: seconds between looks for lichen, and how many start times the looks of a group are spread
 * over (so they do not all look in one frame). `giveUp`: seconds of walking to lichen it cannot reach before it ignores lichen for `ignore` seconds.
 */
export const OREBEETLE = {shy: 3, roam: 6, stroll: 0.5, run: 2.4, rest: [2, 4], zigzag: 0.2, call: 20, seek: 6, reach: 1.2, rows: [-1, 1], eat: 0.9, scan: 0.6, scanSlots: 5, giveUp: 8, ignore: 10};

/**
 * The packrat's numbers. `sight`, `sightDy`: it sees loose items within this far (horizontal) and this much up or down. `minAge`: seconds an item must have
 * lain on the ground (a thrown item is still bouncing before). `reach`, `dy`: it takes an item this near. `run`, `stroll`: speeds. `shy`: carrying, it runs from
 * you when you are this near. `zigzag`: the weave of its run (radians). `nest`: how near its home counts as at the nest. `roam`, `rest`: its wander without loot.
 * `scan`, `scanSlots`: as the beetle. `giveUp`: seconds after which it drops an item it cannot reach. `call`: seconds between chitters.
 */
export const PACKRAT = {sight: 6, sightDy: 3, minAge: 0.5, reach: 0.6, dy: 1.6, run: 3.8, stroll: 0.9, shy: 7, zigzag: 0.3, nest: 1.5, roam: 5, rest: [1.5, 3], scan: 0.5, scanSlots: 5, giveUp: 10, call: 16};
/** The item keys a packrat takes besides every key that ends in `_lump` (ingots are never taken). */
const TAKEN_KEYS = ["ore_pellet", "coal", "frostgem", "sunstone", "gold_nugget"];
/** The key ending of raw metal lumps a packrat takes. */
const LUMP_ENDING = "_lump";

/**
 * The goat's numbers. `shy`, `roam`, `stroll`, `run`, `rest`, `zigzag`, `call`: the herd walk of `grazer`. `corner`: you this near (horizontal) with no free cell behind
 * it starts the scrape; `dy`: and within this much in height; `slack`: the scrape is dropped when you get this much farther than `corner` (unless it was hit).
 * `behind`: how far behind it the free cell is looked for. `tell`: the scrape's length (at least 0.8 s). `butt`, `buttTime`: the headbutt's speed and length (a
 * straight line, no steering). `reach`: how far past the touching distance the horns hit. `damage`, `knock`. `rest`: seconds it rests after the butt, `restHit`:
 * damage taken then (times). `cooldown`: least seconds between two scrapes. `pawRate`: hoof strokes per second in the scrape (radians per second of the phase).
 */
export const GOAT = {shy: 6, roam: 8, stroll: 0.8, run: 4.2, rest: [3, 5], zigzag: 0.2, call: 22, corner: 2.5, dy: 2, slack: 1, behind: 1, tell: 0.8, butt: 7, buttTime: 0.4, reach: 0.9, damage: 3, knock: 6,
  restTime: 2.5, restHit: 1.5, cooldown: 3, pawRate: 14};
/** The states a goat has besides the grazer's. */
const GOAT_STATES = ["scrape", "butt", "rest"];

/** Seconds one stroke of the hoof lasts (half a cycle of the paw sine, goatPose): the scrape kicks up dust once per stroke. */
const PAW_STROKE = Math.PI / GOAT.pawRate;
/** Particle colour (linear rgb) of the dust a scraping hoof kicks up, its size, life and gravity, and puffs per step of the scrape. */
const DUST = [0.5, 0.46, 0.4], DUST_SIZE = 0.1, DUST_LIFE = 0.6, DUST_GRAVITY = 3, DUST_PUFFS = 2, DUST_SPEED = 0.8;

/* ---------- pure helpers and queries ---------- */

/**
 * Pure function. Whether a block id is a cell a body can stand in: air or a block that is neither solid nor liquid. Unloaded cells (-1) are not.
 *
 * @param {number} id - block id
 * @returns {boolean}
 * @example passable(0) // true
 * @example passable(-1) // false
 */
export const passable = id => id === 0 || (id > 0 && !blocks[id].solid && !blocks[id].liquid);

/**
 * Pure function. Whether a block id is solid ground. Unloaded cells (-1) are not.
 *
 * @param {number} id - block id
 * @returns {boolean}
 * @example standable(0) // false
 * @example standable(-1) // false
 */
export const standable = id => id > 0 && blocks[id].solid;

/**
 * Pure function. Whether a packrat takes an item with this key: loose ore and gems (`ore_pellet`, `coal`, `frostgem`, `sunstone`) and every raw lump
 * (`copper_lump`, `iron_lump`, ...). Ingots and everything else stay.
 *
 * @param {string} key - item key
 * @returns {boolean}
 * @example takesKey("copper_lump") // true
 * @example takesKey("ore_pellet") // true
 * @example takesKey("copper_ingot") // false
 * @example takesKey("stick") // false
 */
export const takesKey = key => TAKEN_KEYS.includes(key) || key.endsWith(LUMP_ENDING);

/**
 * Pure function. How much of a blow a goat takes: more while it rests after a butt (its guard is down).
 *
 * @param {string} state - the goat's state
 * @returns {number} factor on the damage
 * @example goatFactor("rest") // 1.5
 * @example goatFactor("graze") // 1
 */
export const goatFactor = state => state === "rest" ? GOAT.restHit : 1;

/**
 * Pure function. The pose of a goat in a state, as head pitch and fore hoof swing (radians; negative pitch is head down): grazing head down, the scrape
 * (head low, the hoof stroking back and forth with `phase`), the butt (head far down, thrust), rest (head low and still).
 *
 * @param {string} state - the goat's state @param {number} phase - radians, grows with time
 * @returns {{head: number, paw: number}}
 * @example goatPose("graze", 0).head // -0.55
 * @example goatPose("scrape", Math.PI / 28).paw > 0 // true
 * @example goatPose("butt", 0).head // -0.9
 * @example goatPose("idle", 0) // {head: 0, paw: 0}
 */
export function goatPose(state, phase) {
  if (state === "graze") return {head: -0.55, paw: 0};
  if (state === "scrape") return {head: -0.35, paw: Math.sin(phase * GOAT.pawRate) * 0.9 - 0.2};
  if (state === "butt") return {head: -0.9, paw: 0};
  if (state === "rest") return {head: -0.3, paw: 0};
  return {head: 0, paw: 0};
}

/**
 * Query. The nearest cell (by horizontal distance to the middle of the cell) within `radius` blocks whose block passes a test, in the rows of cells
 * `dyLo` to `dyHi` from the row of the point's feet; null when none. Shared with the Salt Bed (salt.js).
 *
 * @param {{getBlock: Function}} world @param {number} x @param {number} y @param {number} z - the point (feet)
 * @param {number} radius - blocks
 * @param {number[]} rows - [dyLo, dyHi]: rows of cells from the row of the point
 * @param {(id: number, x: number, y: number, z: number) => boolean} test
 * @returns {{x: number, y: number, z: number}|null} the cell
 */
export function cellNear(world, x, y, z, radius, [dyLo, dyHi], test) {
  const x0 = Math.floor(x), z0 = Math.floor(z), y0 = Math.floor(y + FEET_SLACK), reach = Math.ceil(radius);
  let best = null, bestD = Infinity;
  for (let cx = x0 - reach; cx <= x0 + reach; cx++) for (let cz = z0 - reach; cz <= z0 + reach; cz++) {
    const d = Math.hypot(cx + 0.5 - x, cz + 0.5 - z);
    if (d > radius || d >= bestD) continue;
    for (let cy = y0 + dyLo; cy <= y0 + dyHi; cy++) if (test(world.getBlock(cx, cy, cz), cx, cy, cz)) { best = {x: cx, y: cy, z: cz}; bestD = d; break; }
  }
  return best;
}

/** Query. The nearest ore lichen cell within OREBEETLE.seek of a body, or null. Lichen is the floor plant `ID.ore_lichen` (registered with the biome's blocks). */
const lichenNear = (world, b) => cellNear(world, b.x, b.y, b.z, OREBEETLE.seek, OREBEETLE.rows, id => id === ID.ore_lichen);

/**
 * Query. The loose item on the ground a packrat would take next: the nearest of `list` (the game's `drops.list`: {stack: {id, n}, body, age}) that is
 * takeable (`takesKey`), within PACKRAT.sight and PACKRAT.sightDy of the body, old enough, and not `skip`.
 *
 * @param {object[]} list - dropped items @param {{x: number, y: number, z: number}} b - the packrat's body @param {object|null} skip - an item to leave
 * @returns {object|null}
 */
export function nearestLoot(list, b, skip) {
  let best = null, bestD = Infinity;
  for (const d of list) {
    const dist = Math.hypot(d.body.x - b.x, d.body.z - b.z);
    if (d === skip || d.age < PACKRAT.minAge || dist > PACKRAT.sight || dist >= bestD || Math.abs(d.body.y - b.y) > PACKRAT.sightDy || !takesKey(items[d.stack.id].key)) continue;
    best = d; bestD = dist;
  }
  return best;
}

/**
 * Query. Whether a goat has a free cell behind it, away from `yaw` (the heading it would back off along; 0 faces -z): the cell `GOAT.behind` blocks off
 * has room for the body (two passable cells) and ground under it (or ground one lower: a step down). A wall, a drop or water there means cornered.
 *
 * @param {{getBlock: Function}} world @param {{x: number, y: number, z: number}} body @param {number} yaw - heading away from the player
 * @returns {boolean}
 */
export function freeBehind(world, body, yaw) {
  const x = Math.floor(body.x - Math.sin(yaw) * GOAT.behind), z = Math.floor(body.z - Math.cos(yaw) * GOAT.behind), y = Math.floor(body.y + FEET_SLACK);
  return passable(world.getBlock(x, y, z)) && passable(world.getBlock(x, y + 1, z)) && (standable(world.getBlock(x, y - 1, z)) || standable(world.getBlock(x, y - 2, z)));
}

/* ---------- orebeetle ---------- */

const BEETLE_SHELL = "#4b4a52", BEETLE_DOME = "#5a5963", BEETLE_SEAM = "#2c2b31", BEETLE_HEAD = "#33323a", BEETLE_LEG = "#26252b", BEETLE_EYE = "#d9c46a", ORE_FLECKS = ["#c8793a", "#9aa3ad", "#e2c25a", "#7b5a3a"];

/**
 * Command. Eats the lichen at a cell: the cell becomes air, one ore pellet drops at the beetle's feet, a tick sounds, and it stays head down for OREBEETLE.eat seconds.
 *
 * @param {object} a - an AI step @param {{x: number, y: number, z: number}} cell - the lichen
 */
function eatLichen(a, cell) {
  const {m, mobs} = a, b = m.body, S = m.bst;
  mobs.world.setBlock(cell.x, cell.y, cell.z, 0);
  mobs.hooks.drop("ore_pellet", 1, b.x, b.y + 0.1, b.z);
  say(a, "ug_orebeetle_tick");
  S.lichen = null; S.eatT = OREBEETLE.eat; go(m, "eat", OREBEETLE.eat);
  m.dir = heading(cell.x + 0.5 - b.x, cell.z + 0.5 - b.z);
}

/**
 * Command. One AI step of the orebeetle. States: "graze", "walk", "flee" (the herd walk of `grazer`), "eat" (still, head down, for OREBEETLE.eat s after a bite),
 * and "walk" toward lichen it found within OREBEETLE.seek. Lichen eaten: see `eatLichen`. Frightened (hit, a reaction row, a fast approach) it only flees.
 *
 * @param {object} a - an AI step (bestiary/kit.js entry)
 * @returns {true}
 */
function orebeetleAi(a) {
  const {m, dt, mobs, ctx} = a, b = m.body, S = m.bst;
  S.eatT = Math.max(0, (S.eatT ?? 0) - dt);
  S.ignoreT = Math.max(0, (S.ignoreT ?? 0) - dt);
  if (S.eatT > 0) { steer(a, m.dir, 0, {face: false}); return drive(a, {jump: 0}); }
  if (m.state === "eat") go(m, "graze", 1);
  const alarmed = m.provoked > 0 || m.fleeTimer > 0 || S.fleeT > 0 || (a.dist < OREBEETLE.shy && ctx.playerSpeed > RUN_BY && !ctx.player.dead);
  if (!alarmed && S.ignoreT <= 0) {
    S.scanT = (S.scanT ?? (m.id % OREBEETLE.scanSlots) * OREBEETLE.scan / OREBEETLE.scanSlots) - dt;
    if (S.scanT <= 0) { S.scanT = OREBEETLE.scan; S.lichen = lichenNear(mobs.world, b); S.seekT = 0; }
    const cell = S.lichen;
    if (cell && mobs.world.getBlock(cell.x, cell.y, cell.z) !== ID.ore_lichen) S.lichen = null; // eaten by another, or gone
    else if (cell) {
      if (Math.hypot(cell.x + 0.5 - b.x, cell.z + 0.5 - b.z) <= OREBEETLE.reach) { eatLichen(a, cell); return drive(a, {jump: 0}); }
      S.seekT += dt;
      if (S.seekT > OREBEETLE.giveUp) { S.lichen = null; S.ignoreT = OREBEETLE.ignore; } // it cannot get there
      else { m.state = "walk"; m.dir = heading(cell.x + 0.5 - b.x, cell.z + 0.5 - b.z); steer(a, m.dir, OREBEETLE.stroll); return drive(a); }
    }
  }
  return grazer(a, OREBEETLE);
}

const orebeetle = entry("orebeetle", {
  def: {name: "Orebeetle", note: "A flat beetle flecked with ore. It eats lichen, leaving ore pellets.", size: [0.6, 0.4], health: 6, speed: OREBEETLE.stroll, cap: 8,
    weight: 0.2, blood: [0.4, 0.38, 0.42], drops: [["ore_pellet", 1, 1, 0.3]], snd: {idle: "ug_orebeetle_tick", hurt: "bst_hurt_small", die: "bst_die_small"},
    buddy: {element: "metal", rarity: 1, catch: 0.7, size: "tiny", moves: [move("ore_nip", "Ore Nip", "metal", 2, "melee")]}},
  model: () => [
    blk("body", "root", [0.5, 0.18, 0.56], [0, 0.17, 0.02], BEETLE_SHELL),
    deco("dome", "body", [0.4, 0.1, 0.46], [0, 0.12, 0], BEETLE_DOME), deco("seam", "body", [0.03, 0.12, 0.5], [0, 0.1, 0.02], BEETLE_SEAM),
    ...[[-0.1, 0.17, 0.08], [0.11, 0.17, -0.08], [-0.07, 0.16, -0.14], [0.08, 0.16, 0.16], [-0.14, 0.15, 0.18], [0.04, 0.17, 0.0]].map(([x, y, z], i) => deco(`fleck${i}`, "body", [0.1, 0.03, 0.08], [x, y, z], ORE_FLECKS[i % ORE_FLECKS.length])),
    blk("head", "body", [0.26, 0.13, 0.16], [0, -0.02, -0.36], BEETLE_HEAD), ...pair("feeler", "head", [0.02, 0.02, 0.16], [0.06, 0.02, -0.14], BEETLE_LEG, {rot: [0, 0.4, 0]}),
    ...pair("eye", "head", [0.04, 0.05, 0.03], [0.11, 0.03, -0.06], BEETLE_EYE),
    ...legs4((n, sx, sz) => limb(n, "root", [0.04, 0.13, 0.04], [sx * 0.26, 0.12, sz * 0.2], BEETLE_LEG)),
    limb("legML", "root", [0.04, 0.13, 0.04], [-0.26, 0.12, 0], BEETLE_LEG), limb("legMR", "root", [0.04, 0.13, 0.04], [0.26, 0.12, 0], BEETLE_LEG),
  ],
  ai: orebeetleAi,
  /** Command. Poses the legs (a slow scuttle) and the head: down and nibbling while it eats or grazes. */
  anim(m, {set}) {
    const s = stride(m, 1.1, 0.5, 0.9);
    trot(set, s); set("legML", -s); set("legMR", s);
    set("head", m.state === "eat" ? -0.5 + Math.sin(m.age * 14) * 0.12 : m.state === "graze" ? -0.3 + Math.sin(m.age * 4 + m.id) * 0.1 : 0);
  },
});

/* ---------- packrat ---------- */

const RAT_FUR = "#8a7a66", RAT_BACK = "#6e604f", RAT_BELLY = "#c6b8a2", RAT_EAR = "#b59a86", RAT_EAR_IN = "#d9a9a0", RAT_NOSE = "#d98a8a", RAT_TAIL = "#a78c7c", RAT_EYE = "#17120e", RAT_GLINT = "#ffd25a";
/** Brightness of the cheek glints: empty-handed, and carrying (they shine brighter with loot in the cheeks). */
const GLINT = {empty: 0.6, loaded: 1.5};

/**
 * Command. One AI step of the packrat. States: "idle", "walk" (a wander round home), "fetch" (runs to a loose item it saw), "carry" (runs home with loot),
 * "nest" (still at home with loot), "flee" (runs from you while it carries something, from a hit, or from a reaction row). It keeps what it takes in `bst.loot`
 * (item stacks) and gives them back when it dies (the `death` of the entry).
 *
 * @param {object} a - an AI step (bestiary/kit.js entry)
 * @returns {true}
 */
function packratAi(a) {
  const {m, dt, mobs, ctx} = a, b = m.body, S = m.bst, p = ctx.player, drops = mobs.hooks.drops;
  S.loot ??= [];
  const carrying = S.loot.length > 0;
  if (m.provoked > 0 || m.fleeTimer > 0 || (carrying && !p.dead && a.dist < PACKRAT.shy)) {
    S.target = null;
    if (m.state !== "flee") go(m, "flee", 0);
    const away = m.fleeTimer > 0 && m.fleeFrom ? heading(b.x - m.fleeFrom.x, b.z - m.fleeFrom.z) : a.toP + Math.PI;
    steer(a, away + Math.sin(m.age * 3 + m.id) * PACKRAT.zigzag, PACKRAT.run);
    return drive(a);
  }
  if (m.state === "flee") go(m, "idle", 1);
  S.scanT = (S.scanT ?? (m.id % PACKRAT.scanSlots) * PACKRAT.scan / PACKRAT.scanSlots) - dt;
  if (!S.target && S.scanT <= 0) { S.scanT = PACKRAT.scan; S.target = nearestLoot(drops.list, b, S.skip); S.seekT = 0; }
  const item = S.target;
  if (item) {
    S.seekT += dt;
    if (!drops.list.includes(item)) S.target = null; // the player picked it up first
    else if (S.seekT > PACKRAT.giveUp) { S.skip = item; S.target = null; } // it cannot reach it
    else {
      const d = item.body;
      if (Math.hypot(d.x - b.x, d.z - b.z) < PACKRAT.reach && Math.abs(d.y - b.y) < PACKRAT.dy) { S.loot.push(item.stack); drops.remove(item); S.target = null; say(a, "ug_packrat_chitter"); }
      else { m.state = "fetch"; steer(a, heading(d.x - b.x, d.z - b.z), PACKRAT.run); }
      return drive(a);
    }
  }
  if (S.loot.length > 0) { // home with it
    if (Math.hypot(b.x - m.home[0], b.z - m.home[1]) > PACKRAT.nest) { m.state = "carry"; steer(a, heading(m.home[0] - b.x, m.home[1] - b.z), PACKRAT.run); }
    else { m.state = "nest"; steer(a, 0, 0); a.idleSound(PACKRAT.call); }
    return drive(a);
  }
  wander(a, PACKRAT.roam, PACKRAT.stroll, PACKRAT.rest);
  a.idleSound(PACKRAT.call);
  return drive(a);
}

const packrat = entry("packrat", {
  def: {name: "Packrat", note: "Big-eared rat that steals ore and gems. Kill it to recover them.", size: [0.4, 0.45], health: 5, speed: PACKRAT.stroll, cap: 4,
    weight: 0.2, blood: [0.5, 0.42, 0.35], drops: [["hide", 1, 1, 0.5]], snd: {idle: "ug_packrat_chitter", hurt: "bst_hurt_small", die: "bst_die_small"},
    buddy: {element: "beast", rarity: 2, catch: 0.55, size: "tiny", moves: [move("snatch", "Snatch", "beast", 2, "melee"), move("scurry", "Scurry", "beast", 0, "buff")]}},
  model: () => [
    blk("body", "root", [0.3, 0.26, 0.4], [0, 0.26, 0.02], RAT_FUR),
    deco("back", "body", [0.22, 0.06, 0.34], [0, 0.14, 0.02], RAT_BACK), deco("belly", "body", [0.24, 0.08, 0.3], [0, -0.1, -0.02], RAT_BELLY),
    blk("head", "body", [0.22, 0.2, 0.22], [0, 0.04, -0.3], RAT_FUR),
    deco("snout", "head", [0.12, 0.1, 0.12], [0, -0.04, -0.15], RAT_BELLY), deco("nose", "head", [0.05, 0.05, 0.03], [0, -0.02, -0.22], RAT_NOSE),
    ...pair("ear", "head", [0.04, 0.3, 0.22], [0.15, 0.22, 0.04], RAT_EAR), ...pair("earIn", "head", [0.02, 0.22, 0.14], [0.14, 0.22, 0.02], RAT_EAR_IN),
    ...pair("cheek", "head", [0.06, 0.06, 0.06], [0.13, -0.04, -0.1], RAT_GLINT, {glow: true}), ...eyes("head", 0.09, 0.07, -0.11, 0.04, RAT_EYE),
    tail("tail", "body", [0.05, 0.05, 0.4], [0, 0.04, 0.2], RAT_TAIL),
    ...legs4((n, sx, sz) => limb(n, "root", [0.07, 0.14, 0.07], [sx * 0.11, 0.14, sz * 0.13], RAT_BACK)),
  ],
  ai: packratAi,
  /** Command. A killed packrat gives back everything it carries, where it fell. */
  death: (mobs, m) => { const b = m.body; for (const stack of m.bst?.loot ?? []) mobs.hooks.drops.spawn(stack, [b.x, b.y + 0.4, b.z]); },
  /** Command. Poses the legs (a quick scamper), the tail swish, and the cheek glints: brighter with loot. */
  anim(m, {set}) {
    trot(set, stride(m, 1.4, 0.5, 1));
    set("tail", 0.3 + Math.sin(m.age * 3 + m.id) * 0.25);
    glowLevel(m, m.bst.loot?.length ? GLINT.loaded : GLINT.empty);
  },
});

/* ---------- ledge goat ---------- */

const GOAT_COAT = "#a8a090", GOAT_DARK = "#7c7466", GOAT_PALE = "#d2cab8", GOAT_HORN = "#d9ceb0", GOAT_HOOF = "#3a342c", GOAT_NOSE = "#8c7468";

/** Command. Kicks a few puffs of dust at the goat's forefeet: the scrape. */
const scrapeDust = a => { const b = a.m.body; a.mobs.hooks.particles.burst([b.x, b.y + 0.05, b.z], DUST, DUST_PUFFS, DUST_SPEED, DUST_SIZE, DUST_LIFE, DUST_GRAVITY); };

/**
 * Command. One AI step of the ledge goat. States: the herd walk of `grazer` ("graze", "walk", "flee") while calm; when you stand within GOAT.corner blocks
 * and it has no free cell behind it (or it was hit) it goes "scrape" (the tell, GOAT.tell s: hoof strokes, dust, a scraping sound; dropped when you back
 * off beyond GOAT.corner + GOAT.slack unless it was hit), then "butt" (a committed straight rush; hurts once on touching), then "rest" (guard down).
 *
 * @param {object} a - an AI step (bestiary/kit.js entry)
 * @returns {true}
 */
function goatAi(a) {
  const {m, dt, mobs, ctx} = a, b = m.body, S = m.bst, p = ctx.player;
  S.cool = Math.max(0, (S.cool ?? 0) - dt);
  const hit = m.provoked > (S.hitSeen ?? 0); S.hitSeen = m.provoked; // provoked counts down: a rise is a new hit
  if (m.state === "scrape") {
    a.face(a.toP); steer(a, 0, 0, {face: false});
    S.dustT = (S.dustT ?? 0) - dt;
    if (S.dustT <= 0) { S.dustT = PAW_STROKE; scrapeDust(a); }
    if (!(m.provoked > 0) && a.dist > GOAT.corner + GOAT.slack) { go(m, "graze", 1); S.cool = GOAT.cooldown / 2; m.tell = 0; } // you backed off
    else if (m.timer <= 0) { m.dir = a.toP; S.struck = false; go(m, "butt", GOAT.buttTime); say(a, "ug_goat_butt"); }
    return drive(a, {jump: 0});
  }
  if (m.state === "butt") {
    steer(a, m.dir, GOAT.butt);
    if (!S.struck && touching(a, b.w / 2 + GOAT.reach, GOAT.dy)) { S.struck = true; hurtPlayer(a, GOAT.damage * power(m), GOAT.knock, "ledge_goat"); }
    if (S.struck || m.timer <= 0 || b.hitWall) { go(m, "rest", GOAT.restTime); S.cool = GOAT.cooldown; }
    return drive(a, {jump: 0});
  }
  if (m.state === "rest") {
    steer(a, 0, 0, {face: false});
    if (m.timer <= 0) go(m, "graze", 1);
    return drive(a, {jump: 0});
  }
  const cornered = !p.dead && a.dist < GOAT.corner && Math.abs(p.y - b.y) < GOAT.dy && !freeBehind(mobs.world, b, a.toP + Math.PI);
  if (S.cool <= 0 && (cornered || hit)) { go(m, "scrape", GOAT.tell); warn(m, GOAT.tell); say(a, "ug_goat_scrape"); S.dustT = 0; return drive(a, {jump: 0}); }
  return grazer(a, GOAT);
}

const ledge_goat = entry("ledge_goat", {
  def: {name: "Ledge Goat", note: "A grey ledge goat. When it scrapes a hoof, step aside.", size: [0.9, 1.1], health: 16, speed: GOAT.stroll, cap: 8,
    herd: [2, 4], weight: 0.5, danger: 1, step: 0.9, blood: [0.6, 0.55, 0.5], drops: [["chop", 1, 2, 1], ["hide", 1, 1, 1]], snd: {idle: "ug_goat_bleat", hurt: "bst_hurt_big", die: "bst_die_big"},
    buddy: {element: "stone", rarity: 2, catch: 0.45, size: "medium", moves: [move("horn_butt", "Horn Butt", "stone", 4, "melee")]}},
  model: () => [
    ...legs4((n, sx, sz) => limb(n, "root", [0.11, 0.55, 0.11], [sx * 0.2, 0.58, sz * 0.34], GOAT_DARK)),
    ...legs4((n) => deco(`hoof${n}`, n, [0.13, 0.09, 0.13], [0, -0.5, 0], GOAT_HOOF)),
    blk("body", "root", [0.44, 0.44, 0.9], [0, 0.8, 0], GOAT_COAT),
    deco("saddle", "body", [0.4, 0.12, 0.6], [0, 0.26, 0], GOAT_DARK), deco("belly", "body", [0.4, 0.1, 0.7], [0, -0.24, 0], GOAT_PALE),
    deco("neck", "body", [0.24, 0.34, 0.26], [0, 0.2, -0.4], GOAT_COAT),
    blk("head", "body", [0.26, 0.28, 0.34], [0, 0.42, -0.56], GOAT_COAT),
    deco("muzzle", "head", [0.18, 0.16, 0.16], [0, -0.07, -0.22], GOAT_PALE), deco("nostrils", "head", [0.12, 0.04, 0.03], [0, -0.04, -0.31], GOAT_NOSE), deco("beard", "head", [0.07, 0.16, 0.06], [0, -0.2, -0.16], GOAT_PALE),
    ...pair("hornBase", "head", [0.07, 0.07, 0.24], [0.08, 0.2, 0.08], GOAT_HORN, {rot: [0.7, 0, 0]}), ...pair("hornTip", "head", [0.06, 0.06, 0.2], [0.08, 0.36, 0.28], GOAT_HORN, {rot: [-0.2, 0, 0]}),
    ...pair("ear", "head", [0.14, 0.05, 0.1], [0.19, 0.04, 0.08], GOAT_DARK), ...eyes("head", 0.1, 0.06, -0.14, 0.05, "#c9b04a"),
    deco("tailStub", "body", [0.08, 0.14, 0.06], [0, 0.18, 0.47], GOAT_DARK),
  ],
  ai: goatAi,
  /** Query. A goat resting after its butt takes more of a blow. */
  hurt: (m, amount) => amount * goatFactor(m.state),
  /** Command. Poses the legs, the head (down to graze, low in the scrape and the butt) and the fore hoof that scrapes. */
  anim(m, {set}) {
    const walk = stride(m, 0.7, 0.3), pose = goatPose(m.state, m.age);
    trot(set, walk);
    if (m.state === "scrape") set("legFL", pose.paw);
    set("head", m.state === "graze" ? pose.head + Math.sin(m.age * 3 + m.id) * 0.08 : pose.head);
  },
});

export const VEIN_KINDS = {orebeetle, packrat, ledge_goat};
