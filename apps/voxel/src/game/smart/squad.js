/**
 * Squads of tactical enemies (intel tier 3, tiers.js). A squad is the tier 3 members that share a camp (their `home` falls in one grid cell). Members that can
 * talk (within COMMS_RANGE blocks of each other) share what they KNOW: the freshest last known position of the player and when they learned it. Nothing is shared
 * that no member saw, heard or felt. One member, the leader, picks a plan about every PLAN_SECONDS (the plan is read at SQUAD_PERIOD) and gives roles:
 *   flank    one member pins (keeps firing from cover), one goes round to a spot at FLANK_ANGLE from the pinner's line to the last known position
 *   pincer   two flankers go round both sides, the rest pin
 *   bounds   members take turns: one half fires while the other moves up to cover nearer the last known position
 *   regroup  more than half the squad is down: the rest fall back to the post and heal
 * Medics heal hurt allies (see `needsMedic`); barks tell the player what is happening (BARKS). One squad record lives in `mobs.squads` (a Map).
 * The squad also holds the camp's medkit stock (tiers.js `medkits`): a heal spends one.
 */
import {THREAT_TIERS, KIND_THREAT} from "./tiers.js";
import {mindOf, hash01, clearLine, angleDelta} from "./senses.js";
import {standAt} from "../bestiary/cover.js";

/** Blocks: a squad cell (members whose home is in the same cell are one squad), how far members talk, and how far a medic looks for a hurt ally. */
export const SQUAD_CELL = 48, COMMS_RANGE = 32, MEDIC_RANGE = 16;
/** Seconds between squad ticks, and between plans. */
export const SQUAD_PERIOD = 0.7, PLAN_SECONDS = 12;
/** A flanker goes round to this angle (radians, about 80 degrees) from the pinner's line to the last known position, at this distance from it (blocks). */
export const FLANK_ANGLE = 1.4, FLANK_RADIUS = 9;
/** Radii tried for a flank spot, as shares of FLANK_RADIUS, and angle wobbles (radians) tried at each. */
const FLANK_SHARES = [1, 0.8, 1.2], FLANK_WOBBLE = [0, 0.3, -0.3];
/** A member below this share of its health calls for a medic; a medic heals this share of a patient's health. */
export const MEDIC_BELOW = 0.6, MEDIC_HEAL_SHARE = 0.3;
/** Seconds between two barks of one enemy, and between any two barks of the world (so the player can read them). */
export const BARK_SELF_GAP = 7, BARK_WORLD_GAP = 2.2;
/** An enemy barks only when the player is within this many blocks (a bark nobody can hear is wasted). */
export const BARK_RANGE = 40;
/** Doubt (blocks) of a position that was told by a squad mate. */
export const SHARED_UNC = 2;

/** The barks of each situation: short original lines, several each so they do not repeat. */
export const BARKS = {
  flank: ["Cover me, going round!", "I'll take the side.", "Keep him busy."],
  pincer: ["Left, go left!", "Right side, now!", "Close him in!"],
  bounds: ["Move up, I've got you.", "Go, go, I'm firing.", "Leapfrog!"],
  spotted: ["There he is!", "Over there!", "I see him!"],
  behindWall: ["He's behind the wall.", "He's ducked behind that cover.", "Hold, he's hiding."],
  searching: ["Check the corner.", "He was here a second ago.", "Spread out, find him."],
  medic: ["Medic!", "I'm hit, patch me up!", "Somebody help me!"],
  patching: ["Hold still.", "Patching you up.", "Stay down, I'm on it."],
  regroup: ["Fall back to the camp!", "Too many down, pull back!", "Regroup at the chest!"],
  reload: ["Reloading!", "Covering, I'm dry!"],
};

/**
 * Pure function. A bark line, picked from the situation's lines by a number.
 * @example barkLine("medic", 0) // "Medic!"
 * @example barkLine("flank", 7) === barkLine("flank", 7) // true (picked by the number, so a test can fix it)
 */
export const barkLine = (situation, n) => BARKS[situation][n % BARKS[situation].length];

/**
 * Pure function. The squad key of a creature: the grid cell of its home.
 * @example squadKey({home: [100, -50]}) // "2,-2"
 */
export const squadKey = m => `${Math.floor(m.home[0] / SQUAD_CELL)},${Math.floor(m.home[1] / SQUAD_CELL)}`;

