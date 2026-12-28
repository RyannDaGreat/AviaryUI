/**
 * The creature of Falls Reach (the waterfall cavern): one hostile kind, the sluice crab.
 *
 *  - sluice crab: a big crab (1.4 blocks wide, 0.8 high) in a blue-grey shell with mossy green patches, a pale underside, two large claws and eyes on stalks. It lives on wet stone:
 *    ledges, shores and the paths beside waterfalls. It scuttles sideways round its home point (idle). You within 10 blocks: it turns its front to you, raises both claws and
 *    shuffles toward you at 1.6 blocks per second (guard). While the claws are up, a blow from the FRONT (within 70 degrees of where it faces) does a quarter of its damage;
 *    from the side or the back it does full damage. You within 2.2 blocks: it draws the claws back for 0.6 s (the tell), then snaps: damage 4 and a SHOVE, a strong knock
 *    (6) straight away from the crab. On a narrow ledge that shove throws you off the path. Then it rests with the claws down for 1.2 s and takes 1.5x damage from any side,
 *    then guards again. It never walks into water. It hurts the player with the tag "sluice_crab".
 */
import {blk, limb, stalk, deco, entry, go, warn, say, steer, drive, heading, touching, hurtPlayer, power, angleDiff} from "../kit.js";
import {progress} from "../../enemies/kit.js";
import {clamp} from "../../noise.js";
import {move} from "../schema.js";
import {isWaterId} from "../../animals.js";
import {isFirm} from "./ground.js";

/* ---------- numbers ---------- */

/** The item key of the crab's drop: its meat (the sea crab gives the same). */
const MEAT_KEY = "chop";
/**
 * The crab's numbers. `sight`: you this near (horizontal) and within `dy` in height make it guard; `slack`: it keeps guarding until you are this much farther than `sight`.
 * `advance`: its speed toward you in guard (blocks per second). `snapRange`: you this near (horizontal, within `strikeDy` in height) start the wind-up; `wind`: the wind-up's
 * length in seconds (the tell, at least 0.6 s); `reach`: how far (horizontal) the snap still hits, so backing out of the wind-up dodges it. `damage`, `knock` (the shove: blocks
 * per second, straight away from the crab). `rest`: seconds with the claws down after the snap. `front`: half of the angle (radians) in which a blow meets the raised claws;
 * `guardHit`: damage taken from there (times) while the claws are up; `restHit`: damage taken from any side while it rests (times). `scuttle`: its idle speed;
 * `walk`, `pause`: [least, extra] seconds of one idle walk and one idle pause; `roam`: how far from home it walks before it turns back; `call`: seconds between idle clicks.
 */
export const CRAB = {sight: 10, slack: 1, dy: 4, advance: 1.6, snapRange: 2.2, strikeDy: 1.4, wind: 0.6, reach: 2.4, damage: 4, knock: 6, rest: 1.2,
  front: 70 * Math.PI / 180, guardHit: 0.25, restHit: 1.5, scuttle: 0.7, walk: [1.5, 2.5], pause: [1, 2.5], roam: 4, call: 9};
/**
 * How the crab keeps out of water. It looks at the columns of blocks `margin` blocks past its edge, on the sides its wanted heading points to (an axis counts when the heading's
 * share on it is above `axis`: only float dust like sin(PI) is ignored, because even a slight drift toward water adds up over a long walk; a diagonal walk checks both sides
 * and the corner), from its feet (plus `lift`) down `scan` blocks: when the first thing it meets is water, it does not go that way.
 */
export const WATER = {margin: 0.2, axis: 1e-3, lift: 0.2, scan: 3};
/**
 * The claw angles (radians; the arm hangs from the shoulder, 0 is straight down, PI / 2 straight forward): `low` held down in front (idle and rest), `up` raised in front (guard),
 * `cocked` drawn up and back (the end of the wind-up), `strike` thrust straight forward (the snap), `drop`: share of the rest in which the claws come down from the strike.
 * The jaw's opening: `shut`, `ajar` (guard), `open` (the end of the wind-up). `splay`: how far the arms lean outward (radians) while they are up.
 */
