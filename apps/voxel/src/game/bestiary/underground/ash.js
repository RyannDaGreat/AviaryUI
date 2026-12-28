/**
 * The creatures of the Ash Dunes (deep/biomes/ash_dunes.js, agents/plans/underground_biomes.md U1): the ash ox, a shaggy herd animal that grazes
 * the ashbloom, and the dune worm, which runs under the ash toward you, rumbles, and breaches. Both have one habit you notice: the herd scatters
 * when the ground rumbles, and the worm leaves a line of rising ash dust that runs at you.
 *
 * The worm's hazard and its counter: while it is buried its body lies under the surface (nothing can hit it, nothing it touches) and runs only
 * under ash blocks. When it has run to the front of you it stops and the ground rumbles for a second (the tell: dust, a low roar). Then it breaches
 * where it stood, and hurts you if you are still within reach AND standing on ash. Side step the spot, or stand on rock (basalt, stone, any
 * block that is not ash): it cannot run under rock or break through it, so its line stops at the edge.
 */
import {blk, limb, deco, tail, pair, eyes, legs4, trot, stride, entry, grazer, go, drive, say, warn, hurtPlayer, power, heading} from "../kit.js";
import {frontSpot} from "../../enemies/kit.js";
import {move} from "../schema.js";
import {isAshId, surfaceUnder} from "./ground.js";
import {stormAt} from "../../deep/biomes/ash_storm.js";

/* ---------- ash ox ---------- */

const OX_HIDE = "#8b8782", OX_SHAG = "#74706b", OX_PALE = "#a39f98", OX_HORN = "#d9d3c4", OX_DARK = "#3c3a38";
/** The ox's herd and how it moves: shy distance, roam round the herd, stroll and run speeds (blocks per second), rest and call periods. */
const OX = {shy: 10, roam: 14, stroll: 1.1, run: 5.4, rest: [3, 5], zigzag: 0.15, call: 28};

const ash_ox = entry("ash_ox", {
  def: {name: "Ash Ox", note: "A shaggy grey ox grazing ashbloom. It scatters when the ground rumbles.", size: [1.0, 1.6], health: 26, speed: 1.4, cap: 10,
    herd: [3, 6], weight: 0.4, step: 0.9, blood: [0.6, 0.58, 0.55],
    drops: [["chop", 2, 3, 1], ["ox_horn", 1, 2, 0.9], ["hide", 1, 1, 0.5]], snd: {idle: "ug_ox_low", hurt: "bst_hurt_big", die: "bst_die_big"},
    buddy: {element: "stone", rarity: 2, catch: 0.45, size: "large", moves: [move("horn_ram", "Horn Ram", "stone", 5, "melee"), move("ash_kick", "Ash Kick", "stone", 3, "area")]}},
  model: () => [
    ...legs4((n, sx, sz) => limb(n, "root", [0.24, 0.85, 0.24], [sx * 0.3, 0.85, sz * 0.58], OX_SHAG)),
    ...legs4((n) => deco(`hoof${n}`, n, [0.27, 0.12, 0.27], [0, -0.8, 0], OX_DARK)),
    blk("body", "root", [0.95, 0.8, 1.75], [0, 1.2, 0], OX_HIDE),
    deco("skirt", "body", [1.0, 0.45, 1.55], [0, -0.3, 0], OX_SHAG), deco("hump", "body", [0.74, 0.38, 0.7], [0, 0.52, -0.38], OX_PALE),
    deco("mane", "body", [0.8, 0.3, 0.5], [0, 0.3, -0.75], OX_SHAG),
    blk("head", "body", [0.55, 0.55, 0.62], [0, 0.04, -1.15], OX_HIDE),
    deco("muzzle", "head", [0.4, 0.3, 0.3], [0, -0.12, -0.4], OX_PALE), deco("nostrils", "head", [0.3, 0.06, 0.06], [0, -0.06, -0.56], OX_DARK),
    ...pair("horn", "head", [0.1, 0.1, 0.46], [0.36, 0.2, 0], OX_HORN, {rot: [0, 0, 0.45]}), ...pair("tip", "head", [0.08, 0.3, 0.08], [0.5, 0.3, -0.18], OX_HORN),
    ...pair("ear", "head", [0.2, 0.08, 0.14], [0.3, 0.1, 0.22], OX_SHAG),
    ...eyes("head", 0.17, 0.08, -0.3, 0.07),
    limb("tail", "body", [0.1, 0.7, 0.1], [0, 0.3, 0.88], OX_SHAG), deco("tuft", "tail", [0.16, 0.22, 0.16], [0, -0.7, 0], OX_DARK),
  ],
  ai: a => grazer(a, OX),
  anim(m, {set}) {
    trot(set, stride(m, 0.55, 0.2));
    set("head", m.state === "graze" ? 0.55 + Math.sin(m.age * 3) * 0.1 : Math.sin(m.age * 0.9 + m.id) * 0.05);
    set("tail", -0.15, 0, Math.sin(m.age * 2.2 + m.id) * 0.3);
  },
});

