/**
 * What soldiers do besides aim and shoot (owner msg 295: "the mobs are stupid, they don't take cover when I'm shooting at them, when they're reloading... It'd be nicer if they felt
 * smarter, not necessarily more accurate"). A soldier who is shot at, or whose friends are, goes behind a block and keeps his head down while bullets land near him; he steps to the
 * side of it (a peek), fires a short burst and steps back; he crosses open ground from cover to cover; when he is low on health he runs behind a wall and bandages himself, once; when you
 * hide from him he lobs a grenade over the wall; and a soldier blinded by a flashbang stumbles about with his hands on his eyes, firing wildly.
 *
 * `tactics(a, row)` is called by soldiers.js `fight` before the gun code; it returns true when it took the step. Cover is found by bestiary/cover.js. No state lives outside `m.bst`.
 */
import {go, steer, drive, say, warn, heading} from "../bestiary/kit.js";
import {sees} from "../enemies/kit.js";
import {muzzleOf, unit} from "../bestiary/outlaws.js";
import {findCover} from "../bestiary/cover.js";
import {GUNS, AMMO} from "../military/data.js";
import {throwGrenade} from "./grenade.js";

/** Roles that use cover and grenades: heavies and bosses stand and shoot, snipers keep their post, lobbers keep their own rhythm. */
const COVER_ROLES = new Set(["line", "officer", "scout"]);
/** `m.provoked` is set to this when a soldier is hit (mobs.js hurt); "just hit" is within `HIT_WINDOW` seconds of that. */
const HIT_PROVOKED = 10, HIT_WINDOW = 0.8;
/** Hiding: seconds hidden before a peek (min, spread), the longest a soldier is pinned by fire, the pause before he hides because of fire again, the peek's burst (shots) and time to get to the spot, his speed to cover (share of his row's) and the share of the rests between bursts he spends behind cover. */
const HIDE = {hunker: [1.2, 1.4], pinned: 8, cooldown: 5, peekBurst: 3, peekTime: 2.5, speed: 1.25, restShare: 0.75};
/** Low health: the share of his health under which he retreats, the seconds of the run (at most) and of the bandaging, the share of his health it gives back, and the run's speed. */
const LOW = {share: 0.35, run: 4, patch: 2.6, heal: 0.3, speed: 1.4};
/** Cover to cover: he starts an advance when you are this far past the top of his range, the seconds it may take, the pause between advances and the stop in the new cover. */
const ADVANCE = {gap: 4, seconds: 3.5, cooldown: 6, stop: 0.6, speed: 1.25};
/** Grenades: seconds he must have lost sight of you, the range he throws in (blocks), the pause between throws and the wind-up that warns you. */
const GRENADE = {blind: 2.4, range: [7, 24], cooldown: 12, windup: 0.9};
/** How often he looks for you while alerted (seconds): the look is a ray cast. */
const LOOK_EVERY = 0.25;
/** A blinded soldier: seconds between changes of his stumble, his speed (share of his row's), the seconds between wild shots and how far (radians) they swing. */
const FUMBLE = {turn: 0.8, speed: 0.4, shot: 0.9, swing: 1.1, rise: 0.15};
/** A soldier starts with grenades by his row's tier (see `grenadesOf`). */
const GRENADE_FIRST_TIER = 1;

/** The shots of a burst fired from a peek (soldiers.js clamps the row's burst to it). */
export const PEEK_BURST = HIDE.peekBurst;

/**
 * Pure function. How many grenades a soldier carries: none for the first mission's soldiers and for roles that do not use cover, one from tier 1, two from tier 5.
 * @param {{role: string, tier: number}} row
 * @example grenadesOf({role: "line", tier: 0}) // 0
 * @example grenadesOf({role: "line", tier: 2}) // 1
 * @example grenadesOf({role: "officer", tier: 5}) // 2
 * @example grenadesOf({role: "heavy", tier: 5}) // 0
 */
export const grenadesOf = row => (!COVER_ROLES.has(row.role) || row.tier < GRENADE_FIRST_TIER ? 0 : row.tier >= 5 ? 2 : 1);

/** Pure function. Whether a soldier's row uses cover. @example usesCover({role: "scout"}) // true @example usesCover({role: "sniper"}) // false */
export const usesCover = row => COVER_ROLES.has(row.role);

/** Query. Cover of a mode against the player from where the soldier stands: {spot, peek, y} or null. */
const seekCover = (a, mode) => findCover(a.mobs.world, a.m.body, a.ctx.player, mode, {home: a.m.home, leash: a.m.def.leash});

