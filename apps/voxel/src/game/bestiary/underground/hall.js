/**
 * The creatures of the Column Hall (agents/plans/underground_biomes.md B2, in the Basalt Deep): a hall of six-sided basalt columns of different heights with gaps
 * between them. Both are fireproof, and both keep LAVA_MARGIN blocks away from lava cells when they move (orchard.js has the margin code).
 *
 *  - slag grub: a fat, dark red grub that grazes slowly. A loose dropped `rubble` item within 4 blocks draws it: it crawls to the item, eats it (the item entity is
 *    removed) and, a few seconds later (inside the same minute), drops one `slag_nugget` at its feet. Passive. It runs from column adders (reaction row).
 *  - column adder: a black snake with ember lines, 2.0 blocks long. It lies still on the floor in the gaps between the columns. You within 3.5 blocks: the hood
 *    flares and it hisses for 0.8 s (the tell), then it strikes (a lunge of about 2 blocks, damage 5), then it goes back to where it lay and rests for 3 s with its guard down.
 *
 * Dropped items are reached through `mobs.hooks.drops` (list, remove), the way the packrat takes them (vein.js).
 */
import {part, blk, limb, deco, tail, pair, eyes, legs4, trot, stride, entry, go, warn, say, steer, drive, heading, touching, hurtPlayer, power, glowLevel} from "../kit.js";
import {progress} from "../../enemies/kit.js";
import {items} from "../../items.js";
import {move} from "../schema.js";
import {LAVA, lavaSafe, grazeSafely} from "./orchard.js";

/* ---------- numbers ---------- */

/** The item key of what a slag grub eats, and of what it leaves. */
const RUBBLE_KEY = "rubble", NUGGET_KEY = "slag_nugget";
/**
 * The grub's numbers. Distances in blocks, speeds in blocks per second, times in seconds. `shy`, `roam`, `stroll`, `run`, `rest`, `zigzag`, `call`: the herd walk
 * of bestiary/kit.js `grazer` (it is slow). `sight`, `sightDy`: it sees loose rubble within this far (horizontal) and this much up or down. `minAge`: seconds an item
 * must have lain on the ground (a thrown item is still bouncing before). `crawl`: its speed to the item. `reach`, `dy`: it eats an item this near. `eat`: seconds it
 * stays still, chewing. `digest`: seconds from the swallow to the nugget. `scan`, `scanSlots`: seconds between looks and the spread of the looks of a group.
 * `giveUp`: seconds of crawling to an item it cannot reach before it leaves that item alone.
 */
export const GRUB = {shy: 3, roam: 5, stroll: 0.4, run: 1.6, rest: [3, 6], zigzag: 0.1, call: 20, sight: 4, sightDy: 2, minAge: 0.5, crawl: 0.8, reach: 0.5, dy: 1.6, eat: 2.5, digest: 6,
  scan: 0.5, scanSlots: 5, giveUp: 10};

/** The adder's length (blocks) and its body after the head: [length, thickness] of each segment, front to back; head 0.4 + these = 2.0. */
export const ADDER_LENGTH = 2.0, HEAD_LENGTH = 0.4;
const ADDER_SEGS = [[0.4, 0.3], [0.36, 0.26], [0.32, 0.22], [0.28, 0.18], [0.24, 0.14]];
/**
 * The adder's numbers. `trigger`: you this near (horizontal) and within `dy` in height wake it; `slack`: the flare is dropped when you get this much farther than `trigger`.
 * `tell`: the hiss's length (at least 0.8 s). `lunge`: the strike's speed; `distance`: it ends the strike after this many blocks (about 2 blocks with the step it ends
 * on; it stops dead there and turns back); `strikeMax`: seconds after which a strike that is stuck ends anyway. `reach`: how far past the touching distance the fangs hit.
 * `damage`, `knock`. `retreat`: its speed back to where it lay, `nest`: how near that counts as back, `retreatMax`: seconds after which it rests wherever it is.
 * `restTime`: seconds it rests, `restHit`: damage taken then (times). `cooldown`: least seconds between two flares.
 */