/* ---------- dune worm ---------- */

/**
 * The worm's numbers. Distances in blocks, times in seconds, speeds in blocks per second. `sight`: it senses you on ash from this far. `ring`: the
 * distance in front of you where it stops. `arc`: the largest turn (radians per step) of that stop point round toward the front of your view.
 * `rumble`: the tell before the breach. `reach`: how near to the breach spot you must be to be hurt. `sink`: how far under the surface it runs.
 * `climb`, `drop`: how far (blocks) the ash surface may rise or fall between two steps (the dunes are stepped; it runs under the ash, so it goes through the steps). `ripple`: seconds between dust puffs of its line.
 */
/** In a storm the worm senses you from this much farther and runs this much faster (at full strength; scaled by the storm). */
const STORM_SIGHT = 0.6, STORM_SPEED = 0.3;
const WORM = {sight: 26, speed: 3.6, roam: 1.4, ring: 2.0, arc: 0.04, rumble: 1.0, rise: 0.35, exposed: 2.2, dive: 0.5, cooldown: 4, reach: 3.0, damage: 6, knock: 7, sink: 1.3, climb: 3, drop: 8, ripple: 0.07, rumbleBursts: 0.12};
/** The dust of the ripple line and of the breach (linear rgb), and the size of a puff. */
const ASH_DUST = [0.66, 0.64, 0.6], DUST_SIZE = 0.14, BREACH_DUST = 22;
/** Body height (blocks) while it is buried: too short to touch the player standing above it. Its full height is def.size[1]. */
const BURIED_HEIGHT = 0.2;

const WORM_SKIN = "#a89c8c", WORM_DARK = "#80756a", WORM_PALE = "#d2c8b6", WORM_MAW = "#4a2a26", WORM_FANG = "#efe6d2";
/** The segments after the head: [name, parent, length, width]. Each hangs from the back of the one before it. */
const SEGMENTS = [["s1", "head", 1.25, 0.78], ["s2", "s1", 1.2, 0.7], ["s3", "s2", 1.1, 0.6], ["s4", "s3", 1.0, 0.46]];

/**
 * Query. Whether the player stands on ash (the surface under their feet is ash or grey ash): the only ground the worm can break through.
 *
 * @param {{mobs: {world: object}, ctx: {player: {x: number, y: number, z: number}}}} a - an AI step
 * @returns {boolean}
 */
const playerOnAsh = a => { const p = a.ctx.player, s = surfaceUnder(a.mobs.world, p.x, p.y + 0.3, p.z); return !!s && isAshId(s.id); };

/**
 * Command. Leaves a puff of dust at the worm's place now and then: the ripple line. Call each step while it runs.
 *
 * @param {object} a - an AI step @param {number} every - seconds between puffs
 */
function ripple(a, every) {
  const {m, dt, mobs} = a, b = m.body, S = m.bst;
  S.ripT -= dt;
  if (S.ripT > 0) return;
  S.ripT = every;
  for (const side of [-0.3, 0.3]) mobs.hooks.particles.add([b.x - Math.cos(m.yaw) * side, S.floorY + 0.05, b.z + Math.sin(m.yaw) * side], [(Math.random() - 0.5) * 0.3, 0.35, (Math.random() - 0.5) * 0.3], ASH_DUST, DUST_SIZE, 1.3, 0.1);
}

/** The turns (radians) from its heading that a buried worm tries when ash is not the ground ahead (a pit, a rock): straight on, then to either side, then more sharply. */
const DETOURS = [0, 0.7, -0.7, 1.4, -1.4];

