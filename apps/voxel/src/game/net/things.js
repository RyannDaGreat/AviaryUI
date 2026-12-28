/**
 * Things: the one online path for everything that moves and is not a creature or a player: boats, sleds, hot-air balloons, airships,
 * planes, contraptions, carts. A system registers an ADAPTER (a small object, see below); this file does the rest: who sends what, how
 * a thing that is new or at rest is told, how late joiners learn the things that stand still, and how a thing moved by another player
 * is drawn here (a "puppet", played back a little late from a Track so it is smooth between messages).
 *
 * Rules (bandwidth stays low because nothing is sent for a thing that stands still):
 *  - A thing is sent while it is ACTIVE (the adapter says so: ridden, moving). One record: [netId, flags, ...pose].
 *  - When it stops, one record with REST goes out (the final pose). A thing never sent before goes out once with NEW and its `info`
 *    (what is needed to build it: kind, the blocks of a contraption). A player who joins later is sent every thing once (`sendAll`).
 *  - A record for a thing that is not here and has no info makes the receiver ask (`thingask`); the sender answers with info.
 *  - Things that exist on every machine without a message (a rowboat tied at a shore, a plane on the carrier's deck) have a `netKey`
 *    that is the same everywhere, so a record for it finds the local one instead of making a second.
 *  - Who moves a thing: the player who rides or flies it (adapter `driven`). A record for a thing this player drives is ignored. A
 *    puppet that stops getting records for PUPPET_HOLD_S is handed back as an ordinary local thing where it was last seen.
 *
 * Adapter: {kind, list(g), netKey?(t), live?(t) (false: nobody drives it yet, nothing is sent), silentRemoval?(t) (its removal is not announced), handed?(t) (a puppet became local again), active(t), driven(t), pose(t), info?(t), make(g, info, pose, netId), place(t, pose, dt), drop(g, t), angles?: number[],
 *   track?(t, report), edit?(t, ...values)}
 *   A thing with blocks (an assembly) can be built on by anyone: `track` hooks its block edits (it calls `report(...values)` for each), `edit` applies a
 *   list of values that came from another player. Edits go out batched with the records, as `edits` of the `things` message.
 *   pose is an array of numbers (same length every time); `angles` are the indexes turned the short way round when blending.
 */
import {Track, INTERP_DELAY} from "./codec.js";

/** Seconds between thing messages (10 a second, a little under the pose rate). */
export const THING_PERIOD_S = 0.1;
/** Seconds without a record before a puppet stops following the network and stays where it is. */
export const PUPPET_HOLD_S = 1.5;
/** Fewest seconds between two questions about the same unknown thing. */
const ASK_GAP_S = 2;
/** Record flags: REST (final pose), FRESH (carries info, the thing may be new), HIDE (do not draw it: its rider's avatar does). */
export const THING = {rest: 1, fresh: 2, hide: 4};

/** Pure function. A pose rounded for a message (1/100 block, about 1/1000 radian: far below what is visible). @example roundPose([1.23456, 2, -3.5551]) // [1.235, 2, -3.555] */
export const roundPose = pose => pose.map(v => Math.round(v * 1000) / 1000);

/**
 * Pure function. Makes a record. @example makeRecord("a:1", 1, [1, 2, 3]) // ["a:1", 1, 1, 2, 3]
 * @example makeRecord("a:1", 3, [1, 2, 3], {kind: "sled"}) // ["a:1", 3, 1, 2, 3, {kind: "sled"}]
 */
export const makeRecord = (id, flags, pose, info) => info === undefined ? [id, flags, ...pose] : [id, flags, ...pose, info];

/**
 * Pure function. Splits a record into its parts for a pose of `length` numbers. Throws on anything else, so a bad message fails loudly.
 * @example parseRecord(["a:1", 3, 1, 2, 3, {kind: "sled"}], 3) // {id: "a:1", flags: 3, pose: [1, 2, 3], info: {kind: "sled"}}
 * @example parseRecord(["a:1", 0, 1, 2, 3], 3).info // undefined
 */
export function parseRecord(a, length) {
  if (!Array.isArray(a) || typeof a[0] !== "string" || !Number.isInteger(a[1]) || (a.length !== 2 + length && a.length !== 3 + length)) throw new Error(`bad thing record: ${JSON.stringify(a).slice(0, 120)}`);
  const pose = a.slice(2, 2 + length);
  if (pose.some(v => typeof v !== "number" || !Number.isFinite(v))) throw new Error(`bad thing pose: ${JSON.stringify(pose)}`);
  return {id: a[0], flags: a[1], pose, info: a[2 + length]};
}