export const ADDER = {trigger: 3.5, slack: 1, dy: 2, tell: 0.8, lunge: 6, distance: 1.8, strikeMax: 0.8, reach: 1.4, damage: 5, knock: 4, retreat: 2.5, nest: 0.4, retreatMax: 3, restTime: 3, restHit: 1.5, cooldown: 1};
/** The hood's angle (radians) at full flare, and the adder's glow (1 = as built): calm, what the flare adds, spent. */
export const HOOD = {open: 1.1}, EMBER_GLOW = {calm: 0.5, flare: 1.1, spent: 0.6};

/* ---------- pure helpers and queries ---------- */

/**
 * Query. The loose rubble the grub would eat next: the nearest of `list` (the game's `drops.list`: {stack: {id, n}, body, age}) that is rubble, within GRUB.sight and
 * GRUB.sightDy of the body, old enough, and not `skip`.
 *
 * @param {object[]} list - dropped items @param {{x: number, y: number, z: number}} b - the grub's body @param {object|null} skip - an item to leave
 * @returns {object|null}
 */
export function nearestRubble(list, b, skip) {
  let best = null, bestD = Infinity;
  for (const d of list) {
    const dist = Math.hypot(d.body.x - b.x, d.body.z - b.z);
    if (d === skip || d.age < GRUB.minAge || dist > GRUB.sight || dist >= bestD || Math.abs(d.body.y - b.y) > GRUB.sightDy || items[d.stack.id].key !== RUBBLE_KEY) continue;
    best = d; bestD = dist;
  }
  return best;
}

/**
 * Pure function. How much of a blow an adder takes: more while it rests after a strike.
 *
 * @param {string} state - the adder's state
 * @returns {number} factor on the damage
 * @example adderFactor("rest") // 1.5
 * @example adderFactor("lie") // 1
 */
export const adderFactor = state => state === "rest" ? ADDER.restHit : 1;

/**
 * Pure function. The hood's flare (radians) of an adder in a state: folded while it lies, opening through the tell (`u`, progress through it, 0 to 1), wide through the
 * strike and the retreat, folded again at rest.
 *
 * @param {string} state - the adder's state @param {number} u - progress through the tell, 0 to 1
 * @returns {number}
 * @example hoodAngle("lie", 0) // 0
 * @example hoodAngle("flare", 0.5) // 0.55
 * @example hoodAngle("strike", 0) // 1.1
 * @example hoodAngle("rest", 1) // 0
 */
export function hoodAngle(state, u) {
  if (state === "flare") return HOOD.open * u;
  return state === "strike" || state === "retreat" ? HOOD.open : 0;
}

/**
 * Pure function. How bright the adder's ember lines shine (1 = as built): calm while it lies, rising through the tell, bright through the strike, dim at rest.
 *
 * @param {string} state - the adder's state @param {number} u - progress through the tell, 0 to 1
 * @returns {number}
 * @example emberGlow("lie", 0) // 0.5
 * @example emberGlow("flare", 1) // 1.6
 * @example emberGlow("rest", 0) // 0.6
 */
export function emberGlow(state, u) {
  if (state === "flare") return EMBER_GLOW.calm + EMBER_GLOW.flare * u;
  if (state === "strike" || state === "retreat") return EMBER_GLOW.calm + EMBER_GLOW.flare;
  return state === "rest" ? EMBER_GLOW.spent : EMBER_GLOW.calm;
}

/* ---------- slag grub ---------- */

const GRUB_SKIN = "#7a1f1a", GRUB_BAND = "#5a1412", GRUB_BELLY = "#a8453a", GRUB_HEAD = "#4a1210", GRUB_JAW = "#2a0a08", GRUB_LEG = "#3a0e0c", GRUB_GLINT = "#ff7a22", GRUB_EYE = "#150606";
/** z of the dark bands round the grub's body. */
const BANDS = [-0.12, 0.04, 0.2];

/**
 * Command. One AI step of the slag grub. States: "graze", "walk", "flee" (the herd walk of `grazer`, kept off lava), "crawl" (to a loose rubble item it saw within
 * GRUB.sight), "eat" (still, head chewing, GRUB.eat s after it swallowed the item). Each swallowed item puts a nugget in its belly: GRUB.digest seconds later it drops
 * one slag nugget at its feet. Frightened (hit, a reaction row, a fast approach) it drops the hunt and only flees.
 *
 * @param {object} a - an AI step (bestiary/kit.js entry)
 * @returns {true}
 */