/** Command. Walks toward a spot [x, z] at `speed`; returns the blocks still to go. */
function walkTo(a, spot, speed) {
  const b = a.m.body, d = Math.hypot(spot[0] - b.x, spot[1] - b.z);
  if (d > 0.6) steer(a, heading(spot[0] - b.x, spot[1] - b.z), speed); else steer(a, 0, 0, {face: false});
  return d;
}

/** Command. Gets down behind a spot: `state` ("duck" hides, "advance" and "retreat" run there first), for `seconds`. */
function goTo(a, cover, state, seconds) {
  const {m} = a;
  m.bst.hold = cover; m.bst.pinned = 0;
  go(m, state, seconds);
}

/** Command. Hidden behind cover: crouched, facing you, still while bullets land near him; then a peek if the cover has one, else back to the fight. */
function duck(a, row) {
  const {m, dt} = a, bst = m.bst, d = walkTo(a, bst.hold.spot, row.speed * HIDE.speed);
  if (d <= 0.6) { a.face(a.toP); bst.pinned += dt; if (bst.suppT > 0 && bst.pinned < HIDE.pinned) m.timer = Math.max(m.timer, dt * 2); }
  if (m.timer <= 0) {
    if (bst.hold.peek) go(m, "peek", HIDE.peekTime); else { bst.restT = 0; go(m, "chase", 0); }
  }
  return drive(a);
}

/** Command. Steps out to the side of his cover; at the spot with a clear line he aims (the gun code takes over: a short burst) and the fight goes on; with no line he gives up the peek. */
function peek(a, row) {
  const {m} = a, bst = m.bst, d = walkTo(a, bst.hold.peek, row.speed * HIDE.speed);
  if (d <= 0.6 || m.timer <= 0) {
    if (sees(a, muzzleOf(m))) { bst.peeking = true; go(m, "aim", row.aim); warn(m, row.aim); say(a, "bst_gun_cock", 0.8); a.face(a.toP); }
    else go(m, "chase", 0);
  } else a.face(heading(bst.hold.peek[0] - m.body.x, bst.hold.peek[1] - m.body.z));
  return drive(a);
}

/** Command. Runs across open ground to cover nearer to you, stops there a moment (crouched), and the fight goes on from it. */
function advance(a, row) {
  const {m} = a, d = walkTo(a, m.bst.hold.spot, row.speed * ADVANCE.speed);
  if (d <= 0.6 || m.timer <= 0) { go(m, "duck", ADVANCE.stop); m.bst.pinned = 0; }
  return drive(a);
}

/** Command. Low on health: runs behind a wall away from you, then bandages. */
function retreat(a, row) {
  const {m} = a, d = walkTo(a, m.bst.hold.spot, row.speed * LOW.speed);
  if (d <= 0.6 || m.timer <= 0) go(m, "patch", LOW.patch);
  return drive(a);
}

/** Command. Bandaging behind cover: crouched, still; when done he has a share of his health back (once in his life) and is back in the fight. */
function patch(a) {
  const {m} = a, bst = m.bst;
  steer(a, 0, 0, {face: false});
  if (Math.random() < a.dt * 6) a.mobs.hooks.particles.add([m.body.x, m.body.y + 1.2, m.body.z], [0, 0.6, 0], [0.9, 0.95, 1], 0.07, 0.5, 0);
  if (m.timer <= 0) {
    m.health = Math.min(bst.maxHealth, m.health + bst.maxHealth * LOW.heal); bst.patched = true;
    say(a, "bst_person_hurt", 0.4); go(m, "chase", 0);
  }
  return drive(a);
}

/** Command. The wind-up of a grenade (the arm goes up, the body blinks); then it flies. */
function throwing(a) {
  const {m} = a, bst = m.bst;
  steer(a, 0, 0, {face: false}); a.face(a.toP);
  if (m.timer <= 0) { throwGrenade(a); bst.grenades--; bst.grenadeCd = GRENADE.cooldown; bst.unseenT = 0; go(m, "chase", 0); }
  return drive(a);
}

/** Command. One wild shot of a blinded soldier: a bullet in a random direction in front of him, with its tracer, its hole and its whistle. */
function wildShot(a, row) {
  const {m, mobs} = a, gun = GUNS[row.gun], from = muzzleOf(m), yaw = m.yaw + (Math.random() - 0.5) * 2 * FUMBLE.swing;
  const dir = unit([-Math.sin(yaw), (Math.random() - 0.5) * FUMBLE.rise, -Math.cos(yaw)]), block = mobs.world.raycast(from, dir, gun.range), reach = block ? block.t : gun.range;
  const end = from.map((v, i) => v + dir[i] * reach);
  mobs.hooks.tracer(from, end, AMMO[gun.ammo[0]].tracer);
  if (block) mobs.hooks.bulletLanded(block, end, dir);
  mobs.hooks.bulletPassed(from, dir, reach);
  mobs.hooks.sound(gun.sfx, from[0], from[1], from[2]);
}