/**
 * Pure function. Whether a member needs a medic: alive, hurt below MEDIC_BELOW of its health, and not already healing.
 * @example needsMedic({health: 5, body: {}, mind: {mode: "hide"}}, 20) // true
 * @example needsMedic({health: 15, body: {}, mind: {mode: "hide"}}, 20) // false
 */
export const needsMedic = (m, max) => m.health > 0 && m.health < max * MEDIC_BELOW && m.mind?.mode !== "heal";

/**
 * Pure function. The plan a squad picks, from how many members know where the player is and how many are down.
 *
 * @param {number} knowing - members with fresh evidence of the player
 * @param {number} alive - members alive
 * @param {number} total - members of the squad (alive or not, since the squad began)
 * @param {number} roll - 0..1 (picks among the fitting plans)
 * @returns {"none"|"flank"|"pincer"|"bounds"|"regroup"}
 * @example choosePlan(0, 3, 3, 0.5) // "none" (nobody knows where he is)
 * @example choosePlan(2, 2, 2, 0.5) // "flank" (two members: one pins, one flanks)
 * @example choosePlan(3, 3, 3, 0.1) // "pincer"
 * @example choosePlan(3, 3, 3, 0.9) // "bounds"
 * @example choosePlan(1, 1, 4, 0.5) // "regroup" (three of four are down)
 */
export function choosePlan(knowing, alive, total, roll) {
  if (total >= 3 && alive * 2 < total) return "regroup";
  if (knowing < 1 || alive < 2) return "none";
  if (alive === 2) return "flank";
  return roll < 0.5 ? "pincer" : "bounds";
}

/**
 * Query (reads blocks, no allocation beyond the result). A flank spot: a standable cell near FLANK_RADIUS from the last known position, at FLANK_ANGLE to one
 * `side` (1 or -1) of the line from the last known position to the pinner, with a clear line to the last known position's chest (it can fire from there).
 * Returns the cell centre [x, z] and the feet height, or null.
 *
 * @param {object} world - getBlock and raycast
 * @param {number[]} lkp - [x, y, z]
 * @param {{x: number, y: number, z: number}} pinner - where the pinning member stands
 * @param {number} side - 1 or -1
 * @param {{x: number, z: number}} from - the flanker
 * @returns {{spot: number[], y: number}|null}
 */
export function flankSpot(world, lkp, pinner, side, from) {
  const base = Math.atan2(pinner.z - lkp[2], pinner.x - lkp[0]) + side * FLANK_ANGLE;
  let best = null, bestWalk = Infinity;
  for (const s of FLANK_SHARES) for (const w of FLANK_WOBBLE) {
    const a = base + w, r = FLANK_RADIUS * s, x = Math.floor(lkp[0] + Math.cos(a) * r), z = Math.floor(lkp[2] + Math.sin(a) * r);
    const y = standAt(world, x, Math.floor(lkp[1]), z);
    if (y === null) continue;
    if (!clearLine(world, [x + 0.5, y + 1.5, z + 0.5], [lkp[0], lkp[1] + 1.1, lkp[2]])) continue;
    const walk = Math.hypot(x + 0.5 - from.x, z + 0.5 - from.z);
    if (walk < bestWalk) { bestWalk = walk; best = {spot: [x + 0.5, z + 0.5], y}; }
  }
  return best;
}

/** Command. The record of a squad (made on first use). */
export function squadOf(mobs, m) {
  const map = (mobs.squads ??= new Map()), key = squadKey(m);
  let s = map.get(key);
  if (!s) { s = {key, members: [], tickAt: -1, planAt: -1e9, plan: "none", total: 0, medkits: THREAT_TIERS[KIND_THREAT[m.kind]]?.medkits ?? 0, leader: null, planN: 0}; map.set(key, s); }
  return s;
}

/**
 * Command. Says a bark (one enemy, a situation), if the enemy and the world have been quiet long enough and the player is near. Shows it through `mobs.hooks.say`.
 * @returns {boolean} whether it spoke
 */
export function bark(mobs, m, situation, dist) {
  const now = mobs.time, mind = mindOf(m);
  if (dist > BARK_RANGE || now < mind.barkT || now < (mobs.barkWorldT ?? 0)) return false;
  mind.barkT = now + BARK_SELF_GAP; mobs.barkWorldT = now + BARK_WORLD_GAP;
  mobs.hooks.say?.(`${m.def.name}: "${barkLine(situation, Math.floor(now) + m.id)}"`);
  return true;
}

