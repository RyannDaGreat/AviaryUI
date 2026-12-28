/**
 * The rockjaw (Vein Terraces, deep/biomes/vein_terraces.js): a boulder-backed beast with a huge jaw, that lives on gold. It grazes calmly like a goat (bestiary/kit.js `grazer`) until a gold nugget
 * lies on the ground within sight: then it trots over, swallows it whole and chews for CHEW seconds. Three rules the player finds out:
 *
 *  - Its back is rock: a blow takes only ARMOR of its force, except while it chews, when the plates open and a blow takes OPEN times as much. Bait it with a nugget, then hit it.
 *  - It does not eat more than it can hold (FULL nuggets); what it holds shows as gold on its back, and it digests one nugget every DIGEST seconds.
 *  - Kill it and it spills everything it ate, with a nugget or two of its own (its drops). Packrats take nuggets too (vein.js): whoever is nearer gets it.
 *
 * It never hurts anyone. The nugget is bait: the same trick leads it away from a camp, or into a trap.
 */
import {blk, limb, deco, pair, eyes, legs4, trot, stride, entry, grazer, go, steer, drive, heading, say, puff, glowLevel} from "../kit.js";
import {ITEM} from "../../items.js";
import {move} from "../schema.js";

/** Item key it eats, and sound names (bestiary/underground/sounds_crystal.js). */
const BAIT = "gold_nugget", MUNCH_SOUND = "ug_rockjaw_munch", GRUNT_SOUND = "ug_rockjaw_grunt";
/**
 * Its numbers. `sight`, `sightDy`: it sees nuggets this far (horizontal) and this much up or down (blocks). `minAge`: seconds a nugget must have lain (a thrown one is still bouncing). `reach`: it
 * swallows a nugget this near (blocks). `trot`: its speed to a nugget (blocks a second). `chew`: seconds it chews after a nugget. `full`: the nuggets it holds when it will eat no more (it eats while it holds one less).
 * `digest`: seconds for it to digest one. `armor`, `open`: the factors on a blow (closed, and while it chews). `scan`: seconds between looks. `giveUp`: seconds of trying to reach a nugget it cannot, before it leaves it.
 * `shy`, `roam`, `stroll`, `run`, `rest`, `zigzag`, `call`: the herd walk of `grazer` (it is slow).
 */
export const ROCKJAW = {sight: 14, sightDy: 4, minAge: 0.4, reach: 0.9, trot: 2.6, chew: 3, full: 4, digest: 40, armor: 0.3, open: 2.5, scan: 0.5, giveUp: 8,
  shy: 3, roam: 8, stroll: 0.5, run: 1.8, rest: [3, 5], zigzag: 0.1, call: 22};
/** Particle colour (linear rgb) of the gold dust it spits when it swallows, count, speed, size, life and gravity. */
const DUST = [1, 0.78, 0.25], DUST_PUFF = [6, 1.2, 0.08, 0.7, 1];
/** How far its jaw swings while chewing (radians) and how fast (radians a second). */
const JAW_SWING = 0.35, JAW_RATE = 9;
/** Glow of the gold on its back with nothing eaten, and for each nugget it holds. */
const GLOW_EMPTY = 0.6, GLOW_PER_NUGGET = 0.35;
const STONE = "#6e6a64", STONE_DARK = "#4c4944", STONE_PALE = "#8a857c", GOLD = "#f0bf3c", EYE = "#ffd36a", TOOTH = "#d8d0b8";

/**
 * Pure function. How much of a blow a rockjaw takes: little with its plates closed, a lot while it chews.
 *
 * @param {string} state - the rockjaw's state
 * @returns {number} factor on the damage
 * @example blowFactor("graze") // 0.3
 * @example blowFactor("eat") // 2.5
 */
export const blowFactor = state => state === "eat" ? ROCKJAW.open : ROCKJAW.armor;

/**
 * Pure function. The nuggets a rockjaw still holds after `dt` more seconds: it digests one every ROCKJAW.digest seconds (as a fraction, so it counts down smoothly).
 *
 * @param {number} held @param {number} dt - seconds
 * @returns {number} never below 0
 * @example digested(2, 20) // 1.5
 * @example digested(0.1, 20) // 0
 */
export const digested = (held, dt) => Math.max(0, held - dt / ROCKJAW.digest);

/**
 * Pure function. The brightness of the gold on its back for the nuggets it holds.
 *
 * @param {number} held
 * @returns {number}
 * @example glowFor(0) // 0.6
 * @example glowFor(2) // 1.3
 */
export const glowFor = held => GLOW_EMPTY + GLOW_PER_NUGGET * held;

/**
 * Query. The nearest loose nugget a rockjaw would eat: within ROCKJAW.sight and sightDy of the body, old enough, not `skip`.
 *
 * @param {object[]} list - dropped items (the game's `drops.list`: {stack: {id, n}, body, age}) @param {{x: number, y: number, z: number}} b - the body
 * @param {(id: number) => boolean} isBait - whether an item id is a nugget @param {object|null} skip - an item to leave
 * @returns {object|null}
 * @example nearestBait([], {x: 0, y: 0, z: 0}, () => true, null) // null
 */
export function nearestBait(list, b, isBait, skip) {
  let best = null, bestD = Infinity;
  for (const d of list) {
    if (d === skip || d.age < ROCKJAW.minAge || !isBait(d.stack.id) || Math.abs(d.body.y - b.y) > ROCKJAW.sightDy) continue;
    const dist = Math.hypot(d.body.x - b.x, d.body.z - b.z);
    if (dist < ROCKJAW.sight && dist < bestD) { best = d; bestD = dist; }
  }
  return best;
}