export const CLAW = {low: 0.5, up: 1.9, cocked: 2.9, strike: 1.5, drop: 0.25, shut: 0, ajar: 0.35, open: 0.9, splay: 0.2};
/** The states in which the claws are up and a blow from the front is cut. */
export const CLAWS_UP = ["guard", "snap"];

/* ---------- pure helpers ---------- */

/**
 * Pure function. The angle (radians, 0 to PI) between where a creature faces (yaw 0 faces -z) and the direction to a point: 0 is dead ahead, PI is right behind.
 *
 * @param {number} yaw - facing, radians @param {number} dx @param {number} dz - from the creature to the point, blocks
 * @returns {number}
 * @example frontAngle(0, 0, -5) // 0
 * @example frontAngle(0, 5, 0) // Math.PI / 2
 * @example frontAngle(0, 0, 5) // Math.PI
 * @example frontAngle(Math.PI / 2, -4, 0) // 0 (facing -x, the point lies that way)
 */
export const frontAngle = (yaw, dx, dz) => Math.abs(angleDiff(heading(dx, dz), yaw));

/**
 * Pure function. How much of a blow the crab takes: a quarter from the front while its claws are up, full from the side or the back, 1.5x from any side while it rests.
 *
 * @param {string} state - the crab's state @param {number} angle - `frontAngle` of the attacker, radians
 * @returns {number} factor on the damage
 * @example crabFactor("guard", 0) // 0.25
 * @example crabFactor("guard", Math.PI / 2) // 1
 * @example crabFactor("snap", 0.3) // 0.25
 * @example crabFactor("rest", 0) // 1.5
 * @example crabFactor("rest", Math.PI) // 1.5
 * @example crabFactor("scuttle", 0) // 1
 */
export function crabFactor(state, angle) {
  if (state === "rest") return CRAB.restHit;
  return CLAWS_UP.includes(state) && angle <= CRAB.front ? CRAB.guardHit : 1;
}

/**
 * Pure function. The horizontal velocity [vx, vz] the shove gives the player: `knock` blocks per second straight away from the crab (what game.js `hurtPlayer` does with the hit's origin).
 *
 * @param {number} crabX @param {number} crabZ @param {number} playerX @param {number} playerZ - positions, blocks @param {number} knock - blocks per second
 * @returns {number[]} [vx, vz]
 * @example shoveVector(0, 0, 3, 0, 6) // [6, 0]
 * @example shoveVector(1, 1, 1, -1, 6) // [0, -6]
 * @example shoveVector(0, 0, 3, 4, 10) // [6, 8]
 */
export function shoveVector(crabX, crabZ, playerX, playerZ, knock) {
  const dx = playerX - crabX, dz = playerZ - crabZ, d = Math.hypot(dx, dz) || 1;
  return [dx / d * knock, dz / d * knock];
}

/**
 * Pure function. The pose of the claws: [arm angle, jaw opening] in radians. Held low when it idles, raised and a little ajar in guard, drawn up and back with the jaws wide
 * through the wind-up (`u`, progress 0 to 1), thrust forward at the snap and brought down through the rest.
 *
 * @param {string} state - the crab's state @param {number} u - progress through the wind-up or the rest, 0 to 1
 * @returns {number[]} [arm, jaw]
 * @example clawPose("scuttle", 0) // [CLAW.low, CLAW.shut]
 * @example clawPose("guard", 0) // [CLAW.up, CLAW.ajar]
 * @example clawPose("snap", 1) // [CLAW.cocked, CLAW.open]
 * @example clawPose("rest", 0) // [CLAW.strike, CLAW.shut]
 * @example clawPose("rest", 1) // [CLAW.low, CLAW.shut]
 */
