/**
 * The creatures of the Lava Delta (deep/biomes/lava_delta.js, agents/plans/underground_biomes.md U5): the fire minnow, a glowing school that
 * cruises the lava channels and runs them at dawn, and the magma eel, which follows the school and the wake of a player on a bank, shows itself
 * under the glow, and leaps from the lava at the bank. Both are fireproof and swim lava.
 *
 * The eel's hazard and its counters: it only strikes a player who stands on a bank within BANK blocks of lava that lies in front of them, and
 * never from behind. Its wake and a hiss come first (the tell, a second). The counters are to keep BANK blocks back from the lava, to wear heat
 * gear (the bite is fire damage, tag "magma_eel", see armor/wear.js), or to look at the lava and step back when the seams under the glow brighten.
 */
import {blk, tail, deco, pair, eyes, entry, go, warn, say, steer, drive, hurtPlayer, touching, power, heading, glowLevel} from "../kit.js";
import {move} from "../schema.js";
import {lavaSwim, bankSpot, schoolRuns} from "./lava.js";
import {lavaAt} from "./ground.js";

/** The gravity of mobs (enemies/kit.js GRAVITY) and how far past the player's feet height (blocks) a leap aims, so it reaches the body. */
const GRAVITY = 26, LEAP_MARGIN = 0.9;
/**
 * The eel's numbers. Distances in blocks, times in seconds. `sight`: it notices a player on a bank from this far (more at the dawn run, `runSight`
 * times more). `bank`: how far from the lava a player is in reach of it. `rise`: how far above the lava it can still leap. `cone`: how far off the
 * player's facing the lava may lie (radians). `tell`: the wind-up. `scan`: how often it looks for a leap point. `swim`/`runSwim`: cruise and stalk speeds (the run adds).
 */
const EEL = {sight: 26, runSight: 0.5, bank: 3, rise: 6, cone: 1.3, tell: 1.0, scan: 0.3, swim: 1.6, stalk: 3.4, runSwim: 0.8, leap: 1.2, damage: 7, knock: 6, land: 1.2, cooldown: 5, depth: [0.4, 1.2], roam: 12, turn: 3, sounds: {tell: "ug_eel_hiss", leap: "ug_eel_breach"}};
/** The minnow's numbers: cruise speed, how much faster at the dawn run, roam radius round home. */
const MINNOW = {speed: 1.3, run: 1.4, roam: 14, depth: [0.2, 1.0], turn: 2};
/** Glow of an eel's seams: resting, and the most the tell adds. A minnow glows at its build brightness. */
const SEAM_REST = 0.8, SEAM_TELL = 0.9;
/** Embers a leaping eel sheds, and the steam of a tell (linear rgb). */
const EMBER = [1, 0.55, 0.18], STEAM = [0.9, 0.75, 0.6];

const EEL_SKIN = "#2a2224", EEL_BACK = "#3a2d2e", EEL_SEAM = "#ff7a22", EEL_EYE = "#ffd36a", EEL_FIN = "#4a3a3c";
/** The eel's body after the head: [name, parent, length, width]. */
const EEL_SEGS = [["s1", "head", 1.1, 0.62], ["s2", "s1", 1.1, 0.56], ["s3", "s2", 1.0, 0.48], ["s4", "s3", 1.0, 0.38], ["s5", "s4", 0.9, 0.26]];

/**
 * Command. One AI step of a lava lunger (the magma eel here, the Lava Skate of the Lava Lakes in skate.js): `T` its numbers (EEL has the keys), `tag` the hurt cause (armor/wear.js HEAT_CAUSES). States: "walk" (cruises the lava round its home), "stalk" (swims to the lava cell in front of the player's
 * bank), "tell" (still under the glow, seams bright, wake and hiss), "leap" (out of the lava at the player; hurts once, then back under).
 *
 * @param {object} a - an AI step (bestiary/kit.js entry) @param {object} T - numbers: EEL's keys, plus `sounds: {tell, leap}` @param {string} tag
 * @returns {true}
 */