export class Things {
  /**
   * @param {{g: object, author: string, now: () => number, send: (type: string, payload: object, peerId: string) => void, broadcast: (type: string, payload: object) => void}} host
   *   `now` is seconds on a steady clock; `send` and `broadcast` reach only players who understand things.
   */
  constructor(host) {
    this.host = host;
    /** @type {Map<string, object>} */ this.adapters = new Map();
    /** @type {Map<string, object>} net id -> local thing */ this.byId = new Map();
    this.state = new WeakMap(); // thing -> {told, wasActive, track, seen}
    this.puppets = new Set();
    this.acc = 0; this.count = 0; this.askedAt = new Map(); this.applyingGone = false;
    /** @type {Map<string, {k: string, id: string, v: number[]}>} block edits made here since the last send, by kind and thing */
    this.edits = new Map();
  }

  /** Command. Adds a kind of thing. */
  register(adapter) { this.adapters.set(adapter.kind, adapter); }

  /** Query. The per-thing bookkeeping, made on first use. */
  stateOf(t) { let s = this.state.get(t); if (!s) this.state.set(t, s = {told: false, wasActive: false, track: null, seen: 0}); return s; }

  /** Query. The network id of a local thing: the same everywhere when the adapter has a `netKey`, else this player's author and a number. */
  idOf(a, t) {
    if (!t.netId) { const key = a.netKey?.(t); t.netId = key ? `${a.kind}/${key}` : `${this.host.author}:${a.kind}${this.count++}`; }
    this.byId.set(t.netId, t);
    this.track(a, t);
    return t.netId;
  }

  /** Command. Starts reporting the block edits of a thing (once). */
  track(a, t) {
    if (t.netTracked || !a.track) return;
    t.netTracked = true;
    a.track(t, (...values) => {
      if (this.closed) return;
      const key = `${a.kind}|${t.netId}`;
      if (!this.edits.has(key)) this.edits.set(key, {k: a.kind, id: t.netId, v: []});
      this.edits.get(key).v.push(...values);
    });
  }

  /** Query. The local thing for a network id: one already known, or the one a `netKey` names. */
  find(a, id) {
    const known = this.byId.get(id);
    if (known) return known;
    if (!a.netKey) return undefined;
    const t = a.list(this.host.g).find(o => `${a.kind}/${a.netKey(o)}` === id);
    if (t) { t.netId = id; this.byId.set(id, t); this.track(a, t); }
    return t;
  }

  /** Query. One record of a local thing. */
  record(a, t, flags, withInfo) { return makeRecord(this.idOf(a, t), flags | (a.flags?.(t) ?? 0), roundPose(a.pose(t)), withInfo ? a.info?.(t) ?? undefined : undefined); }

  /* ---------------- sending ---------------- */

  /** Command. One frame: sends the records due (about THING_PERIOD_S apart), then moves the puppets. */
  update(dt) {
    this.acc += dt;
    if (this.acc >= THING_PERIOD_S) { this.acc = 0; this.sendDue(); }
    this.movePuppets(dt);
  }

  /** Command. Sends a record for every thing that is active, just stopped, or new. */
  sendDue() {
    for (const a of this.adapters.values()) {
      const m = [];
      for (const t of a.list(this.host.g)) {
        if (t.puppet) continue;
        const s = this.stateOf(t), live = a.live?.(t) ?? true, active = live && a.active(t);
        if (!live && !s.wasActive) continue; // a thing that exists everywhere and is nobody's yet (a bumper car nobody drives)
        if (active) m.push(this.record(a, t, s.told ? 0 : THING.fresh, !s.told));
        else if (s.wasActive || !s.told) m.push(this.record(a, t, THING.rest | (s.told ? 0 : THING.fresh), !s.told));
        s.wasActive = active; s.told = true;
      }
      if (m.length) this.host.broadcast("things", {k: a.kind, m});
    }
    for (const e of this.edits.values()) this.host.broadcast("things", {k: e.k, edits: [[e.id, e.v]]});
    this.edits.clear();
  }

  /** Command. Tells one player about every thing here (they have just joined): each at rest or as it is. */
  sendAll(peerId) {
    for (const a of this.adapters.values()) {
      const m = a.list(this.host.g).filter(t => !t.puppet && (a.live?.(t) ?? true)).map(t => this.record(a, t, (a.active(t) ? 0 : THING.rest) | THING.fresh, true));
      if (m.length) this.host.send("things", {k: a.kind, m}, peerId);
    }
  }

