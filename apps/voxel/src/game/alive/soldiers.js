/**
 * Soldier gnomes. About one village gnome in four wears a helmet, carries a spear and defends the village; the others are peaceful and run.
 *
 *  - Which gnomes: a village resident (it has a spawn point key) that is not a shopkeeper. Chosen by a hash of the key, so the same gnome is a
 *    soldier every visit and after every save (nothing to save). Soldiers keep no trade (occupations/runtime.js skips them).
 *  - What a soldier fights: a hostile creature that comes within SIGHT blocks while it is within DEFEND_RADIUS of home; the player when the player
 *    struck a gnome of the village (`rally`, ANGRY seconds), and the player on sight, within UNWELCOME_SIGHT blocks, while the village's standing
 *    is "Unwelcome" (shops/standing.js: killing villagers costs standing). A soldier never flees. It walks up and strikes with its spear.
 *  - Peaceful gnomes near a blow run from whoever struck (`rally`), as a hit gnome always did.
 * Runs from mobs.js `think` (the gnome case) and `hurt`.
 */
import {hashString, levelOf} from "../shops/standing.js";

/** One gnome in this many is a soldier. */
export const SOLDIER_ONE_IN = 4;
/** How a soldier is dressed (mobs.js model "gnome"): olive tunic, steel helmet, a spear. */
export const SOLDIER_LOOK = {tunic: "#4a5a3a", hat: "#8a8f98", soldier: true};
/** A blow pushes a soldier this share as far as it would push a plain gnome (mobs.js hurt): it braces and stands its ground. Without it a player who keeps hitting a soldier pushes it out of reach of its spear every time, and it never strikes back (measured: 1 thrust in 10 s against a blow every quarter second). */
export const SOLDIER_BRACE = 0.2;
/** A soldier has this many times the health of a plain gnome. */
export const SOLDIER_TOUGHNESS = 1.5;
/** Blocks: how far a soldier sees a hostile creature, and how far from home it chases one (past 1.5 times this it goes home). */
const SIGHT = 16, DEFEND_RADIUS = 28, GIVE_UP = DEFEND_RADIUS * 1.5;
/** Blocks: how close the Unwelcome player must come before the village's soldiers act. */
const UNWELCOME_SIGHT = 12;
/** Seconds a soldier fights the player after a gnome of the village was struck, and the blocks round the struck gnome that hear the alarm. */
export const ANGRY = 12, ALARM_RADIUS = 24;
/** Blocks round a blow in which a hostile creature counts as the one that struck (a blow from nowhere near one is the player's). */
export const CULPRIT_REACH = 3;
/** Seconds a peaceful gnome runs from a blow it saw. */
export const PEACEFUL_FLEE = 5;
/** Soldier's walking pace as a share of the gnome's speed, the reach of the spear (blocks between the bodies), seconds between thrusts, and the seconds a thrust shows. */
const CHARGE_PACE = 1.3, REACH = 1.0, STRIKE_EVERY = 1.1, STRIKE_SHOW = 0.35;
/** Damage of a thrust at the player (health points of 20) and at a creature, and the knock (blocks per second) of each. */
const PLAYER_DAMAGE = 3, MOB_DAMAGE = 5, PLAYER_KNOCK = 5, MOB_KNOCK = 3;
/** Seconds between two looks at the village's standing (finding the village costs more than a frame should). */
const STANDING_EVERY = 2;
/** Seconds between two battle cries of one soldier. */
const CRY_EVERY = 30;

/**
 * Pure function. Whether a gnome is a soldier: a guard a spawn point names (the cave folk camps, deep/folk/site.js), or a village resident (it has a spawn point key)
 * that keeps no shop, one in SOLDIER_ONE_IN by a hash of the key.
 *
 * @param {{spawnKey?: string|null, shop?: string|null, guard?: boolean}} who
 * @returns {boolean}
 * @example isSoldier({spawnKey: null}) // false (a wanderer)
 * @example isSoldier({spawnKey: "gnome:10,64,-3", shop: "bakery"}) // false (a shopkeeper)
 * @example isSoldier({spawnKey: "gnome:10,64,-3", colony: {role: "miner"}}) // false (a person of the Mine Shaft Colony has its job)
 * @example isSoldier({spawnKey: "gnome:10,-300,-3", guard: true}) // true (a camp's guard, whatever the hash)
 * @example Array.from({length: 400}, (_, i) => isSoldier({spawnKey: `gnome:${i},64,0`})).filter(Boolean).length // 100 or so of 400
 */
export const isSoldier = who => who.guard === true || (!!who.spawnKey && !who.shop && !who.colony && hashString(who.spawnKey) % SOLDIER_ONE_IN === 0);

/**
 * Pure function. The name tag of a soldier.
 * @example soldierTag("Pell") // "Pell the guard"
 */
export const soldierTag = name => `${name} the guard`;

/**
 * Pure function. Whether a village standing sends its soldiers after the player on sight: the "Unwelcome" level.
 * @example unwelcome(-30) // true
 * @example unwelcome(0) // false
 */
export const unwelcome = standing => levelOf(standing).name === "Unwelcome";

/**
 * Pure function. Who struck a blow: the hostile creature nearest the spot of the blow when one is within CULPRIT_REACH, else the player.
 *
 * @param {object[]} nearBlow - hostile creatures near the blow's origin (any order)
 * @param {{x: number, z: number}} from - where the blow came from
 * @returns {object|null} the creature, or null for the player
 * @example culpritOf([], {x: 0, z: 0}) // null
 * @example culpritOf([{body: {x: 1, z: 0}}, {body: {x: 9, z: 0}}], {x: 0, z: 0}).body.x // 1
 */
