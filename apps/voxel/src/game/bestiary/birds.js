/**
 * Birds of the bestiary, so the sky over a meadow has life (owner msg 200): crow, gull, hawk and owl. Crows wheel in flocks and settle on
 * tree tops and fields to peck; gulls hang over the beach and walk the sand; a hawk circles high on wide wings and screeches; the owl comes
 * out at night, hoots and sits on the tree tops. None of them attack: big slow silhouettes, no small fast fliers that hurt you.
 */
import {limb, deco, blk, entry, flier, go, steer, drive, say, hover, groundY, pair, eyes, heading} from "./kit.js";
import {move} from "./schema.js";
import {BIOME} from "../biomes.js";
import {groupOf} from "../animals.js";
import {perchTarget} from "../alive/perch.js";

const SND_SMALL = {hurt: "bst_hurt_small", die: "bst_die_small"};
/** Player speed (blocks per second) under which an approach does not scare a perched bird. */
const STILL = 1.2;
/** A scared bird climbs this many blocks over its usual height, for SCARE_SECONDS. */
const SCARE_CLIMB = 6, SCARE_SECONDS = 4;
/** Take-off speed (blocks per second, upward). */
const TAKE_OFF = 4;
/** Flying to a perch (alive/perch.js): a bird slows inside LAND_SLOW blocks of its spot (to LAND_PACE_MIN of its speed) and keeps LAND_LIFT above it until it is within LAND_FINAL blocks of it (then it drops onto it: a canopy or a roof is reached from above, not from the side; a bird more than LAND_UNDER below its spot and near it backs off while it rises); a wall in the way sends it up at CLIMB. */
const LAND_SLOW = 3, LAND_PACE_MIN = 0.15, LAND_LIFT = 1.5, LAND_FINAL = 0.8, LAND_UNDER = 0.5, CLIMB = 3;

/**
 * Pure function. The parts of a bird: body, head, beak, two wings (they spread and flap in flight), a tail and two short legs.
 * @param {{body: number[], head: number, wing: number, beak: number}} s - body [w, h, d] and the head, wing span and beak sizes (blocks)
 * @param {{c: string, head?: string, wing?: string, beak: string, belly?: string}} c - colours
 * @returns {object[]} parts
 * @example birdModel({body: [0.2, 0.2, 0.4], head: 0.16, wing: 0.5, beak: 0.1}, {c: "#222", beak: "#444"}).length // 12
 */
export function birdModel(s, c) {
  const [w, h, d] = s.body;
  return [
    limb("legL", "root", [0.03, 0.1, 0.03], [-w * 0.25, 0.1, 0.02], c.beak), limb("legR", "root", [0.03, 0.1, 0.03], [w * 0.25, 0.1, 0.02], c.beak),
    blk("body", "root", [w, h, d], [0, 0.1 + h / 2, 0], c.c),
    ...(c.belly ? [deco("belly", "body", [w * 0.9, h * 0.3, d * 0.8], [0, -h * 0.36, -d * 0.04], c.belly)] : []),
    blk("head", "body", [s.head, s.head, s.head], [0, h * 0.4, -d / 2], c.head ?? c.c),
    deco("beak", "head", [s.beak * 0.6, s.beak * 0.5, s.beak], [0, -s.head * 0.1, -s.head / 2 - s.beak / 2], c.beak),
    ...eyes("head", s.head / 2 + 0.005, s.head * 0.15, -s.head * 0.2, Math.max(0.025, s.head * 0.2)),
    limb("wingL", "body", [0.03, s.wing, d * 0.7], [-w / 2, h * 0.3, 0], c.wing ?? c.c), limb("wingR", "body", [0.03, s.wing, d * 0.7], [w / 2, h * 0.3, 0], c.wing ?? c.c),
    deco("tail", "body", [w * 0.8, 0.04, d * 0.5], [0, h * 0.2, d * 0.6], c.wing ?? c.c),
  ];
}

