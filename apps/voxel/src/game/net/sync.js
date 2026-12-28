/**
 * Everything online that is not blocks, players or creatures (those are online.js): the Shared hub, and the sharing of dropped items.
 *
 * Messages (only sent to players that said `ext` in their hi; an older game never sees them):
 *  - `drop` [nid, item, n, dur|-1, x, y, z, vx, vy, vz]: a dropped item appeared here, or its count changed. The others make it (or set the count) and let it fall.
 *  - `dropx` [nid ...]: dropped items were picked up, eaten or removed here: they go from every screen.
 *  - `things`, `thingask`: boats, sleds, assemblies (things.js, vehicles.js).
 *  - `rule` {ff}: whether I can be hurt by players (the setting). `pvp` {dmg, fx, fz, knock, by}: a hit on me (pvp.js).
 *  - `fxb` {b: [[x, y, z, radius] ...], s: [[look, x, y, z, vx, vy, vz, gravity] ...], t: [[fx, fy, fz, tx, ty, tz, [r, g, b]] ...]}: what was seen this frame: explosions (flash, fire, shake;
 *    the blocks and the sound travel as they always do), projectiles that left a weapon or a creature, and the streaks of bullets. The others get pictures that hurt nothing.
 *
 * A dropped item exists on every screen. Whoever picks it up first removes it everywhere. Two players that pick the same item in the
 * same fraction of a second (about the message delay) both get it: the item is not locked, because a lock would need a round trip
 * before every pickup.
 */
import {ArenaSync} from "./arena.js";
import {BuddySync} from "./buddies.js";
import {Things} from "./things.js";
import {registerVehicleAdapters} from "./vehicles.js";
import {items} from "../items.js";
import {blastLook, hasLook} from "../combat.js";
import {Pvp} from "./pvp.js";

/** Numbers in a `drop` record. */
const DROP_STRIDE = 10;
/** Durability sent for a stack that has none. */
const NO_DURABILITY = -1;

/** Pure function. A drop as a record. @example dropRecord("a:d1", {id: 5, n: 3}, [1, 2, 3], [0, 1, 0]) // ["a:d1", 5, 3, -1, 1, 2, 3, 0, 1, 0] */
export const dropRecord = (nid, stack, p, v) => [nid, stack.id, stack.n, stack.dur ?? NO_DURABILITY, ...p.map(c => Math.round(c * 100) / 100), ...v.map(c => Math.round(c * 100) / 100)];

/**
 * Pure function. Reads a drop record: {nid, stack, p, v}. Throws when it is not one, so a bad message fails loudly.
 * @example parseDrop(["a:d1", 1, 3, -1, 1, 2, 3, 0, 1, 0], [{stack: 64}, {stack: 64}]).stack // {id: 1, n: 3}
 */
export function parseDrop(a, defs = items) {
  if (!Array.isArray(a) || a.length !== DROP_STRIDE || typeof a[0] !== "string" || !a.slice(1).every(Number.isFinite)) throw new Error(`bad drop record: ${JSON.stringify(a).slice(0, 120)}`);
  const [nid, id, n, dur, ...rest] = a;
  if (!defs[id] || !Number.isInteger(id) || !Number.isInteger(n) || n < 1) throw new Error(`bad drop item in ${JSON.stringify(a)}`);
  return {nid, stack: dur === NO_DURABILITY ? {id, n} : {id, n, dur}, p: rest.slice(0, 3), v: rest.slice(3)};
}

/** Shares the items lying on the ground (effects.js `Drops` calls `spawned`, `changed`, `removed`). */
export class DropSync {
  /** @param {{g: object, author: string, broadcast: Function, send: Function}} host */
  constructor(host) {
    this.host = host; this.drops = host.g.drops; this.byNid = new Map(); this.count = 0; this.applying = false;
    this.drops.net = this;
  }

  /** Command. Stops sharing (leaving online play or stopping the world). */
  detach() { if (this.drops.net === this) this.drops.net = null; }

  /** Query. The network id of a drop, made on first use. */
  nidOf(d) { if (!d.nid) { d.nid = `${this.host.author}:d${this.count++}`; this.byNid.set(d.nid, d); } return d.nid; }

  /** Command. A drop was made here. */
  spawned(d) { if (!this.applying) this.host.broadcast("drop", dropRecord(this.nidOf(d), d.stack, [d.body.x, d.body.y, d.body.z], [d.body.vx, d.body.vy, d.body.vz])); }

