/**
 * The creature of the Crystal Garden (deep/biomes/crystal_garden.js): the crystal gardener. It never hurts anyone.
 *
 *  - It is a small stooped figure (0.7 blocks wide, 1.4 high) in a moss-green coat and a wide pale hat, with a trowel. It walks the beds of the garden.
 *  - Every GARDENER.look seconds it looks at the beds within GARDENER.range blocks (garden_geom.js `slotsOf`: every place where a bed should hold a small crystal plant). A place that is
 *    empty it plants with a bud; a place that holds only a bud, where a taller plant belongs, it grows into the whole plant (a bud first, the plant on a later visit).
 *    So a crystal you break comes back, and a bare bed fills up while you watch.
 *  - It walks to the place at GARDENER.walk blocks per second, kneels for GARDENER.kneel seconds (the tell: it works with its trowel), then changes the block. It leaves the place alone
 *    for GARDENER.rest seconds afterwards, so it does not tend one plant over and over. With nothing to do it wanders near home.
 *  - Hit it and it runs from you for GARDENER.flee seconds. It plants nothing while it runs.
 */
import {limb, stalk, deco, entry, go, say, steer, drive, heading, puff} from "../kit.js";
import {move} from "../schema.js";
import {ID} from "../../blocks.js";
import {hexRgb} from "../../color.js";
import {plotIndex, slotsOf, seedKey} from "../../deep/biomes/garden_geom.js";

/**
 * The gardener's numbers. `look`: seconds between two looks at the beds; `range`: it works on places this near (blocks, horizontal); `walk`: its speed; `reach`: it kneels when this near
 * the place (blocks); `kneel`: seconds of work before the block changes; `rest`: seconds a tended place is left alone; `flee`, `run`: seconds and speed of running from you after a hit;
 * `stroll`, `roam`, `pause`: idle speed, how far from home it wanders (blocks) and [least, extra] seconds of one idle step.
 * `stuck`: seconds without moving (it walks into a plant) before it steps aside, `detour`: seconds of that step aside, `giveUp`: steps aside for one place before it leaves it, `giveUpRest`: seconds the place is then left alone.
 */
export const GARDENER = {look: 1.2, range: 22, walk: 1.1, reach: 1.1, kneel: 1.2, rest: 20, flee: 4, run: 2.6, stroll: 0.6, roam: 8, pause: [1.5, 3], stuck: 0.8, detour: 1, giveUp: 4, giveUpRest: 6};
/** The real speed (blocks per second) under which a walking gardener counts as not moving. */
const STILL_SPEED = 0.1;
/** Technical limit: the plots whose places are kept in memory at once (each holds up to a few hundred). The memory is cleared when it is full; the next look fills it again. */
const MEMO_PLOTS = 64;
const MEMO = new Map();

/**
 * Query (memoized pure function). The places of plot (px, pz) of the garden of a seed (garden_geom.js `slotsOf`).
 *
 * @param {number} seed @param {number} px @param {number} pz
 * @example placesOf(1, 0, 0).every(p => p.keys.length >= 1) // true
 */
export function placesOf(seed, px, pz) {
  const key = `${seed}:${px}:${pz}`;
  if (!MEMO.has(key)) { if (MEMO.size >= MEMO_PLOTS) MEMO.clear(); MEMO.set(key, slotsOf(seed, px, pz)); }
  return MEMO.get(key);
}

/**
 * Query (reads blocks through `getBlock`). What a place needs: {x, z, block, up} where `block` is the block key to put at the floor cell and `up` the keys to put on the cells above it (a grown
 * plant), or null when the place holds what it should. An empty place gets a bud; a place with a bud and a taller plant to come gets the whole plant.
 *
 * @param {(x: number, y: number, z: number) => number} getBlock @param {number} baseY - the height of the first air cell over the floor
 * @param {{x: number, z: number, keys: string[]}} place
 * @returns {null|{x: number, z: number, keys: string[]}} the keys to set from the floor cell up
 * @example jobAt(() => 0, 5, {x: 1, z: 2, keys: ["xtal_teal_shaftM", "xtal_teal_tipM"]}).keys // ["xtal_teal_bud"]
 * @example jobAt(() => 0, 5, {x: 1, z: 2, keys: ["xtal_teal_bud"]}).keys // ["xtal_teal_bud"]
 */
export function jobAt(getBlock, baseY, place) {
  const here = getBlock(place.x, baseY, place.z);
  if (here === 0) return {x: place.x, z: place.z, keys: [seedKey(place.keys)]};
  if (here === ID[seedKey(place.keys)] && place.keys.length > 1 && getBlock(place.x, baseY + 1, place.z) === 0) return {x: place.x, z: place.z, keys: place.keys};
  return null;
}