/**
 * Command. The part of a bird's day spent on perches (alive/perch.js, alive/grip.js): its flock lands together on what the species can hold
 * (wires, rails, posts, roofs, trees), sits, lifts again, and roosts near home at dusk. Returns true while the bird is on a perch or flying
 * to one (the AI step is done), false when it flies free (the caller steers). A scare lifts the whole flock: the mates read each other's `scareT`.
 * @param {object} a - the AI context of mobs.js `think` @param {object} o - bird options (`shy`, `speed`, `call`)
 * @returns {boolean}
 */
function perching(a, o) {
  const {m, mobs, ctx, dt} = a, b = m.body, group = groupOf(mobs, m);
  const scattered = group.mobs.length ? group.mobs.some(g => g.bst?.scareT > 0 || g.scatter > 0) : m.bst.scareT > 0;
  const spot = perchTarget(mobs, m, group, ctx.timeOfDay, scattered);
  if (!spot) {
    if (m.bst.onPerch) { m.bst.onPerch = false; go(m, "walk", 2); b.vy = TAKE_OFF; b.onGround = false; say(a, m.def.snd.idle, 0.7); }
    return false;
  }
  m.bst.onPerch = true;
  if (m.perched) {
    m.state = "sit"; m.timer = 1; b.vx = b.vy = b.vz = 0; m.speedNow = 0;
    a.face(spot.yaw); a.idleSound(o.call);
    return true; // no physics while sitting: a body inside a fence post's box would be pushed off it
  }
  const dx = spot.x - b.x, dz = spot.z - b.z, d = Math.hypot(dx, dz);
  m.state = "land"; m.timer = 1;
  const under = d < LAND_SLOW && b.y < spot.y - LAND_UNDER; // beneath a canopy or a roof edge: back off and rise first, then come in from above
  steer(a, under ? heading(-dx, -dz) : heading(dx, dz), o.speed * (under ? 1 : Math.min(1, Math.max(LAND_PACE_MIN, d / LAND_SLOW))), {fly: true});
  hover(a, spot.y + (d > LAND_FINAL || under ? LAND_LIFT : 0), {gain: 1.5, max: 3});
  if (b.hitWall) b.vy = CLIMB;
  return drive(a, {gravity: 0, jump: 0});
}

/**
 * Command. A bird: flies round its home (kit `flier`), now and then lands on what is under it (a field, a beach, a tree top) and pecks
 * or sits; a fast approach, a hit or a loud sound (alive/reactions.js `scatter`) sends it up and away.
 *
 * @param {object} o - flier options {height, roam, speed, turn} plus {shy, land: chance per new heading of landing, sit: [min, extra] s, call: idle sound period}
 */
function bird(a, o) {
  const {m, ctx, dt} = a, b = m.body;
  if (m.scatter > 0) m.scatter -= dt; // a loud sound (alive/reactions.js `scatter`)
  const scared = m.scatter > 0 || m.provoked > 0 || (a.dist < o.shy && ctx.playerSpeed > STILL && !ctx.player.dead);
  if (scared) m.bst.scareT = SCARE_SECONDS;
  m.bst.scareT = Math.max(0, (m.bst.scareT ?? 0) - dt);
  const perch = perching(a, o);
  if (perch) return perch;
  if (m.state === "sit") {
    if (!scared && m.timer > 0) { steer(a, m.dir, 0, {face: false}); a.idleSound(o.call); return drive(a, {jump: 0}); }
    go(m, "walk", 2); b.vy = TAKE_OFF; b.onGround = false; say(a, m.def.snd.idle, 0.7);
  }
  if (m.state === "land") {
    steer(a, m.dir, o.speed * 0.4, {fly: true}); hover(a, groundY(a), {gain: 1, max: 2});
    if (scared) go(m, "walk", 2);
    else if (b.onGround || b.y - groundY(a) < 0.15) go(m, "sit", o.sit[0] + Math.random() * o.sit[1]);
    return drive(a, {gravity: 0, jump: 0});
  }
  if (m.bst.scareT > 0) m.bst.alt = o.height[0] + o.height[1] + SCARE_CLIMB;
  else if (m.bst.alt > o.height[0] + o.height[1]) m.bst.alt = undefined; // calm again: flier picks a usual height
  if (!scared && m.timer <= 0 && Math.random() < o.land) { go(m, "land", 6); return drive(a, {gravity: 0, jump: 0}); }
  a.idleSound(o.call);
  return flier(a, o);
}

