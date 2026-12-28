/**
 * The creatures of the Flooded Caves (deep/biomes/drowned.js): the things a cave diver is afraid of.
 *
 *  - moray eel: lives in a hole in the wall (drowned_layout.js holesOf puts it at the far end of its tube). Only its head shows. When you swim within
 *    MORAY.trigger blocks it opens its jaws and hisses (the tell, a second), then strikes along one straight lane (a side step dodges it), damage 3.
 *    After the strike it is out of its hole and open to blows until it has slid home. A hole you do not swim past is a hole that never bites.
 *  - cave anglerfish: hangs in the dark water with its lure burning. It drifts toward you. Inside ANGLER.gape blocks it opens its mouth wide and
 *    sucks the water in: that pulls you toward it for a second and a half (the tell; swim away across the pull, or at it and hit the lure). Then it
 *    bites in a straight lane, damage 5, and rests with its mouth open (it takes double damage then, and its lure is dark).
 *
 * Both lie in the deep, so neither depends on the time of day.
 */
import {blk, deco, tail, stalk, part, pair, eyes, entry, go, warn, say, steer, drive, hover, touching, hurtPlayer, power, heading, wet, swimmer, glowLevel} from "../kit.js";
import {progress} from "../../enemies/kit.js";
import {move} from "../schema.js";

/* ---------- numbers ---------- */

/**
 * The moray's numbers. Distances in blocks, speeds in blocks per second, times in seconds. `trigger`, `vertical`: the tell starts when you are this near
 * (horizontal), within `vertical` blocks in height and in water; `slack`: the tell is dropped when you get this much farther than `trigger`. `tell`: the
 * jaws open for this long. `lunge`, `lane`: speed and length of the strike (a straight line, no steering). `chest`: height above your feet the lane aims at.
 * `reach`, `dy`: touching distance of the bite. `home`: speed of the slide back to the hole. `cooldown`: least seconds between two strikes. `outHit`: damage
 * taken while it is out of its hole (times). `gape`: how wide the jaws open (radians). `call`: seconds between idle hisses.
 */
export const MORAY = {trigger: 4.5, vertical: 3.5, slack: 2, tell: 1, lunge: 9, lane: 5, chest: 0.6, reach: 1.2, dy: 1.6, damage: 3, knock: 3, home: 3, cooldown: 3, outHit: 1.5, gape: 0.7, call: 14};
/** The states a moray has. */
const MORAY_STATES = ["hide", "tell", "strike", "back"];
/** How close (blocks) a returning moray must be to its hole to slide into it, and the pull of the hole on a hiding one (per second). */
const MORAY_SEAT = 0.4, MORAY_HOLD = 4;

/**
 * The anglerfish's numbers. `hunt`: it notices you from this far (horizontal) when you are in water; `creep`: its drift toward you. `keep`: it does not
 * come closer than this before the gape. `gape`: the pull starts when you are this near. `slack`: the gape is dropped when you get this much farther than
 * `pull range`. `tell`: seconds of the pull. `suck`: blocks per second it drags you (hooks.pushPlayer). `lane`, `lunge`: the bite is a straight lane at this
 * speed. `reach`, `dy`, `damage`, `knock`: the bite. `rest`: seconds open to blows after a bite; `restHit`: damage taken then (times). `cooldown`: least seconds
 * between two gapes. `lureDark`: lure brightness while it rests. `chest`: height above your feet the lane aims at. `drag`: braking. `call`: idle hum.
 */
export const ANGLER = {hunt: 20, creep: 1.1, keep: 3, gape: 7, slack: 4, tell: 1.5, suck: 2.5, lunge: 8, lane: 8, reach: 1.6, dy: 2, damage: 5, knock: 5, rest: 3, restHit: 2, cooldown: 5,
  lureDark: 0.1, chest: 0.6, drag: 2.5, call: 16, vertical: 8};