export function lungeAi(a, T, tag) {
  const {m, dt, mobs, ctx} = a, b = m.body, p = ctx.player, S = m.bst, run = schoolRuns(ctx.timeOfDay);
  S.cool = Math.max(0, (S.cool ?? 0) - dt); S.scan = (S.scan ?? 0) - dt;
  const sight = T.sight * (1 + run * T.runSight), swim = T.swim + run * T.runSwim, stalk = T.stalk + run * T.runSwim;
  if (m.state === "leap") {
    if (!S.hit && touching(a, 1.2, 2.2)) { S.hit = true; hurtPlayer(a, T.damage * power(m), T.knock, tag); }
    S.air = S.air || b.vy > 0;
    if (m.timer <= 0 || (S.air && b.vy < 0 && lavaAt(mobs.world, b.x, b.y + b.h * 0.5, b.z))) { go(m, "walk", 0); S.cool = T.cooldown; } // back under the glow
    return drive(a, {jump: 0});
  }
  if (S.scan <= 0 && a.dist < sight && !p.dead) { // looks for the lava cell in front of the player's bank
    S.scan = T.scan;
    S.spot = bankSpot(mobs.world, p, T.bank, T.rise, T.cone);
    if (S.spot && S.cool <= 0 && m.state !== "stalk" && m.state !== "tell") go(m, "stalk", 0);
    if (!S.spot && m.state === "stalk") { go(m, "walk", 0); S.cool = T.cooldown / 2; }
  }
  if (m.state === "stalk" && S.spot) {
    const dx = S.spot.x - b.x, dz = S.spot.z - b.z, d = Math.hypot(dx, dz);
    if (d < 1.2) { go(m, "tell", T.tell); warn(m, T.tell); say(a, T.sounds.tell); }
    else { steer(a, heading(dx, dz), Math.min(stalk, d * 3), {fly: true}); m.bst.swimY = S.spot.y - b.h * 0.6; b.vy += (m.bst.swimY - b.y) * dt * 4; return drive(a, {gravity: 0, jump: 0, drag: 0.5}); }
  }
  if (m.state === "tell") {
    a.face(a.toP); steer(a, 0, 0, {fly: true, face: false});
    if (Math.random() < dt * 14) mobs.hooks.particles.add([b.x + (Math.random() - 0.5) * 0.8, S.spot?.y ?? b.y + 0.5, b.z + (Math.random() - 0.5) * 0.8], [0, 0.9, 0], STEAM, 0.12, 0.9, -0.3);
    if (m.timer <= 0) {
      const dy = Math.max(0, p.y - b.y) + LEAP_MARGIN, vy = Math.sqrt(2 * GRAVITY * dy), flight = vy / GRAVITY, d = Math.hypot(p.x - b.x, p.z - b.z);
      if (d > T.bank + 1 || p.dead) { go(m, "walk", 0); S.cool = T.cooldown / 2; } // the player stepped back: nothing to leap at
      else {
        go(m, "leap", flight * 2 + T.land); S.hit = false; S.air = false; b.vy = vy; b.vx = (p.x - b.x) / flight; b.vz = (p.z - b.z) / flight; b.onGround = false;
        mobs.hooks.particles.burst([b.x, b.y + 0.6, b.z], EMBER, 16, 2.4, 0.12, 0.8, 4); say(a, T.sounds.leap);
      }
    }
    return drive(a, {gravity: 0, jump: 0, drag: 2});
  }
  return lavaSwim(a, {speed: swim, roam: T.roam, depth: T.depth, turn: T.turn});
}

/** The magma eel's AI: the lunge with the eel's numbers. */
const eelAi = a => lungeAi(a, EEL, "magma_eel");

