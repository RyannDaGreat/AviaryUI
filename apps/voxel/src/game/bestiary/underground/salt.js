/**
 * The creatures of the Salt Bed (agents/plans/underground_biomes.md C2, in the Crystal Depths): dry white halls with salt posts.
 *
 *  - lick hog: a herd grazer. It walks to the nearest salt post within 10 blocks (a `salt` or `salt_crust` block that rises from the floor: one in the
 *    row of its body, with a free side) and stands licking it, head bobbing, for a while; then it wanders on. It runs from scorpions (reaction row). Passive.
 *  - salt scorpion: hunts lick hogs (a hog within 10 blocks first, otherwise you within 8). Close to its prey, the tail rises and rattles for 0.8 s (the
 *    tell), then it stings (damage 4; on you it also slows you for 2 s). A step back before the sting makes it miss. After a sting it rests with its guard down.
 *
 * The slow: nothing in the game slows the player from a creature, so the scorpion does it through `hooks.pushPlayer` (the hook the root snare holds you with):
 * for 2 s after a sting each step pushes you back half of what you walked since the last step.
 */
import {blk, limb, deco, tail, pair, eyes, legs4, trot, stride, entry, grazer, wander, go, warn, say, steer, drive, heading, hurtPlayer, power, glowLevel} from "../kit.js";
import {progress} from "../../enemies/kit.js";
import {ID} from "../../blocks.js";
import {move} from "../schema.js";
import {passable, cellNear, RUN_BY} from "./vein.js";

/* ---------- numbers ---------- */

/**
 * The hog's numbers. `shy`, `roam`, `stroll`, `run`, `rest`, `zigzag`, `call`: the herd walk of bestiary/kit.js `grazer`. `seek`: it walks to a salt post this
 * far away; `rows`: the rows of cells it looks in for a post, from the row of its feet (a post rises from the floor, so it is in the row of its body).
 * `reach`: it starts licking this near (horizontal, to the middle of the post's cell). `lick`: [least, most] seconds it licks. `then`: seconds after a lick before
 * it looks for a post again. `scan`, `scanSlots`: seconds between looks and how many start times the looks of a herd are spread over. `giveUp`: seconds of
 * walking to a post it cannot reach before it gives up. `bobRate`: the head bob (radians per second); `bob`: how far it swings (radians); `down`: the head's
 * pitch while licking (negative: down).
 */
export const HOG = {shy: 6, roam: 8, stroll: 0.8, run: 3.4, rest: [3, 5], zigzag: 0.3, call: 18, seek: 10, rows: [0, 1], reach: 1.4, lick: [8, 14], then: 20, scan: 1.5, scanSlots: 5, giveUp: 14,
  bobRate: 6, bob: 0.25, down: -0.55};
/** Seconds between two lick sounds: one head bob. */
const LICK_PERIOD = Math.PI * 2 / HOG.bobRate;

/**
 * The scorpion's numbers. `seekHog`, `seekPlayer`: how far it looks for a hog and for you (blocks); `dy`: and how far up or down for you. `stroll`, `roam`, `rest`: its
 * wander when it has no prey. `hunt`: its speed after prey. `tellRange`: the rattle starts when the prey is this near past touching (the gap between the
 * bodies); `slack`: the rattle is dropped when the prey gets this much farther. `tell`: the rattle's length (at least 0.8 s). `sting`: seconds of the sting itself.
 * `reach`: the sting hits only prey within this past touching (the lunge of the sting: more than `tellRange`, so prey that stands still is hit, and a step back of the difference dodges). `damage`, `knock` (on you), `hogKnock`. `restTime`:
 * seconds it rests after a sting, `restHit`: damage taken then (times). `cooldown`: least seconds between two rattles. `scan`, `scanSlots`: the look for a hog,
 * as the hog's. `call`: seconds between idle sounds.
 */