/**
 * Command. Runs the buried body one step along heading `yaw`, or the nearest detour from it (DETOURS), if the cell there has ash under it and is
 * no cliff; returns whether it moved.
 *
 * @param {object} a - an AI step @param {number} yaw - heading (0 faces -z) @param {number} speed - blocks per second
 * @returns {boolean}
 */
function runUnder(a, yaw, speed) {
  const {m, dt, mobs} = a, b = m.body, S = m.bst, step = speed * dt;
  for (const turn of DETOURS) {
    const way = yaw + turn, nx = b.x - Math.sin(way) * step, nz = b.z - Math.cos(way) * step, s = surfaceUnder(mobs.world, nx, S.floorY + WORM.climb, nz, WORM.climb + WORM.drop);
    if (!s || !isAshId(s.id)) continue;
    b.x = nx; b.z = nz; S.floorY = s.y; a.face(way);
    return true;
  }
  return false;
}

/** Command. Puffs of dust at a ground spot: `n` of them thrown up. */
const dustAt = (a, x, y, z, n, speed) => a.mobs.hooks.particles.burst([x, y, z], ASH_DUST, n, speed, DUST_SIZE, 0.8, 3);

/**
 * Command. One AI step of the dune worm. States: "buried" (runs under the ash: at you when you stand on ash, else wandering), "rumble" (the tell:
 * still, dust and a roar), "breach" (rises where it stood; hurts you once if you are in reach on ash), "exposed" (out and open to blows), "dive".
 *
 * @param {object} a - an AI step (bestiary/kit.js entry)
 * @returns {true}
 */
function wormAi(a) {
  const {m, dt, mobs, ctx} = a, b = m.body, p = ctx.player, S = m.bst, full = m.def.size[1];
  if (S.floorY === undefined) { // the first step: a worm that did not start on ash has nowhere to run, so it goes (nothing is hidden here: spawning picked a bad cell)
    const s = surfaceUnder(mobs.world, b.x, b.y + 1, b.z);
    if (!s || !isAshId(s.id)) { mobs.remove(m); return true; }
    S.floorY = s.y; S.cool = WORM.cooldown / 2; S.ripT = 0; go(m, "buried", 0);
  }
  S.cool = Math.max(0, S.cool - dt);
  const storm = stormAt(Date.now() / 1000); // the worms hear a storm of the wall clock (the same one ash_storm.js blows)
  const buried = m.state === "buried" || m.state === "rumble";
  if (m.state === "buried") {
    b.noclip = true; b.h = BURIED_HEIGHT;
    if (!p.dead && a.dist < WORM.sight * (1 + STORM_SIGHT * storm) && playerOnAsh(a)) {
      const t = frontSpot(p, heading(b.x - p.x, b.z - p.z), WORM.ring, WORM.arc), d = Math.hypot(t.x - b.x, t.z - b.z);
      if (d > 0.5) { if (runUnder(a, heading(t.x - b.x, t.z - b.z), Math.min(WORM.speed * (1 + STORM_SPEED * storm), d * 3))) ripple(a, WORM.ripple); }
      else if (S.cool <= 0) { go(m, "rumble", WORM.rumble); warn(m, WORM.rumble); S.burstT = 0; say(a, "ug_worm_rumble"); }
    } else {
      if (m.timer <= 0) { m.dir = Math.random() * Math.PI * 2; m.timer = 2 + Math.random() * 3; }
      if (runUnder(a, m.dir, WORM.roam)) ripple(a, WORM.ripple * 2); else m.timer = 0;
    }
  } else if (m.state === "rumble") {
    S.burstT -= dt;
    if (S.burstT <= 0) { S.burstT = WORM.rumbleBursts; dustAt(a, b.x, S.floorY + 0.1, b.z, 4, 1.4); }
    if (m.timer <= 0) { // it breaches where it stood: you are hurt only if you stayed on ash within reach
      go(m, "breach", WORM.rise); dustAt(a, b.x, S.floorY + 0.2, b.z, BREACH_DUST, 3); say(a, "ug_worm_burst");
      if (!p.dead && Math.hypot(p.x - b.x, p.z - b.z) < WORM.reach && Math.abs(p.y - S.floorY) < 2.6 && playerOnAsh(a)) hurtPlayer(a, WORM.damage * power(m), WORM.knock, "dune_worm");
    }
  } else if (m.state === "breach") {
    b.h = full; if (m.timer <= 0) go(m, "exposed", WORM.exposed);
  } else if (m.state === "exposed") {
    b.noclip = false; a.face(heading(p.x - b.x, p.z - b.z));
    const s = surfaceUnder(mobs.world, b.x, b.y + 1, b.z); if (s) S.floorY = s.y;
    if (m.timer <= 0) go(m, "dive", WORM.dive);
  } else if (m.state === "dive") {
    b.noclip = true; if (m.timer <= 0) { go(m, "buried", 0); S.cool = WORM.cooldown; b.h = BURIED_HEIGHT; }
  }
  // height: buried under the surface, rising in the breach, out while exposed, sinking in the dive
  const out = m.state === "exposed" ? 1 : m.state === "breach" ? 1 - m.timer / WORM.rise : m.state === "dive" ? m.timer / WORM.dive : 0;
  if (b.noclip) { b.vx = b.vz = b.vy = 0; b.y = S.floorY - WORM.sink * (1 - out); }
  if (buried) b.vx = b.vz = 0;
  return drive(a, {noclip: b.noclip, gravity: b.noclip ? 0 : undefined, jump: 0});
}

