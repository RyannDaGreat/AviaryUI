/**
 * The creatures of the Ember Orchard (agents/plans/underground_biomes.md B1, in the Basalt Deep): warm ash soil, small lava pools with stone rims, glowing lilies.
 * Both are fireproof, and both keep LAVA_MARGIN blocks away from lava cells when they wander (the margin code is shared with hall.js).
 *
 *  - lily moth: a slow flier that drifts from ember lily to ember lily within MOTH.sight blocks and hovers at each for a few seconds. Passive; drops nothing.
 *  - ember elk: a herd grazer, calm. Cornered (you within 2.5 blocks and no free cell behind it) or hit, the antlers flare and the head lowers for 1.0 s
 *    (the tell), then it charges about 4 blocks along one straight line (damage 5, knock), then rests for 3 s with its guard down.
 */
import {part, blk, limb, deco, tail, pair, eyes, legs4, trot, stride, entry, grazer, go, warn, say, steer, drive, heading, hover, touching, hurtPlayer, power, glowLevel} from "../kit.js";
import {progress} from "../../enemies/kit.js";
import {ID, blocks} from "../../blocks.js";
import {move} from "../schema.js";
import {cellNear, freeBehind} from "./vein.js";
import {surfaceUnder} from "./ground.js";

/* ---------- numbers ---------- */

/** How far (blocks) every creature of the Basalt Deep stays from lava cells (the plan: 3 blocks), measured to the edge of the cell. */
export const LAVA_MARGIN = 3;
/** `cellNear` measures to the middle of a cell, so a cell's edge lies this much (blocks) nearer than its middle. */
const CELL_HALF = 0.5;
/** Blocks a fleeing body covers between two looks for lava (its top speed, 4.2 blocks per second, times LAVA.every): the look reaches this much past the margin, so a cell is seen before the margin reaches it. */
const LOOK_AHEAD = 1;
/** How far (blocks) the look for lava reaches from a body, to the middle of a cell. */
const LAVA_LOOK = LAVA_MARGIN + CELL_HALF + LOOK_AHEAD;
/**
 * The look for lava. `every`: seconds between two looks of one creature (the look is a few hundred block reads); `slots`: how many start times the looks of a group
 * are spread over; `ground`, `air`: the rows of cells it covers, from the row of the body's feet (a walker sees the floor and a pool's surface; a flier, the floor
 * well under it); `turn`: seconds a grazer keeps walking off after it turned from lava.
 */
export const LAVA = {every: 0.25, slots: 5, ground: [-2, 1], air: [-6, 1], turn: 1.5};

/**
 * The moth's numbers. Distances in blocks, speeds in blocks per second, times in seconds. `sight`, `rows`: it sees lilies this far away (horizontal) in these rows of
 * cells from its own. `speed`: its drift; `run`: its flight from a loud sound or a blow. `reach`: it hovers when it is this near (horizontal) to the lily's middle.
 * `hover`: [least, most] seconds it hovers at a lily. `above`: how high over the lily's top it hovers; `bob`, `bobRate`: the sway of its hover (blocks, radians per second).
 * `cruise`: its height over the floor while it has no lily; `floorScan`: how far down it looks for that floor. `climb`: the vertical pull (bestiary/kit.js `hover`).
 * `roam`, `turn`: its wander round home and seconds per heading. `scan`, `scanSlots`: seconds between looks for a lily and the spread of the looks. `giveUp`: seconds
 * of flying to a lily it cannot reach before it leaves it. `call`: seconds between idle sounds.
 */
export const MOTH = {sight: 10, rows: [-6, 3], speed: 0.8, run: 2.6, reach: 0.5, hover: [3, 3], above: 0.6, bob: 0.1, bobRate: 2, cruise: 1.6, floorScan: 8, climb: {gain: 1.5, max: 1.5},
  roam: 6, turn: 3, scan: 0.5, scanSlots: 5, giveUp: 12, call: 12};
/** The wing beat of the moth: `lift` is how far the wings are held up at rest (radians); each state has a beat rate (radians per second) and a swing (radians). */
export const FLAP = {lift: 0.3, drift: {rate: 26, amp: 0.8}, hover: {rate: 18, amp: 0.5}};