export const SCORPION = {seekHog: 10, seekPlayer: 8, dy: 4, stroll: 0.7, roam: 5, rest: [2, 4], hunt: 2.8, tellRange: 1, slack: 1.2, tell: 0.8, sting: 0.25, reach: 1.5, damage: 4, knock: 2, hogKnock: 3,
  restTime: 2.5, restHit: 1.5, cooldown: 2.5, scan: 0.5, scanSlots: 5, call: 16};
/** The slow a sting puts on you: seconds it lasts, and the share of your walking each step undoes. */
export const SLOW = {time: 2, share: 0.5};
/** The kind key of a lick hog (the scorpion hunts it). */
const HOG_KIND = "lick_hog";
/** What the scorpion's prey is when it is you (a creature otherwise). */
const PLAYER = "player";

/**
 * The tail's angles (radians about x; negative raises the tip) of the three tail parts [tail1, tail2, sting]: `curled` at rest and while hunting (over the back),
 * `up` at the end of the rattle (straight up), `strike` in the sting (snapped forward and down), `spent` while it rests. `shake`, `shakeHz`: the rattle's tremble
 * (radians, hertz).
 */
export const TAIL = {curled: [-1, -1.2, -0.9], up: [-1.35, -0.45, -0.2], strike: [-0.7, -1.5, -1], spent: [-0.4, -0.7, -0.4], shake: 0.14, shakeHz: 30};
/** The sting tip's brightness: at rest, and what the rattle adds at its end. */
const TIP = {rest: 0.5, rattle: 1.2};

/* ---------- pure helpers and queries ---------- */

/**
 * Pure function. The head pitch of a licking hog at a time (radians): down, swinging with the bob.
 *
 * @param {number} t - seconds (the hog's age)
 * @returns {number}
 * @example lickBob(0) // -0.55
 * @example lickBob(Math.PI / 12) // -0.3
 */
export const lickBob = t => HOG.down + Math.sin(t * HOG.bobRate) * HOG.bob;

/**
 * Pure function. The tail's three angles in a state: curled over the back, rising and shaking through the rattle (`u` is its progress, 0 to 1), snapped
 * forward in the sting, drooping while it rests.
 *
 * @param {string} state - the scorpion's state @param {number} u - progress through the rattle, 0 to 1 @param {number} t - seconds (its age), for the tremble
 * @returns {number[]} [tail1, tail2, sting]
 * @example tailPose("hunt", 0, 0) // [-1, -1.2, -0.9]
 * @example tailPose("rattle", 1, 0).map(v => Math.round(v * 100) / 100) // [-1.35, -0.45, -0.2]
 * @example tailPose("rattle", 0, 0.5).map(v => Math.round(v * 100) / 100) // [-1, -1.2, -0.9]
 * @example tailPose("sting", 0, 0) // [-0.7, -1.5, -1]
 */
export function tailPose(state, u, t) {
  if (state === "sting") return TAIL.strike;
  if (state === "rest") return TAIL.spent;
  if (state !== "rattle") return TAIL.curled;
  const tremble = Math.sin(t * TAIL.shakeHz * Math.PI * 2) * TAIL.shake * u;
  return TAIL.curled.map((rest, i) => rest + (TAIL.up[i] - rest) * u + tremble);
}

/**
 * Pure function. How much of a blow a scorpion takes: more while it rests after a sting.
 *
 * @param {string} state - the scorpion's state
 * @returns {number} factor on the damage
 * @example scorpionFactor("rest") // 1.5
 * @example scorpionFactor("hunt") // 1
 */
export const scorpionFactor = state => state === "rest" ? SCORPION.restHit : 1;

/** Query. Ids of the blocks a hog licks: `salt` and `salt_crust` (the crust block is registered with the biome, so it may be missing from the table of ids). */
const saltIds = () => [ID.salt, ID.salt_crust].filter(id => id !== undefined);

/** Query. Whether the cell (x, y, z) is a salt post: a salt block in the row of the hog's body with a free cell at one of its four sides. */
const isPost = (world, id, x, y, z) => saltIds().includes(id) && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => passable(world.getBlock(x + dx, y, z + dz)));

