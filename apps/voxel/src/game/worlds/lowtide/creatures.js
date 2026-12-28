/**
 * The first creatures of Low Tide, as enemy plug-in entries for enemies/index.js ({def, model, ai, anim, hurt}). Each one is fair and
 * readable: you can see what it will do before it does it.
 *
 * - Mudlark: a child-sized scavenger in stolen boots. It walks up, holds out a hand for a moment (the tell), takes one item from your pack
 *   and leaves one of its own (sometimes better), then runs. A hit makes it run at once. It never hurts you.
 * - The Moored: a drowned sailor chained to a mooring post on a wreck. It cannot go past the end of its chain, which is always drawn from
 *   the post to its waist; it raises its arms before it swings. Look for the chain before you look at the loot.
 * - Stiltwalker: a crab as tall as a house with a reef on its back. Slow, peaceful; it walks away if you hit it.
 * Spawn points come from the generator (features.js); the Moored's post is one block west of its spawn point.
 */
import * as THREE from "three";
import {part, blk, limb, stalk, touching, inRange, hurtPlayer, puff, say, go, warn, steer, drive, wander, heading} from "../../enemies/kit.js";
import {ITEM, items} from "../../items.js";

/**
 * The running game, set by the Low Tide runtime while you are in Low Tide (runtime.js): the Mudlark's swap needs the pack, which the
 * creature hooks of mobs.js do not carry. null elsewhere (the swap then does nothing).
 */
export const LINK = {game: null};

/** Mudlark: sight, approach speed, how close it comes, how long it holds out its hand, run speed and time, seconds before the same one swaps again. */
const MUDLARK = {sight: 12, speed: 2.6, reach: 1.7, offer: 1.3, run: 4.2, runFor: 7, again: 90, stroll: 1.1};
/** What a Mudlark leaves in return: [item key, count, weight]. Some of it is better than what it took. */
export const MUDLARK_GIFTS = [["torch", 4, 4], ["rope", 3, 3], ["berries", 4, 3], ["pebble", 8, 2], ["glow_stick", 2, 2], ["gnome_coin", 2, 2], ["copper_ingot", 1, 1.2],
  ["iron_ingot", 1, 0.8], ["lt_orange_fruit", 1, 1], ["lens", 1, 0.5], ["pail", 1, 0.4], ["trail_loaf", 1, 1.5]];
/** The Moored: chain length (blocks from its post), sight, speed, reach of its swing, wind-up seconds, damage, knock, seconds between swings. */
export const MOORED = {chain: 7, sight: 12, speed: 1.6, reach: 1.6, wind: 0.85, hitReach: 2.1, damage: 3, knock: 5, every: 1.6, rattle: 0.8};
/** Stiltwalker: home radius, walking speed, how long it walks off after a hit. */
const STILT = {radius: 40, speed: 0.8, offended: 6};

const UP = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3();

/** Near-pure function (uses Math.random). A random gift row by weight. @example MUDLARK_GIFTS.includes(pickGift()) // true */
export function pickGift() {
  let r = Math.random() * MUDLARK_GIFTS.reduce((s, g) => s + g[2], 0);
  for (const g of MUDLARK_GIFTS) { r -= g[2]; if (r <= 0) return g; }
  return MUDLARK_GIFTS[0];
}

/**
 * Command. The Mudlark's swap: takes one item from a random filled slot of the pack (not the one in your hand) and gives one gift.
 * @returns {string|null} what happened, for the toast, or null when the pack was empty
 */
function swap() {
  const g = LINK.game;
  if (!g || g.player.mode !== "survival") return null;
  const inv = g.inventory, filled = inv.slots.map((s, i) => s && i !== inv.selected ? i : -1).filter(i => i >= 0);
  if (!filled.length) return null;
  const slot = filled[Math.floor(Math.random() * filled.length)], took = items[inv.slots[slot].id].name;
  inv.takeOne(slot);
  const [key, n] = pickGift(), left = inv.add(ITEM[key], n);
  if (left > 0) g.drop(key, left, g.player.body.x, g.player.body.y + 1, g.player.body.z);
  return `A Mudlark took your ${took} and left ${n > 1 ? `${n} x ` : ""}${items[ITEM[key]].name}`;
}