/** Command. Wings spread and flap in flight, fold when sitting; the head pecks now and then while it sits. */
function birdAnim(m, {set}, flapRate, glide) {
  const up = m.state !== "sit", flap = up ? Math.sin(m.age * flapRate + m.id) * (glide ? 0.25 : 0.7) : 0;
  set("wingL", 0, 0, up ? -1.5 - flap : -0.1); set("wingR", 0, 0, up ? 1.5 + flap : 0.1);
  set("legL", up ? 1.2 : 0); set("legR", up ? 1.2 : 0);
  set("head", m.state === "sit" ? -0.7 * Math.max(0, Math.sin(m.age * 3 + m.id) - 0.6) : 0);
}

/* ---------- crow ---------- */
const CROW = {c: "#26242a", beak: "#3a3638"};
const CROW_FLY = {height: [7, 5], roam: 16, speed: 2.6, turn: 2.5, shy: 9, land: 0.25, sit: [4, 6], call: 10};
const crow = entry("crow", {
  def: {name: "Crow", note: "Wheels over fields in a noisy flock and settles to peck.", habitat: [[BIOME.FLATS, "land", 2], [BIOME.WOODS, "land", 1], [BIOME.SAVANNA, "land", 1], [BIOME.WEALD, "land", 1], [BIOME.TAIGA, "land", 1]],
    herd: [3, 6], size: [0.35, 0.3], health: 3, speed: 2.6, cap: 12, fly: true, blood: [0.6, 0.2, 0.2],
    drops: [["feather", 1, 2, 1]], snd: {idle: "bst_crow_caw", ...SND_SMALL}, skin: {coat: "feather", parts: {beak: {coat: "horn"}}},
    buddy: {element: "shadow", rarity: 1, catch: 0.65, size: "tiny", moves: [move("peck", "Peck", "beast", 2, "melee"), move("mob", "Mob", "shadow", 0, "area")]}},
  model: () => birdModel({body: [0.2, 0.2, 0.42], head: 0.16, wing: 0.5, beak: 0.12}, CROW),
  ai: a => bird(a, CROW_FLY),
  anim: (m, pose) => birdAnim(m, pose, 9, false),
});

/* ---------- gull ---------- */
const GULL = {c: "#f2f2ee", wing: "#a8aeb6", beak: "#f0c030"};
const GULL_FLY = {height: [3, 4], roam: 12, speed: 2.4, turn: 3, shy: 7, land: 0.3, sit: [4, 8], call: 9};
const gull = entry("gull", {
  def: {name: "Gull", note: "Hangs on the sea wind over the beach, then walks the sand.", habitat: [[BIOME.BAY, "land", 3], [BIOME.BAY, "shallow", 1], [BIOME.BAY, "water", 1]],
    herd: [2, 5], size: [0.4, 0.35], health: 3, speed: 2.4, cap: 12, fly: true, blood: [0.8, 0.3, 0.3],
    drops: [["feather", 1, 2, 1]], snd: {idle: "bst_gull_cry", ...SND_SMALL}, skin: {coat: "feather", parts: {beak: {coat: "horn"}}},
    buddy: {element: "air", rarity: 1, catch: 0.65, size: "tiny", moves: [move("swoop", "Swoop", "air", 2, "melee"), move("sea_wind", "Sea Wind", "air", 0, "buff")]}},
  model: () => birdModel({body: [0.22, 0.22, 0.46], head: 0.17, wing: 0.62, beak: 0.12}, GULL),
  ai: a => bird(a, GULL_FLY),
  anim: (m, pose) => birdAnim(m, pose, 5, true),
});