/** The states an angler has. */
const ANGLER_STATES = ["hunt", "gape", "bite", "rest"];
/** Where the angler's lure hangs from its head: blocks ahead and above, and the rod's resting angle (radians from upright, forward). */
export const ANGLER_LURE = {rod: -0.9};
/** Bubble colour (linear rgb), count and size of a strike. */
const BUBBLE = [0.8, 0.95, 1], STRIKE_BUBBLES = 10, BUBBLE_SIZE = 0.09;

/* ---------- pure helpers ---------- */

/**
 * Pure function. How much of a blow a moray takes: more while it is out of its hole.
 *
 * @param {string} state - the moray's state
 * @returns {number} factor on the damage
 * @example outFactor("strike") // 1.5
 * @example outFactor("hide") // 1
 */
export const outFactor = state => state === "strike" || state === "back" ? MORAY.outHit : 1;

/**
 * Pure function. How much of a blow an angler takes: double while it rests with its mouth open.
 *
 * @param {string} state - the angler's state
 * @returns {number} factor on the damage
 * @example restFactor("rest") // 2
 * @example restFactor("hunt") // 1
 */
export const restFactor = state => state === "rest" ? ANGLER.restHit : 1;

/**
 * Pure function. How bright the angler's lure shines: full, a flare through the gape (up to 1.6), dark while it bites and rests (it relights as it rests).
 *
 * @param {string} state - the angler's state @param {number} u - 0 to 1 progress through the state
 * @returns {number} glow level
 * @example lureLevel("hunt", 0) // 1
 * @example lureLevel("gape", 1) // 1.6
 * @example lureLevel("bite", 0.5) // 0.1
 * @example lureLevel("rest", 1) // 1
 */
export const lureLevel = (state, u) => state === "gape" ? 1 + 0.6 * u : state === "bite" ? ANGLER.lureDark : state === "rest" ? ANGLER.lureDark + (1 - ANGLER.lureDark) * u : 1;

/**
 * Pure function. Unit vector from a point to another, [0, 0, 0] when they coincide.
 *
 * @param {number[]} from - [x, y, z] @param {number[]} to - [x, y, z]
 * @returns {number[]}
 * @example unit([0, 0, 0], [0, 0, -4]) // [0, 0, -1]
 * @example unit([1, 1, 1], [1, 1, 1]) // [0, 0, 0]
 */
export const unit = (from, to) => { const d = to.map((v, i) => v - from[i]), len = Math.hypot(...d); return len ? d.map(v => v / len) : [0, 0, 0]; };

/**
 * Query (reads the world). Whether the player is alive, in water (their chest cell), within `range` blocks horizontally and `vertical` blocks in height.
 *
 * @param {object} a - an AI step @param {number} range @param {number} vertical @param {number} chest
 */
const playerIn = (a, range, vertical, chest) => { const p = a.ctx.player, b = a.m.body; return !p.dead && a.dist < range && Math.abs(p.y - b.y) < vertical && wet(a.mobs.world, p.x, p.y + chest + 0.2, p.z); };

/** Command. A burst of bubbles at the creature's middle. @param {object} a - an AI step */
const bubbles = a => { const b = a.m.body; a.mobs.hooks.particles.burst([b.x, b.y + b.h * 0.5, b.z], BUBBLE, STRIKE_BUBBLES, 1.5, BUBBLE_SIZE, 0.9, -0.8); };

/* ---------- moray eel ---------- */

const MORAY_BODY = "#4a5a3a", MORAY_BACK = "#34402a", MORAY_BELLY = "#b8b090", MORAY_SPOT = "#c8a84a", MORAY_TOOTH = "#ece6d0", MORAY_EYE = "#d8c050", MORAY_FIN = "#566644";
/** The body after the head: [name, parent, length, width, height]. Each hangs from the back of the one before it; head 0.7 + these = 3.4 long. */
const MORAY_SEGS = [["s1", "head", 0.7, 0.4, 0.4], ["s2", "s1", 0.7, 0.36, 0.36], ["s3", "s2", 0.65, 0.3, 0.3], ["s4", "s3", 0.6, 0.24, 0.24]];