export function clawPose(state, u) {
  const mix = (a, b, k) => a * (1 - k) + b * k; // exact at k = 0 and k = 1
  if (state === "guard") return [CLAW.up, CLAW.ajar];
  if (state === "snap") return [mix(CLAW.up, CLAW.cocked, u), mix(CLAW.ajar, CLAW.open, u)];
  if (state === "rest") return [mix(CLAW.strike, CLAW.low, clamp(u / CLAW.drop, 0, 1)), CLAW.shut];
  return [CLAW.low, CLAW.shut];
}

/**
 * Query. Whether the first thing a column of blocks holds, looking down from a height, is water: the cell at the feet (plus WATER.lift) and up to WATER.scan cells below it. A
 * firm block first, or nothing in reach, is not water. Reads blocks through `world.getBlock`.
 *
 * @param {{getBlock: (x: number, y: number, z: number) => number}} world @param {number} x @param {number} y @param {number} z - the column and the creature's feet height
 * @returns {boolean}
 * @example wetColumn({getBlock: () => 0}, 0, 0, 0) // false
 */
export function wetColumn(world, x, y, z) {
  const cx = Math.floor(x), cz = Math.floor(z), top = Math.floor(y + WATER.lift);
  for (let cy = top; cy > top - WATER.scan; cy--) {
    const id = world.getBlock(cx, cy, cz);
    if (isWaterId(id)) return true;
    if (isFirm(id)) return false;
  }
  return false;
}

/**
 * Query. Whether a body that walks along heading `yaw` would put its edge over water: looks at `wetColumn` past the edge on each side the heading points to, and at the corner.
 *
 * @param {{getBlock: Function}} world @param {{x: number, y: number, z: number, w: number}} body - position (feet) and width @param {number} yaw - heading, radians (0 faces -z)
 * @returns {boolean}
 * @example wetAhead({getBlock: () => 0}, {x: 0, y: 0, z: 0, w: 1.4}, 0.7) // false
 */
export function wetAhead(world, body, yaw) {
  const reach = body.w / 2 + WATER.margin, dx = -Math.sin(yaw), dz = -Math.cos(yaw);
  const sx = Math.abs(dx) > WATER.axis ? Math.sign(dx) : 0, sz = Math.abs(dz) > WATER.axis ? Math.sign(dz) : 0;
  return [[sx, 0], [0, sz], [sx, sz]].some(([ox, oz]) => (ox || oz) && wetColumn(world, body.x + ox * reach, body.y, body.z + oz * reach));
}

/* ---------- sluice crab ---------- */

const SHELL = "#5d7587", SHELL_DARK = "#42586a", MOSS = "#5f8f4c", MOSS_DARK = "#4a7a3c", PALE = "#cdd6d1", ARM = "#587184", CLAW_HEX = "#6a8499", LEG = "#3d5163", STALK = "#4f6577", EYE = "#11161b";
/** The legs sit along the body's side at these depths (blocks, front first); four on each side. */
const LEG_ROWS = [-0.27, -0.09, 0.09, 0.27];
/** The mossy patches on the shell: [x, z, width, depth, dark moss?]. They lie flat on top. */
const MOSS_PATCHES = [[-0.28, 0.12, 0.36, 0.3, false], [0.3, -0.12, 0.28, 0.22, true], [0, 0.28, 0.2, 0.2, false], [-0.1, -0.2, 0.16, 0.14, true]];
/** Leg swing: radians per unit of walk phase, and the swing at full walking speed (radians). The legs rest splayed out by `splay`. */
const LEG_SWING = {rate: 2.6, spread: 1.3, gain: 0.5, max: 0.5, splay: 0.6, lift: 0.35};
/** The eyes: how far (radians) the stalks sway and how fast; the stalks lean `alert` radians outward in guard. */
const EYES = {sway: 0.12, rate: 1.7, alert: 0.25};

