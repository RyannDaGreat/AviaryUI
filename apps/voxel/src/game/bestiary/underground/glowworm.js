/**
 * The creature of the Glowworm Cave (deep/biomes/glowworm_cave.js, in the Flooded Deep): a hall hung with glowing threads over still pools.
 *
 *  - glowworm queen: a giant larva that hangs from the grotto's roof on her own thread, her tail a lantern. Calm while you are quiet; the threads you tangle in the passage ring
 *    for her (deep/biomes/glow_watch.js), and a hit wakes her. She flares (the tell, 1.1 s), then drops on her thread to where you stand, closes on you and holds on for 2.4 s
 *    (3 bites of 2, and the hold slows you), then climbs back and hangs for 6 s before she tries again. A hit while she holds lets go (and her guard is down, 1.8 x damage).
 *  - pale frog: a small colourless frog that sits on the clay banks in a loose group and hops off the bank into the pool when you come close. It has no colour because
 *    it never sees the sun, and its eyes catch the thread light. It goes with the cave's glowmoths and glass shrimp (spawn rows of the biome); passive.
 */
import {blk, deco, pair, legs4, limb, stalk, trot, stride, entry, grazer, go, warn, say, drive, touching, hurtPlayer, power, glowLevel, puff} from "../kit.js";
import {progress} from "../../enemies/kit.js";
import {blocks} from "../../blocks.js";
import {move} from "../schema.js";

/* ---------- numbers ---------- */

/** The frog's group and how it moves (bestiary/kit.js grazer): shy distance, roam round the group, stroll and run (hop) speeds (blocks per second), rest periods, flee weave, call period. */
export const FROG = {shy: 4, roam: 6, stroll: 0.5, run: 3.4, rest: [4, 8], zigzag: 0.45, call: 14};

const FROG_BODY = "#c9d2c4", FROG_BACK = "#aab8ae", FROG_BELLY = "#e6ebe0", FROG_EYE = "#7ff0d8", FROG_LEG = "#b4c0b2";

const pale_frog = entry("pale_frog", {
  def: {name: "Pale Frog", note: "A colourless cave frog that hops into the pool as you near.", size: [0.5, 0.4], health: 4, speed: FROG.stroll, cap: 12,
    herd: [2, 4], weight: 0.2, blood: [0.5, 0.6, 0.5], drops: [], snd: {idle: "ug_frog_croak", hurt: "bst_hurt_small", die: "bst_die_small"},
    buddy: {element: "water", rarity: 1, catch: 0.75, size: "tiny", moves: [move("tongue_flick", "Tongue Flick", "water", 2, "melee")]}},
  model: () => [
    blk("body", "root", [0.4, 0.22, 0.48], [0, 0.22, 0], FROG_BODY),
    deco("back", "body", [0.34, 0.08, 0.4], [0, 0.13, -0.02], FROG_BACK), deco("belly", "body", [0.32, 0.06, 0.4], [0, -0.11, 0], FROG_BELLY),
    blk("head", "body", [0.34, 0.16, 0.2], [0, 0.02, -0.3], FROG_BODY),
    ...pair("eye", "head", [0.09, 0.09, 0.09], [0.11, 0.1, -0.04], FROG_EYE, {glow: true}),
    ...legs4((n, sx, sz) => limb(n, "root", [0.08, sz > 0 ? 0.2 : 0.12, 0.1], [sx * 0.2, 0.12, sz * 0.18], FROG_LEG)),
  ],
  ai: a => grazer(a, FROG),
  /** Command. Poses the legs (short hops) and the head (a little down while it sits). */
  anim(m, {set}) {
    trot(set, stride(m, 1.4, 0.5, 1));
    set("head", m.state === "graze" ? 0.1 + Math.sin(m.age * 1.6 + m.id) * 0.05 : 0);
  },
});

/* ---------- glowworm queen ---------- */

/**
 * The queen's numbers. `sense`: you this near (horizontal) and under her, and within `below` blocks of her roof, start the tell; an alarm (the tangle) or a hit widens that by `alert`
 * (a multiple) while it lasts. `alarm`: she feels a tangle within this many blocks. `tell`: the flare, seconds. `fall`: her speed on the thread (blocks per second), `steer`: her
 * horizontal creep toward you while she falls, `reach`: she grabs you within this past touching, `dropMax`: seconds after which a drop that never reached you is called off.
 * `damage`: the whole hold's bite, in `ticks` equal bites over `hold` seconds; `slow`: the share of each step the hold undoes; `knock`. `rise`: her climb back. `again`: seconds
 * on her thread before the next tell. `hang`: the thread's length when she hangs (blocks). `sway`: the sway of the hang (blocks). `guard`: damage taken in the hold (times).
 */
