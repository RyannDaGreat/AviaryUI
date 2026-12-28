/**
 * The creatures of the Root Mat (agents/plans/underground_biomes.md F2, in the Flooded Deep): a low cavern under a roof of woven surface roots.
 *
 *  - litter beetle: a small herd grazer with a leaf-flecked shell. It runs from a root snare and from a mudmaw (reaction rows in reactions.js) and from loud sounds.
 *  - root snare: a knot of roots on the floor. Dormant it is a low lump, half buried; it never walks. When you come within 2.5 blocks the roots twitch,
 *    soil puffs and wood creaks for a second (the tell, with the sap knots brightening). Then the knot snaps closed over a 1.5 block radius: damage 3
 *    to you if you are still in reach, and it holds you in place for a second. Step back at the creak and it snaps shut on nothing. Then it rests open to blows.
 */
import {blk, limb, deco, pair, part, legs4, trot, stride, entry, grazer, go, warn, say, drive, hurtPlayer, power, glowLevel} from "../kit.js";
import {progress} from "../../enemies/kit.js";
import {move} from "../schema.js";

/* ---------- numbers ---------- */

/** The beetle's herd and how it moves (bestiary/kit.js grazer): shy distance, roam round the herd, stroll and run speeds (blocks per second), rest periods, flee weave, call period. */
export const BEETLE = {shy: 5, roam: 8, stroll: 0.7, run: 3.2, rest: [2, 4], zigzag: 0.3, call: 22};

/**
 * The snare's numbers. Distances in blocks, times in seconds. `trigger`: it twitches when you are this near (horizontal) and within `dy` in height;
 * `slack`: the twitch is dropped when you get this much farther than `trigger`. `tell`: the twitch before the snap (at least 0.8 s). `snap`: how long it
 * takes to close. `reach`: the radius it closes over: you are hurt only inside it (less than `trigger`, so a step back dodges). `hold`: seconds it holds you.
 * `holdPush`: the most it moves you back to your place in one step; `draw`: how far toward its middle it pulls you at the snap. `rest`: seconds open to
 * blows afterwards, `restHit`: damage taken then (times); `cooldown`: seconds before it can twitch again. `puffEvery`, `puffs`: seconds between soil puffs
 * of the twitch, and how many each time.
 */
export const SNARE = {trigger: 2.5, slack: 1, dy: 1.8, tell: 1, snap: 0.25, reach: 1.5, damage: 3, hold: 1, holdPush: 0.5, draw: 0.4, rest: 3, restHit: 1.5, cooldown: 2, puffEvery: 0.12, puffs: 3};
/** The states a snare has; anything else (a new creature starts "idle") is set on the first step. */
const SNARE_STATES = ["idle", "twitch", "snap", "hold", "rest"];

/**
 * The claws (the six woven roots round the knot). Tilts are radians toward the middle (negative: outward). `dormant`: folded over the knot; `open`:
 * spread for the snap; `closed`: met above the middle; `slack`: sagging open while it rests. Rates are radians per second. `twitch`, `twitchHz`:
 * the shake of the tell (radians at the end of the tell, hertz). `count`, `ring`: how many and how far from the middle (blocks).
 */
export const CLAW = {dormant: 1.15, open: -0.2, closed: 0.55, slack: -0.5, foldRate: 1, snapRate: 8, slackRate: 3, twitch: 0.12, twitchHz: 9, count: 6, ring: 0.4};
/** The knot lies this low (share of its height) and this deep (blocks) while dormant; both ease to full as the claws open. */
const LUMP = {scale: 0.6, bury: 0.12};
/** The sap knots' brightness: at rest, what the tell adds at its end, while it holds, and while it rests. */
const SAP = {rest: 0.3, tell: 1.5, hold: 1.8, slack: 0.9};
/** Soil puff colour (linear rgb), size, life and gravity, and the number thrown by the snap. */
const SOIL = [0.3, 0.2, 0.11], PUFF_SIZE = 0.12, PUFF_LIFE = 0.8, PUFF_GRAVITY = 3, PUFF_SPEED = 1.1, SNAP_PUFFS = 16, SNAP_SPEED = 2.4;

/* ---------- pure helpers ---------- */

/**
 * Pure function. Moves a number toward a goal by at most `step`.
 *
 * @param {number} x @param {number} to @param {number} step - largest move, 0 or more
 * @returns {number}
 * @example approach(0, 1, 0.25) // 0.25
 * @example approach(0.9, 1, 0.25) // 1
 * @example approach(0, -1, 0.5) // -0.5
 */
export const approach = (x, to, step) => x + Math.max(-step, Math.min(step, to - x));