function grubAi(a) {
  const {m, dt, mobs, ctx} = a, b = m.body, S = m.bst, drops = mobs.hooks.drops;
  S.belly ??= [];
  S.belly = S.belly.map(t => t - dt);
  const ready = S.belly.filter(t => t <= 0).length;
  if (ready) { S.belly = S.belly.filter(t => t > 0); mobs.hooks.drop(NUGGET_KEY, ready, b.x, b.y + 0.1, b.z); say(a, "ug_nugget_plop"); }
  if (m.state === "eat") {
    steer(a, 0, 0, {face: false});
    if (m.timer <= 0) go(m, "graze", 1);
    return drive(a, {jump: 0});
  }
  const alarmed = m.provoked > 0 || m.fleeTimer > 0 || S.fleeT > 0 || (a.dist < GRUB.shy && ctx.playerSpeed > 1.2 && !ctx.player.dead);
  if (alarmed) { S.target = null; return grazeSafely(a, GRUB, LAVA.ground); }
  S.scanT = (S.scanT ?? (m.id % GRUB.scanSlots) * GRUB.scan / GRUB.scanSlots) - dt;
  if (!S.target && S.scanT <= 0) { S.scanT = GRUB.scan; S.target = nearestRubble(drops.list, b, S.skip); S.seekT = 0; }
  const item = S.target;
  if (item) {
    S.seekT += dt;
    if (!drops.list.includes(item)) S.target = null; // the player picked it up first
    else if (S.seekT > GRUB.giveUp) { S.skip = item; S.target = null; } // it cannot reach it
    else {
      const d = item.body;
      if (Math.hypot(d.x - b.x, d.z - b.z) < GRUB.reach && Math.abs(d.y - b.y) < GRUB.dy) { drops.remove(item); S.target = null; S.belly.push(GRUB.digest); go(m, "eat", GRUB.eat); say(a, "ug_grub_munch"); }
      else { m.state = "crawl"; steer(a, lavaSafe(a, heading(d.x - b.x, d.z - b.z), LAVA.ground), GRUB.crawl); }
      return drive(a);
    }
  }
  if (m.state === "crawl") go(m, "graze", 1);
  return grazeSafely(a, GRUB, LAVA.ground);
}

const slag_grub = entry("slag_grub", {
  def: {name: "Slag Grub", note: "A fat red grub that eats rubble and leaves slag nuggets.", size: [0.7, 0.4], health: 8, speed: GRUB.stroll,
    fireproof: true, cap: 8, weight: 0.2, blood: [0.8, 0.2, 0.1], drops: [[NUGGET_KEY, 1, 1, 0.4]], snd: {idle: "ug_grub_munch", hurt: "bst_hurt_small", die: "bst_die_small"},
    buddy: {element: "fire", rarity: 2, catch: 0.6, size: "tiny", moves: [move("slag_spit", "Slag Spit", "fire", 3, "melee")]}},
  model: () => [
    blk("body", "root", [0.44, 0.32, 0.5], [0, 0.2, 0.04], GRUB_SKIN),
    deco("belly", "body", [0.4, 0.08, 0.44], [0, -0.14, 0], GRUB_BELLY), ...BANDS.map((z, i) => deco(`band${i}`, "body", [0.46, 0.34, 0.05], [0, 0, z], GRUB_BAND)),
    ...pair("glint", "body", [0.07, 0.05, 0.07], [0.1, 0.17, 0.12], GRUB_GLINT, {glow: true}),
    tail("rear", "body", [0.34, 0.26, 0.3], [0, -0.02, 0.24], GRUB_SKIN), deco("rearBand", "rear", [0.36, 0.28, 0.05], [0, 0, 0.14], GRUB_BAND),
    blk("head", "body", [0.3, 0.24, 0.2], [0, -0.02, -0.34], GRUB_HEAD),
    deco("jaw", "head", [0.2, 0.08, 0.12], [0, -0.1, -0.1], GRUB_JAW), ...eyes("head", 0.08, 0.04, -0.1, 0.04, GRUB_EYE),
    ...legs4((n, sx, sz) => limb(n, "root", [0.05, 0.1, 0.05], [sx * 0.2, 0.1, sz * 0.16], GRUB_LEG)),
  ],
  ai: grubAi,
  /** Command. A killed grub still holds its meal: the nuggets it was digesting drop where it fell. */
  death: (mobs, m) => { const b = m.body; for (const _ of m.bst?.belly ?? []) mobs.hooks.drop(NUGGET_KEY, 1, b.x, b.y + 0.1, b.z); },
  /** Command. Poses the legs (a slow shuffle), the rear (it sways as it crawls) and the head (down to graze, chewing while it eats). */
  anim(m, {set}) {
    trot(set, stride(m, 1.1, 0.5, 0.6));
    set("rear", 0, Math.sin(m.age * 3 + m.id) * 0.25 * Math.min(1, m.speedNow + 0.2));
    set("head", m.state === "eat" ? -0.3 + Math.sin(m.age * 14) * 0.15 : m.state === "graze" ? -0.25 + Math.sin(m.age * 3 + m.id) * 0.08 : 0);
  },
});