  /** Command. The count of a drop changed here (merged into, partly picked up). */
  changed(d) { if (!this.applying) this.host.broadcast("drop", dropRecord(this.nidOf(d), d.stack, [d.body.x, d.body.y, d.body.z], [0, 0, 0])); }

  /** Command. A drop went here. Drops that were never shared are not announced. */
  removed(d) {
    if (d.nid) this.byNid.delete(d.nid);
    if (!this.applying && d.nid) this.host.broadcast("dropx", [d.nid]);
  }

  /** Command. A `drop` message: make the drop, or set the count of the one we have. */
  onDrop(a) {
    const {nid, stack, p, v} = parseDrop(a);
    this.applying = true;
    try {
      const have = this.byNid.get(nid);
      if (have && !have.removed) { have.stack.n = stack.n; return; }
      const d = this.drops.add(stack, p, v);
      d.nid = nid; this.byNid.set(nid, d);
    } finally { this.applying = false; }
  }

  /** Command. A `dropx` message: those drops are gone. */
  onGone(nids) {
    this.applying = true;
    try { for (const nid of nids) { const d = this.byNid.get(nid); if (d) this.drops.remove(d); } } finally { this.applying = false; }
  }

  /** Command. Tells one player about every drop lying here (they just joined). */
  sendAll(peerId) { for (const d of this.drops.list) this.host.send("drop", dropRecord(this.nidOf(d), d.stack, [d.body.x, d.body.y, d.body.z], [0, 0, 0]), peerId); }
}

/** Digits kept for positions and velocities in an effect message (1/100 block). */
const FX_ROUND = 100;
const roundFx = a => a.map(v => Math.round(v * FX_ROUND) / FX_ROUND);

/**
 * Shares what is only seen: explosions, projectiles in flight and bullet streaks. What the others get is a picture (a projectile that hurts
 * nothing, a flash with no damage): the player who fired does the damage and the block changes on their own game, and those travel as they always do.
 * Everything made in one frame goes out as one `fxb` message {b: blasts, s: shots, t: tracers}.
 */
export class FxSync {
  /** @param {{g: object, broadcast: Function}} host */
  constructor(host) { this.host = host; this.out = {b: [], s: [], t: []}; }

  /** Command. A blast happened here. */
  blast(x, y, z, radius) { this.out.b.push(roundFx([x, y, z, radius])); }

  /** Command. A projectile left a weapon or a creature here: `s` has look, pos, vel, gravity (combat.js `fire`). */
  shot(s) { this.out.s.push([s.look, ...roundFx(s.pos), ...roundFx(s.vel), s.gravity]); }

  /** Command. A bullet's streak from a gun's muzzle to where it landed, in a colour [r, g, b] 0..1 (military/fx.js `tracer`). */
  tracer(from, to, rgb) { this.out.t.push([...roundFx(from), ...roundFx(to), rgb]); }

  /** Command. Sends what happened this frame. */
  flush() {
    const o = this.out;
    if (!o.b.length && !o.s.length && !o.t.length) return;
    this.out = {b: [], s: [], t: []};
    this.host.broadcast("fxb", o);
  }

  /** Command. An `fxb` message: draws the blasts, flies the shots, draws the streaks. Throws on anything malformed. */
  onBatch({b = [], s = [], t = []}) {
    const g = this.host.g, nums = (a, n) => Array.isArray(a) && a.length >= n && a.slice(0, n).every(Number.isFinite);
    for (const a of b) { if (!nums(a, 4)) throw new Error(`bad blast: ${JSON.stringify(a)}`); blastLook(g, a[0], a[1], a[2], a[3]); }
    for (const [look, ...rest] of s) {
      if (!hasLook(look) || !nums(rest, 7)) throw new Error(`bad shot: ${JSON.stringify([look, ...rest])}`);
      g.projectiles.fire({pos: rest.slice(0, 3), vel: rest.slice(3, 6), gravity: rest[6], damage: 0, owner: "ghost", look, extra: {onPlayer() {}, onMob() {}}});
    }
    for (const a of t) { if (!nums(a, 6) || !nums(a[6], 3)) throw new Error(`bad tracer: ${JSON.stringify(a)}`); g.military.fx.tracer(a.slice(0, 3), a.slice(3, 6), a[6]); }
  }
}