/**
 * Pure function. The rotation [rx, ry, rz] of a claw standing on the ring at `angle` (0 on the +z side, turning toward +x) so that it leans `tilt`
 * radians toward the middle (negative: away from it).
 *
 * @param {number} angle - radians @param {number} tilt - radians
 * @returns {number[]}
 * @example clawTilt(0, 1) // [-1, 0, 0]
 * @example clawTilt(Math.PI / 2, 1).map(v => Math.round(v * 1000) / 1000) // [0, 0, 1]
 * @example clawTilt(0, -0.5) // [0.5, 0, 0]
 */
export const clawTilt = (angle, tilt) => [-tilt * Math.cos(angle), 0, tilt * Math.sin(angle)];

/**
 * Pure function. Where the claws go in a state and how fast: {to (tilt), rate (radians per second)}. The tell opens them from dormant to open in exactly
 * its own time.
 *
 * @param {string} state - the snare's state
 * @returns {{to: number, rate: number}}
 * @example clawGoal("snap").to // 0.55
 * @example clawGoal("idle").to // 1.15
 * @example clawGoal("rest").rate // 3
 */
export function clawGoal(state) {
  if (state === "twitch") return {to: CLAW.open, rate: (CLAW.dormant - CLAW.open) / SNARE.tell};
  if (state === "snap" || state === "hold") return {to: CLAW.closed, rate: CLAW.snapRate};
  if (state === "rest") return {to: CLAW.slack, rate: CLAW.slackRate};
  return {to: CLAW.dormant, rate: CLAW.foldRate};
}

/**
 * Pure function. How awake the knot is, 0 (folded, dormant) to 1 (claws open or closed): from the claw tilt.
 *
 * @param {number} claw - the claws' tilt
 * @returns {number}
 * @example wake(1.15) // 0
 * @example wake(-0.2) // 1
 * @example wake(0.475) // 0.5
 */
export const wake = claw => Math.max(0, Math.min(1, (CLAW.dormant - claw) / (CLAW.dormant - CLAW.open)));

/**
 * Pure function. How bright the sap knots shine (1 as built): dim at rest, rising through the tell, full while it holds, half while it rests.
 *
 * @param {string} state - the snare's state @param {number} u - progress through the tell, 0 to 1
 * @returns {number}
 * @example sapGlow("idle", 0) // 0.3
 * @example sapGlow("twitch", 1) // 1.8
 * @example sapGlow("hold", 0) // 1.8
 */
export function sapGlow(state, u) {
  if (state === "twitch") return SAP.rest + SAP.tell * u;
  if (state === "snap" || state === "hold") return SAP.hold;
  if (state === "rest") return SAP.slack;
  return SAP.rest;
}

/**
 * Pure function. How much of a blow a snare takes: more while it rests open.
 *
 * @param {string} state - the snare's state
 * @returns {number} factor on the damage
 * @example snareFactor("rest") // 1.5
 * @example snareFactor("idle") // 1
 */
export const snareFactor = state => state === "rest" ? SNARE.restHit : 1;

/* ---------- litter beetle ---------- */

const BEETLE_SHELL = "#5b4a2c", BEETLE_DOME = "#6c5a36", BEETLE_SEAM = "#3a2f1c", BEETLE_HEAD = "#3a3022", BEETLE_LEG = "#2e261a", FLECKS = ["#7a9a3a", "#b98a35", "#5d8a3a"];

