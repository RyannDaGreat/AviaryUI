/**
 * The glass creatures of the Glass Hollows (deep/biomes/glass_hollows.js): things the lightning fused out of sand that moved.
 *
 *  - glass skink: a small lizard of clear glass. It darts away from you, and it is harmless. Break it and it bursts into shards.
 *  - glass scorpion: it hunts you, rattles its tail, then pounces. Two guard the hoard chest on the island. When it breaks it throws shards: stand back from it.
 *
 * Both are glass, so both ring. Each has one of the eight notes of the glass harp (`pitchOf`) and chimes it now and then, so you can hear which it is. Play that note on the harp
 * (deep/biomes/glass_harp.js) near it and it shatters; any other note only makes it shiver (it takes double damage for a moment).
 */
import {blk, deco, pair, limb, tail, entry, grazer, guardian, steer, drive, say, legs4, trot, stride} from "../kit.js";

/** The harp has this many notes. */
export const NOTES = 8;
/** A skink's herd walk (bestiary/kit.js `grazer`). */
export const SKINK = {shy: 7, roam: 6, stroll: 0.9, run: 3.8, rest: [2, 4], zigzag: 0.4, call: 14};
/** The scorpion's numbers: the guardian's (bestiary/kit.js) plus `hunt` and `sight` for the run at you; `shards` is the damage its breaking does within `burst` blocks. */
export const SCORPION = {hunt: 3, sight: 11, warn: 3.4, strike: 3.6, warnTime: 0.8, pounce: {up: 4, speed: 6.5}, charge: {speed: 0, time: 0}, damage: 4, knock: 3, rest: 1.8, roam: 4, stroll: 1.2,
  warnSound: "foe_hiss", hitSound: "foe_lunge", tag: "glass_scorpion", shards: 3, burst: 2.5};
/** Seconds between two chimes of a creature's note (least, extra), and how far away it can be heard (blocks) and how loud. */
const CHIME = {every: [5, 6], reach: 24, volume: 0.45};
/** Shard burst when one breaks: colour (linear rgb), count, speed, size, life, gravity. */
const SHARDS = [[0.85, 0.95, 0.8], 34, 3.4, 0.1, 1.1, 6];
const GLASS = "#cfe6d6", GLASS_DARK = "#9cc0ac", CORE = "#ffd9a0", AMBER = "#e6d9a0";

/**
 * Pure function. Which note of the harp a creature carries: its id modulo the notes.
 *
 * @param {{id: number}} m
 * @returns {number} 0..7
 * @example pitchOf({id: 11}) // 3
 * @example pitchOf({id: 16}) // 0
 */
export const pitchOf = m => m.id % NOTES;

/**
 * Command. The chime of a creature's own note, every few seconds while the player is within earshot.
 *
 * @param {object} a - an AI step
 */
function chime(a) {
  const S = a.m.bst;
  if ((S.chimeT = (S.chimeT ?? Math.random() * CHIME.every[1]) - a.dt) > 0) return;
  S.chimeT = CHIME.every[0] + Math.random() * CHIME.every[1];
  if (a.dist < CHIME.reach) say(a, `ug_glass_${pitchOf(a.m)}`, CHIME.volume);
}

/**
 * Command. The creature breaks: shards fly, glass cracks, and what stood within `burst` blocks takes `shards` damage when the kind throws them.
 *
 * @param {object} mobs @param {object} m @param {number} [hurt] - damage to the player in reach (0 for none)
 */
function shatter(mobs, m, hurt = 0) {
  const b = m.body, h = mobs.hooks;
  h.particles.burst([b.x, b.y + b.h * 0.5, b.z], ...SHARDS);
  h.sound("dg_shatter", b.x, b.y + 0.5, b.z);
  if (hurt && m.bst?.dist < SCORPION.burst) h.hurtPlayer(hurt, b.x, b.z, SCORPION.knock, "glass_scorpion");
}