/**
 * Command. One AI step of the sluice crab. States: "scuttle" (idle: walks sideways near home, pauses, never into water), "guard" (you within CRAB.sight: front to you, claws up,
 * shuffles toward you at CRAB.advance), "snap" (you within CRAB.snapRange: the wind-up, CRAB.wind s, then the snap: it hurts once if you are still within CRAB.reach, with a shove
 * straight away from it), "rest" (CRAB.rest s, claws down), then "guard" again.
 *
 * @param {object} a - an AI step (bestiary/kit.js entry)
 * @returns {true}
 */
function crabAi(a) {
  const {m, dt, ctx, mobs} = a, b = m.body, S = m.bst, p = ctx.player;
  const near = distance => !p.dead && a.dist < distance && Math.abs(p.y - b.y) < CRAB.dy;
  /** Command. Steers along `yaw` at `speed`, or stands when the way leads into water. @returns {boolean} whether it walks */
  const walk = (yaw, speed, o) => {
    const wet = wetAhead(mobs.world, b, yaw);
    steer(a, yaw, wet ? 0 : speed, o);
    return !wet;
  };
  if (m.state === "snap") {
    a.face(a.toP); steer(a, 0, 0, {face: false});
    if (m.timer <= 0) {
      if (touching(a, CRAB.reach, CRAB.strikeDy)) hurtPlayer(a, CRAB.damage * power(m), CRAB.knock, "sluice_crab");
      say(a, "ug_crab_snap"); go(m, "rest", CRAB.rest);
    }
    return drive(a, {jump: 0});
  }
  if (m.state === "rest") {
    steer(a, 0, 0, {face: false});
    if (m.timer <= 0) go(m, "guard", 0);
    return drive(a, {jump: 0});
  }
  if (near(CRAB.sight + (m.state === "guard" ? CRAB.slack : 0))) {
    if (m.state !== "guard") { go(m, "guard", 0); say(a, "ug_crab_raise"); }
    a.face(a.toP);
    if (touching(a, CRAB.snapRange, CRAB.strikeDy)) { steer(a, 0, 0, {face: false}); go(m, "snap", CRAB.wind); warn(m, CRAB.wind); say(a, "ug_crab_clack"); }
    else walk(a.toP, CRAB.advance, {face: false});
    return drive(a, {jump: 0});
  }
  if (m.state !== "scuttle") { go(m, "scuttle", 0); S.walking = false; }
  a.idleSound(CRAB.call);
  if (m.timer <= 0) {
    S.walking = !S.walking;
    const [least, extra] = S.walking ? CRAB.walk : CRAB.pause;
    go(m, "scuttle", least + Math.random() * extra);
    if (S.walking) m.dir = Math.hypot(b.x - m.home[0], b.z - m.home[1]) > CRAB.roam ? heading(m.home[0] - b.x, m.home[1] - b.z) : Math.random() * Math.PI * 2;
  }
  const going = walk(m.dir, S.walking ? CRAB.scuttle : 0, {face: false}) && S.walking; // a pause brakes
  if (S.walking && !going) m.timer = 0; // the way is water: stop, then pick another
  if (going) m.yaw += angleDiff(m.dir + Math.PI / 2, m.yaw) * Math.min(1, dt * 8); // it walks sideways: the body faces across its way
  return drive(a, {jump: 0});
}