const litter_beetle = entry("litter_beetle", {
  def: {name: "Litter Beetle", note: "A round leafy beetle. It grazes peat and bolts from snares.", size: [0.5, 0.3], health: 4, speed: BEETLE.stroll, cap: 15,
    herd: [3, 5], weight: 0.2, blood: [0.45, 0.4, 0.2], drops: [["root_fibre", 1, 1, 0.5]], snd: {idle: "ug_beetle_scuttle", hurt: "bst_hurt_small", die: "bst_die_small"},
    buddy: {element: "grass", rarity: 1, catch: 0.7, size: "tiny", moves: [move("leaf_nip", "Leaf Nip", "grass", 2, "melee")]}},
  model: () => [
    blk("body", "root", [0.38, 0.18, 0.44], [0, 0.17, 0.02], BEETLE_SHELL),
    deco("dome", "body", [0.3, 0.1, 0.36], [0, 0.12, 0], BEETLE_DOME), deco("seam", "body", [0.03, 0.12, 0.4], [0, 0.1, 0], BEETLE_SEAM),
    ...[[-0.08, 0.17, 0.05], [0.09, 0.17, -0.08], [-0.05, 0.16, -0.12], [0.07, 0.16, 0.12], [-0.1, 0.15, 0.14]].map(([x, y, z], i) => deco(`fleck${i}`, "body", [0.1, 0.03, 0.08], [x, y, z], FLECKS[i % FLECKS.length])),
    blk("head", "body", [0.2, 0.12, 0.14], [0, -0.02, -0.28], BEETLE_HEAD), ...pair("feeler", "head", [0.02, 0.02, 0.14], [0.05, 0.02, -0.12], BEETLE_LEG, {rot: [0, 0.4, 0]}),
    ...pair("eye", "head", [0.04, 0.05, 0.03], [0.09, 0.03, -0.06], "#d8d070"),
    ...legs4((n, sx, sz) => limb(n, "root", [0.04, 0.13, 0.04], [sx * 0.2, 0.12, sz * 0.15], BEETLE_LEG)),
    limb("legML", "root", [0.04, 0.13, 0.04], [-0.2, 0.12, 0], BEETLE_LEG), limb("legMR", "root", [0.04, 0.13, 0.04], [0.2, 0.12, 0], BEETLE_LEG),
  ],
  ai: a => grazer(a, BEETLE),
  /** Command. Poses the legs (a fast scuttle) and the head (down while it grazes). */
  anim(m, {set}) {
    const s = stride(m, 1.1, 0.4, 0.9);
    trot(set, s); set("legML", -s); set("legMR", s);
    set("head", m.state === "graze" ? 0.4 + Math.sin(m.age * 4 + m.id) * 0.1 : 0);
  },
});

/* ---------- root snare ---------- */

const ROOT_DARK = "#4a3522", ROOT_MID = "#5c4229", ROOT_PALE = "#7a5a38", ROOT_KNOT = "#3b2a1b", SOIL_HEX = "#3a2c1c", SAP_HEX = "#ffb03a";

/** Command. A burst of soil puffs at the snare's feet. @param {object} a - an AI step @param {number} n - how many @param {number} speed - blocks per second */
const soilAt = (a, n, speed) => { const b = a.m.body; a.mobs.hooks.particles.burst([b.x, b.y + 0.1, b.z], SOIL, n, speed, PUFF_SIZE, PUFF_LIFE, PUFF_GRAVITY); };

/**
 * Command. Moves the player back toward the place the snare holds them at, by at most SNARE.holdPush this step: the hold.
 * `pushPlayer` is missing when the player is not simulated here (an online client): the host does the holding then.
 *
 * @param {object} a - an AI step
 */
function holdPlayer(a) {
  const p = a.ctx.player, h = a.m.bst.anchor, dx = h.x - p.x, dz = h.z - p.z, k = Math.min(1, SNARE.holdPush / Math.hypot(dx, dz));
  a.mobs.hooks.pushPlayer?.(dx * k, dz * k);
}

/**
 * Command. One AI step of the root snare. States: "idle" (dormant lump, waits), "twitch" (the tell: roots shake, soil puffs, a creak; dropped if you
 * back off beyond SNARE.trigger + SNARE.slack), "snap" (closes; hurts you once if you are within SNARE.reach), "hold" (holds you in place for SNARE.hold
 * seconds when it caught you), "rest" (open to blows). It never walks.
 *
 * @param {object} a - an AI step (bestiary/kit.js entry)
 * @returns {true}
 */
function snareAi(a) {
  const {m, dt, ctx} = a, b = m.body, S = m.bst, p = ctx.player;
  S.cool = Math.max(0, (S.cool ?? 0) - dt);
  const hit = m.provoked > (S.hitSeen ?? 0); S.hitSeen = m.provoked; // provoked counts down: a rise is a new hit
  if (!SNARE_STATES.includes(m.state)) go(m, "idle", 0);
  const inReach = (range) => !p.dead && a.dist < range && Math.abs(p.y - b.y) < SNARE.dy;
  if (m.state === "idle") {
    if ((inReach(SNARE.trigger) || hit) && S.cool <= 0) { go(m, "twitch", SNARE.tell); warn(m, SNARE.tell); say(a, "ug_snare_creak"); S.puffT = 0; }
  } else if (m.state === "twitch") {
    S.puffT -= dt;
    if (S.puffT <= 0) { S.puffT = SNARE.puffEvery; soilAt(a, SNARE.puffs, PUFF_SPEED); }
    if (a.dist > SNARE.trigger + SNARE.slack) { go(m, "idle", 0); S.cool = SNARE.cooldown; m.tell = 0; } // you backed off
    else if (m.timer <= 0) {
      go(m, "snap", SNARE.snap); say(a, "ug_snare_snap"); soilAt(a, SNAP_PUFFS, SNAP_SPEED);
      S.holding = inReach(SNARE.reach);
      if (S.holding) {
        hurtPlayer(a, SNARE.damage * power(m), 0, "root_snare");
        const k = Math.min(1, SNARE.draw / a.dist); // the place it holds you: a little toward its middle
        S.anchor = {x: p.x + (b.x - p.x) * k, z: p.z + (b.z - p.z) * k};
      }
    }
  } else if (m.state === "snap") {
    if (S.holding) holdPlayer(a);
    if (m.timer <= 0) go(m, S.holding ? "hold" : "rest", S.holding ? SNARE.hold : SNARE.rest);
  } else if (m.state === "hold") {
    holdPlayer(a);
    if (m.timer <= 0) go(m, "rest", SNARE.rest);
  } else if (m.timer <= 0) { go(m, "idle", 0); S.cool = SNARE.cooldown; } // rest is over
  const goal = clawGoal(m.state);
  S.claw = approach(S.claw ?? CLAW.dormant, goal.to, goal.rate * dt);
  b.vx = b.vz = 0;
  return drive(a, {jump: 0, step: 0});
}