const mudlark = {
  def: {name: "Mudlark", size: [0.5, 1.05], health: 6, speed: MUDLARK.speed, hostile: false, cap: 4, blood: [0.5, 0.42, 0.32],
    drops: [["gnome_coin", 1, 2, 0.5]], snd: {idle: "lt_mudlark", hurt: "lt_mudlark", die: "lt_mudlark"}},
  model: () => [
    limb("legL", "root", [0.16, 0.34, 0.16], [-0.09, 0.4, 0], "#4a3a2e"), blk("bootL", "legL", [0.24, 0.2, 0.34], [0, -0.3, -0.04], "#2a2018"),
    limb("legR", "root", [0.16, 0.34, 0.16], [0.09, 0.4, 0], "#4a3a2e"), blk("bootR", "legR", [0.24, 0.2, 0.34], [0, -0.3, -0.04], "#2a2018"),
    blk("body", "root", [0.4, 0.38, 0.26], [0, 0.6, 0], "#2f6a50"), blk("patch", "body", [0.12, 0.1, 0.02], [0.08, -0.06, -0.14], "#b0582a"),
    blk("sack", "body", [0.32, 0.3, 0.18], [0, 0.04, 0.2], "#9a8a62"),
    limb("armL", "body", [0.12, 0.34, 0.12], [-0.27, 0.16, 0], "#2f6a50"), blk("handL", "armL", [0.11, 0.1, 0.11], [0, -0.38, 0], "#d8b898"),
    limb("armR", "body", [0.12, 0.34, 0.12], [0.27, 0.16, 0], "#2f6a50"), blk("handR", "armR", [0.11, 0.1, 0.11], [0, -0.38, 0], "#d8b898"),
    blk("head", "body", [0.3, 0.28, 0.28], [0, 0.34, 0], "#d8b898"), blk("hat", "head", [0.32, 0.12, 0.3], [0, 0.17, 0.01], "#d9823a"),
    blk("eyeL", "head", [0.06, 0.06, 0.02], [-0.07, 0.02, -0.145], "#1a1410"), blk("eyeR", "head", [0.06, 0.06, 0.02], [0.07, 0.02, -0.145], "#1a1410"),
  ],
  ai(a) {
    const {m, toP} = a, T = MUDLARK, b = m.body;
    m.again = Math.max(0, (m.again ?? 0) - a.dt);
    if (m.state === "run") {
      steer(a, m.dir, T.run);
      if (m.timer <= 0) go(m, "idle", 1);
    } else if (m.state === "offer") {
      steer(a, toP, 0); a.face(toP);
      if (!touching(a, T.reach + 0.8)) go(m, "idle", 0.5);
      else if (m.timer <= 0) {
        const said = swap();
        if (said) { a.mobs.hooks.say(said); say(a, "lt_swap"); }
        m.again = T.again; m.dir = toP + Math.PI; go(m, "run", T.runFor);
      }
    } else if (m.again <= 0 && inRange(a, T.sight) && LINK.game?.player.mode === "survival") {
      if (touching(a, T.reach)) { go(m, "offer", T.offer); warn(m, T.offer); say(a, "lt_mudlark"); }
      else steer(a, toP, T.speed);
    } else {
      wander(a, 12, T.stroll, [1, 3]);
      a.idleSound(14);
    }
    if (b.y < -64) a.mobs.remove(m);
    return drive(a);
  },
  /** A hit sends it running at once. */
  hurt: (m, amount, fromX, fromZ) => { m.dir = heading(m.body.x - fromX, m.body.z - fromZ); m.state = "run"; m.timer = MUDLARK.runFor; m.again = MUDLARK.again; return amount; },
  anim(m, {set, swing}) {
    const offer = m.state === "offer";
    set("legL", swing * 0.9); set("legR", -swing * 0.9);
    set("armL", -swing * 0.7); set("armR", offer ? -1.5 : swing * 0.7); // the tell: one hand held out
    set("head", 0, offer ? Math.sin(m.age * 6) * 0.15 : 0);
  },
};

/**
 * Pure function. A point pulled back onto a circle round an anchor when it lies outside: the end of a chain.
 *
 * @param {number} x @param {number} z - the point
 * @param {number} ax @param {number} az - the anchor
 * @param {number} r - chain length
 * @returns {[number, number, boolean]} [x, z, whether it was pulled]
 * @example leash(10, 0, 0, 0, 7) // [7, 0, true]
 * @example leash(3, 4, 0, 0, 7) // [3, 4, false]
 */
export function leash(x, z, ax, az, r) {
  const dx = x - ax, dz = z - az, d = Math.hypot(dx, dz);
  return d <= r ? [x, z, false] : [ax + dx / d * r, az + dz / d * r, true];
}