const sluice_crab = entry("sluice_crab", {
  def: {name: "Sluice Crab", note: "A big crab that blocks the front. Hit it from the side.",
    size: [1.4, 0.8], health: 24, speed: CRAB.advance, hostile: true, danger: 1, cap: 4, weight: 0.3, blood: [0.55, 0.7, 0.75], drops: [[MEAT_KEY, 1, 2, 1]],
    snd: {idle: "ug_crab_click", hurt: "bst_hurt_big", die: "bst_die_big"},
    buddy: {element: "water", rarity: 3, catch: 0.3, size: "medium", moves: [move("claw_shove", "Claw Shove", "water", 4, "melee"), move("shell_guard", "Shell Guard", "stone", 0, "buff")]}},
  model: () => [
    blk("body", "root", [1.0, 0.34, 0.84], [0, 0.4, 0.04], SHELL),
    deco("shell", "body", [1.1, 0.16, 0.92], [0, 0.2, 0], SHELL_DARK), deco("belly", "body", [0.9, 0.08, 0.7], [0, -0.17, 0], PALE),
    deco("brow", "body", [0.8, 0.1, 0.1], [0, 0.12, -0.45], SHELL_DARK), deco("mouth", "body", [0.3, 0.1, 0.06], [0, -0.05, -0.43], PALE),
    ...MOSS_PATCHES.map(([x, z, w, d, dark], i) => deco(`moss${i}`, "body", [w, 0.04, d], [x, 0.3, z], dark ? MOSS_DARK : MOSS)),
    ...[-1, 1].flatMap(side => {
      const k = side < 0 ? "L" : "R";
      return [
        stalk(`eyeStalk${k}`, "body", [0.07, 0.26, 0.07], [side * 0.2, 0.15, -0.36], STALK), deco(`eye${k}`, `eyeStalk${k}`, [0.13, 0.13, 0.13], [0, 0.26, -0.02], EYE),
        limb(`arm${k}`, "body", [0.2, 0.4, 0.2], [side * 0.42, 0.05, -0.38], ARM), deco(`pincer${k}`, `arm${k}`, [0.4, 0.3, 0.3], [0, -0.42, 0], CLAW_HEX), deco(`pincerMoss${k}`, `arm${k}`, [0.2, 0.04, 0.2], [side * 0.05, -0.28, 0], MOSS),
        limb(`jaw${k}`, `arm${k}`, [0.12, 0.3, 0.12], [side * 0.12, -0.5, -0.1], PALE),
        ...LEG_ROWS.map((z, i) => limb(`leg${k}${i}`, "root", [0.09, 0.38, 0.09], [side * 0.5, 0.32, z], LEG, {rot: [0, 0, side * LEG_SWING.splay]})),
      ];
    }),
  ],
  ai: crabAi,
  /** Query. A crab that rests takes 1.5x damage from any side; with its claws up it takes a quarter from the front (`crabFactor`). */
  hurt: (m, amount, fromX, fromZ) => amount * crabFactor(m.state, frontAngle(m.yaw, fromX - m.body.x, fromZ - m.body.z)),
  /** Command. Poses the claws and jaws (`clawPose`), the legs (a walking cycle, sideways), and the eye stalks (they sway, and lean out in guard). */
  anim(m, {set}) {
    const u = m.state === "snap" ? progress(m.timer, CRAB.wind) : m.state === "rest" ? progress(m.timer, CRAB.rest) : 0;
    const [arm, jaw] = clawPose(m.state, u), up = CLAWS_UP.includes(m.state), splay = up ? CLAW.splay : 0;
    set("armL", arm, 0, -splay); set("armR", arm, 0, splay);
    set("jawL", jaw); set("jawR", jaw);
    const speed = clamp(m.speedNow * LEG_SWING.gain, 0, LEG_SWING.max);
    for (const [k, side] of [["L", -1], ["R", 1]]) {
      LEG_ROWS.forEach((_, i) => {
        const s = Math.sin(m.phase * LEG_SWING.rate + i * LEG_SWING.spread + (side > 0 ? Math.PI : 0)) * speed;
        set(`leg${k}${i}`, s * LEG_SWING.lift, 0, side * (LEG_SWING.splay + Math.abs(s) * LEG_SWING.lift));
      });
      set(`eyeStalk${k}`, 0, 0, -side * (up ? EYES.alert : 0) +Math.sin(m.age * EYES.rate + m.id + side) * EYES.sway);
    }
  },
});

export const FALLS_KINDS = {sluice_crab};