/**
 * The elk's numbers. `shy`, `roam`, `stroll`, `run`, `rest`, `zigzag`, `call`: the herd walk of bestiary/kit.js `grazer`. `corner`: you this near (horizontal) with no
 * free cell behind it starts the flare; `dy`: and within this much in height; `slack`: the flare is dropped when you get this much farther than `corner` (unless it
 * was hit). `tell`: the flare's length (at least 0.8 s). `charge`: the charge's speed; `distance`: it ends the charge after this many blocks (it then brakes for about
 * a block more, so the run is about 4 blocks); `chargeMax`: seconds after which a charge that is stuck ends anyway. `reach`: how far past the touching distance the antlers
 * hit. `damage`, `knock`. `restTime`: seconds it rests after the charge, `restHit`: damage taken then (times). `cooldown`: least seconds between two flares.
 */
export const ELK = {shy: 8, roam: 8, stroll: 0.7, run: 4.2, rest: [3, 5], zigzag: 0.2, call: 22, corner: 2.5, dy: 2, slack: 1, tell: 1.0, charge: 7, distance: 2.6, chargeMax: 1.2,
  reach: 0.9, damage: 5, knock: 7, restTime: 3, restHit: 1.5, cooldown: 3};
/** The elk's head pitch (radians; negative is down) grazing, at the end of the flare and charge, and resting; and the antlers' brightness (1 = as built): calm, what the flare adds, spent. */
export const ELK_POSE = {graze: -0.55, lowered: -0.9, rest: -0.3}, ELK_GLOW = {calm: 0.5, flare: 1, spent: 0.25};

/* ---------- lava: the margin every creature of the Basalt Deep keeps ---------- */

/**
 * Pure function. Whether a block id is lava (any level).
 *
 * @param {number} id - block id; unloaded cells are -1
 * @returns {boolean}
 * @example isLavaId(ID.lava_8) // true
 * @example isLavaId(ID.basalt) // false
 * @example isLavaId(-1) // false
 */
export const isLavaId = id => id > 0 && blocks[id].liquid === "lava";

/**
 * Pure function. The heading to take when lava lies at (dx, dz) from the body: `yaw` itself when it does not point toward the lava (away from it, or along it),
 * otherwise straight away from the lava.
 *
 * @param {number} yaw - the wanted heading (0 faces -z) @param {number} dx @param {number} dz - from the body to the middle of the lava cell
 * @returns {number} heading, radians
 * @example awayFromLava(0, 0, -2) // Math.PI
 * @example awayFromLava(0, 4, 0) // 0
 * @example awayFromLava(Math.PI, 0, -2) // Math.PI
 */
export const awayFromLava = (yaw, dx, dz) => -Math.sin(yaw) * dx - Math.cos(yaw) * dz > 0 ? heading(-dx, -dz) : yaw;

/**
 * Query. Whether a lava cell lies within LAVA_MARGIN blocks of a point.
 *
 * @param {{getBlock: Function}} world @param {number} x @param {number} y @param {number} z - the point @param {number[]} rows - [dyLo, dyHi]: rows of cells from the row of the point
 * @returns {boolean}
 */
export const lavaClose = (world, x, y, z, rows) => cellNear(world, x, y, z, LAVA_MARGIN + CELL_HALF, rows, isLavaId) !== null;

/**
 * Command. The heading a creature should take when it wants `yaw`: looks for the nearest lava cell (every LAVA.every seconds, or at every step when `urgent`), keeps it
 * in `bst.lava`, and turns the heading away from it when it points toward lava within the margin. Nothing near: `yaw` back.
 *
 * @param {object} a - an AI step @param {number} yaw - the wanted heading @param {number[]} rows - LAVA.ground or LAVA.air @param {boolean} [urgent] - look at once (a charge)
 * @returns {number} heading, radians
 */
export function lavaSafe(a, yaw, rows, urgent = false) {
  const {m, dt, mobs} = a, b = m.body, S = m.bst;
  S.lavaT = (S.lavaT ?? (m.id % LAVA.slots) * LAVA.every / LAVA.slots) - dt;
  if (urgent || S.lavaT <= 0) { S.lavaT = LAVA.every; S.lava = cellNear(mobs.world, b.x, b.y, b.z, LAVA_LOOK, rows, isLavaId); }
  if (!S.lava) return yaw;
  const dx = S.lava.x + CELL_HALF - b.x, dz = S.lava.z + CELL_HALF - b.z;
  return Math.hypot(dx, dz) <= LAVA_MARGIN + CELL_HALF ? awayFromLava(yaw, dx, dz) : yaw;
}

