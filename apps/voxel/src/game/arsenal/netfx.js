/**
 * Online play for armour and the arsenal: other players see what you wear and what you fire.
 *
 *  - `gear` [head, chest, legs, feet] item ids (0 for an empty slot): sent when it changes, and again every GEAR_KEEPALIVE seconds so a
 *    player who joins later learns it. Their avatar wears it (armor/look.js).
 *  - `fx` {k: shot kind, w: weapon key, p: [x, y, z], v: [vx, vy, vz]}: a shot left your weapon. Others see the same shot fly and hear it;
 *    theirs is only a picture (it hurts nothing and breaks nothing: the shooter's own game does that, and its block changes and creature
 *    hits travel as they always do).
 *  - `fx` {k: "beam", pts: [[x, y, z], ...]}: the beam's path, a few times a second while it fires; others draw it until it stops coming.
 */
import {items} from "../items.js";
import {ARMOR_SLOTS} from "../armor/catalog.js";
import {wornLook} from "../armor/look.js";
import {Beam} from "./beam.js";
import {WEAPONS} from "./designs.js";

/** Seconds between gear messages when nothing changed. */
const GEAR_KEEPALIVE = 5;
/** Seconds between beam messages while it fires, and how long a remote beam stays drawn after its last message. */
const BEAM_SEND_GAP = 0.1, BEAM_HOLD = 0.25;
/** Decimals kept of positions and velocities in a message. */
const ROUND = 100;
/** Shot kinds a message may name (shots.js). */
const SHOT_KINDS = new Set(["bolt", "rocket", "shell", "lance", "grenade"]);

/** Pure function. Numbers rounded for a message. @example rounded([1.23456, -2]) // [1.23, -2] */
const rounded = a => a.map(v => Math.round(v * ROUND) / ROUND);

/**
 * Pure function. Whether a gear message is four item ids of worn pieces (or 0), so a bad message fails loudly instead of drawing nonsense.
 * @example validGear([0, 0, 0, 0], []) // true
 * @example validGear([1, 2], []) // false
 */
export const validGear = (a, defs) => Array.isArray(a) && a.length === ARMOR_SLOTS.length && a.every(id => id === 0 || (Number.isInteger(id) && defs[id]?.kind === "armor"));

export class NetFx {
  /** @param {object} game @param {import("./shots.js").Shots} shots @param {THREE.Group} group */
  constructor(game, shots, group) {
    this.g = game; this.shots = shots; this.group = group;
    this.lastGear = ""; this.sinceGear = 0; this.sinceBeam = 0;
    this.beams = new Map();  // peer id -> {beam, left}
  }

  /** Query. The online session, or null when playing alone. */
  get online() { return this.g.net?.online ?? null; }

  /** Command. One frame: shares the worn armour when it changed (or now and then), fades remote beams. */
  update(dt) {
    for (const [id, r] of this.beams) { r.left -= dt; if (r.left <= 0) { r.beam.stop(); this.beams.delete(id); } }
    this.sinceBeam += dt;
    const online = this.online;
    if (!online) return;
    const ids = ARMOR_SLOTS.map(k => this.g.inventory.armor[k]?.id ?? 0), key = ids.join();
    this.sinceGear += dt;
    if (key === this.lastGear && this.sinceGear < GEAR_KEEPALIVE) return;
    this.lastGear = key; this.sinceGear = 0;
    online.broadcast("gear", ids);
  }

  /** Command. Tells the others a shot left a weapon. */
  shot(kind, weaponKey, pos, vel) { this.online?.broadcast("fx", {k: kind, w: weaponKey, p: rounded(pos), v: rounded(vel)}); }

  /** Command. Tells the others where the beam runs (at most every BEAM_SEND_GAP seconds). */
  beam(points) {
    if (!this.online || this.sinceBeam < BEAM_SEND_GAP) return;
    this.sinceBeam = 0;
    this.online.broadcast("fx", {k: "beam", pts: points.map(rounded)});
  }

  /** Command. A player's worn armour arrived: their avatar wears it. Throws on a bad message. */
  onGear(peer, ids) {
    if (!validGear(ids, items)) throw new Error(`bad gear message: ${JSON.stringify(ids)}`);
    this.g.net.avatars.gear(peer.id, wornLook(Object.fromEntries(ARMOR_SLOTS.map((k, i) => [k, ids[i] ? items[ids[i]] : null]))));
  }

  /** Command. A player fired: the same shot flies here as a picture, with its sound; or their beam is drawn. Throws on a bad message. */
  onFx(peer, m) {
    if (m.k === "beam") {
      if (!Array.isArray(m.pts) || m.pts.length < 2 || m.pts.some(q => !Array.isArray(q) || q.length !== 3)) throw new Error("bad beam message");
      let r = this.beams.get(peer.id);
      if (!r) { r = {beam: new Beam(this.g, this.group), left: 0}; this.beams.set(peer.id, r); }
      r.beam.draw(m.pts); r.beam.on = true; r.beam.end = m.pts[m.pts.length - 1]; r.left = BEAM_HOLD;
      return;
    }
    const w = WEAPONS[m.w];
    if (!w || !SHOT_KINDS.has(m.k) || m.p?.length !== 3 || m.v?.length !== 3) throw new Error(`bad fx message: ${JSON.stringify(m)}`);
    this.shots.launch({kind: m.k, weapon: w, pos: m.p, vel: m.v, gravity: m.k === "lance" || m.k === "rocket" ? 0 : w.gravity ?? 0, damage: 0, ghost: true, light: w.light ?? 0, fuse: m.k === "grenade" ? w.fuse : undefined});
    this.g.audio.play(w.sfx, {x: m.p[0], y: m.p[1], z: m.p[2]});
  }

  /** Query. Lights of the remote beams. */
  lights() { return [...this.beams.values()].flatMap(r => r.beam.lights(WEAPONS.glint_beam)); }

  /** Command. Drops the remote beams (leaving a world). */
  clear() { for (const r of this.beams.values()) r.beam.stop(); this.beams.clear(); }
}
