/**
 * Buddies online. A Buddy that is out is one of its owner's creatures, so the creature sync (online.js) already moves it on the other screen; this
 * adds what makes it a Buddy there: its collar and name (the number of the Buddy goes with the creature's description), a Buddy mark on the stand-in
 * creature (so wild-creature rules leave it alone), and its health.
 *
 * Duels between players: `/duel <player>` offers one, the other player answers with `/duel <name>`. While a duel lasts, each player's Buddy
 * fights the other's (the foe is set as its target after the Buddy's own choice, buddies/runtime.js `tend`), a blow on the stand-in goes to its
 * owner as a `hit` message and lands as a Buddy hit there (`hurtBuddy`: flash, knock-back, faint at 0). The duel ends when a Buddy faints (that
 * player lost, the other gets experience), a Buddy is called back, or a player leaves. Outside a duel nobody can hurt another player's Buddy.
 *
 * Messages (to players with the extras): `duelreq` {} offer, `duelok` {} accepted, `duelend` {why: "fainted"|"quit"} the sender's side is over.
 */
import {dress} from "../buddies/look.js";
import {CommandError} from "../commands.js";
import {EXTRA_LEVELS} from "./codec.js";

/** Seconds an offer stays open. */
const OFFER_S = 30;
/** Seconds a duel waits for a player who dropped out of the room to come back (the same player, by author) before it is called off. */
const REJOIN_S = 30;
/** Seconds a duel goes on with the other Buddy not shown on this screen (out of range, not yet arrived) before it is called off. */
const FOE_WAIT_S = 6;
/** The mark on a stand-in Buddy: not a record of anyone's, only what code that asks `m.buddy` needs. */
const puppetRecord = (name, number) => ({puppet: true, name, number, level: 1, wins: 0, stay: false});

export class BuddySync {
  /** @param {import("./online.js").Online} online @param {import("./sync.js").Shared} shared */
  constructor(online, shared) {
    this.online = online; this.shared = shared; this.g = online.g; this.dress = dress; // (a field so a test can leave the model out)
    this.offered = null; this.invite = null; this.duel = null; this.missing = 0; this.restore = [];
    const rt = this.g.buddies;
    if (!rt) return; // a game without Buddies (a test)
    const wrap = (name, fn) => { const own = Object.hasOwn(rt, name), orig = rt[name]; rt[name] = fn(orig.bind(rt)); this.restore.push(() => { if (own) rt[name] = orig; else delete rt[name]; }); };
    wrap("tend", tend => (a, dt) => { tend(a, dt); this.aim(a.mob); });
    wrap("faint", faint => m => { this.fainted(m); faint(m); });
    wrap("hurtBuddy", hurt => (m, amount, fx, fz, knock, by) => m.puppet ? this.hitStandIn(m, amount, fx, fz, knock) : hurt(m, amount, fx, fz, knock, by));
  }

  /** Query. A Buddy's number (it picks the collar colour), or undefined for a creature that is not a Buddy. */
  numberOf(m) {
    if (!m.buddy) return undefined;
    const records = this.g.buddies?.roster.records ?? {};
    return Number(Object.keys(records).find(id => records[id] === m.buddy) ?? 0);
  }

  /** Command. A creature of another player turned out to be a Buddy: it gets its collar, a name and the Buddy mark. */
  showPuppet(mob, number, name) {
    mob.buddy = puppetRecord(name ?? mob.def.name, number);
    this.dress(mob, number);
  }

  /** Query. Another player's Buddy (the stand-in creature on this screen) of one player, or null. */
  foeOf(peer) {
    for (const pm of this.online.puppets.values()) if (pm.owner === peer && pm.mob.buddy?.puppet && !pm.mob.removed) return pm.mob;
    return null;
  }

  /** Query. The Buddy of this player that is out, or null. */
  mine() { return this.g.buddies?.active?.mob ?? null; }

  /** Command. During a duel, this player's Buddy fights the other's. Called after the Buddy chose its own target. */
  aim(m) {
    const foe = this.duel && this.foeOf(this.duel.peer);
    if (foe) m.buddyTarget = foe;
  }

  /* ---------------- the command ---------------- */

  /**
   * Command. `/duel <player>`: accepts that player's offer, or makes one. `/duel stop` ends a duel. Returns the line to show.
   * @param {object} player - from `net.players()`
   */
  command(player) {
    const now = this.now(), invite = this.invite;
    if (!this.mine()) throw new CommandError("Bring your Buddy out first.");
    if (this.duel) throw new CommandError("You are in a duel already. /duel stop ends it.");
    if (!(this.online.peers.get(player.id)?.ext >= EXTRA_LEVELS.buddies)) throw new CommandError(`${player.name} plays an older version of the game, without Buddy duels.`);
    if (invite && invite.peer === player.id && invite.until > now) {
      this.invite = null; this.begin(player.id, player.name);
      this.send("duelok", {}, player.id);
      return `Duel with ${player.name} begins.`;
    }
    this.offered = {peer: player.id, until: now + OFFER_S};
    this.send("duelreq", {}, player.id);
    return `Asked ${player.name} for a Buddy duel. It starts when they answer.`;
  }