const dune_worm = entry("dune_worm", {
  def: {name: "Dune Worm", note: "Tunnels under ash toward you, trailing dust. Stand on rock.",
    size: [0.8, 0.9], health: 24, speed: 3.6, hostile: true, danger: 3, cap: 3, weight: 0.6, blood: [0.7, 0.66, 0.6],
    drops: [["chop", 1, 2, 0.7], ["bone", 1, 2, 0.5]], snd: {idle: "ug_worm_rumble", hurt: "bst_hurt_big", die: "bst_die_big"},
    buddy: {element: "stone", rarity: 3, catch: 0.3, size: "large", moves: [move("breach", "Breach", "stone", 6, "area"), move("grind", "Grind", "stone", 4, "melee")]}},
  model: () => [
    blk("head", "root", [0.82, 0.82, 1.0], [0, 0.45, -2.6], WORM_SKIN),
    deco("maw", "head", [0.5, 0.5, 0.1], [0, 0, -0.5], WORM_MAW), ...pair("fang", "head", [0.07, 0.07, 0.22], [0.22, 0.12, -0.56], WORM_FANG), ...pair("fangLow", "head", [0.07, 0.07, 0.22], [0.22, -0.12, -0.56], WORM_FANG),
    deco("crest", "head", [0.5, 0.12, 0.8], [0, 0.46, 0.05], WORM_DARK), ...eyes("head", 0.28, 0.22, -0.46, 0.06),
    ...SEGMENTS.flatMap(([name, parent, length, width], i) => [
      tail(name, parent, [width, width * 0.96, length], [0, 0, i === 0 ? 0.5 : SEGMENTS[i - 1][2]], WORM_SKIN),
      deco(`${name}band`, name, [width + 0.04, width + 0.04, 0.12], [0, 0, length * 0.3], WORM_PALE), deco(`${name}back`, name, [width * 0.5, 0.1, length * 0.8], [0, width / 2 + 0.03, length / 2], WORM_DARK),
    ]),
  ],
  ai: wormAi,
  anim(m, {g, set}) {
    const hidden = m.state === "buried" || m.state === "rumble", rise = m.state === "breach" ? 1 - m.timer / WORM.rise : m.state === "dive" ? m.timer / WORM.dive : 1;
    if (hidden) g.scale.setScalar(0.001); // under the ash: nothing to see but the dust
    const up = m.state === "exposed" || m.state === "breach" || m.state === "dive" ? 1 : 0, sway = Math.sin(m.age * 3 + m.id);
    set("head", -0.7 * up * rise + sway * 0.06, sway * 0.15);
    set("s1", 0.5 * up * rise, Math.sin(m.age * 3 + 1 + m.id) * 0.3); set("s2", 0.1 * up, Math.sin(m.age * 3 + 2 + m.id) * 0.3);
    set("s3", -0.3 * up, Math.sin(m.age * 3 + 3 + m.id) * 0.3); set("s4", -0.2 * up, Math.sin(m.age * 3 + 4 + m.id) * 0.35);
  },
});


export const ASH_KINDS = {ash_ox, dune_worm};