/**
 * Command. One step of a grazing kind that keeps off lava: the herd walk of `grazer`, except that a walk (or a flight from you) that points toward lava within the margin
 * turns straight away from it (a walk then goes on for LAVA.turn seconds that way). Shared with hall.js.
 *
 * @param {object} a - an AI step (bestiary/kit.js entry) @param {object} o - the numbers of `grazer` @param {number[]} rows - LAVA.ground
 * @returns {true}
 */
export function grazeSafely(a, o, rows) {
  const {m} = a, b = m.body, S = m.bst, fleeing = m.provoked > 0 || m.fleeTimer > 0 || S.fleeT > 0;
  const want = !fleeing ? m.dir : m.fleeTimer > 0 && m.fleeFrom ? heading(b.x - m.fleeFrom.x, b.z - m.fleeFrom.z) : a.toP + Math.PI;
  const safe = lavaSafe(a, want, rows);
  if (safe === want) return grazer(a, o);
  if (fleeing) { m.state = "flee"; steer(a, safe, o.run); return drive(a); }
  m.dir = safe; go(m, "walk", LAVA.turn); steer(a, safe, o.stroll);
  return drive(a);
}

/* ---------- lily moth ---------- */

const MOTH_BODY = "#4a2a1c", MOTH_FUR = "#7a4a2a", MOTH_WING = "#ff8a2a", MOTH_WING_DARK = "#d85a14", MOTH_TIP = "#ffd27a", MOTH_ANTENNA = "#2a1810", MOTH_EYE = "#150c08";

/**
 * Pure function. How far the moth's wings are raised (radians) at a time: held up a little at rest, beating with a rate and a swing that depend on the state
 * (slower and smaller while it hovers).
 *
 * @param {string} state - the moth's state @param {number} t - seconds (its age)
 * @returns {number}
 * @example wingAngle("drift", 0) // FLAP.lift
 * @example wingAngle("drift", Math.PI / 2 / FLAP.drift.rate) // FLAP.lift + FLAP.drift.amp
 * @example wingAngle("hover", Math.PI / 2 / FLAP.hover.rate) // FLAP.lift + FLAP.hover.amp
 */
export const wingAngle = (state, t) => { const f = state === "hover" ? FLAP.hover : FLAP.drift; return FLAP.lift + Math.sin(t * f.rate) * f.amp; };

/**
 * Query. The nearest ember lily within MOTH.sight blocks of a body that is not near lava, preferring any but the one it visited last (so it drifts between lilies);
 * the last one only when it is the only one. Null when there is none.
 *
 * @param {{getBlock: Function}} world @param {{x: number, y: number, z: number}} b - the moth's body @param {{x: number, y: number, z: number}|null} visited - the last lily's cell
 * @returns {{x: number, y: number, z: number}|null} the lily's cell
 */
function lilyNear(world, b, visited) {
  const pick = skip => cellNear(world, b.x, b.y, b.z, MOTH.sight, MOTH.rows, (id, x, y, z) => id === ID.flower_emberlily && !(skip && skip.x === x && skip.y === y && skip.z === z)
    && !lavaClose(world, x + CELL_HALF, y, z + CELL_HALF, LAVA.ground));
  return pick(visited) ?? pick(null);
}

/**
 * Command. One AI step of the lily moth. States: "drift" (flies to the lily it chose, or wanders round home when there is none), "hover" (stays over a lily for
 * MOTH.hover seconds, swaying; then it picks another), "flee" (from a blow or a loud sound: a reaction row). It never goes within LAVA_MARGIN blocks of lava.
 *
 * @param {object} a - an AI step (bestiary/kit.js entry)
 * @returns {true}
 */