  /** Command. `/duel stop`. */
  stop() {
    if (!this.duel) throw new CommandError("No duel is going on.");
    this.send("duelend", {why: "quit"}, this.duel.peer);
    this.finish("You ended the duel.");
  }

  /** Query. The time, in seconds. */
  now() { return performance.now() / 1000; }

  /** Command. A message for one player. */
  send(type, payload, to) { this.online.net.send(type, payload, to); }

  /** Command. A duel starts. */
  begin(peer, name) {
    this.duel = {peer, name, author: this.online.peers.get(peer)?.author ?? null, away: 0}; this.offered = null; this.missing = 0;
    this.g.chat.post(`Buddy duel with ${name}: your Buddies fight until one faints. /duel stop ends it.`, {kind: "info"});
  }

  /** Command. The duel is over on this side; `text` is told. */
  finish(text) {
    this.duel = null; this.missing = 0;
    const m = this.mine();
    if (m) m.buddyTarget = null;
    this.g.chat.post(text, {kind: "info"});
  }

  /* ---------------- messages ---------------- */

  /** Command. Another player offers a duel; if this player has offered one to them already, it starts. */
  onReq(p) {
    const now = this.now();
    if (this.offered?.peer === p.id && this.offered.until > now && this.mine() && !this.duel) { this.begin(p.id, p.display); this.send("duelok", {}, p.id); return; }
    this.invite = {peer: p.id, until: now + OFFER_S};
    this.g.chat.post(`${p.display} offers a Buddy duel. Bring your Buddy out and type /duel ${p.display}.`, {kind: "info"});
  }

  /** Command. The offer was taken. */
  onOk(p) {
    if (!this.offered || this.offered.peer !== p.id || this.offered.until < this.now() || this.duel) return;
    if (!this.mine()) { this.send("duelend", {why: "quit"}, p.id); this.offered = null; this.g.chat.post(`${p.display} took the duel, but your Buddy is not out.`, {kind: "info"}); return; }
    this.begin(p.id, p.display);
  }

  /** Command. A player is ready (said hi): a duel with them that was waiting for them to come back goes on with their new connection. */
  peerReady(p) {
    const d = this.duel;
    if (!d || !p.author || p.author !== d.author || p.id === d.peer) return;
    d.peer = p.id; d.away = 0;
    this.g.chat.post(`${d.name} is back: the duel goes on.`, {kind: "info"});
  }

  /** Command. The other side is over: their Buddy fainted (this player won) or they quit. */
  onEnd(p, {why}) {
    if (!this.duel || this.duel.peer !== p.id) return;
    const rt = this.g.buddies, m = this.mine(), foe = this.foeOf(p.id);
    if (why === "fainted" && m && foe) { rt.gainXp(m, foe); this.finish(`${m.buddy.name} won the duel against ${p.display}.`); }
    else this.finish(`${p.display} ended the duel.`);
  }

  /** Command. A blow another player's Buddy (or the player) landed on this player's Buddy `m`: it counts only in a duel with them. */
  onHit(p, m, {dmg, fx, fz, knock}) {
    if (!this.duel || this.duel.peer !== p.id) return;
    this.g.buddies.hurtBuddy(m, dmg, fx, fz, knock, null);
  }

  /** Command. A blow this player's Buddy lands on the stand-in of the other's: it goes to its owner (a blow outside a duel goes nowhere). */
  hitStandIn(m, amount, fx, fz, knock) {
    const pm = this.online.puppets.get(m.nid);
    if (!pm || !this.duel || this.duel.peer !== pm.owner) return;
    this.send("hit", {nid: m.nid, dmg: amount, fx, fz, knock}, pm.owner);
    m.flash = 0.2;
  }

  /** Command. This player's Buddy fainted: in a duel, it is lost. (Called before the Buddy leaves.) */
  fainted(m) {
    if (!this.duel || m !== this.mine()) return;
    this.send("duelend", {why: "fainted"}, this.duel.peer);
    this.finish(`${m.buddy.name} fainted: you lost the duel to ${this.duel.name}.`);
  }

  /** Command. One frame: offers run out, and a duel is called off when a Buddy is called back or the other player is gone. */
  update(dt) {
    const now = this.now();
    if (this.offered && this.offered.until < now) this.offered = null;
    if (this.invite && this.invite.until < now) this.invite = null;
    const d = this.duel;
    if (!d) return;
    const here = this.online.peers.get(d.peer)?.hi;
    if (!this.mine()) { if (here) this.send("duelend", {why: "quit"}, d.peer); this.finish("Your Buddy is back in its ball: the duel is over."); return; }
    if (!here) { // dropped out: the duel waits a while for them to come back
      d.away += dt;
      if (d.away > REJOIN_S || !d.author) this.finish(`${d.name} left: the duel is over.`);
      return;
    }
    this.missing = this.foeOf(d.peer) ? 0 : this.missing + dt;
    if (this.missing > FOE_WAIT_S) { this.send("duelend", {why: "quit"}, d.peer); this.finish(`${d.name}'s Buddy is not here: the duel is over.`); }
  }

  /** Command. The session ends. */
  detach() { for (const undo of this.restore.splice(0).reverse()) undo(); this.duel = this.offered = this.invite = null; }
}