const glass_skink = entry("glass_skink", {
  def: {name: "Glass Skink", note: "A small glass lizard. It chimes one harp note. It breaks easily.", size: [0.5, 0.3], health: 4, speed: SKINK.stroll, glass: true,
    cap: 8, herd: [2, 4], weight: 0.3, danger: 0, blood: [0.8, 0.95, 0.85], drops: [["desert_glass", 1, 2, 0.8], ["fulgurite", 1, 1, 0.3]], snd: {idle: "ug_glass_skitter", hurt: "dg_shatter", die: "dg_shatter"}},
  model: () => [
    blk("body", "root", [0.22, 0.12, 0.5], [0, 0.17, 0], GLASS),
    deco("core", "body", [0.1, 0.06, 0.2], [0, 0, 0], CORE, {glow: true}),
    blk("head", "body", [0.2, 0.11, 0.2], [0, 0, -0.34], GLASS),
    ...pair("eye", "head", [0.04, 0.04, 0.03], [0.07, 0.03, -0.1], CORE, {glow: true}),
    tail("tail", "body", [0.1, 0.07, 0.5], [0, -0.01, 0.25], GLASS_DARK),
    ...legs4((n, sx, sz) => limb(n, "root", [0.05, 0.14, 0.05], [sx * 0.14, 0.14, sz * 0.17], GLASS_DARK)),
  ],
  ai(a) { chime(a); return grazer(a, SKINK); },
  anim(m, {set}) { trot(set, stride(m, 3, 0.6)); },
  death: (mobs, m) => shatter(mobs, m),
});

const glass_scorpion = entry("glass_scorpion", {
  def: {name: "Glass Scorpion", note: "A glass scorpion that pounces. Play its harp note to shatter it.",
    size: [0.9, 0.5], health: 12, speed: SCORPION.stroll, hostile: true, glass: true, danger: 2, cap: 5, herd: [1, 2], weight: 0.25, blood: [0.9, 0.85, 0.6],
    drops: [["desert_glass", 1, 3, 0.8], ["fulgurite", 1, 2, 0.5]], snd: {idle: "ug_glass_skitter", hurt: "dg_shatter", die: "dg_shatter"}},
  model: () => [
    blk("body", "root", [0.5, 0.2, 0.7], [0, 0.3, 0], AMBER),
    deco("core", "body", [0.24, 0.1, 0.3], [0, 0.02, 0.02], CORE, {glow: true}),
    blk("head", "body", [0.3, 0.16, 0.24], [0, 0, -0.46], AMBER),
    ...pair("eye", "head", [0.06, 0.06, 0.04], [0.08, 0.04, -0.13], CORE, {glow: true}),
    ...pair("claw", "head", [0.14, 0.1, 0.34], [0.28, -0.02, -0.2], GLASS_DARK),
    tail("tail1", "body", [0.12, 0.12, 0.4], [0, 0.04, 0.4], AMBER),
    tail("tail2", "tail1", [0.1, 0.1, 0.36], [0, 0, 0.4], AMBER),
    deco("sting", "tail2", [0.08, 0.1, 0.14], [0, -0.02, 0.36], CORE, {glow: true}),
    ...["F", "M", "B"].flatMap((n, i) => [-1, 1].map(s => limb(`leg${n}${s < 0 ? "L" : "R"}`, "root", [0.06, 0.3, 0.06], [s * 0.3, 0.28, (i - 1) * 0.24], GLASS_DARK))),
  ],
  ai(a) {
    const {m, dist, toP} = a;
    m.bst.dist = dist;
    chime(a);
    if ((m.state === "idle" || m.state === "walk") && dist < SCORPION.sight && dist > SCORPION.warn && !a.ctx.player.dead) { m.state = "walk"; steer(a, toP, SCORPION.hunt); return drive(a, {}); }
    return guardian(a, SCORPION);
  },
  anim(m, {set}) {
    const raised = m.state === "alert" ? -0.9 : -0.35;
    set("tail1", raised); set("tail2", raised * 1.4);
    const s = Math.sin(m.phase * 2.4) * Math.min(1, m.speedNow * 0.5);
    ["F", "M", "B"].forEach((n, i) => { const k = (i % 2 ? 1 : -1) * s * 0.7; set(`leg${n}L`, k, 0, -0.4); set(`leg${n}R`, -k, 0, 0.4); });
  },
  death: (mobs, m) => shatter(mobs, m, SCORPION.shards),
});

export const GLASS_KINDS = {glass_skink, glass_scorpion};