/* ---------- column adder ---------- */

const ADDER_SKIN = "#1a1618", ADDER_BACK = "#262022", ADDER_EMBER = "#ff6a1a", ADDER_HOOD = "#2a2224", ADDER_HOOD_GLOW = "#ff8a2a", ADDER_FANG = "#e8dcc8", ADDER_EYE = "#ffb347";

/**
 * Command. One AI step of the column adder. States: "lie" (still on the floor, wherever it spawned), "flare" (the tell, ADDER.tell s: facing you, hood opening, a hiss;
 * dropped when you back off beyond ADDER.trigger + ADDER.slack), "strike" (a committed straight lunge; hurts once on touching; it stops short of lava), "retreat" (back
 * to where it lay), "rest" (ADDER.restTime s, guard down), then "lie" again.
 *
 * @param {object} a - an AI step (bestiary/kit.js entry)
 * @returns {true}
 */
function adderAi(a) {
  const {m, dt, ctx} = a, b = m.body, S = m.bst, p = ctx.player;
  S.cool = Math.max(0, (S.cool ?? 0) - dt);
  const near = distance => !p.dead && a.dist < distance && Math.abs(p.y - b.y) < ADDER.dy;
  if (m.state === "flare") {
    a.face(a.toP); steer(a, 0, 0, {face: false});
    if (!near(ADDER.trigger + ADDER.slack)) { go(m, "lie", 0); S.cool = ADDER.cooldown; m.tell = 0; } // you backed off
    else if (m.timer <= 0) { m.dir = a.toP; S.struck = false; S.from = {x: b.x, z: b.z}; go(m, "strike", ADDER.strikeMax); say(a, "ug_adder_strike"); }
    return drive(a, {jump: 0});
  }
  if (m.state === "strike") {
    const lavaAhead = lavaSafe(a, m.dir, LAVA.ground, true) !== m.dir;
    steer(a, m.dir, ADDER.lunge);
    if (!S.struck && touching(a, b.w / 2 + ADDER.reach, ADDER.dy)) { S.struck = true; hurtPlayer(a, ADDER.damage * power(m), ADDER.knock, "column_adder"); }
    if (S.struck || b.hitWall || lavaAhead || m.timer <= 0 || Math.hypot(b.x - S.from.x, b.z - S.from.z) >= ADDER.distance) { b.vx = b.vz = 0; go(m, "retreat", ADDER.retreatMax); } // the lunge is spent: no coasting on
    return drive(a, {jump: 0});
  }
  if (m.state === "retreat") {
    const dx = m.home[0] - b.x, dz = m.home[1] - b.z;
    steer(a, lavaSafe(a, heading(dx, dz), LAVA.ground), ADDER.retreat);
    if (Math.hypot(dx, dz) <= ADDER.nest || m.timer <= 0) go(m, "rest", ADDER.restTime);
    return drive(a, {jump: 0});
  }
  if (m.state === "rest") {
    steer(a, 0, 0, {face: false});
    if (m.timer <= 0) { go(m, "lie", 0); S.cool = ADDER.cooldown; }
    return drive(a, {jump: 0});
  }
  m.state = "lie"; // a new creature starts "idle"
  steer(a, 0, 0, {face: false});
  if (S.cool <= 0 && near(ADDER.trigger)) { go(m, "flare", ADDER.tell); warn(m, ADDER.tell); say(a, "ug_adder_hiss"); }
  return drive(a, {jump: 0});
}