function mothAi(a) {
  const {m, dt, mobs} = a, b = m.body, S = m.bst, w = mobs.world;
  /** Query. The height it flies at over the floor under it (its own height where there is no floor in reach). */
  const cruise = () => { const floor = surfaceUnder(w, b.x, b.y, b.z, MOTH.floorScan); return floor ? floor.y + MOTH.cruise : b.y; };
  if (m.fleeTimer > 0 || m.provoked > 0) {
    S.flower = null; m.state = "flee";
    const away = m.fleeFrom ? heading(b.x - m.fleeFrom.x, b.z - m.fleeFrom.z) : a.toP + Math.PI;
    steer(a, lavaSafe(a, away, LAVA.air), MOTH.run, {fly: true}); hover(a, cruise(), MOTH.climb);
    return drive(a, {gravity: 0, jump: 0});
  }
  if (m.state === "flee") go(m, "drift", 0);
  S.scanT = (S.scanT ?? (m.id % MOTH.scanSlots) * MOTH.scan / MOTH.scanSlots) - dt;
  if (!S.flower && S.scanT <= 0) { S.scanT = MOTH.scan; S.flower = lilyNear(w, b, S.visited ?? null); S.seekT = 0; }
  if (S.flower && w.getBlock(S.flower.x, S.flower.y, S.flower.z) !== ID.flower_emberlily) S.flower = null; // picked
  const f = S.flower, overLily = f && f.y + 1 + MOTH.above;
  if (m.state === "hover" && !f) go(m, "drift", 0);
  if (m.state === "hover") {
    steer(a, 0, 0, {fly: true, face: false}); hover(a, overLily + Math.sin(m.age * MOTH.bobRate) * MOTH.bob, MOTH.climb);
    if (m.timer <= 0) { S.visited = f; S.flower = null; S.scanT = 0; go(m, "drift", 0); }
    return drive(a, {gravity: 0, jump: 0});
  }
  a.idleSound(MOTH.call);
  if (f) {
    const dx = f.x + CELL_HALF - b.x, dz = f.z + CELL_HALF - b.z;
    S.seekT += dt;
    if (Math.hypot(dx, dz) <= MOTH.reach) { go(m, "hover", MOTH.hover[0] + Math.random() * MOTH.hover[1]); return drive(a, {gravity: 0, jump: 0}); }
    if (S.seekT > MOTH.giveUp) { S.visited = f; S.flower = null; } // it cannot get there
    else { m.state = "drift"; steer(a, lavaSafe(a, heading(dx, dz), LAVA.air), MOTH.speed, {fly: true}); hover(a, overLily, MOTH.climb); return drive(a, {gravity: 0, jump: 0}); }
  }
  if (m.timer <= 0) { // no lily: a slow wander round home
    go(m, "drift", MOTH.turn * (0.6 + Math.random() * 0.8));
    m.dir = Math.hypot(b.x - m.home[0], b.z - m.home[1]) > MOTH.roam ? heading(m.home[0] - b.x, m.home[1] - b.z) : m.dir + (Math.random() - 0.5) * 2;
  }
  m.dir = lavaSafe(a, m.dir, LAVA.air);
  steer(a, m.dir, MOTH.speed, {fly: true}); hover(a, cruise(), MOTH.climb);
  return drive(a, {gravity: 0, jump: 0});
}

const lily_moth = entry("lily_moth", {
  def: {name: "Lily Moth", note: "A small orange moth that drifts between ember lilies. It is harmless.", size: [0.5, 0.3], health: 3, speed: MOTH.speed, fly: true, fireproof: true, cap: 10,
    weight: 0.05, blood: [1, 0.6, 0.2], drops: [], snd: {idle: "ug_moth_flutter", hurt: "bst_hurt_small", die: "bst_die_small"},
    buddy: {element: "fire", rarity: 1, catch: 0.7, size: "tiny", moves: [move("ember_dust", "Ember Dust", "fire", 2, "melee")]}},
  model: () => [
    blk("body", "root", [0.1, 0.1, 0.26], [0, 0.18, 0], MOTH_BODY), deco("fur", "body", [0.12, 0.08, 0.12], [0, 0.01, -0.06], MOTH_FUR),
    blk("head", "body", [0.1, 0.1, 0.09], [0, 0, -0.17], MOTH_FUR), ...pair("antenna", "head", [0.015, 0.015, 0.14], [0.03, 0.05, -0.1], MOTH_ANTENNA, {rot: [0.5, 0, 0]}),
    ...pair("eye", "head", [0.03, 0.04, 0.02], [0.03, 0.01, -0.05], MOTH_EYE),
    ...[["L", -1], ["R", 1]].flatMap(([name, side]) => [
      part(`wing${name}`, "body", [0.22, 0.02, 0.2], [side * 0.05, 0.04, -0.02], [side * 0.11, 0, 0], MOTH_WING), deco(`wingTip${name}`, `wing${name}`, [0.1, 0.02, 0.14], [side * 0.08, 0, 0.02], MOTH_TIP),
      part(`hind${name}`, "body", [0.16, 0.02, 0.16], [side * 0.05, 0.04, 0.1], [side * 0.08, 0, 0], MOTH_WING_DARK),
    ]),
  ],
  ai: mothAi,
  /** Command. Poses the wings: held up and beating, slower and smaller while it hovers. */
  anim(m, {set}) {
    const up = wingAngle(m.state, m.age + m.id);
    set("wingL", 0, 0, -up); set("wingR", 0, 0, up); set("hindL", 0, 0, -up * 0.8); set("hindR", 0, 0, up * 0.8);
  },
});