/** Query. The nearest salt post within HOG.seek of a body, or null. */
const postNear = (world, b) => cellNear(world, b.x, b.y, b.z, HOG.seek, HOG.rows, (id, x, y, z) => isPost(world, id, x, y, z));

/* ---------- lick hog ---------- */

const HOG_HIDE = "#b09284", HOG_BRISTLE = "#6a564f", HOG_BELLY = "#d1b5a8", HOG_SNOUT = "#e7a3a8", HOG_NOSTRIL = "#8f5a62", HOG_TUSK = "#efe6d2", HOG_LEG = "#8a6f64", HOG_EYE = "#1b1411";
/** z of the bristle tufts along the hog's back. */
const BRISTLES = [-0.36, -0.18, 0, 0.18, 0.36];

/**
 * Command. One AI step of the lick hog. States: "graze", "walk", "flee" (the herd walk of `grazer`), "lick" (stands at a salt post, head bobbing, licking
 * sounds, for HOG.lick seconds; then it wanders on for HOG.then seconds before it looks for a post again). Frightened (hit, a reaction row, a fast approach)
 * it drops the lick and only flees.
 *
 * @param {object} a - an AI step (bestiary/kit.js entry)
 * @returns {true}
 */
function hogAi(a) {
  const {m, dt, mobs, ctx} = a, b = m.body, S = m.bst, w = mobs.world;
  S.cool = Math.max(0, (S.cool ?? 0) - dt);
  const alarmed = m.provoked > 0 || m.fleeTimer > 0 || S.fleeT > 0 || (a.dist < HOG.shy && ctx.playerSpeed > RUN_BY && !ctx.player.dead);
  if (alarmed) {
    S.post = null;
    if (m.state === "lick") go(m, "graze", 1);
    return grazer(a, HOG);
  }
  const stillPost = () => S.post && isPost(w, w.getBlock(S.post.x, S.post.y, S.post.z), S.post.x, S.post.y, S.post.z);
  if (m.state === "lick") {
    steer(a, 0, 0, {face: false}); a.face(m.dir);
    S.lickT = (S.lickT ?? 0) - dt;
    if (S.lickT <= 0) { S.lickT = LICK_PERIOD; say(a, "ug_hog_lick"); }
    if (m.timer <= 0 || !stillPost()) { go(m, "graze", 1); S.post = null; S.cool = HOG.then; }
    return drive(a, {jump: 0});
  }
  if (S.cool <= 0) {
    if (!S.post) {
      S.scanT = (S.scanT ?? (m.id % HOG.scanSlots) * HOG.scan / HOG.scanSlots) - dt;
      if (S.scanT <= 0) { S.scanT = HOG.scan; S.post = postNear(w, b); S.seekT = 0; }
    }
    if (S.post && !stillPost()) S.post = null; // another hog's lick wore it away, or it was mined
    if (S.post) {
      const at = {x: S.post.x + 0.5, z: S.post.z + 0.5};
      S.seekT += dt;
      m.dir = heading(at.x - b.x, at.z - b.z);
      if (Math.hypot(at.x - b.x, at.z - b.z) <= HOG.reach) { go(m, "lick", HOG.lick[0] + Math.random() * (HOG.lick[1] - HOG.lick[0])); S.lickT = 0; return drive(a, {jump: 0}); }
      if (S.seekT > HOG.giveUp) { S.post = null; S.cool = HOG.then; } // it cannot get there
      else { m.state = "walk"; steer(a, m.dir, HOG.stroll); return drive(a); }
    }
  }
  return grazer(a, HOG);
}

