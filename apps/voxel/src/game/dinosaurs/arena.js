/**
 * The Buddy arena: Duel Pads (block `fo_pad`, craftable, and a ring of them stands in the Dinosaur Valley). Two players each stand on a pad
 * with their Buddy out, and the duel of net/buddies.js (`/duel`) starts without typing: each side asks the other, and the second ask is the
 * answer. Stepping off the pad ends it. Nothing new goes over the wire.
 */
import {ID} from "../blocks.js";
import {CommandError} from "../commands.js";

/** How far (blocks) a player may be above the pad block's top and still count as standing on it (a small hop). */
const PAD_HOP = 0.6;
/** Seconds between looks at the pads. */
const LOOK_GAP = 0.5;
/** Seconds a player may be off the pad during a pad duel before it ends (a push or a stumble must not end it). */
const OFF_GRACE = 2;
/** Seconds between two hints or refusals, so a player standing on a pad is not told every look. */
const HINT_GAP = 12;
/** The two players' pads must be this near each other (blocks): the same arena, not a pad at either end of the world. */
export const ARENA_SPAN = 40;

/**
 * Query. Whether a point stands on a Duel Pad.
 * @param {{getBlock: function(number, number, number): number}} world
 * @param {{x: number, y: number, z: number}} p - feet position
 */
export const onPad = (world, p) => world.getBlock(Math.floor(p.x), Math.floor(p.y - PAD_HOP), Math.floor(p.z)) === ID.fo_pad;

/**
 * Pure function. The player to ask for a duel: the first of the others who is known, near and on a pad.
 *
 * @param {{self: boolean, x?: number, z?: number}[]} players - from `net.players()`
 * @param {function(object): boolean} padded - whether a player stands on a pad
 * @param {{x: number, z: number}} me
 * @returns {object|undefined}
 *
 * @example opponent([{self: true}, {x: 5, z: 0}, {x: 900, z: 0}], p => true, {x: 0, z: 0}).x // 5
 * @example opponent([{self: true}, {x: 5, z: 0}], p => false, {x: 0, z: 0}) // undefined
 */
export const opponent = (players, padded, me) => players.find(p => !p.self && p.x !== undefined && Math.hypot(p.x - me.x, p.z - me.z) <= ARENA_SPAN && padded(p));

export class PadDuels {
  /** @param {object} game */
  constructor(game) { this.g = game; this.t = 0; this.hintT = 0; this.padPeer = null; this.off = 0; }

  /** Query. The Buddy sync of the room, or null when not online. */
  sync() { const n = this.g.net; return n?.active ? n.online?.shared?.buddies ?? null : null; }

  /** Command. One step: looks at the pads every LOOK_GAP seconds; asks a player on another pad for a duel; ends a pad duel when its player steps off. */
  update(dt) {
    this.t -= dt; this.hintT -= dt;
    if (this.t > 0) return;
    this.t = LOOK_GAP;
    const g = this.g, sync = this.sync();
    if (!sync) return;
    const me = g.player.body, here = onPad(g.world, me);
    if (sync.duel) { this.keep(sync, here); return; }
    this.padPeer = null; this.off = 0;
    if (!here) return;
    const foe = opponent(g.net.players(), p => onPad(g.world, p), me);
    if (!foe) return;
    if (!sync.mine()) { this.say(`Bring your Buddy out to duel ${foe.name}.`); return; }
    if (sync.offered && sync.offered.until > sync.now()) return;
    try { g.say(sync.command(foe)); }
    catch (e) { if (!(e instanceof CommandError)) throw e; this.say(e.message); } // a refusal the player can fix (an older game on the other side)
  }

  /** Command. A duel is going on: one that began on a pad ends when its player has been off the pad for OFF_GRACE seconds. */
  keep(sync, here) {
    if (!this.padPeer && here) this.padPeer = sync.duel.peer;
    if (!this.padPeer) return;
    this.off = here ? 0 : this.off + LOOK_GAP;
    if (this.off >= OFF_GRACE) { this.padPeer = null; this.off = 0; sync.stop(); }
  }

  /** Command. Tells the player a line, at most once in HINT_GAP seconds. */
  say(text) { if (this.hintT > 0) return; this.hintT = HINT_GAP; this.g.say(text); }

  /** Command. Leaving the world. */
  clear() { this.padPeer = null; this.off = 0; this.t = 0; }
}