/**
 * Command. One AI step of the moray. States: "hide" (held in the hole, jaws shut), "tell" (jaws open, turns to you, a hiss; dropped when you back off),
 * "strike" (a committed straight lane at MORAY.lunge; hurts once on touching), "back" (slides home, open to blows). It never leaves the hole for good.
 *
 * @param {object} a - an AI step (bestiary/kit.js entry)
 * @returns {true}
 */
function morayAi(a) {
  const {m, dt, mobs, ctx} = a, b = m.body, p = ctx.player, S = m.bst;
  if (!a.water) return swimmer(a, {speed: 0, roam: 0, depth: [0, 0], turn: 1}); // out of water: flops
  S.home ??= [b.x, b.y, b.z]; // the hole is where it first stood
  S.cool = Math.max(0, (S.cool ?? 0) - dt);
  if (!MORAY_STATES.includes(m.state)) go(m, "hide", 0);
  const toHome = unit([b.x, b.y, b.z], S.home), homeDist = Math.hypot(S.home[0] - b.x, S.home[1] - b.y, S.home[2] - b.z);
  if (m.state === "strike") {
    b.vx = S.aim[0] * MORAY.lunge; b.vy = S.aim[1] * MORAY.lunge; b.vz = S.aim[2] * MORAY.lunge; // committed: the lane is fixed
    if (!S.struck && touching(a, MORAY.reach, MORAY.dy)) { S.struck = true; hurtPlayer(a, MORAY.damage * power(m), MORAY.knock, "moray"); }
    if (S.struck || m.timer <= 0 || b.hitWall) go(m, "back", 0);
    return drive(a, {gravity: 0, jump: 0});
  }
  if (m.state === "back") {
    b.vx = toHome[0] * MORAY.home; b.vy = toHome[1] * MORAY.home; b.vz = toHome[2] * MORAY.home;
    if (homeDist < MORAY_SEAT) { go(m, "hide", 0); S.cool = MORAY.cooldown; }
    return drive(a, {gravity: 0, jump: 0});
  }
  const k = Math.min(1, dt * MORAY_HOLD); // held in the hole
  b.vx += (toHome[0] * homeDist * MORAY_HOLD - b.vx) * k; b.vy += (toHome[1] * homeDist * MORAY_HOLD - b.vy) * k; b.vz += (toHome[2] * homeDist * MORAY_HOLD - b.vz) * k;
  if (m.state === "tell") {
    a.face(a.toP);
    if (!playerIn(a, MORAY.trigger + MORAY.slack, MORAY.vertical, MORAY.chest)) { go(m, "hide", 0); S.cool = MORAY.cooldown / 2; m.tell = 0; }
    else if (m.timer <= 0) {
      S.aim = unit([b.x, b.y + b.h / 2, b.z], [p.x, p.y + MORAY.chest, p.z]); S.struck = false;
      go(m, "strike", MORAY.lane / MORAY.lunge); a.face(heading(S.aim[0], S.aim[2])); say(a, "ug_moray_snap"); bubbles(a);
    }
    return drive(a, {gravity: 0, jump: 0, drag: 2});
  }
  if (S.cool <= 0 && playerIn(a, MORAY.trigger, MORAY.vertical, MORAY.chest)) { go(m, "tell", MORAY.tell); warn(m, MORAY.tell); say(a, "ug_moray_hiss"); }
  a.idleSound(MORAY.call);
  return drive(a, {gravity: 0, jump: 0, drag: 2});
}