/** The hub of the online extras: one per online session. */
export class Shared {
  /**
   * @param {import("./online.js").Online} online
   */
  constructor(online) {
    this.online = online;
    const g = online.g, host = {
      g, author: online.log.author, now: () => performance.now() / 1000,
      send: (type, payload, id) => online.net.send(type, payload, id),
      broadcast: (type, payload) => this.broadcast(type, payload),
    };
    this.host = host;
    this.things = new Things(host);
    this.undo = registerVehicleAdapters(this.things, g);
    this.drops = new DropSync(host);
    this.fx = new FxSync(host);
    this.pvp = new Pvp(online, this);
    this.arena = new ArenaSync(online, this);
    this.buddies = new BuddySync(online, this);
    this.restore = [];
    this.patchMobs(g.mobs);
  }

  /** Command. Makes other players findable by rays and blasts and hurtable (pvp.js). Undone by `detach`. */
  patchMobs(mobs) {
    const set = (name, fn) => { const had = Object.hasOwn(mobs, name), old = mobs[name]; mobs[name] = fn; this.restore.push(() => { if (had) mobs[name] = old; else delete mobs[name]; }); };
    const rayHit = mobs.rayHit.bind(mobs), near = mobs.near.bind(mobs), hurt = mobs.hurt.bind(mobs), pvp = this.pvp;
    set("rayHit", (origin, dir, range) => { const a = rayHit(origin, dir, range), b = pvp.rayHit(origin, dir, range); return b && (!a || b.t < a.t) ? b : a; });
    set("near", (p, radius) => [...near(p, radius), ...pvp.near(p, radius)]);
    set("hurt", (m, amount, fromX, fromZ, knock = 4.5) => m.player ? pvp.hurt(m, amount, fromX, fromZ, knock) : hurt(m, amount, fromX, fromZ, knock));
  }

  /** Command. Sends to every player that understands the extras. */
  broadcast(type, payload) { for (const p of this.online.hiPeers()) if (p.ext) this.online.net.send(type, payload, p.id); }

  /** Command. A player is ready (said hi and has the world summary): they are told what lies and stands here. */
  peerReady(p) {
    if (!p.ext) return;
    this.pvp.announce(true, p.id);
    this.drops.sendAll(p.id);
    this.things.sendAll(p.id);
    this.arena.peerReady(p);
    this.buddies.peerReady(p);
    this.online.g.military?.arena.peerReady(p); // the Shooting Arena match, if one runs (weapons/arena_run.js)
    this.online.g.vast.front.announce(p.id);
  }

  /** Command. A player left the room. */
  peerLeft(id, author, p) { this.arena.peerLeft(id, author); if (p?.hi) this.online.g.military?.arena.peerLeft(id); }

  /** Command. Handles one message of the extras. Returns false when the type is not one of them. */
  handle(p, type, payload) {
    switch (type) {
      case "drop": this.drops.onDrop(payload); return true;
      case "dropx": this.drops.onGone(payload); return true;
      case "things": this.things.onThings(p.id, payload); return true;
      case "thingask": this.things.onAsk(p.id, payload); return true;
      case "fxb": this.fx.onBatch(payload); return true;
      case "pvp": this.pvp.onHurt(payload); return true;
      case "warena": this.online.g.military.arena.onMessage(p, payload); return true; // a Shooting Arena match (weapons/arena_run.js)
      case "rule": this.pvp.onRule(p, payload); return true;
      case "front": this.online.g.vast.front.onRemote(payload); return true; // the Front's shared campaign progress (front/coop.js)
      case "duelreq": this.buddies.onReq(p); return true;
      case "duelok": this.buddies.onOk(p); return true;
      case "duelend": this.buddies.onEnd(p, payload); return true;
      default: return this.arena.handle(p, type, payload);
    }
  }

  /** Command. One frame. */
  update(dt) { this.things.update(dt); this.fx.flush(); this.pvp.announce(); this.arena.update(dt); this.buddies.update(dt); }

  /** Command. The session ends or the world stops: nothing is shared any more. */
  detach() { this.arena.detach(); this.buddies.detach(); for (const undo of this.restore.splice(0).reverse()) undo(); this.drops.detach(); this.things.clear(); for (const undo of this.undo.splice(0)) undo(); }
}