const moored = {
  def: {name: "The Moored", size: [0.6, 1.85], health: 14, speed: MOORED.speed, hostile: true, cap: 12, blood: [0.4, 0.5, 0.45],
    drops: [["bone", 1, 2, 1], ["iron_ingot", 1, 1, 0.3], ["rope", 1, 3, 0.5]], snd: {idle: "lt_moored", hurt: "cr_undead_hurt", die: "cr_undead_die"}},
  model: () => [
    limb("legL", "root", [0.24, 0.76, 0.26], [-0.13, 0.78, 0], "#2e3648"), limb("legR", "root", [0.24, 0.76, 0.26], [0.13, 0.78, 0], "#2e3648"),
    blk("body", "root", [0.58, 0.68, 0.34], [0, 1.12, 0], "#2a3a5a"), blk("belt", "body", [0.6, 0.08, 0.36], [0, -0.28, 0], "#7a3a22"),
    blk("barnacleA", "body", [0.12, 0.1, 0.04], [-0.14, 0.12, -0.18], "#e6e0cc"), blk("barnacleB", "body", [0.08, 0.08, 0.04], [0.18, -0.08, -0.18], "#e6e0cc"),
    limb("armL", "body", [0.18, 0.64, 0.2], [-0.38, 0.28, 0], "#2a3a5a"), blk("handL", "armL", [0.16, 0.14, 0.18], [0, -0.7, 0], "#8aa08a"),
    limb("armR", "body", [0.18, 0.64, 0.2], [0.38, 0.28, 0], "#2a3a5a"), blk("handR", "armR", [0.16, 0.14, 0.18], [0, -0.7, 0], "#8aa08a"),
    blk("head", "body", [0.44, 0.42, 0.42], [0, 0.56, 0], "#8aa08a"), blk("cap", "head", [0.46, 0.1, 0.46], [0, 0.24, 0], "#1e2638"),
    blk("eyeL", "head", [0.1, 0.06, 0.03], [-0.1, 0.02, -0.215], "#cfe8d0", {glow: true}), blk("eyeR", "head", [0.1, 0.06, 0.03], [0.1, 0.02, -0.215], "#cfe8d0", {glow: true}),
    blk("weed", "head", [0.08, 0.2, 0.04], [0.16, -0.12, -0.2], "#3a7a4a"),
    stalk("chain", "root", [0.1, 1, 0.1], [0, 0.85, 0], "#8a4a2a"), // stretched to the post each frame (anim)
  ],
  ai(a) {
    const {m, toP, dt} = a, T = MOORED, b = m.body;
    m.anchor ??= [m.home[0] - 0.5, b.y + 0.5, m.home[1] + 0.5]; // the post: one block west of the spawn point, at deck height
    if (m.state === "wind") {
      steer(a, toP, 0); a.face(toP);
      if (m.timer <= 0) { if (touching(a, T.hitReach)) { hurtPlayer(a, T.damage, T.knock, "moored"); say(a, "cr_undead_attack"); } go(m, "chase", T.every); }
    } else if (inRange(a, T.sight) || (m.provoked > 0 && !a.ctx.player.dead)) {
      if (m.state !== "chase") { go(m, "chase", 0); say(a, "lt_moored"); }
      steer(a, toP, T.speed);
      if (touching(a, T.reach) && m.timer <= 0) { go(m, "wind", T.wind); warn(m, T.wind); }
    } else {
      if (m.state === "chase") go(m, "idle", 1);
      wander(a, T.chain - 1, 0.5, [2, 4]);
      a.idleSound(16);
    }
    drive(a);
    const [x, z, pulled] = leash(b.x, b.z, m.anchor[0], m.anchor[2], T.chain);
    if (pulled) { b.x = x; b.z = z; b.vx = b.vz = 0; m.strain = (m.strain ?? 0) + dt; if (m.strain > T.rattle) { m.strain = 0; say(a, "lt_chain"); } }
    return true;
  },
  anim(m, {set, swing, P, b}) {
    const up = m.state === "wind" ? 2.7 : 0;
    set("armL", up || 1.2 + Math.sin(m.age * 1.3) * 0.1); set("armR", up || 1.1 - swing * 0.4);
    set("legL", swing * 0.6); set("legR", -swing * 0.6); set("body", -0.12);
    if (!m.anchor || !P.chain) return;
    dir.set(m.anchor[0] - b.x, m.anchor[1] - (b.y + 0.85), m.anchor[2] - b.z).applyAxisAngle(UP, -m.yaw); // into the model's frame
    const len = dir.length();
    P.chain.quaternion.setFromUnitVectors(UP, dir.normalize()); P.chain.scale.set(1, Math.max(0.01, len), 1);
  },
};