const root_snare = entry("root_snare", {
  def: {name: "Root Snare", note: "A knot of roots in the peat. When it twitches, step back.", size: [1.2, 0.7], health: 22, speed: 0, hostile: true, danger: 2, cap: 3,
    weight: 0, step: 0, blood: [0.4, 0.28, 0.15], drops: [["root_fibre", 1, 2, 1], ["stick", 1, 2, 0.7]], snd: {idle: "ug_snare_creak", hurt: "bst_hurt_big", die: "bst_die_big"},
    buddy: {element: "grass", rarity: 3, catch: 0.35, size: "medium", moves: [move("root_snap", "Root Snap", "grass", 4, "melee"), move("bind", "Bind", "grass", 2, "buff")]}},
  model: () => [
    blk("core", "root", [0.7, 0.5, 0.7], [0, 0.3, 0], ROOT_DARK),
    deco("knotA", "core", [0.5, 0.3, 0.5], [0.05, 0.28, 0.04], ROOT_KNOT), deco("knotB", "core", [0.3, 0.2, 0.55], [-0.2, 0.22, -0.05], ROOT_MID), deco("soil", "core", [1.2, 0.1, 1.2], [0, -0.22, 0], SOIL_HEX),
    blk("sap0", "core", [0.09, 0.09, 0.09], [0.2, 0.12, -0.36], SAP_HEX, {glow: true}), blk("sap1", "core", [0.09, 0.09, 0.09], [-0.36, 0.05, 0.1], SAP_HEX, {glow: true}),
    blk("sap2", "core", [0.09, 0.09, 0.09], [0.1, 0.27, 0.1], SAP_HEX, {glow: true}),
    ...Array.from({length: CLAW.count}, (_, i) => {
      const angle = i / CLAW.count * Math.PI * 2, rot = clawTilt(angle, CLAW.dormant);
      return [part(`claw${i}`, "root", [0.16, 1.1, 0.16], [Math.sin(angle) * CLAW.ring, 0.1, Math.cos(angle) * CLAW.ring], [0, 0.55, 0], i % 2 ? ROOT_MID : ROOT_DARK, {rot}),
        deco(`tip${i}`, `claw${i}`, [0.1, 0.3, 0.1], [0, 1.0, 0], ROOT_PALE), deco(`bark${i}`, `claw${i}`, [0.2, 0.2, 0.2], [0, 0.3, 0], ROOT_KNOT)];
    }).flat(),
  ],
  ai: snareAi,
  /** Query. A snare takes more of a blow while it rests open. */
  hurt: (m, amount) => amount * snareFactor(m.state),
  /** Command. Poses the claws from the tilt the AI eases (with a shake through the tell), lowers and buries the knot while it is dormant, sets the sap glow. */
  anim(m, {set, g}) {
    const claw = m.bst.claw ?? CLAW.dormant, u = m.state === "twitch" ? progress(m.timer, SNARE.tell) : 0, awake = wake(claw);
    for (let i = 0; i < CLAW.count; i++) {
      const shake = Math.sin(m.age * CLAW.twitchHz * Math.PI * 2 + i * 1.7) * CLAW.twitch * u;
      set(`claw${i}`, ...clawTilt(i / CLAW.count * Math.PI * 2, claw + shake));
    }
    g.scale.y = LUMP.scale + (1 - LUMP.scale) * awake; g.position.y -= LUMP.bury * (1 - awake);
    glowLevel(m, sapGlow(m.state, u));
  },
});

export const ROOT_MAT_KINDS = {litter_beetle, root_snare};