const moray = entry("moray", {
  def: {name: "Moray Eel", note: "A green wall-hole eel. It strikes when you swim past.", size: [0.7, 0.6], health: 30, speed: 2, hostile: true, danger: 2, cap: 12,
    water: true, swim: true, lit: true, weight: 0, blood: [0.4, 0.55, 0.3], // lit: it waits in a hole in the dark, so the dark rule of spawning (mobs.js) does not apply
    drops: [["chop", 1, 2, 0.9], ["tide_pearl", 1, 1, 0.1]], snd: {idle: "ug_moray_hiss", hurt: "bst_hurt_big", die: "bst_die_big"},
    buddy: {element: "water", rarity: 3, catch: 0.3, size: "large", moves: [move("hole_strike", "Hole Strike", "water", 4, "melee"), move("eel_coil", "Eel Coil", "water", 2, "area")]}},
  model: () => [
    blk("head", "root", [0.4, 0.38, 0.7], [0, 0.35, -1.3], MORAY_BODY),
    deco("snout", "head", [0.3, 0.14, 0.4], [0, -0.04, -0.5], MORAY_BACK), deco("teeth", "head", [0.28, 0.04, 0.4], [0, -0.14, -0.5], MORAY_TOOTH),
    deco("brow", "head", [0.32, 0.06, 0.3], [0, 0.2, -0.05], MORAY_BACK), ...eyes("head", 0.2, 0.1, -0.22, 0.08, MORAY_EYE),
    ...pair("nostril", "head", [0.04, 0.06, 0.04], [0.08, 0.1, -0.68], MORAY_BACK),
    part("jaw", "head", [0.3, 0.08, 0.5], [0, -0.22, -0.2], [0, 0, 0.25], MORAY_BELLY),
    ...MORAY_SEGS.flatMap(([name, parent, length, width, height], i) => [
      tail(name, parent, [width, height, length], [0, 0, i === 0 ? 0.35 : MORAY_SEGS[i - 1][2]], i % 2 ? MORAY_BACK : MORAY_BODY),
      deco(`${name}belly`, name, [width * 0.86, height * 0.25, length * 0.9], [0, -height * 0.45, length / 2], MORAY_BELLY),
      deco(`${name}spot`, name, [width * 0.5, 0.04, length * 0.35], [0, height / 2 + 0.01, length * 0.3], MORAY_SPOT),
      deco(`${name}fin`, name, [0.04, 0.14, length * 0.9], [0, height / 2 + 0.06, length / 2], MORAY_FIN),
    ]),
    tail("s5", "s4", [0.05, 0.4, 0.5], [0, 0, 0.6], MORAY_FIN),
  ],
  ai: morayAi,
  /** Query. A moray out of its hole is open to blows. */
  hurt: (m, amount) => amount * outFactor(m.state),
  /** Command. Waves the body (more when it moves), opens the jaws through the tell and the strike. */
  anim(m, {set}) {
    const wave = Math.sin(m.age * (2.2 + m.speedNow * 1.2) + m.id), amp = 0.16 + m.speedNow * 0.04;
    set("head", 0, wave * amp * 0.5); MORAY_SEGS.forEach(([name], i) => set(name, 0, wave * amp * (i + 1) * (i % 2 ? -1 : 1))); set("s5", 0, wave * amp * 5);
    const open = m.state === "tell" ? Math.min(1, progress(m.timer, MORAY.tell) * 3) : m.state === "strike" ? 1 : 0;
    set("jaw", -MORAY.gape * open);
  },
});

/* ---------- cave anglerfish ---------- */

const ANGLER_BODY = "#2a2230", ANGLER_BACK = "#1e1824", ANGLER_BELLY = "#5a4a58", ANGLER_FIN = "#3a2e42", ANGLER_TOOTH = "#e8e4d0", ANGLER_EYE = "#e8d890", ANGLER_GLOW = "#9ff4ff";

/**
 * Command. One AI step of the cave anglerfish. States: "hunt" (hangs in the dark, drifts toward you, lure bright), "gape" (still, mouth wide, lure flares, and
 * the water pulls you toward it at ANGLER.suck blocks per second for ANGLER.tell seconds; dropped when you get beyond the gape range plus the slack),
 * "bite" (a committed straight lane; hurts once on touching), "rest" (drifts, mouth open, lure dark, takes double damage).
 *
 * @param {object} a - an AI step (bestiary/kit.js entry)
 * @returns {true}
 */