const stiltwalker = {
  def: {name: "Stiltwalker", size: [2.6, 6.2], health: 90, speed: STILT.speed, hostile: false, cap: 2, blood: [0.6, 0.4, 0.3],
    drops: [["lt_bone_coral", 2, 5, 1], ["lt_weed", 1, 3, 0.6]], snd: {idle: "lt_stilt", hurt: "lt_stilt", die: "lt_stilt"}},
  model: () => {
    const legs = [];
    for (const [i, side] of [[0, -1], [1, -1], [2, -1], [3, -1], [0, 1], [1, 1], [2, 1], [3, 1]]) {
      const z = -0.9 + i * 0.6, name = `leg${side < 0 ? "L" : "R"}${i}`;
      legs.push(part(`${name}u`, "body", [1.7, 0.22, 0.22], [side * 1.2, 0, z], [side * 0.85, 0, 0], "#b0582a", {rot: [0, 0, side * 0.5]}));
      legs.push(part(`${name}d`, `${name}u`, [0.22, 5.6, 0.22], [side * 1.7, 0, 0], [0, -2.8, 0], "#8a4422", {rot: [0, 0, -side * 0.5]}));
    }
    return [
      blk("body", "root", [2.6, 1.0, 2.4], [0, 4.9, 0], "#c86a34"), blk("belly", "body", [2.2, 0.2, 2.0], [0, -0.55, 0], "#e6c8a0"),
      blk("eyeL", "body", [0.16, 0.4, 0.16], [-0.5, 0.65, -1.15], "#1a1410"), blk("eyeR", "body", [0.16, 0.4, 0.16], [0.5, 0.65, -1.15], "#1a1410"),
      limb("clawL", "body", [0.4, 1.4, 0.4], [-0.9, -0.2, -1.3], "#c86a34", {rot: [0.6, 0, 0]}), blk("pincerL", "clawL", [0.55, 0.5, 0.6], [0, -1.5, 0], "#e08a4a"),
      limb("clawR", "body", [0.4, 1.4, 0.4], [0.9, -0.2, -1.3], "#c86a34", {rot: [0.6, 0, 0]}), blk("pincerR", "clawR", [0.55, 0.5, 0.6], [0, -1.5, 0], "#e08a4a"),
      // the reef on its back: bone coral, green weed, an orange sponge
      blk("reef", "body", [2.2, 0.5, 2.0], [0, 0.75, 0], "#ece6d6"), blk("coralA", "reef", [0.3, 0.9, 0.3], [-0.6, 0.65, 0.4], "#f0ece0"), blk("coralB", "reef", [0.3, 0.6, 0.3], [0.5, 0.5, -0.3], "#f0ece0"),
      blk("coralC", "reef", [0.5, 0.3, 0.3], [0.5, 0.8, -0.3], "#f0ece0"), blk("weedA", "reef", [0.2, 0.7, 0.2], [0.1, 0.55, 0.6], "#3a7a4a"), blk("weedB", "reef", [0.2, 0.5, 0.2], [-0.2, 0.45, -0.6], "#3a7a4a"),
      blk("sponge", "reef", [0.5, 0.4, 0.5], [0.7, 0.4, 0.6], "#d9823a"),
      ...legs,
    ];
  },
  ai(a) {
    const {m} = a;
    if (m.state === "offended") { steer(a, m.dir, STILT.speed * 1.5); if (m.timer <= 0) go(m, "idle", 2); }
    else { wander(a, STILT.radius, STILT.speed, [3, 5]); a.idleSound(20); }
    return drive(a, {step: 1.1});
  },
  /** A hit: it turns away and walks off for a while. */
  hurt: (m, amount, fromX, fromZ) => { m.dir = heading(m.body.x - fromX, m.body.z - fromZ); m.state = "offended"; m.timer = STILT.offended; return amount; },
  anim(m, {set}) {
    for (let i = 0; i < 4; i++) for (const side of ["L", "R"]) {
      const ph = m.phase * 0.6 + i * 1.6 + (side === "L" ? 0 : Math.PI), lift = Math.max(0, Math.sin(ph)) * 0.25;
      set(`leg${side}${i}u`, Math.cos(ph) * 0.18, 0, (side === "L" ? -1 : 1) * (0.5 + lift));
    }
    set("clawL", 0.6 + Math.sin(m.age * 0.7) * 0.08); set("clawR", 0.6 + Math.sin(m.age * 0.7 + 1) * 0.08);
  },
};

export const LOWTIDE_ENEMIES = {lt_mudlark: mudlark, lt_moored: moored, lt_stiltwalker: stiltwalker};