/* ---------- ember elk ---------- */

const ELK_COAT = "#2c2a2b", ELK_DARK = "#1e1c1d", ELK_BELLY = "#4a4442", ELK_MUZZLE = "#5a4a46", ELK_COAL = "#ff7a22", ELK_COAL_HOT = "#ffb347", ELK_EYE = "#ffb347";

/**
 * Pure function. How much of a blow an elk takes: more while it rests after a charge (its guard is down).
 *
 * @param {string} state - the elk's state
 * @returns {number} factor on the damage
 * @example elkFactor("rest") // 1.5
 * @example elkFactor("graze") // 1
 */
export const elkFactor = state => state === "rest" ? ELK.restHit : 1;

/**
 * Pure function. The head pitch (radians; negative is down) and the antlers' brightness of an elk in a state: grazing head down, the flare (the head lowers and the
 * antlers brighten with `u`, the progress through the tell, 0 to 1), the charge (head low, antlers bright), rest (head low, antlers dim).
 *
 * @param {string} state - the elk's state @param {number} u - progress through the flare, 0 to 1
 * @returns {{head: number, glow: number}}
 * @example elkPose("graze", 0).head // -0.55
 * @example elkPose("flare", 0.5).head // -0.45
 * @example elkPose("flare", 1).glow // 1.5
 * @example elkPose("charge", 0).head // -0.9
 * @example elkPose("rest", 0) // {head: -0.3, glow: 0.25}
 * @example elkPose("walk", 0) // {head: 0, glow: 0.5}
 */
export function elkPose(state, u) {
  if (state === "graze") return {head: ELK_POSE.graze, glow: ELK_GLOW.calm};
  if (state === "flare") return {head: ELK_POSE.lowered * u, glow: ELK_GLOW.calm + ELK_GLOW.flare * u};
  if (state === "charge") return {head: ELK_POSE.lowered, glow: ELK_GLOW.calm + ELK_GLOW.flare};
  if (state === "rest") return {head: ELK_POSE.rest, glow: ELK_GLOW.spent};
  return {head: 0, glow: ELK_GLOW.calm};
}

/**
 * Command. One AI step of the ember elk. States: the herd walk of `grazer` ("graze", "walk", "flee", kept off lava by `grazeSafely`) while calm; when you stand within
 * ELK.corner blocks and it has no free cell behind it (or it was hit) it goes "flare" (the tell, ELK.tell s: still, facing you, the head lowers and the antlers
 * brighten; dropped when you back off beyond ELK.corner + ELK.slack unless it was hit), then "charge" (a committed straight run of ELK.distance blocks; hurts once on
 * touching; it stops short of lava), then "rest" (guard down).
 *
 * @param {object} a - an AI step (bestiary/kit.js entry)
 * @returns {true}
 */
function elkAi(a) {
  const {m, dt, mobs, ctx} = a, b = m.body, S = m.bst, p = ctx.player;
  S.cool = Math.max(0, (S.cool ?? 0) - dt);
  const hit = m.provoked > (S.hitSeen ?? 0); S.hitSeen = m.provoked; // provoked counts down: a rise is a new hit
  if (m.state === "flare") {
    a.face(a.toP); steer(a, 0, 0, {face: false});
    if (!(m.provoked > 0) && a.dist > ELK.corner + ELK.slack) { go(m, "graze", 1); S.cool = ELK.cooldown / 2; m.tell = 0; } // you backed off
    else if (m.timer <= 0) { m.dir = a.toP; S.struck = false; S.from = {x: b.x, z: b.z}; go(m, "charge", ELK.chargeMax); say(a, "ug_elk_charge"); }
    return drive(a, {jump: 0});
  }
  if (m.state === "charge") {
    const lavaAhead = lavaSafe(a, m.dir, LAVA.ground, true) !== m.dir;
    steer(a, m.dir, ELK.charge);
    if (!S.struck && touching(a, b.w / 2 + ELK.reach, ELK.dy)) { S.struck = true; hurtPlayer(a, ELK.damage * power(m), ELK.knock, "ember_elk"); }
    if (S.struck || b.hitWall || lavaAhead || m.timer <= 0 || Math.hypot(b.x - S.from.x, b.z - S.from.z) >= ELK.distance) { go(m, "rest", ELK.restTime); S.cool = ELK.cooldown; }
    return drive(a, {jump: 0});
  }
  if (m.state === "rest") {
    steer(a, 0, 0, {face: false});
    if (m.timer <= 0) go(m, "graze", 1);
    return drive(a, {jump: 0});
  }
  const cornered = !p.dead && a.dist < ELK.corner && Math.abs(p.y - b.y) < ELK.dy && !freeBehind(mobs.world, b, a.toP + Math.PI);
  if (S.cool <= 0 && (cornered || hit)) { go(m, "flare", ELK.tell); warn(m, ELK.tell); say(a, "ug_elk_call"); return drive(a, {jump: 0}); }
  return grazeSafely(a, ELK, LAVA.ground);
}