const column_adder = entry("column_adder", {
  def: {name: "Column Adder", note: "A black ember-lined snake among basalt columns. Step back when it hisses.",
    size: [0.8, 0.5], health: 22, speed: ADDER.retreat, hostile: true, danger: 3, fireproof: true, cap: 4, weight: 0.3, blood: [1, 0.45, 0.15], drops: [],
    snd: {idle: "ug_adder_hiss", hurt: "bst_hurt_small", die: "bst_die_small"},
    buddy: {element: "fire", rarity: 3, catch: 0.3, size: "medium", moves: [move("ember_fang", "Ember Fang", "fire", 5, "melee"), move("hood_flare", "Hood Flare", "fire", 2, "buff")]}},
  model: () => {
    const front = -ADDER_LENGTH / 2 + HEAD_LENGTH / 2; // the head's middle: the snake's middle is the creature's middle
    return [
      blk("head", "root", [0.3, 0.2, HEAD_LENGTH], [0, 0.2, front], ADDER_SKIN),
      ...pair("eye", "head", [0.05, 0.05, 0.04], [0.09, 0.06, -0.1], ADDER_EYE, {glow: true}), ...pair("fang", "head", [0.03, 0.09, 0.03], [0.05, -0.12, -0.17], ADDER_FANG),
      part("hoodL", "head", [0.03, 0.24, 0.3], [-0.12, 0, 0.18], [0, 0, 0.15], ADDER_HOOD), part("hoodR", "head", [0.03, 0.24, 0.3], [0.12, 0, 0.18], [0, 0, 0.15], ADDER_HOOD),
      deco("hoodEmberL", "hoodL", [0.04, 0.16, 0.2], [0, 0, 0.15], ADDER_HOOD_GLOW, {glow: true}), deco("hoodEmberR", "hoodR", [0.04, 0.16, 0.2], [0, 0, 0.15], ADDER_HOOD_GLOW, {glow: true}),
      ...ADDER_SEGS.flatMap(([length, thick], i) => {
        const name = `seg${i}`, parent = i === 0 ? "head" : `seg${i - 1}`;
        return [
          tail(name, parent, [thick, thick * 0.8, length], [0, 0, i === 0 ? HEAD_LENGTH / 2 : ADDER_SEGS[i - 1][0]], i % 2 ? ADDER_BACK : ADDER_SKIN),
          deco(`${name}ember`, name, [thick * 0.35, 0.03, length * 0.7], [0, thick * 0.4, length / 2], ADDER_EMBER, {glow: true}),
        ];
      }),
    ];
  },
  ai: adderAi,
  /** Query. An adder resting after its strike takes more of a blow. */
  hurt: (m, amount) => amount * adderFactor(m.state),
  /** Command. Poses the hood (opening through the tell), the head (raised while it flares and strikes) and the body (a slow weave while it moves); the ember lines brighten through the tell. */
  anim(m, {set}) {
    const u = m.state === "flare" ? progress(m.timer, ADDER.tell) : 0, hood = hoodAngle(m.state, u), moving = Math.min(1, m.speedNow);
    set("hoodL", 0, -hood); set("hoodR", 0, hood);
    set("head", m.state === "flare" || m.state === "strike" ? 0.35 : 0, Math.sin(m.age * 2 + m.id) * 0.08 * (1 - moving));
    ADDER_SEGS.forEach((_, i) => set(`seg${i}`, 0, Math.sin(m.age * 5 - i * 0.9) * (0.12 + 0.3 * moving)));
    glowLevel(m, emberGlow(m.state, u));
  },
});

export const HALL_KINDS = {slag_grub, column_adder};