function anglerAi(a) {
  const {m, dt, mobs, ctx} = a, b = m.body, S = m.bst, p = ctx.player;
  if (!a.water) return swimmer(a, {speed: 0, roam: 0, depth: [0, 0], turn: 1});
  S.cool = Math.max(0, (S.cool ?? 0) - dt);
  S.hang ??= b.y; // the height it first hung at: it goes back there when nothing is near
  if (!ANGLER_STATES.includes(m.state)) go(m, "hunt", 0);
  if (m.state === "bite") {
    b.vx = S.aim[0] * ANGLER.lunge; b.vy = S.aim[1] * ANGLER.lunge; b.vz = S.aim[2] * ANGLER.lunge; // committed: the lane is fixed
    if (!S.struck && touching(a, ANGLER.reach, ANGLER.dy)) { S.struck = true; hurtPlayer(a, ANGLER.damage * power(m), ANGLER.knock, "cave_angler"); }
    if (S.struck || m.timer <= 0 || b.hitWall) { go(m, "rest", ANGLER.rest); S.cool = ANGLER.cooldown; }
    return drive(a, {gravity: 0, jump: 0});
  }
  if (m.state === "gape") {
    a.face(a.toP); steer(a, 0, 0, {fly: true, face: false}); hover(a, b.y, {gain: 1, max: 1});
    if (!playerIn(a, ANGLER.gape + ANGLER.slack, ANGLER.vertical, ANGLER.chest)) { go(m, "hunt", 0); S.cool = ANGLER.cooldown / 2; m.tell = 0; }
    else {
      const dx = b.x - p.x, dz = b.z - p.z, k = Math.min(1, ANGLER.suck * dt / (Math.hypot(dx, dz) || 1));
      mobs.hooks.pushPlayer?.(dx * k, dz * k); // the pull: the water runs into its mouth (the hook the root snare holds you with)
      if (m.timer <= 0) {
        S.aim = unit([b.x, b.y + b.h / 2, b.z], [p.x, p.y + ANGLER.chest, p.z]); S.struck = false;
        go(m, "bite", ANGLER.lane / ANGLER.lunge); a.face(heading(S.aim[0], S.aim[2])); say(a, "ug_angler_bite"); bubbles(a);
      }
    }
    return drive(a, {gravity: 0, jump: 0, drag: ANGLER.drag});
  }
  if (m.state === "rest") {
    steer(a, 0, 0, {fly: true, face: false}); hover(a, b.y, {gain: 1, max: 1}); // it does not sink while it rests
    if (m.timer <= 0) go(m, "hunt", 0);
    return drive(a, {gravity: 0, jump: 0, drag: ANGLER.drag});
  }
  if (S.cool <= 0 && playerIn(a, ANGLER.gape, ANGLER.vertical, ANGLER.chest)) { go(m, "gape", ANGLER.tell); warn(m, ANGLER.tell); say(a, "ug_angler_pull"); return drive(a, {gravity: 0, jump: 0, drag: ANGLER.drag}); }
  if (playerIn(a, ANGLER.hunt, ANGLER.vertical * 2, ANGLER.chest) && a.dist > ANGLER.keep) { // it drifts toward you, the lure first
    a.face(a.toP); steer(a, heading(p.x - b.x, p.z - b.z), ANGLER.creep, {fly: true, face: false});
    hover(a, p.y + ANGLER.chest, {gain: 0.6, max: 0.8});
  } else {
    steer(a, m.dir, 0, {fly: true, face: false}); hover(a, S.hang, {gain: 0.5, max: 0.8}); // nothing near: it hangs
  }
  a.idleSound(ANGLER.call);
  return drive(a, {gravity: 0, jump: 0, drag: 0.5});
}