const ember_elk = entry("ember_elk", {
  def: {name: "Ember Elk", note: "A charcoal elk with glowing antlers. When its head drops, step aside.", size: [1.6, 1.8],
    health: 28, speed: ELK.stroll, fireproof: true, cap: 10, herd: [3, 5], weight: 0.6, danger: 2, step: 0.9, blood: [0.9, 0.4, 0.15], drops: [["chop", 1, 2, 1], ["glow_antler", 1, 1, 0.4]],
    snd: {idle: "ug_elk_call", hurt: "bst_hurt_big", die: "bst_die_big"},
    buddy: {element: "fire", rarity: 2, catch: 0.4, size: "large", moves: [move("antler_ram", "Antler Ram", "fire", 5, "melee")]}},
  model: () => [
    ...legs4((n, sx, sz) => limb(n, "root", [0.17, 0.9, 0.17], [sx * 0.28, 0.92, sz * 0.5], ELK_DARK)),
    blk("body", "root", [0.76, 0.64, 1.5], [0, 1.2, 0], ELK_COAT),
    deco("belly", "body", [0.7, 0.12, 1.2], [0, -0.28, 0], ELK_BELLY), deco("saddle", "body", [0.5, 0.1, 0.9], [0, 0.3, 0.1], ELK_DARK), deco("rump", "body", [0.5, 0.3, 0.12], [0, 0.1, 0.74], ELK_DARK),
    deco("neck", "body", [0.3, 0.5, 0.34], [0, 0.34, -0.7], ELK_COAT),
    blk("head", "body", [0.34, 0.38, 0.52], [0, 0.56, -0.98], ELK_COAT),
    deco("muzzle", "head", [0.24, 0.22, 0.2], [0, -0.08, -0.32], ELK_MUZZLE), ...pair("ear", "head", [0.14, 0.06, 0.1], [0.22, 0.1, 0.1], ELK_DARK), ...eyes("head", 0.12, 0.06, -0.2, 0.05, ELK_EYE),
    ...pair("beam", "head", [0.08, 0.6, 0.08], [0.12, 0.44, 0.08], ELK_COAL, {glow: true}), ...pair("tineLow", "head", [0.07, 0.07, 0.4], [0.2, 0.5, -0.08], ELK_COAL_HOT, {glow: true}),
    ...pair("tineHigh", "head", [0.07, 0.5, 0.07], [0.22, 0.82, 0.06], ELK_COAL, {glow: true}), ...pair("tip", "head", [0.09, 0.09, 0.09], [0.22, 1.1, 0.06], ELK_COAL_HOT, {glow: true}),
    tail("tailStub", "body", [0.1, 0.1, 0.14], [0, 0.18, 0.74], ELK_DARK),
  ],
  ai: elkAi,
  /** Query. An elk resting after its charge takes more of a blow. */
  hurt: (m, amount) => amount * elkFactor(m.state),
  /** Command. Poses the legs, the head (down to graze, lowering through the flare) and the antlers' glow (brighter through the flare and the charge). */
  anim(m, {set}) {
    const pose = elkPose(m.state, m.state === "flare" ? progress(m.timer, ELK.tell) : 0);
    trot(set, stride(m, 0.7, 0.3));
    set("head", m.state === "graze" ? pose.head + Math.sin(m.age * 3 + m.id) * 0.08 : pose.head);
    glowLevel(m, pose.glow);
  },
});

export const ORCHARD_KINDS = {lily_moth, ember_elk};