const lick_hog = entry(HOG_KIND, {
  def: {name: "Lick Hog", note: "A bristled pink-snouted hog. Herds lick salt posts for ages.", size: [1, 0.8], health: 14, speed: HOG.stroll, cap: 10,
    herd: [3, 5], weight: 0.5, blood: [0.75, 0.55, 0.5], drops: [["chop", 1, 2, 1], ["rock_salt", 1, 1, 0.5]], snd: {idle: "ug_hog_grunt", hurt: "bst_hurt_big", die: "bst_die_big"},
    buddy: {element: "beast", rarity: 1, catch: 0.6, size: "small", moves: [move("snout_shove", "Snout Shove", "beast", 3, "melee")]}},
  model: () => [
    ...legs4((n, sx, sz) => limb(n, "root", [0.16, 0.34, 0.16], [sx * 0.24, 0.34, sz * 0.34], HOG_LEG)),
    blk("body", "root", [0.7, 0.44, 0.95], [0, 0.55, 0], HOG_HIDE),
    deco("belly", "body", [0.64, 0.1, 0.8], [0, -0.2, 0], HOG_BELLY), ...BRISTLES.map((z, i) => deco(`bristle${i}`, "body", [0.12, 0.16, 0.12], [0, 0.28, z], HOG_BRISTLE)),
    deco("ridge", "body", [0.1, 0.08, 0.86], [0, 0.24, 0], HOG_BRISTLE), deco("curl", "body", [0.06, 0.06, 0.12], [0, 0.1, 0.52], HOG_BRISTLE),
    blk("head", "body", [0.42, 0.38, 0.44], [0, 0.0, -0.66], HOG_HIDE),
    deco("snout", "head", [0.28, 0.22, 0.2], [0, -0.06, -0.3], HOG_SNOUT), deco("nostrils", "head", [0.18, 0.06, 0.03], [0, -0.04, -0.41], HOG_NOSTRIL),
    ...pair("tusk", "head", [0.04, 0.12, 0.04], [0.1, -0.12, -0.28], HOG_TUSK), ...pair("ear", "head", [0.14, 0.16, 0.05], [0.18, 0.2, 0.06], HOG_BRISTLE),
    ...eyes("head", 0.14, 0.08, -0.2, 0.05, HOG_EYE),
  ],
  ai: hogAi,
  /** Command. Poses the legs (a trot) and the head: down to graze, bobbing at the salt while it licks. */
  anim(m, {set}) {
    trot(set, stride(m, 0.7, 0.3));
    set("head", m.state === "lick" ? lickBob(m.age) : m.state === "graze" ? -0.45 + Math.sin(m.age * 3 + m.id) * 0.08 : 0);
  },
});

/* ---------- salt scorpion ---------- */

const SCORP_SHELL = "#ece7dd", SCORP_PLATE = "#d8d0c0", SCORP_CLAW = "#f4efe5", SCORP_LEG = "#c9c1b2", SCORP_TIP = "#e8a0a8", SCORP_EYE = "#2a2024";

/**
 * Query. The body of the scorpion's prey: you (the `ctx.player` snapshot), or a creature's body.
 *
 * @param {object} a - an AI step @param {string|object} prey - PLAYER or a creature
 * @returns {{x: number, y: number, z: number, w: number}}
 */
const preyBody = (a, prey) => prey === PLAYER ? a.ctx.player : prey.body;

/** Query. Whether the prey can still be hunted: you alive, or a creature that is alive and in the world. */
const preyAlive = (a, prey) => prey === PLAYER ? !a.ctx.player.dead : !prey.removed && prey.health > 0;

/** Query. The horizontal gap between the scorpion's body and its prey's, edge to edge (0 when they touch; negative when they overlap). */
const gapTo = (a, prey) => { const b = a.m.body, q = preyBody(a, prey); return Math.hypot(q.x - b.x, q.z - b.z) - (b.w + q.w) / 2; };

/**
 * Command. Slows you after a sting: for SLOW.time seconds, each step moves you back SLOW.share of what you walked since the step before
 * (`pushPlayer` is missing when you are not simulated here: the host does it then).
 *
 * @param {object} a - an AI step
 */