export const QUEEN = {sense: 11, below: 20, alert: 1.7, alarm: 40, tell: 1.1, fall: 10, steer: 2.6, reach: 0.5, dropMax: 4, damage: 6, ticks: 3, hold: 2.4, slow: 0.5, knock: 2, rise: 2.4, again: 6, hang: 3.2, sway: 0.25, guard: 1.8};
/** The most the queen looks up for a roof (blocks above her), and the least height (blocks) she keeps over a hanging spot's floor. */
const ROOF_SCAN = 40;
/** The queen's colours: cream skin, darker rings, the lantern (glows), silk thread, her eyes. */
const QUEEN_SKIN = "#d6dccb", QUEEN_RING = "#9fb0a2", QUEEN_LAMP = "#7ff5e6", QUEEN_SILK = "#bfe8ea", QUEEN_EYE = "#0c1a1c", LURES = 6;

/**
 * Query. The height of the first solid block over a point within ROOF_SCAN blocks, or null.
 *
 * @param {{getBlock: Function}} world @param {number} x @param {number} y @param {number} z
 * @returns {number|null}
 * @example roofOver({getBlock: (x, y, z) => y >= 7 ? 1 : 0}, 0.5, 2.5, 0.5) // 7 (when block 1 is solid)
 */
export function roofOver(world, x, y, z) {
  for (let up = 0; up < ROOF_SCAN; up++) { const id = world.getBlock(Math.floor(x), Math.floor(y) + up, Math.floor(z)); if (id > 0 && blocks[id].solid) return Math.floor(y) + up; }
  return null;
}

/**
 * Pure function. How many of the hold's bites are due after `elapsed` seconds in it: one per `hold / ticks` seconds, all of them once the hold is over.
 *
 * @param {number} elapsed @returns {number} 0 to QUEEN.ticks
 * @example biteDue(0.5) // 0
 * @example biteDue(0.8) // 1
 * @example biteDue(5) // 3
 */
export const biteDue = elapsed => Math.min(QUEEN.ticks, Math.floor(elapsed / (QUEEN.hold / QUEEN.ticks) + 1e-9));

/**
 * Command. One AI step of the queen. States: "hang" (on her thread, swaying; a tell starts when you are under her, a tangle rang, or she was hit), "tell" (the flare), "drop" (falls
 * on the thread toward you), "hold" (on you: bites, slows you), "climb" (back up to her hang).
 *
 * @param {object} a - an AI step (bestiary/kit.js entry)
 * @returns {true}
 */
function queenAi(a) {
  const {m, dt, mobs, toP} = a, b = m.body, S = m.bst, p = a.ctx.player, Q = QUEEN;
  S.top ??= roofOver(mobs.world, b.x, b.y + b.h, b.z) ?? b.y + b.h + Q.hang;
  S.rest ??= S.top - b.h - Q.hang;
  S.again = (S.again ?? 0) - dt;
  const hit = m.provoked > (S.hitSeen ?? 0); S.hitSeen = m.provoked; // provoked counts down: a rise is a new hit
  const bell = mobs.glowAlarm && mobs.glowAlarm.until > mobs.time && Math.hypot(mobs.glowAlarm.x - b.x, mobs.glowAlarm.z - b.z) < Q.alarm;
  const reach = (bell || m.provoked > 0 ? Q.alert : 1) * Q.sense;
  b.vx = b.vz = 0;
  if (m.state === "tell") {
    b.vy = 0;
    if (m.timer <= 0) go(m, "drop", Q.dropMax);
  } else if (m.state === "drop") {
    const floor = Math.max(p.y - 0.4, S.top - b.h - Q.below);
    b.vy = -Q.fall; b.vx = -Math.sin(toP) * Q.steer; b.vz = -Math.cos(toP) * Q.steer;
    if (!p.dead && touching(a, b.w / 2 + Q.reach, b.h)) { S.paid = 0; S.slowFrom = {x: p.x, z: p.z}; go(m, "hold", Q.hold); say(a, "foe_lunge"); }
    else if (b.y <= floor || b.onGround || m.timer <= 0) go(m, "climb", 30);
  } else if (m.state === "hold") {
    const gap = Math.hypot(b.x - p.x, b.z - p.z) || 1, touch = (b.w + p.w) / 2;
    b.x = p.x + (b.x - p.x) / gap * touch; b.z = p.z + (b.z - p.z) / gap * touch; b.vy = 0;
    a.face(toP);
    const dx = (p.x - S.slowFrom.x) * Q.slow, dz = (p.z - S.slowFrom.z) * Q.slow;
    mobs.hooks.pushPlayer?.(-dx, -dz);
    S.slowFrom = {x: p.x - dx, z: p.z - dz};
    const over = m.timer <= 0, due = over ? Q.ticks : biteDue(Q.hold - m.timer);
    for (; S.paid < due; S.paid++) hurtPlayer(a, Q.damage / Q.ticks * power(m), Q.knock, "glowworm_queen");
    if (over || p.dead || hit) go(m, "climb", 30);
  } else if (m.state === "climb") {
    b.vy = Q.rise;
    if (b.y >= S.rest) { go(m, "hang", 1); S.again = Q.again; }
  } else {
    if (m.state !== "hang") go(m, "hang", 1);
    b.vy += ((S.rest + Math.sin(m.age * 0.9 + m.id) * Q.sway - b.y) * 3 - b.vy) * Math.min(1, dt * 4);
    const under = !p.dead && a.dist < reach && p.y < b.y + b.h && p.y > S.top - Q.below;
    if (S.again <= 0 && under) { go(m, "tell", Q.tell); warn(m, Q.tell); say(a, "ug_queen_hum"); puff(a, [0.5, 1, 0.95], 8, 0.8, 0.1, 1, -0.2, 0.2); }
  }
  return drive(a, {gravity: 0, jump: 0, step: 0});
}