  /** Command. A local thing was taken out of the world (not by the network): everyone removes it too. Called by the adapters' patched `remove`. */
  removed(a, t) {
    if (this.applyingGone || !t.netId) return;
    this.byId.delete(t.netId); this.puppets.delete(t);
    if (t.puppet || a.silentRemoval?.(t)) return;
    this.host.broadcast("things", {k: a.kind, gone: [t.netId]});
  }

  /* ---------------- receiving ---------------- */

  /** Command. A `things` message: records and removals of one kind. Throws on an unknown kind or a bad record. */
  onThings(peerId, {k, m = [], gone = [], edits = []}) {
    const a = this.adapters.get(k);
    if (!a) throw new Error(`unknown kind of thing "${k}"`);
    const now = this.host.now();
    for (const raw of m) this.apply(a, peerId, parseRecord(raw, a.poseLength), now);
    for (const id of gone) this.applyGone(a, id);
    for (const [id, values] of edits) this.applyEdits(a, id, values);
  }

  /** Command. Block edits another player made on a thing: applied here without being sent back. A thing that is not here is skipped (its description is asked for when it moves). */
  applyEdits(a, id, values) {
    const t = this.find(a, id);
    if (!t || !a.edit) return;
    if (!Array.isArray(values) || !values.every(Number.isFinite)) throw new Error("bad thing edits");
    t.netApplying = true;
    try { a.edit(t, values); } finally { t.netApplying = false; }
  }

  /** Command. One record: makes the thing if needed, then follows or rests it. */
  apply(a, peerId, {id, flags, pose, info}, now) {
    let t = this.find(a, id);
    if (t && a.driven(t)) return; // this player drives it: their own game is the truth
    if (!t) {
      if (info === undefined) { this.ask(peerId, a.kind, id, now); return; }
      if (a.cannotMake?.(info)) return; // a thing that is built from the world itself and is not near this player
      t = a.make(this.host.g, info, pose, id);
      t.netId = id; this.byId.set(id, t); this.track(a, t);
      this.stateOf(t).told = true;
    }
    t.netKind = a.kind; t.netHide = (flags & THING.hide) !== 0;
    const s = this.stateOf(t);
    s.told = true;
    if (flags & THING.rest) { this.handBack(a, t); a.place(t, pose, 0); a.settled?.(t, pose); return; }
    t.puppet = true; this.puppets.add(t); s.seen = now;
    s.track ??= new Track(a.angles ?? []);
    s.track.push(now, pose);
  }

  /** Command. A removal. */
  applyGone(a, id) {
    const t = this.byId.get(id) ?? this.find(a, id);
    if (!t || a.driven(t)) return;
    this.applyingGone = true;
    try { this.handBack(a, t); this.byId.delete(id); a.drop(this.host.g, t); } finally { this.applyingGone = false; }
  }

  /** Command. A puppet stops following: it is an ordinary local thing again. */
  handBack(a, t) {
    t.puppet = false; this.puppets.delete(t);
    const s = this.stateOf(t); s.track = null; s.wasActive = false;
    a.handed?.(t);
  }

  /** Command. Asks a player for what is needed to build a thing (at most every ASK_GAP_S seconds per thing). */
  ask(peerId, k, id, now) {
    if (now - (this.askedAt.get(id) ?? -Infinity) < ASK_GAP_S) return;
    this.askedAt.set(id, now);
    this.host.send("thingask", {k, id}, peerId);
  }

  /** Command. A player asks about a thing: they get its full record. */
  onAsk(peerId, {k, id}) {
    const a = this.adapters.get(k), t = a && this.find(a, id);
    if (!t || t.puppet || a.live?.(t) === false) return;
    this.host.send("things", {k, m: [this.record(a, t, (a.active(t) ? 0 : THING.rest) | THING.fresh, true)]}, peerId);
  }

  /* ---------------- puppets ---------------- */

  /** Command. Places every puppet where its track says (a little in the past); gives back the ones that went quiet or that this player now drives. */
  movePuppets(dt) {
    const now = this.host.now();
    for (const t of [...this.puppets]) {
      const a = this.adapters.get(t.netKind), s = this.stateOf(t);
      if (!a) continue;
      if (a.driven(t) || now - s.seen > PUPPET_HOLD_S) { this.handBack(a, t); continue; }
      const v = s.track.at(now - INTERP_DELAY);
      if (v) a.place(t, v, dt);
    }
  }

  /** Command. Forgets everything (the room changed or the game stopped): puppets are dropped from the world. */
  clear() {
    this.closed = true;
    for (const t of [...this.puppets]) { const a = this.adapters.get(t.netKind); if (a) { this.applyingGone = true; try { a.drop(this.host.g, t); } finally { this.applyingGone = false; } } }
    this.puppets.clear(); this.byId.clear(); this.askedAt.clear();
  }
}