function dragPlayer(a) {
  const S = a.m.bst, p = a.ctx.player;
  if (!(S.slowT > 0)) return;
  S.slowT -= a.dt;
  const dx = (p.x - S.slowFrom.x) * SLOW.share, dz = (p.z - S.slowFrom.z) * SLOW.share;
  a.mobs.hooks.pushPlayer?.(-dx, -dz);
  S.slowFrom = {x: p.x - dx, z: p.z - dz};
}

/**
 * Command. The sting: hurts the prey if it is still within SCORPION.reach past touching. Nothing happens when it has stepped back.
 *
 * @param {object} a - an AI step @param {string|object} prey - PLAYER or a creature
 */
function sting(a, prey) {
  const {m, mobs} = a, b = m.body, S = m.bst, p = a.ctx.player;
  if (!preyAlive(a, prey) || gapTo(a, prey) > SCORPION.reach) return;
  if (prey === PLAYER) { hurtPlayer(a, SCORPION.damage * power(m), SCORPION.knock, "salt_scorpion"); S.slowT = SLOW.time; S.slowFrom = {x: p.x, z: p.z}; }
  else mobs.hurt(prey, SCORPION.damage * power(m), b.x, b.z, SCORPION.hogKnock);
}

/**
 * Command. One AI step of the salt scorpion. States: "idle", "walk" (a wander), "hunt" (after prey: a lick hog within SCORPION.seekHog, else you within
 * SCORPION.seekPlayer), "rattle" (the tell: close to its prey, still, the tail rises and shakes for SCORPION.tell s; dropped when the prey gets away),
 * "sting" (hurts the prey once if it is still near; on you it also slows you, `dragPlayer`), "rest" (guard down, takes more damage).
 *
 * @param {object} a - an AI step (bestiary/kit.js entry)
 * @returns {true}
 */
function scorpionAi(a) {
  const {m, dt, mobs, ctx} = a, b = m.body, S = m.bst, p = ctx.player;
  S.cool = Math.max(0, (S.cool ?? 0) - dt);
  dragPlayer(a);
  if (m.state === "rattle") {
    const q = preyBody(a, S.prey);
    a.face(heading(q.x - b.x, q.z - b.z)); steer(a, 0, 0, {face: false});
    if (!preyAlive(a, S.prey) || gapTo(a, S.prey) > SCORPION.tellRange + SCORPION.slack) { go(m, "idle", 1); S.cool = SCORPION.cooldown / 2; m.tell = 0; S.prey = null; } // it got away
    else if (m.timer <= 0) { go(m, "sting", SCORPION.sting); say(a, "ug_scorpion_sting"); sting(a, S.prey); }
    return drive(a, {jump: 0});
  }
  if (m.state === "sting") {
    steer(a, 0, 0, {face: false});
    if (m.timer <= 0) { go(m, "rest", SCORPION.restTime); S.prey = null; }
    return drive(a, {jump: 0});
  }
  if (m.state === "rest") {
    steer(a, 0, 0, {face: false});
    if (m.timer <= 0) { go(m, "idle", 1); S.cool = SCORPION.cooldown; }
    return drive(a, {jump: 0});
  }
  S.scanT = (S.scanT ?? (m.id % SCORPION.scanSlots) * SCORPION.scan / SCORPION.scanSlots) - dt;
  if (S.scanT <= 0) { S.scanT = SCORPION.scan; S.hog = mobs.grid.nearest(b.x, b.z, SCORPION.seekHog, o => o.kind === HOG_KIND && o.health > 0, m); }
  const prey = S.hog && !S.hog.removed && S.hog.health > 0 ? S.hog : !p.dead && a.dist < SCORPION.seekPlayer && Math.abs(p.y - b.y) < SCORPION.dy ? PLAYER : null;
  if (!prey || S.cool > 0) {
    if (m.state === "hunt") go(m, "idle", 1);
    wander(a, SCORPION.roam, SCORPION.stroll, SCORPION.rest);
    a.idleSound(SCORPION.call);
    return drive(a);
  }
  const q = preyBody(a, prey);
  if (gapTo(a, prey) <= SCORPION.tellRange) { S.prey = prey; go(m, "rattle", SCORPION.tell); warn(m, SCORPION.tell); say(a, "ug_scorpion_rattle"); return drive(a, {jump: 0}); }
  m.state = "hunt"; steer(a, heading(q.x - b.x, q.z - b.z), SCORPION.hunt);
  return drive(a);
}