/**
 * Command. One AI step of the rockjaw. States: the grazer's ("graze", "walk", "flee"), "seek" (trots to a nugget it saw), "eat" (swallowing and chewing: blows land hard). It keeps the nuggets
 * it ate in `bst.held` (a count that digests away) and `bst.eaten` (item stacks, spilled when it dies).
 *
 * @param {object} a - an AI step (bestiary/kit.js entry)
 * @returns {true}
 */
function rockjawAi(a) {
  const {m, dt, mobs} = a, b = m.body, S = m.bst, drops = mobs.hooks.drops;
  S.held = digested(S.held ?? 0, dt); S.eaten ??= [];
  if (m.state === "eat") {
    steer(a, 0, 0, {face: false});
    if ((S.puffT = (S.puffT ?? 0) - dt) <= 0) { S.puffT = 1; puff(a, DUST, ...DUST_PUFF); }
    if (m.timer <= 0) go(m, "graze", 1);
    return drive(a, {jump: 0});
  }
  S.scanT = (S.scanT ?? (m.id % 5) * ROCKJAW.scan / 5) - dt;
  if (!S.target && S.scanT <= 0 && S.held <= ROCKJAW.full - 1 && !(m.provoked > 0)) { S.scanT = ROCKJAW.scan; S.target = nearestBait(drops.list, b, id => id === ITEM[BAIT], S.skip); S.seekT = 0; }
  const item = S.target;
  if (item) {
    S.seekT += dt;
    if (!drops.list.includes(item)) S.target = null; // taken first
    else if (S.seekT > ROCKJAW.giveUp || m.provoked > 0) { S.skip = item; S.target = null; }
    else {
      const d = item.body;
      if (Math.hypot(d.x - b.x, d.z - b.z) < ROCKJAW.reach && Math.abs(d.y - b.y) < ROCKJAW.sightDy) {
        S.eaten.push({...item.stack}); S.held += item.stack.n; drops.remove(item); S.target = null;
        go(m, "eat", ROCKJAW.chew); say(a, MUNCH_SOUND); puff(a, DUST, ...DUST_PUFF);
      } else { m.state = "seek"; steer(a, heading(d.x - b.x, d.z - b.z), ROCKJAW.trot); }
      return drive(a, {step: 0.6});
    }
  }
  if (m.state === "seek") m.state = "graze";
  return grazer(a, ROCKJAW);
}

const rockjaw = entry("rockjaw", {
  def: {name: "Rockjaw", note: "A rock-backed beast that eats gold. Hit it while it chews.", size: [1.1, 0.95], health: 36, speed: ROCKJAW.stroll, cap: 3,
    weight: 0.3, danger: 1, step: 0.8, blood: [0.55, 0.5, 0.45], drops: [["iron_lump", 1, 2, 0.7], ["gold_nugget", 1, 2, 1]], snd: {idle: GRUNT_SOUND, hurt: "bst_hurt_big", die: "bst_die_big"},
    buddy: {element: "stone", rarity: 3, catch: 0.35, size: "medium", moves: [move("rock_bite", "Rock Bite", "stone", 5, "melee"), move("gold_gulp", "Gold Gulp", "stone", 0, "buff")]}},
  model: () => [
    ...legs4((n, sx, sz) => limb(n, "root", [0.2, 0.4, 0.2], [sx * 0.36, 0.5, sz * 0.44], STONE_DARK)),
    blk("body", "root", [0.95, 0.6, 1.3], [0, 0.8, 0.05], STONE),
    deco("back", "body", [0.8, 0.28, 1.0], [0, 0.36, 0.05], STONE_DARK), deco("ridge", "body", [0.5, 0.14, 0.8], [0, 0.55, 0.1], STONE_PALE),
    deco("goldA", "body", [0.2, 0.16, 0.22], [0.22, 0.46, -0.1], GOLD, {glow: true}), deco("goldB", "body", [0.16, 0.14, 0.18], [-0.2, 0.5, 0.25], GOLD, {glow: true}), deco("goldC", "body", [0.14, 0.12, 0.16], [0.05, 0.64, 0.2], GOLD, {glow: true}),
    blk("head", "body", [0.6, 0.42, 0.5], [0, 0.02, -0.8], STONE),
    deco("brow", "head", [0.64, 0.12, 0.3], [0, 0.22, -0.08], STONE_DARK),
    limb("jaw", "head", [0.54, 0.16, 0.46], [0, -0.14, -0.04], STONE_DARK), deco("teeth", "jaw", [0.46, 0.06, 0.36], [0, 0.1, -0.02], TOOTH),
    ...pair("tusk", "head", [0.06, 0.2, 0.06], [0.24, -0.06, -0.26], TOOTH),
    ...eyes("head", 0.16, 0.1, -0.26, 0.07, EYE),
  ],
  ai: rockjawAi,
  /** Query. A closed rockjaw takes a third of a blow; one that is chewing takes more than a blow. */
  hurt: (m, amount) => amount * blowFactor(m.state),
  /** Command. A killed rockjaw spills every nugget it ate, and a nugget or two of its own comes from its drops. */
  death: (mobs, m) => { const b = m.body; for (const stack of m.bst?.eaten ?? []) mobs.hooks.drops.spawn(stack, [b.x, b.y + 0.4, b.z]); },
  /** Command. A heavy walk; the jaw works while it chews; the gold on its back glows for the nuggets it holds. */
  anim(m, {set}) {
    trot(set, stride(m, 0.8, 0.3, 0.45));
    set("jaw", m.state === "eat" ? Math.abs(Math.sin(m.age * JAW_RATE)) * JAW_SWING : 0);
    glowLevel(m, glowFor(m.bst.held ?? 0));
  },
});

export const ROCKJAW_KINDS = {rockjaw};