export function culpritOf(nearBlow, from) {
  let best = null, bestD = CULPRIT_REACH;
  for (const o of nearBlow) { const d = Math.hypot(o.body.x - from.x, o.body.z - from.z); if (d <= bestD) { best = o; bestD = d; } }
  return best;
}

/** Query. Whether a creature is a threat a soldier defends against (the escort courier of deep/folk/escort.js asks too): hostile, not a friend or a Buddy, not a statue. */
export const isThreat = o => o.def.hostile && !o.friend && !o.buddy && !o.removed && o.state !== "dormant" && o.health > 0;

/**
 * Command. A gnome was struck (mobs.js `hurt`). Soldiers within ALARM_RADIUS turn on whoever struck (`angry` for the player, `guardFoe` for a creature);
 * peaceful gnomes within it run from the blow.
 *
 * @param {object} mobs - mobs.js Mobs (list, grid)
 * @param {object} victim - the struck gnome
 * @param {number} fromX @param {number} fromZ - where the blow came from
 */
export function rally(mobs, victim, fromX, fromZ) {
  const culprit = culpritOf(mobs.list.filter(isThreat), {x: fromX, z: fromZ}), vb = victim.body;
  for (const o of mobs.list) {
    if (o.kind !== "gnome" || o.removed || Math.hypot(o.body.x - vb.x, o.body.z - vb.z) > ALARM_RADIUS) continue;
    if (o.soldier) { if (culprit) { o.guardFoe = culprit; o.guardFoeT = ANGRY; } else o.angry = ANGRY; }
    else if (o !== victim) { o.fleeTimer = Math.max(o.fleeTimer, PEACEFUL_FLEE); o.fleeFrom = {x: fromX, z: fromZ}; }
  }
}

/**
 * Command. Looks at the village's standing now and then: sets `m.unwelcomed` (whether the village counts the player as Unwelcome).
 * @param {object} ai - {m, mobs} @returns {void}
 */
function lookAtStanding({m, mobs}) {
  if (mobs.time < (m.standingAt ?? 0)) return;
  m.standingAt = mobs.time + STANDING_EVERY;
  m.unwelcomed = unwelcome(mobs.hooks.standing(m.home[0], m.home[1], m));
}

/**
 * Command. Picks what a soldier fights now: its alarm's creature, the player (struck village, or Unwelcome and near), else the nearest threat in sight and in
 * the defended ground. Sets `m.guardFoe` to the creature or null.
 * @param {object} ai - {m, mobs, dist (to the player), ctx}
 * @returns {{player: boolean, body: object}|null} the foe's body, with `player` true for the player
 */
function pickFoe(ai) {
  const {m, mobs, dist, ctx} = ai, b = m.body, p = ctx.player;
  if (m.guardFoe && (m.guardFoeT <= 0 || !isThreat(m.guardFoe))) m.guardFoe = null;
  if (m.guardFoe) return {player: false, body: m.guardFoe.body};
  lookAtStanding(ai);
  if (!p.dead && (m.angry > 0 || (m.unwelcomed && dist < UNWELCOME_SIGHT))) return {player: true, body: p};
  const near = (x, z) => Math.hypot(x - m.home[0], z - m.home[1]) <= DEFEND_RADIUS;
  const threat = mobs.grid.nearest(b.x, b.z, SIGHT, o => isThreat(o) && near(o.body.x, o.body.z), m);
  if (threat) { m.guardFoe = threat; m.guardFoeT = ANGRY; return {player: false, body: threat.body}; }
  return null;
}

/**
 * Command. One AI step of a soldier gnome: finds its foe, walks up to it and thrusts. Returns false when it has no foe, so the plain gnome AI (greeting,
 * wandering near home) runs instead. Never flees.
 *
 * @param {object} ai - {m, mobs, dt, dist (to the player), toP, walk, ctx}
 * @returns {boolean} true when the soldier acted (the caller skips the rest of the gnome AI)
 */
export function soldierStep(ai) {
  const {m, mobs, dt, walk} = ai, b = m.body;
  m.angry = Math.max(0, m.angry - dt); m.guardFoeT = Math.max(0, m.guardFoeT - dt); m.strikeT = Math.max(0, m.strikeT - dt);
  const foe = pickFoe(ai);
  if (!foe) { if (m.state === "strike" || m.state === "charge") m.state = "idle"; return false; }
  if (Math.hypot(b.x - m.home[0], b.z - m.home[1]) > GIVE_UP) { m.angry = 0; m.guardFoe = null; return false; }
  const fb = foe.body, dx = fb.x - b.x, dz = fb.z - b.z, gap = Math.hypot(dx, dz) - (b.w + (fb.w ?? 0.6)) / 2;
  m.dir = Math.atan2(-dx, -dz);
  if (gap > REACH) { m.state = "charge"; walk(m.dir, m.def.speed * CHARGE_PACE); return true; }
  walk(m.dir, 0);
  if (m.strikeT > STRIKE_EVERY - STRIKE_SHOW) return true;  // the thrust is showing
  if (m.strikeT > 0) { m.state = "idle"; return true; }
  m.strikeT = STRIKE_EVERY; m.state = "strike";
  mobs.hooks.sound(m.def.snd.hurt, b.x, b.y + 1, b.z, {pitch: 0.8});
  if (foe.player) mobs.hooks.hurtPlayer(PLAYER_DAMAGE, b.x, b.z, PLAYER_KNOCK, "gnome_soldier");
  else mobs.hurt(m.guardFoe, MOB_DAMAGE, b.x, b.z, MOB_KNOCK);
  if (m.talkCooldown <= 0) { m.talkCooldown = CRY_EVERY; mobs.hooks.sound("mob_gnome_hello", b.x, b.y + 1, b.z, {pitch: 0.75}); }
  return true;
}