/** Command. Blinded (a flashbang, `bst.blindT` seconds): he stumbles in changing directions with his hands over his eyes, and fires wildly now and then. Then he shakes it off. */
function fumble(a, row) {
  const {m, dt} = a, bst = m.bst;
  bst.blindT -= dt; bst.turnT = (bst.turnT ?? 0) - dt; bst.shotT = (bst.shotT ?? FUMBLE.shot) - dt;
  if (bst.turnT <= 0) { bst.turnT = FUMBLE.turn; bst.stumble = Math.random() * Math.PI * 2; }
  steer(a, bst.stumble, row.speed * FUMBLE.speed);
  if (bst.shotT <= 0 && bst.loaded !== 0) { bst.shotT = FUMBLE.shot * (0.6 + Math.random() * 0.8); wildShot(a, row); if (bst.loaded) bst.loaded--; }
  if (bst.blindT <= 0) { bst.restT = 0.6; go(m, "chase", 0); }
  return drive(a);
}

/** Query. The cover to take (and the state to take it in) for a trigger of the moment, or null. Triggers in order: low health, grenade, fire at him, the rest between bursts, open ground. */
function trigger(a, row) {
  const {m, dist} = a, bst = m.bst, hit = m.provoked > HIT_PROVOKED - HIT_WINDOW;
  if (m.health < bst.maxHealth * LOW.share && !bst.patched && row.weight > 0) { const c = seekCover(a, "retreat"); if (c) return {c, state: "retreat", seconds: LOW.run}; }
  if (bst.grenades > 0 && bst.grenadeCd <= 0 && bst.unseenT > GRENADE.blind && dist > GRENADE.range[0] && dist < GRENADE.range[1]) return {state: "throw", seconds: GRENADE.windup};
  if ((hit || bst.suppT > 0) && bst.hideCd <= 0) { const c = seekCover(a, "hide"); if (c) return {c, state: "duck", seconds: HIDE.hunker[0] + Math.random() * HIDE.hunker[1], hide: true}; }
  if (bst.restT > 0 && !bst.duckedThisRest) { bst.duckedThisRest = true; const c = Math.random() < HIDE.restShare && seekCover(a, "hide"); if (c) return {c, state: "duck", seconds: bst.restT + HIDE.hunker[0]}; }
  if (!(bst.restT > 0)) bst.duckedThisRest = false;
  if (dist > row.keep[1] + ADVANCE.gap && bst.advanceCd <= 0) { bst.advanceCd = ADVANCE.cooldown; const c = seekCover(a, "advance"); if (c) return {c, state: "advance", seconds: ADVANCE.seconds}; }
  return null;
}

/**
 * Command. One tactical step of an alerted soldier. Returns true when it took the step (the gun code then does nothing this frame).
 * @param {object} a - AI step @param {object} row - the loadout row
 * @returns {boolean}
 */
export function tactics(a, row) {
  const {m, dt} = a, bst = m.bst;
  if (bst.blindT > 0 && m.state !== "fumble") go(m, "fumble", bst.blindT);
  switch (m.state) {
    case "fumble": return fumble(a, row);
    case "duck": return duck(a, row);
    case "peek": return peek(a, row);
    case "advance": return advance(a, row);
    case "retreat": return retreat(a, row);
    case "patch": return patch(a);
    case "throw": return throwing(a);
  }
  for (const k of ["hideCd", "advanceCd", "grenadeCd"]) bst[k] = Math.max(0, (bst[k] ?? 0) - dt);
  bst.suppT = Math.max(0, (bst.suppT ?? 0) - dt);
  if (m.state !== "chase" && m.state !== "idle") return false; // aim, fire, reload, radio and flank belong to the gun code
  bst.peeking = false;
  if (!usesCover(row)) return false;
  bst.lookT = (bst.lookT ?? 0) - dt;
  if (bst.lookT <= 0) { bst.lookT = LOOK_EVERY; bst.unseenT = sees(a, muzzleOf(m)) ? 0 : (bst.unseenT ?? 0) + LOOK_EVERY; }
  const t = trigger(a, row);
  if (!t) return false;
  if (t.state === "throw") { go(m, "throw", t.seconds); warn(m, t.seconds); say(a, "bst_captain_whistle", 0.6); return throwing(a); }
  if (t.hide) bst.hideCd = HIDE.cooldown;
  goTo(a, t.c, t.state, t.seconds);
  return t.state === "advance" ? advance(a, row) : t.state === "retreat" ? retreat(a, row) : duck(a, row);
}