/**
 * Query. The nearest place near a position that needs work and is not resting: a job from `jobAt`, with its distance.
 *
 * @param {object} o - {getBlock, seed, baseY, x, z, resting: Map of "x,z" to the time it may be tended again, now}
 * @returns {null|{x: number, z: number, keys: string[], d: number}}
 */
export function nearestJob({getBlock, seed, baseY, x, z, resting, now}) {
  let best = null;
  for (let pz = plotIndex(z - GARDENER.range); pz <= plotIndex(z + GARDENER.range); pz++) for (let px = plotIndex(x - GARDENER.range); px <= plotIndex(x + GARDENER.range); px++) {
    for (const place of placesOf(seed, px, pz)) {
      const d = Math.hypot(place.x + 0.5 - x, place.z + 0.5 - z);
      if (d > GARDENER.range || (best && d >= best.d) || (resting.get(`${place.x},${place.z}`) ?? 0) > now) continue;
      const job = jobAt(getBlock, baseY, place);
      if (job) best = {...job, d};
    }
  }
  return best;
}

/** The block ids of a job's keys. A key that is no block is a bug in garden_geom.js: it throws. */
const idsOf = keys => keys.map(k => { if (ID[k] === undefined) throw new Error(`gardener: no block ${k}`); return ID[k]; });

/**
 * Command. One AI step of the gardener. States: "stroll" (idle near home), "go" (walks to a place), "kneel" (works), "flee" (hit: runs from you).
 *
 * @param {object} a - an AI step (bestiary/kit.js entry)
 * @returns {true}
 */
function gardenerAi(a) {
  const {m, dt, mobs} = a, b = m.body, S = m.bst, now = mobs.time;
  S.resting ??= new Map();
  if (m.provoked > 0) { m.provoked = 0; S.fleeUntil = now + GARDENER.flee; S.job = null; }
  if (now < (S.fleeUntil ?? 0)) {
    if (m.state !== "flee") go(m, "flee", 0);
    steer(a, a.toP + Math.PI, GARDENER.run);
    return drive(a, {jump: 0.5});
  }
  if (m.state === "kneel") {
    steer(a, 0, 0, {face: false});
    if (m.timer <= 0) {
      const job = S.job, baseY = Math.floor(b.y + 0.1);
      if (job) {
        idsOf(job.keys).forEach((id, i) => mobs.world.setBlock(job.x, baseY + i, job.z, id));
        S.resting.set(`${job.x},${job.z}`, now + GARDENER.rest);
        say(a, "ug_gardener_plant"); puff(a, hexRgb(SOIL), 8, 1.2, 0.08, 0.6, -0.5, 0.2);
      }
      S.job = null; go(m, "stroll", 0.5);
    }
    return drive(a, {jump: 0});
  }
  S.lookT = (S.lookT ?? 0) - dt;
  if (S.lookT <= 0 && !S.job) {
    S.lookT = GARDENER.look;
    const seed = mobs.world.terrain.seed, baseY = Math.floor(b.y + 0.1);
    S.job = nearestJob({getBlock: (x, y, z) => mobs.world.getBlock(x, y, z), seed, baseY, x: b.x, z: b.z, resting: S.resting, now});
    for (const [key, until] of S.resting) if (until < now) S.resting.delete(key);
  }
  if (S.job) {
    const dx = S.job.x + 0.5 - b.x, dz = S.job.z + 0.5 - b.z;
    if (Math.hypot(dx, dz) < GARDENER.reach) { a.face(heading(dx, dz)); go(m, "kneel", GARDENER.kneel); say(a, "ug_gardener_dig"); steer(a, 0, 0, {face: false}); }
    else {
      if (m.state !== "go") { go(m, "go", 0); S.stuckT = 0; S.detours = 0; S.lastX = S.lastZ = undefined; }
      const moved = Math.hypot(b.x - (S.lastX ?? b.x), b.z - (S.lastZ ?? b.z)) / dt; // the real speed: `speedNow` is the speed it was told to walk
      S.lastX = b.x; S.lastZ = b.z;
      S.stuckT = moved < STILL_SPEED ? S.stuckT + dt : 0;
      if (S.stuckT > GARDENER.stuck) { // it walks into a plant: step aside, and leave the place after a few tries
        S.stuckT = 0; S.detourUntil = now + GARDENER.detour; S.detourDir = heading(dx, dz) + (Math.random() < 0.5 ? 1 : -1) * Math.PI / 2;
        if (++S.detours > GARDENER.giveUp) { S.resting.set(`${S.job.x},${S.job.z}`, now + GARDENER.giveUpRest); S.job = null; return drive(a, {jump: 0.5}); }
      }
      steer(a, now < (S.detourUntil ?? 0) ? S.detourDir : heading(dx, dz), GARDENER.walk);
    }
    return drive(a, {jump: 0.5});
  }
  if (m.state !== "stroll") go(m, "stroll", 0);
  a.idleSound(14);
  if (m.timer <= 0) {
    S.walking = !S.walking;
    go(m, "stroll", GARDENER.pause[0] + Math.random() * GARDENER.pause[1]);
    if (S.walking) m.dir = Math.hypot(b.x - m.home[0], b.z - m.home[1]) > GARDENER.roam ? heading(m.home[0] - b.x, m.home[1] - b.z) : Math.random() * Math.PI * 2;
  }
  steer(a, m.dir, S.walking ? GARDENER.stroll : 0);
  return drive(a, {jump: 0.5});
}