const salt_scorpion = entry("salt_scorpion", {
  def: {name: "Salt Scorpion", note: "A white scorpion that hunts hogs and you. Its sting slows you.", size: [0.9, 0.4], health: 12, speed: SCORPION.hunt, hostile: true, danger: 2, cap: 4,
    weight: 0.3, blood: [0.85, 0.8, 0.7], drops: [["rock_salt", 1, 2, 1]], snd: {idle: "ug_scorpion_rattle", hurt: "bst_hurt_small", die: "bst_die_small"},
    buddy: {element: "poison", rarity: 3, catch: 0.35, size: "tiny", moves: [move("salt_sting", "Salt Sting", "poison", 4, "melee"), move("rattle", "Rattle", "poison", 2, "area")]}},
  model: () => [
    blk("body", "root", [0.4, 0.14, 0.5], [0, 0.2, 0.02], SCORP_SHELL),
    deco("plate", "body", [0.32, 0.06, 0.4], [0, 0.09, 0.02], SCORP_PLATE), deco("seam", "body", [0.03, 0.1, 0.46], [0, 0.07, 0.02], SCORP_LEG),
    blk("head", "body", [0.22, 0.12, 0.18], [0, 0, -0.32], SCORP_SHELL), ...pair("eye", "head", [0.04, 0.05, 0.03], [0.06, 0.06, -0.08], SCORP_EYE),
    ...pair("arm", "body", [0.07, 0.07, 0.3], [0.24, 0, -0.36], SCORP_PLATE, {rot: [0, 0.4, 0]}), ...pair("claw", "body", [0.14, 0.08, 0.18], [0.32, 0, -0.6], SCORP_CLAW),
    ...pair("pincer", "body", [0.05, 0.06, 0.12], [0.27, 0, -0.74], SCORP_CLAW),
    ...legs4((n, sx, sz) => limb(n, "root", [0.04, 0.14, 0.04], [sx * 0.24, 0.15, sz * 0.15], SCORP_LEG)),
    limb("legML", "root", [0.04, 0.14, 0.04], [-0.24, 0.15, 0.03], SCORP_LEG), limb("legMR", "root", [0.04, 0.14, 0.04], [0.24, 0.15, 0.03], SCORP_LEG),
    tail("tail1", "body", [0.12, 0.12, 0.34], [0, 0.04, 0.24], SCORP_SHELL), tail("tail2", "tail1", [0.1, 0.1, 0.3], [0, 0, 0.34], SCORP_PLATE),
    tail("sting", "tail2", [0.07, 0.07, 0.16], [0, 0, 0.3], SCORP_TIP, {glow: true}),
  ],
  ai: scorpionAi,
  /** Query. A scorpion resting after its sting takes more of a blow. */
  hurt: (m, amount) => amount * scorpionFactor(m.state),
  /** Command. Poses the legs (a skitter), the tail (curled, rising and shaking through the rattle, snapped in the sting) and the tip's glow (brighter through the rattle). */
  anim(m, {set}) {
    const s = stride(m, 1.3, 0.4, 0.9), u = m.state === "rattle" ? progress(m.timer, SCORPION.tell) : 0, [t1, t2, t3] = tailPose(m.state, u, m.age);
    trot(set, s); set("legML", -s); set("legMR", s);
    set("tail1", t1); set("tail2", t2); set("sting", t3);
    glowLevel(m, TIP.rest + TIP.rattle * u);
  },
});

export const SALT_KINDS = {lick_hog, salt_scorpion};