/**
 * Command. One squad tick (called by any member; it acts only once per SQUAD_PERIOD): rebuilds the member list, shares what members know, and (leader) picks a
 * plan and gives the roles. Reads only the members' minds, never the player.
 *
 * @param {object} env - {world, mobs, now, dist (the caller's blocks to the player), maxHealth (m => number)}
 * @param {object} m - the calling member
 * @returns {object} the squad
 */
export function squadTick(env, m) {
  const {mobs, now, world} = env, s = squadOf(mobs, m);
  if (now < s.tickAt) return s;
  s.tickAt = now + SQUAD_PERIOD;
  s.members.length = 0;
  for (const o of mobs.list) if (!o.removed && o.health > 0 && KIND_THREAT[o.kind] && THREAT_TIERS[KIND_THREAT[o.kind]].rank >= 2 && squadKey(o) === s.key) s.members.push(o);
  s.total = Math.max(s.total, s.members.length);
  const n = s.members.length;
  let fresh = null; // share: the freshest evidence passes to every member in comms range of its holder (by distance: a shout carries)
  for (let i = 0; i < n; i++) { const mi = mindOf(s.members[i]); if (mi.hasLkp && (!fresh || mi.evidenceT > mindOf(fresh).evidenceT)) fresh = s.members[i]; }
  let knowing = 0;
  if (fresh) {
    const f = mindOf(fresh);
    for (let i = 0; i < n; i++) {
      const o = s.members[i], mo = mindOf(o);
      if (o !== fresh && f.evidenceT > mo.evidenceT + 0.5 && Math.hypot(o.body.x - fresh.body.x, o.body.z - fresh.body.z) <= COMMS_RANGE) {
        mo.lkp[0] = f.lkp[0]; mo.lkp[1] = f.lkp[1]; mo.lkp[2] = f.lkp[2]; mo.lkpUnc = Math.max(f.lkpUnc, SHARED_UNC); mo.hasLkp = true; mo.evidenceT = f.evidenceT; mo.told = true;
      }
      if (now - mo.evidenceT < 6) knowing++;
    }
  }
  if (now - s.planAt >= PLAN_SECONDS || s.plan === "none") {
    s.leader = s.members[0] ?? null;
    const plan = choosePlan(knowing, n, s.total, hash01(s.planN, s.members[0]?.id ?? 0));
    if (plan !== s.plan || plan === "none") s.planN++;
    s.plan = plan; s.planAt = now;
    assignRoles(s, world, now);
  }
  return s;
}

/** Command. Gives each member a role for the plan, and the flankers their spots. The pinner is the member with the freshest sight of the player. */
function assignRoles(s, world, now) {
  const n = s.members.length;
  let pin = null;
  for (let i = 0; i < n; i++) { const o = s.members[i], mo = mindOf(o); mo.role = "none"; mo.flankSpot = null; mo.plan = s.plan; mo.planT = now; if (!pin || mo.seenT > mindOf(pin).seenT) pin = o; }
  if (s.plan === "none" || s.plan === "regroup") { if (s.plan === "regroup") for (const o of s.members) mindOf(o).role = "regroup"; return; }
  if (!pin) return;
  mindOf(pin).role = "pin";
  let side = hash01(s.planN, 17) < 0.5 ? 1 : -1, flankers = 0;
  const want = s.plan === "pincer" ? 2 : s.plan === "flank" ? 1 : 0;
  for (let i = 0; i < n; i++) {
    const o = s.members[i], mo = mindOf(o);
    if (o === pin || mo.role !== "none") continue;
    if (s.plan === "bounds") { mo.role = (i % 2) ? "advance" : "pin"; continue; }
    if (flankers < want) {
      const f = flankSpot(world, mindOf(pin).lkp, pin.body, side, o.body);
      if (f) { mo.role = "flank"; mo.flankSpot = f; flankers++; side = -side; continue; }
    }
    mo.role = "pin";
  }
  if (s.members.some(o => THREAT_TIERS[KIND_THREAT[o.kind]].medic) && s.members.length > 1) { // organized squads have a medic: the member of the highest id
    let medic = s.members[0];
    for (const o of s.members) if (o.id > medic.id) medic = o;
    if (medic !== pin && mindOf(medic).role !== "flank") mindOf(medic).role = "medic"; // the pinner keeps firing, a flanker keeps its route
  }
}

export {angleDelta};