const COAT = "#5f8a4a", COAT_DARK = "#48703a", HAT = "#d9d2bf", HAT_BAND = "#8a64c8", SKIN = "#d6b48c", BOOT = "#4a3a30", SOIL = "#4a3a30", TROWEL = "#b9c0c8", HANDLE = "#7a5a3a";
/** Walk swing: radians per unit of walk phase, the swing at full speed, and its top; the lean (radians) of the body while it kneels. */
const SWING = {rate: 2.4, gain: 0.5, max: 0.6}, KNEEL_LEAN = 0.9;

const crystal_gardener = entry("crystal_gardener", {
  def: {name: "Crystal Gardener", note: "A small gardener. It replants crystals you break. It never fights.",
    size: [0.7, 1.4], health: 14, speed: GARDENER.stroll, hostile: false, danger: 0, cap: 4, weight: 0.5, blood: [0.55, 0.7, 0.4], drops: [["shard_jade", 0, 1, 0.3]],
    snd: {idle: "ug_gardener_hum", hurt: "bst_hurt_small", die: "bst_die_small"},
    buddy: {element: "grass", rarity: 2, catch: 0.5, size: "small", moves: [move("trowel_tap", "Trowel Tap", "stone", 2, "melee"), move("bud_burst", "Bud Burst", "grass", 0, "buff")]}},
  model: () => [
    limb("legL", "root", [0.2, 0.55, 0.22], [-0.14, 0.58, 0], BOOT), limb("legR", "root", [0.2, 0.55, 0.22], [0.14, 0.58, 0], BOOT),
    stalk("torso", "root", [0.5, 0.6, 0.34], [0, 0.6, 0], COAT),
    deco("apron", "torso", [0.34, 0.4, 0.04], [0, 0.26, -0.19], COAT_DARK), deco("hem", "torso", [0.54, 0.1, 0.38], [0, 0.02, 0], COAT_DARK),
    deco("head", "torso", [0.34, 0.32, 0.32], [0, 0.78, 0], SKIN),
    deco("brim", "torso", [0.78, 0.05, 0.78], [0, 0.97, 0], HAT), deco("crown", "torso", [0.34, 0.26, 0.34], [0, 1.12, 0], HAT), deco("band", "torso", [0.36, 0.06, 0.36], [0, 1.0, 0], HAT_BAND),
    limb("armL", "torso", [0.14, 0.5, 0.16], [-0.32, 0.54, 0], COAT), limb("armR", "torso", [0.14, 0.5, 0.16], [0.32, 0.54, 0], COAT),
    deco("handle", "armR", [0.06, 0.2, 0.06], [0, -0.52, -0.06], HANDLE), deco("blade", "armR", [0.12, 0.16, 0.03], [0, -0.68, -0.06], TROWEL),
  ],
  ai: gardenerAi,
  /** Command. Walking swing of the legs and arms; while it kneels the body leans forward and the trowel arm digs. */
  anim(m, {set}) {
    const swing = Math.sin(m.phase * SWING.rate) * Math.min(SWING.max, m.speedNow * SWING.gain), kneel = m.state === "kneel";
    set("legL", kneel ? -0.5 : swing); set("legR", kneel ? 0.2 : -swing);
    set("torso", kneel ? -KNEEL_LEAN : 0);
    set("armL", kneel ? -0.4 : -swing); set("armR", kneel ? -1.2 + Math.sin(m.age * 9) * 0.4 : swing);
  },
});

export const GARDENER_KINDS = {crystal_gardener};