/** Pure function. The queen's parts: her segments, the lantern at her tail, a head with two small eyes, the thread above her and the lure strands that hang from the lantern. */
const queenModel = () => [
  blk("lamp", "root", [1.1, 0.9, 1.1], [0, 0.45, 0], QUEEN_LAMP, {glow: true}),
  blk("s1", "root", [1.25, 0.8, 1.25], [0, 1.3, 0], QUEEN_SKIN), deco("r1", "s1", [1.3, 0.12, 1.3], [0, 0.1, 0], QUEEN_RING),
  blk("s2", "root", [1.15, 0.75, 1.15], [0, 2.0, 0], QUEEN_SKIN), deco("r2", "s2", [1.2, 0.12, 1.2], [0, 0.1, 0], QUEEN_RING),
  blk("s3", "root", [0.95, 0.65, 0.95], [0, 2.65, 0], QUEEN_SKIN), deco("r3", "s3", [1, 0.1, 1], [0, 0.1, 0], QUEEN_RING),
  blk("head", "root", [0.7, 0.5, 0.7], [0, 3.15, 0], QUEEN_RING),
  ...pair("eye", "head", [0.1, 0.1, 0.06], [0.16, 0.05, -0.34], QUEEN_EYE),
  ...pair("star", "s2", [0.12, 0.12, 0.04], [0.3, 0.1, -0.58], QUEEN_LAMP, {glow: true}), ...pair("starB", "s1", [0.1, 0.1, 0.04], [0.28, -0.1, -0.64], QUEEN_LAMP, {glow: true}),
  stalk("thread", "root", [0.1, 1, 0.1], [0, 3.4, 0], QUEEN_SILK),
  ...Array.from({length: LURES}, (_, i) => limb(`lure${i}`, "root", [0.05, 3.4, 0.05], [0.4 * Math.cos(i * 1.05), 0.1, 0.4 * Math.sin(i * 1.05)], QUEEN_SILK)),
  ...Array.from({length: LURES}, (_, i) => deco(`bead${i}`, `lure${i}`, [0.13, 0.13, 0.13], [0, -(0.9 + 0.35 * i), 0], QUEEN_LAMP, {glow: true})),
];

const glowworm_queen = entry("glowworm_queen", {
  def: {name: "Glowworm Queen", note: "A giant larva on a thread. She drops on whoever tangles it.", size: [1.3, 3.3], health: 90, speed: 0, hostile: true, danger: 4, cap: 1,
    weight: 0.05, blood: [0.55, 0.9, 0.85], drops: [["lumen_resin", 3, 6, 1], ["glow_thread", 4, 10, 1], ["gnome_coin", 10, 24, 1], ["string", 2, 4, 1]], snd: {idle: "ug_queen_note", hurt: "foe_hurt", die: "foe_squelch"}},
  model: queenModel,
  ai: queenAi,
  /** Query. She takes more of a blow while she holds on (her guard is down). */
  hurt: (m, amount) => amount * (m.state === "hold" ? QUEEN.guard : 1),
  /** Command. Pulses the lantern (a flare through the tell), sways the lure strands, and stretches the thread from her head to the roof. */
  anim(m, {set, P}) {
    const S = m.bst, flare = m.state === "tell" ? progress(m.timer, QUEEN.tell) : 0;
    glowLevel(m, 1 + Math.sin(m.age * 1.1 + m.id) * 0.2 + flare * 1.2);
    for (let i = 0; i < LURES; i++) set(`lure${i}`, 0.12 * Math.sin(m.age * 0.9 + i * 1.3), 0, 0.12 * Math.cos(m.age * 0.7 + i * 1.7));
    if (P?.thread && S.top !== undefined) P.thread.scale.y = Math.max(0.01, S.top - (m.body.y + m.body.h + 0.1));
  },
});

export const GLOWWORM_KINDS = {pale_frog, glowworm_queen};