const fire_minnow = entry("fire_minnow", {
  def: {name: "Fire Minnow", note: "Small glowing fish that school in lava channels. Eels follow them.", size: [0.4, 0.3], health: 4, speed: 1.3, cap: 18,
    herd: [10, 16], swim: true, fireproof: true, blood: [1, 0.55, 0.2], weight: 0.1, drops: [["glow_dust", 1, 1, 0.4]], snd: {idle: "ug_minnow_sizzle", hurt: "bst_hurt_small", die: "bst_die_small"},
    buddy: {element: "fire", rarity: 1, catch: 0.7, size: "tiny", moves: [move("ember_nip", "Ember Nip", "fire", 2, "melee")]}},
  model: () => [
    blk("body", "root", [0.22, 0.2, 0.5], [0, 0.18, 0], "#ff7a24", {glow: true}),
    deco("back", "body", [0.1, 0.06, 0.4], [0, 0.12, 0], "#ffb347", {glow: true}),
    tail("tail", "body", [0.04, 0.2, 0.22], [0, 0, 0.25], "#ff5a14", {glow: true}),
    ...pair("fin", "body", [0.12, 0.04, 0.1], [0.14, -0.04, 0.02], "#ffb347", {glow: true}),
    ...eyes("body", 0.08, 0.04, -0.23, 0.04, "#2a1008"),
  ],
  ai: a => { const run = schoolRuns(a.ctx.timeOfDay); return lavaSwim(a, {...MINNOW, speed: MINNOW.speed * (1 + run * MINNOW.run)}); },
  anim(m, {set}) { set("tail", 0, Math.sin(m.age * (8 + m.speedNow * 4) + m.id) * 0.6); },
});

const magma_eel = entry("magma_eel", {
  def: {name: "Magma Eel", note: "Swims lava after minnows. Keep three blocks back or wear heat gear.",
    size: [0.8, 0.7], health: 30, speed: 2, hostile: true, danger: 4, cap: 3, swim: true, fireproof: true, lit: true, blood: [1, 0.5, 0.15], weight: 0.5,
    drops: [["eel_scale", 1, 3, 0.9], ["chop", 1, 1, 0.5]], snd: {idle: "ug_eel_hiss", hurt: "bst_hurt_big", die: "bst_die_big"},
    buddy: {element: "fire", rarity: 3, catch: 0.3, size: "large", moves: [move("lava_leap", "Lava Leap", "fire", 6, "melee"), move("seam_flare", "Seam Flare", "fire", 3, "area")]}},
  model: () => [
    blk("head", "root", [0.6, 0.5, 0.8], [0, 0.45, -2.2], EEL_SKIN),
    deco("jaw", "head", [0.46, 0.12, 0.5], [0, -0.22, -0.2], EEL_BACK), ...eyes("head", 0.2, 0.1, -0.4, 0.07, EEL_EYE),
    deco("crown", "head", [0.3, 0.1, 0.5], [0, 0.28, 0.05], EEL_FIN), ...pair("whisker", "head", [0.04, 0.04, 0.4], [0.3, -0.12, -0.35], EEL_FIN),
    ...EEL_SEGS.flatMap(([name, parent, length, width], i) => [
      tail(name, parent, [width, width * 0.9, length], [0, 0, i === 0 ? 0.4 : EEL_SEGS[i - 1][2]], i % 2 ? EEL_BACK : EEL_SKIN),
      deco(`${name}fin`, name, [0.06, width * 0.5, length * 0.9], [0, width * 0.7, length / 2], EEL_FIN),
      blk(`${name}seam`, name, [width + 0.04, 0.07, length * 0.5], [0, width * 0.05, length / 2], EEL_SEAM, {glow: true, deco: true}),
    ]),
  ],
  ai: eelAi,
  anim(m, {set}) {
    const swim = Math.sin(m.age * 4 + m.id) * 0.3, leaping = m.state === "leap";
    set("head", leaping ? -0.5 : 0, swim * 0.5); EEL_SEGS.forEach(([name], i) => set(name, 0, swim * (0.6 + i * 0.25) * (i % 2 ? -1 : 1)));
    glowLevel(m, SEAM_REST + (m.tell > 0 ? SEAM_TELL * (1 - m.tell / m.tellMax) : 0)); // the seams brighten through the tell
  },
});

export const DELTA_KINDS = {fire_minnow, magma_eel};