/* ---------- hawk ---------- */
const HAWK = {c: "#7a5030", belly: "#e8d8b8", wing: "#5a3a22", beak: "#e0b040"};
const HAWK_FLY = {height: [18, 8], roam: 22, speed: 3, turn: 4, shy: 0, land: 0.05, sit: [6, 6], call: 25};
const hawk = entry("hawk", {
  def: {name: "Hawk", note: "Circles high on wide wings over dry land and screeches.", habitat: [[BIOME.MESA, "land", 2], [BIOME.SAVANNA, "land", 1], [BIOME.PEAKS, "land", 1], [BIOME.DUNES, "land", 1], [BIOME.FLATS, "land", 1]],
    herd: [1, 1], size: [0.5, 0.4], health: 6, speed: 3, cap: 2, fly: true, blood: [0.8, 0.3, 0.3],
    drops: [["feather", 1, 3, 1]], snd: {idle: "bst_hawk_screech", ...SND_SMALL}, skin: {coat: "feather", parts: {beak: {coat: "horn"}}},
    buddy: {element: "air", rarity: 2, catch: 0.4, size: "small", moves: [move("talon", "Talon Dive", "air", 5, "melee"), move("keen_eye", "Keen Eye", "air", 0, "buff")]}},
  model: () => birdModel({body: [0.3, 0.26, 0.56], head: 0.2, wing: 1.0, beak: 0.12}, HAWK),
  ai: a => bird(a, HAWK_FLY),
  anim: (m, pose) => birdAnim(m, pose, 3, true),
});

/* ---------- owl ---------- */
const OWL = {c: "#8a7050", belly: "#d8c8a8", wing: "#6a5238", beak: "#3a3028"};
const OWL_FLY = {height: [5, 4], roam: 14, speed: 1.8, turn: 3, shy: 6, land: 0.45, sit: [8, 10], call: 7};
const owl = entry("owl", {
  def: {name: "Owl", note: "Comes out at night and hoots from the tree tops. Flies silently.", habitat: [[BIOME.WOODS, "land", 2], [BIOME.TAIGA, "land", 2], [BIOME.WEALD, "land", 2], [BIOME.GLADE, "land", 1]],
    when: "night", herd: [1, 1], size: [0.4, 0.5], health: 5, speed: 1.8, cap: 3, fly: true, blood: [0.8, 0.3, 0.3],
    drops: [["feather", 1, 3, 1]], snd: {idle: "bst_owl_hoot", ...SND_SMALL}, skin: {coat: "feather", parts: {face: {coat: "feather", amount: 0.5}}},
    buddy: {element: "shadow", rarity: 2, catch: 0.45, size: "small", moves: [move("night_dive", "Night Dive", "shadow", 4, "melee"), move("stare", "Stare", "shadow", 0, "buff")]}},
  model: () => [
    ...birdModel({body: [0.3, 0.34, 0.3], head: 0.28, wing: 0.6, beak: 0.06}, OWL),
    deco("face", "head", [0.24, 0.2, 0.02], [0, -0.01, -0.145], OWL.belly),
    ...pair("tuft", "head", [0.06, 0.08, 0.04], [0.09, 0.17, 0], OWL.wing),
    ...pair("owlEye", "head", [0.07, 0.07, 0.02], [0.06, 0.02, -0.155], "#f0b030"),
  ],
  ai: a => bird(a, OWL_FLY),
  anim(m, pose) { birdAnim(m, pose, 4, true); if (m.state === "sit") pose.set("head", 0, Math.sin(m.age * 0.5 + m.id) * 1.4); }, // the head turns far round
});

export const BIRD_KINDS = {crow, gull, hawk, owl};