const cave_angler = entry("cave_angler", {
  def: {name: "Cave Anglerfish", note: "A deep anglerfish. Its open mouth pulls you in: swim across it.", size: [1.1, 1], health: 60, speed: 2.4,
    hostile: true, danger: 3, cap: 3, water: true, swim: true, lit: true, weight: 0.3, blood: [0.5, 0.4, 0.6], // lit: its lure shines, so the dark rule of spawning (mobs.js) does not apply
    drops: [["chop", 1, 3, 0.9], ["tide_pearl", 1, 2, 0.3]], snd: {idle: "ug_angler_hum", hurt: "bst_hurt_big", die: "bst_die_big"},
    buddy: {element: "water", rarity: 4, catch: 0.2, size: "large", moves: [move("lure_pull", "Lure Pull", "water", 4, "area"), move("deep_bite", "Deep Bite", "water", 6, "melee")]}},
  model: () => [
    blk("head", "root", [1.0, 0.9, 1.1], [0, 0.55, -0.5], ANGLER_BODY),
    deco("crown", "head", [0.9, 0.2, 0.9], [0, 0.5, 0.05], ANGLER_BACK), deco("cheekL", "head", [0.1, 0.5, 0.8], [-0.52, -0.05, 0], ANGLER_BACK), deco("cheekR", "head", [0.1, 0.5, 0.8], [0.52, -0.05, 0], ANGLER_BACK),
    deco("upperTeeth", "head", [0.8, 0.12, 0.08], [0, -0.28, -0.56], ANGLER_TOOTH), ...pair("fang", "head", [0.07, 0.3, 0.07], [0.3, -0.42, -0.58], ANGLER_TOOTH),
    ...eyes("head", 0.32, 0.22, -0.56, 0.14, ANGLER_EYE),
    part("jaw", "head", [0.95, 0.2, 1.0], [0, -0.55, -0.1], [0, 0, 0.5], ANGLER_BELLY),
    deco("lowerTeeth", "jaw", [0.8, 0.14, 0.08], [0, 0.17, -0.48], ANGLER_TOOTH), ...pair("lowFang", "jaw", [0.06, 0.28, 0.06], [0.25, 0.2, -0.46], ANGLER_TOOTH),
    tail("body", "head", [0.7, 0.7, 0.8], [0, -0.05, 0.9], ANGLER_BODY), tail("tailBase", "body", [0.4, 0.4, 0.6], [0, 0, 0.8], ANGLER_BACK), tail("fin", "tailBase", [0.06, 0.6, 0.5], [0, 0, 0.6], ANGLER_FIN),
    ...pair("pectoral", "head", [0.3, 0.05, 0.3], [0.55, -0.2, 0.3], ANGLER_FIN),
    stalk("rod", "head", [0.05, 0.9, 0.05], [0, 0.45, -0.3], ANGLER_FIN, {rot: [ANGLER_LURE.rod, 0, 0]}),
    blk("lure", "rod", [0.24, 0.24, 0.24], [0, 0.95, 0], ANGLER_GLOW, {glow: true}),
  ],
  ai: anglerAi,
  /** Query. An angler at rest, mouth open, takes double damage. */
  hurt: (m, amount) => amount * restFactor(m.state),
  /** Command. Waves the tail, opens the jaw through the gape and the bite and the rest, droops the rod, and sets the lure's brightness. */
  anim(m, {set, g}) {
    const wave = Math.sin(m.age * (1.6 + m.speedNow) + m.id), amp = 0.12 + m.speedNow * 0.04;
    set("body", 0, wave * amp); set("tailBase", 0, wave * amp * 2); set("fin", 0, wave * amp * 3);
    const u = m.state === "gape" ? progress(m.timer, ANGLER.tell) : m.state === "rest" ? progress(m.timer, ANGLER.rest) : 0.5;
    const open = m.state === "gape" ? Math.min(1, u * 3) : m.state === "bite" ? 1 : m.state === "rest" ? 1 - u : 0;
    set("jaw", -0.9 * open);
    set("rod", ANGLER_LURE.rod + (m.state === "gape" ? 0.5 * u : 0) + Math.sin(m.age * 1.1 + m.id) * 0.1);
    g.rotation.x = m.state === "bite" ? Math.max(-0.6, Math.min(0.6, Math.atan2(m.body.vy, m.speedNow))) : 0;
    glowLevel(m, lureLevel(m.state, u));
  },
});

export const FLOODED_CAVE_KINDS = {moray, cave_angler};
