/**
 * Players hurting players (the "Other players can hurt me" setting, off by default, `settings.friendlyFire`).
 *
 * The attacker's game does the aiming, so there is one hit and never two: each other player is a TARGET (a stand-in creature, never in the creature
 * list) that every ray test (`mobs.rayHit`: bullets, arrows, sword swings) and every radius test (`mobs.near`: explosions) can find, and a hurt on it
 * becomes a `pvp` message to that player. Their game applies it (armour included) when their own setting is on, and ignores it otherwise.
 * A player whose setting is off is not a target at all (their `rule` message says so), so a shot flies through them and nothing is faked.
 * A shared creature needs none of this: a hit on a puppet already goes to the player who runs it (online.js `hit`), once.
 */
import {PLAYER} from "../player.js";

/** Blood colour of a player target (penguin: red like every warm-blooded creature here). */
const BLOOD = [0.85, 0.16, 0.12];

/**
 * Pure function. Where a ray first enters a box, or null.
 *
 * @param {number[]} origin - [x, y, z]
 * @param {number[]} dir - unit [x, y, z]
 * @param {number} range - longest distance looked at
 * @param {number[]} lo @param {number[]} hi - box corners
 * @returns {number|null} distance along the ray
 *
 * @example rayBoxT([0, 1, 5], [0, 0, -1], 10, [-0.3, 0, -0.3], [0.3, 1.8, 0.3]) // 4.7
 * @example rayBoxT([0, 1, 5], [1, 0, 0], 10, [-0.3, 0, -0.3], [0.3, 1.8, 0.3]) // null
 */
export function rayBoxT(origin, dir, range, lo, hi) {
  let tmin = 0, tmax = range;
  for (let a = 0; a < 3 && tmin <= tmax; a++) {
    if (Math.abs(dir[a]) < 1e-9) { if (origin[a] < lo[a] || origin[a] > hi[a]) return null; continue; }
    let t1 = (lo[a] - origin[a]) / dir[a], t2 = (hi[a] - origin[a]) / dir[a];
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
  }
  return tmin <= tmax && tmax >= 0 ? tmin : null;
}

/** Command. Makes the target of one peer (a stand-in with the fields weapon code reads from a creature). */
function makeTarget(peer) {
  return {id: `player:${peer.id}`, kind: "player", player: true, peer, puppet: true, health: PLAYER.maxHealth, cooldown: 0, flash: 0, def: {blood: BLOOD, snd: {}},
    body: {x: 0, y: 0, z: 0, w: PLAYER.width, h: PLAYER.height, vx: 0, vy: 0, vz: 0, onGround: true}, get centre() { return [this.body.x, this.body.y + this.body.h / 2, this.body.z]; }};
}

/** Online part of friendly fire: the targets, and the two messages. */
export class Pvp {
  /** @param {import("./online.js").Online} online */
  constructor(online, shared) { this.online = online; this.shared = shared; this.targets = new Map(); this.sentRule = null; }

  /** Query. The targets of the players that can be hurt, placed where their pose says. */
  live() {
    const out = [];
    for (const p of this.online.hiPeers()) {
      if (!p.ff || !p.pose || (p.pose.flags & 512) /* FLAG.spectator */) continue;
      let t = this.targets.get(p.id);
      if (!t) this.targets.set(p.id, t = makeTarget(p));
      Object.assign(t.body, {x: p.pose.x, y: p.pose.y, z: p.pose.z});
      out.push(t);
    }
    return out;
  }

  /** Query. The nearest target a ray hits: {mob, t} like `Mobs.rayHit`, or null. */
  rayHit(origin, dir, range) {
    let best = null;
    for (const t of this.live()) {
      const b = t.body, h = b.w / 2, hit = rayBoxT(origin, dir, range, [b.x - h, b.y, b.z - h], [b.x + h, b.y + b.h, b.z + h]);
      if (hit !== null && (!best || hit < best.t)) best = {mob: t, t: hit};
    }
    return best;
  }

  /** Query. The targets within a radius of a point (as `Mobs.near`). */
  near(p, radius) { return this.live().filter(t => Math.hypot(t.body.x - p[0], t.body.y + t.body.h / 2 - p[1], t.body.z - p[2]) <= radius); }

  /** Command. A hit on a target: it goes to that player. Returns false (they are hurt on their screen, the target never dies here). */
  hurt(t, amount, fromX, fromZ, knock) {
    this.online.net.send("pvp", {dmg: amount, fx: fromX, fz: fromZ, knock, by: this.online.net.me.display, byId: this.online.net.selfId}, t.peer.id);
    t.flash = 0.2;
    return false;
  }

  /** Command. A `pvp` message: hurts this player when their setting is on. Throws on a bad message. */
  onHurt({dmg, fx, fz, knock, by, byId}) {
    if (![dmg, fx, fz, knock].every(Number.isFinite) || dmg < 0) throw new Error("bad pvp message");
    const g = this.online.g;
    if (g.military?.arena.vetoes(byId)) return; // a team mate in an arena team match (weapons/arena_run.js)
    if (!g.settings.friendlyFire) return; // they were told (`rule`); a late message after the switch is dropped
    g.military?.arena.noteHit(byId);
    g.hurtPlayer(dmg, fx, fz, knock, by);
  }

  /** Command. A `rule` message: whether that player can be hurt. */
  onRule(p, {ff}) { p.ff = ff === true; }

  /** Command. Tells every player about this player's setting when it changed (and `force` to tell a new one). */
  announce(force = false, to = undefined) {
    const ff = !!this.online.g.settings.friendlyFire;
    if (!force && ff === this.sentRule) return;
    this.sentRule = ff;
    if (to) this.online.net.send("rule", {ff}, to); else this.shared.broadcast("rule", {ff});
  }
}
