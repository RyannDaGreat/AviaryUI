/**
 * Game core: state creation, zones, queries, stats, static effects, events and the card-moving commands.
 * Flow control (phases, chains, battle, summons, actions) lives in flow.js and is attached to the same class.
 *
 * The state `game.s` is plain JSON (structuredClone-able). Card definitions (with effect functions) live in the registry.
 * Every card has a uid (index into `s.c`). Zones hold uids.
 */
import {CARD} from './registry.js';
import {nextRandom, other, agree} from './util.js';

const YOU = 'You';  // the name a human player gets in a duel against the AI; its log lines read "You move"

export const RULES = Object.freeze({
  life: 8000, handSize: 5, handLimit: 6, normals: 1,
  zones: {mon: 5, sup: 5, terrain: 1},
  offerAt: [[7, 2], [5, 1]],  // [level at least, offers needed]: level 7+ needs 2, level 5-6 needs 1
});
export const PHASES = ['draw', 'upkeep', 'main1', 'battle', 'main2', 'end'];
export const FIELD = ['mon', 'sup', 'terrain'];
export const HIDDEN_ZONES = ['deck', 'hand', 'crypt', 'void', 'vault'];
export const FOREVER = 1e9;  // "until" value for permanent effects: a turn number nobody reaches

/** Thrown when an effect needs an answer that is not on the tape yet. The driver turns it into a pending question. */
export class NeedAnswer extends Error {
  constructor(spec) { super(`need answer: ${spec.title ?? spec.type}`); this.spec = spec; }
}

const emptyZones = () => ({deck: [], hand: [], crypt: [], void: [], vault: [], mon: Array(RULES.zones.mon).fill(null), sup: Array(RULES.zones.sup).fill(null), terrain: [null]});
const staticsCache = new WeakMap();

export class Game {
  constructor(s) { this.s = s; this.cur = 0; this.depth = 0; }

  /**
   * Command (builds a new state; advances its RNG). Creates a duel state and deals the opening hands.
   * @param {{decks: Array<{main: string[], vault?: string[]}>, seed?: number, first?: 0|1|null, names?: string[], life?: number, handSize?: number, noLog?: boolean}} o
   * @returns {Game} A game paused at its first question.
   */
  static create({decks, seed = 1, first = null, names = ['Player 1', 'Player 2'], life = RULES.life, handSize = RULES.handSize, noLog = false, autoPump = true}) {
    const s = {v: 1, seed, rng: seed | 0, turn: 1, tp: 0, phase: 'draw', first: 0, names, c: [], players: [], chain: [], events: [], wins: [], trigq: [], used: {}, proc: null, pending: null,
      battle: null, winner: null, reason: null, log: [], seq: 0, resolving: false, nextPhase: null, noLog, started: false, history: 0};
    decks.forEach((deck, p) => {
      s.players.push({life, z: emptyZones(), flags: {}, locks: {}, normals: RULES.normals, name: names[p]});
      const add = (id, zone) => {
        const uid = s.c.length;
        s.c.push({uid, id, owner: p, ctrl: p, zone, slot: -1, face: true, pos: 'atk', setTurn: -1, arrived: 0, moved: -1, mv: 0, mods: [], flags: {}, counters: {}, charges: [], on: null, proper: false, summonKind: null, summonTurn: -1, attacks: 0});
        s.players[p].z[zone].push(uid);
      };
      deck.main.forEach(id => add(id, 'deck'));
      (deck.vault ?? []).forEach(id => add(id, 'vault'));
    });
    const game = new Game(s);
    for (let p = 0; p < 2; p++) game.shuffle(p);
    s.first = first ?? (game.random() < 0.5 ? 0 : 1);
    s.tp = s.first;
    for (let p = 0; p < 2; p++) for (let i = 0; i < handSize; i++) game.drawRaw(p);
    if (autoPump) game.pump();
    return game;
  }

  /** Query. An independent copy of this game (same state, same pending question). `light` drops the log (for search). */
  clone(light = false) {
    if (!light) return new Game(structuredClone(this.s));
    const {log, ...rest} = this.s;
    const s = structuredClone(rest);
    s.log = []; s.noLog = true;
    return new Game(s);
  }

  // ---------- randomness ----------
  /** Command (advances the state's RNG). A number in [0, 1). */
  random() { const r = nextRandom(this.s.rng); this.s.rng = r.seed; return r.value; }
  /** Command (advances the RNG). Integer in [0, n). */
  randInt(n) { return Math.floor(this.random() * n); }
  /** Command (advances the RNG). Shuffles a player's deck in place. */
  shuffle(p) {
    const deck = this.z(p, 'deck');
    for (let i = deck.length - 1; i > 0; i--) { const j = this.randInt(i + 1); [deck[i], deck[j]] = [deck[j], deck[i]]; }
  }

  // ---------- log ----------
  /** Command. Adds a line to the duel log (unless logging is off). */
  log(text, extra = {}) { if (!this.s.noLog) this.s.log.push({n: this.s.seq, turn: this.s.turn, phase: this.s.phase, text: agree(text, YOU), ...extra}); }

  // ---------- basic queries ----------
  /** Query. The raw card record of a uid. */
  card(uid) { return this.s.c[uid]; }
  /** Query. The static definition of a uid. */
  def(uid) { return CARD(this.s.c[uid].id); }
  /** Query. A player's zone array (field zones contain nulls for empty slots). */
  z(p, zone) { return this.s.players[p].z[zone]; }
  /** Query. Uids in a zone, without empty slots. */
  list(p, zone) { return this.z(p, zone).filter(uid => uid !== null); }
  /** Query. Uids of a player's creatures on the field (face-up and face-down). */
  mons(p) { return this.list(p, 'mon'); }
  /** Query. Uids of a player's face-up creatures. */
  upMons(p) { return this.list(p, 'mon').filter(uid => this.s.c[uid].face); }
  /** Query. Uids of a player's support cards (rites and ambushes) on the field. */
  sups(p) { return this.list(p, 'sup'); }
  /** Query. Free slot indexes of a field zone. */
  freeSlots(p, zone) { const out = []; this.z(p, zone).forEach((uid, i) => { if (uid === null) out.push(i); }); return out; }
  /** Query. First free slot or null. */
  freeSlot(p, zone) { const i = this.z(p, zone).indexOf(null); return i < 0 ? null : i; }
  /** Query. The life of a player. */
  life(p) { return this.s.players[p].life; }
  get turn() { return this.s.turn; }
  get tp() { return this.s.tp; }
  get phase() { return this.s.phase; }
  get over() { return this.s.winner !== null; }
  get pending() { return this.s.pending; }
  /** Query. Whether the card is on the field (creature, support or terrain zone). */
  onField(uid) { return FIELD.includes(this.s.c[uid].zone); }

  /**
   * Query. A read-only view of a card for filters: static fields plus current ATK/DEF/level.
   * @param {number} uid
   * @returns {{uid: number, id: string, name: string, type: string, sub: string, arch: string, element: string, kind: string, level: number, atk: number, def: number, baseAtk: number, baseDef: number, zone: string, owner: number, ctrl: number, face: boolean, pos: string, slot: number, lead: boolean, charges: number, d: object, c: object}}
   */
  info(uid) {
    const c = this.s.c[uid], d = CARD(c.id), g = this;
    return {
      uid, id: d.id, name: d.name, type: d.type, sub: d.sub, arch: d.arch, element: d.element, kind: d.kind, baseAtk: d.atk ?? 0, baseDef: d.def ?? 0,
      get level() { return g.level(uid); }, get atk() { return g.atk(uid); }, get def() { return g.dfn(uid); },
      zone: c.zone, owner: c.owner, ctrl: c.ctrl, face: c.face, pos: c.pos, slot: c.slot, lead: !!d.lead, charges: c.charges.length, d, c,
    };
  }
  /** Query. All uids of the player's cards in the zones for which `filter(info, game)` is true. */
  find(p, zones, filter = () => true) {
    const out = [];
    for (const zone of Array.isArray(zones) ? zones : [zones]) for (const uid of this.list(p, zone)) if (filter(this.info(uid), this)) out.push(uid);
    return out;
  }
  /** Query. Count of `find`. */
  count(p, zones, filter) { return this.find(p, zones, filter).length; }
  /** Query. Cards in both players' zones (mine first). */
  findAny(zones, filter, me = 0) { return [...this.find(me, zones, filter), ...this.find(other(me), zones, filter)]; }

  // ---------- statics, stats, abilities ----------
  /** Query. Every active static effect as {uid, p, effect}: from face-up cards in a zone the effect allows, not negated. */
  statics() {
    this.depth++;
    try { return this.collectStatics(); } finally { this.depth--; }
  }
  collectStatics() {
    const out = [];
    for (const c of this.s.c) {
      let list = staticsCache.get(CARD(c.id));
      if (!list) { list = CARD(c.id).effects.filter(effect => effect.kind === 'static'); staticsCache.set(CARD(c.id), list); }
      if (!list.length) continue;
      if (c.zone === 'charge') continue;
      const field = FIELD.includes(c.zone);
      if (field && !c.face) continue;
      if (c.flags.negated >= this.s.turn && CARD(c.id).type === 'creature') continue;
      for (const effect of list) {
        if (!effect.fromList.includes(c.zone)) continue;
        const x = this.x(c.uid, c.ctrl);
        if (effect.active && !effect.active(this, x)) continue;
        out.push({uid: c.uid, p: c.ctrl, effect, x});
      }
    }
    return out;
  }
  /** Query. Whether a static effect applies to the card `target`. */
  affects(st, target) { return !st.effect.affects || st.effect.affects(this, st.x, target); }

  /** Query. Current ATK. Statics that read stats cannot recurse: inside a stat computation only base and temporary changes count. */
  atk(uid) { return this.stat(uid, 'atk'); }
  /** Query. Current DEF. */
  dfn(uid) { return this.stat(uid, 'def'); }
  /** Query. Current level (base plus temporary level changes). */
  level(uid) {
    const c = this.s.c[uid], d = CARD(c.id);
    return d.type === 'creature' ? Math.max(1, (d.level ?? 0) + c.mods.reduce((sum, m) => sum + (m.level ?? 0), 0)) : 0;
  }
  stat(uid, key) {
    const c = this.s.c[uid], d = CARD(c.id);
    if (d.type !== 'creature') return 0;
    let value = d[key];
    for (const m of c.mods) if (m.set && m.set[key] !== undefined) value = m.set[key];
    let add = c.mods.reduce((sum, m) => sum + (m[key] ?? 0), 0);
    if (!this.depth) {
      this.depth++;
      try {
        const target = this.info(uid), setKey = key === 'atk' ? 'setAtk' : 'setDef';
        for (const st of this.statics()) {
          if (st.effect[setKey] === undefined || !this.affects(st, target)) continue;
          value = typeof st.effect[setKey] === 'function' ? st.effect[setKey](this, st.x, target) : st.effect[setKey];
        }
        for (const st of this.statics()) {
          const v = st.effect[key];
          if (v === undefined || !this.affects(st, target)) continue;
          add += typeof v === 'function' ? v(this, st.x, target) : v;
        }
      } finally { this.depth--; }
    }
    return Math.max(0, value + add);
  }

  /**
   * Query. Whether the card has an ability or restriction: a timed flag on the card, or an active static effect with `grant: key`
   * whose `affects` matches. Keys used by the engine: cantAttack, cantBeAttacked, cantBeTargeted, safeBattle, safeEffect, cantChangePos,
   * pierce, direct, taunt, negated, cantBeBanished, cantLeave.
   */
  has(uid, key) {
    const c = this.s.c[uid];
    if (c.flags[key] >= this.s.turn) return true;
    if (this.depth) return false;
    this.depth++;
    try {
      const target = this.info(uid);
      return this.statics().some(st => {
        const grant = st.effect.grant;
        return grant && (Array.isArray(grant) ? grant.includes(key) : grant === key) && this.affects(st, target);
      });
    } finally { this.depth--; }
  }
  /** Query. How many attacks a creature may make per battle phase (1 plus extra attacks granted by statics and flags). */
  attacksAllowed(uid) {
    const c = this.s.c[uid];
    let n = 1 + (c.flags.extraAttacks ?? 0);
    const target = this.info(uid);
    for (const st of this.statics()) if (st.effect.extraAttacks && this.affects(st, target)) n += st.effect.extraAttacks;
    return n;
  }
  /**
   * Query. Whether a player is locked from something: a timed lock on the player, or an active static with `lock: key`.
   * `subject` (a card info) is passed to the effect's `blocks(game, x, subject)` so a lock can name what it forbids.
   * Keys: noSpecial, noNormal, noDraw, noRite, noAmbush, noBattle, noSearch, noEffectDamage, noBattleDamage.
   */
  locked(p, key, subject = null) {
    if (this.s.players[p].locks[key] >= this.s.turn) return true;
    return this.statics().some(st => {
      const e = st.effect;
      if (!e.lock || (Array.isArray(e.lock) ? !e.lock.includes(key) : e.lock !== key)) return false;
      const who = e.who ?? 'opp';
      const hit = who === 'both' || (who === 'me' && st.p === p) || (who === 'opp' && st.p !== p);
      return hit && (!e.blocks || e.blocks(this, st.x, subject));
    });
  }

  /** Query. The effect context object passed to every card function. */
  x(uid, me, ev = null) { return {uid, me, opp: other(me), ev, targets: [], paid: [], link: null}; }

  // ---------- events ----------
  /** Command. Records an event; triggers are collected from it after the current chain resolves. */
  emit(name, data = {}) { const ev = {name, seq: ++this.s.seq, ...data}; this.s.events.push(ev); return ev; }
  /** Command. Opens a response window for player `p` (skipped while a chain is resolving). */
  window(ev, p) { if (!this.s.resolving) this.s.wins.push({ev, p}); }
  /** Command. Cancels queued events of a name for a card (used by "negate the summon"). */
  cancelEvents(name, uid) { this.s.events = this.s.events.filter(e => !(e.name === name && e.uid === uid)); }

  // ---------- moving cards ----------
  /**
   * Command. Moves a card between zones, with all bookkeeping and events (moved, toCrypt, banished, toHand, toDeck, leftField).
   * @param {number} uid
   * @param {'deck'|'hand'|'crypt'|'void'|'vault'|'mon'|'sup'|'terrain'} to
   * @param {{p?: number, slot?: number, face?: boolean, pos?: 'atk'|'def', reason?: string, by?: number, bottom?: boolean}} [o]
   * @returns {boolean} false when the destination field zone has no room.
   */
  moveCard(uid, to, o = {}) {
    const s = this.s, c = s.c[uid], from = c.zone;
    const toField = FIELD.includes(to), fromField = FIELD.includes(from);
    const p = toField ? (o.p ?? c.ctrl) : c.owner;
    let slot = -1;
    if (toField) {
      slot = o.slot ?? this.freeSlot(p, to);
      if (to === 'terrain') { const old = this.z(p, 'terrain')[0]; if (old !== null && old !== uid) this.moveCard(old, 'crypt', {reason: 'replaced'}); slot = 0; }
      if (slot === null) return false;
    }
    const fromP = fromField ? c.ctrl : c.owner;
    this.removeFromZone(uid);
    if (fromField && !toField) this.clearFieldState(uid);
    c.zone = to; c.mv++; c.arrived = s.turn;
    if (toField) {
      c.ctrl = p; c.slot = slot; this.z(p, to)[slot] = uid;
      c.face = o.face ?? true; c.pos = o.pos ?? 'atk';
      if (to === 'mon' && !fromField) { c.attacks = 0; c.mods = []; c.flags = {}; }
    } else {
      c.ctrl = c.owner; c.slot = -1; c.face = true;
      const list = this.z(c.owner, to);
      if (to === 'deck' && !o.bottom) list.unshift(uid); else list.push(uid);
      if (to === 'hand' || to === 'deck' || to === 'vault') c.proper = false;
    }
    const data = {uid, from, to, p: fromP, reason: o.reason ?? 'effect', by: o.by ?? null};
    this.emit('moved', data);
    if (to === 'crypt') this.emit('toCrypt', data);
    if (to === 'void') this.emit('banished', data);
    if (to === 'hand') this.emit('toHand', data);
    if (to === 'deck') this.emit('toDeck', data);
    if (fromField && !toField) this.emit('leftField', data);
    return true;
  }
  /** Command. Removes a card from its zone array (and from a stack's charges). Does not set the new zone. */
  removeFromZone(uid) {
    const c = this.s.c[uid];
    if (c.zone === 'charge') { const parent = this.s.c[c.on]; if (parent) parent.charges = parent.charges.filter(u => u !== uid); c.on = null; return; }
    const arr = this.z(FIELD.includes(c.zone) ? c.ctrl : c.owner, c.zone);
    if (FIELD.includes(c.zone)) arr[c.slot] = null; else arr.splice(arr.indexOf(uid), 1);
  }
  /** Command. A card that leaves the field drops its charges and counters and loses temporary changes. */
  clearFieldState(uid) {
    const c = this.s.c[uid];
    for (const charge of [...c.charges]) this.moveCard(charge, 'crypt', {reason: 'detach'});
    c.charges = []; c.mods = []; c.flags = {}; c.counters = {}; c.on = null; c.pos = 'atk'; c.face = true;
  }
  /** Command. Draws one card without events or locks (opening hands). */
  drawRaw(p) { const uid = this.z(p, 'deck').shift(); this.s.c[uid].zone = 'hand'; this.z(p, 'hand').push(uid); }

  /** Command. Draws `n` cards (stops and loses the duel when the deck runs out). Returns the drawn uids. */
  draw(p, n = 1) {
    const drawn = [];
    for (let i = 0; i < n; i++) {
      if (this.locked(p, 'noDraw')) break;
      const deck = this.z(p, 'deck');
      if (!deck.length) { this.lose(p, 'drew from an empty deck'); break; }
      const uid = deck[0];
      this.moveCard(uid, 'hand', {reason: 'draw'});
      this.emit('drew', {p, uid});
      drawn.push(uid);
    }
    if (drawn.length) this.log(`${this.s.players[p].name} draws ${drawn.length}.`, {kind: 'draw', p, n: drawn.length});
    return drawn;
  }
  /** Command. Sends cards from the top of a deck to the crypt. */
  mill(p, n) {
    const out = [];
    for (let i = 0; i < n && this.z(p, 'deck').length; i++) { const uid = this.z(p, 'deck')[0]; this.moveCard(uid, 'crypt', {reason: 'mill'}); out.push(uid); }
    return out;
  }

  /** Command. Sends cards to the crypt. Returns the uids that moved. */
  toCrypt(uids, o = {}) { return this.moveAll(uids, 'crypt', {reason: 'effect', ...o}); }
  /** Command. Banishes cards (to the Void). `until: 'nextTurn'` brings them back at the start of their owner's next upkeep. */
  banish(uids, o = {}) {
    const out = [];
    for (const uid of [].concat(uids)) {
      if (this.s.c[uid].zone === 'void' || (this.onField(uid) && this.has(uid, 'cantBeBanished'))) continue;
      const from = this.s.c[uid].zone;
      if (this.moveCard(uid, 'void', {reason: 'banish', ...o})) {
        out.push(uid);
        if (o.until) this.s.c[uid].flags.returnTo = {zone: from === 'hand' ? 'hand' : 'mon', turn: this.s.turn + (this.s.tp === this.s.c[uid].owner ? 2 : 1), p: this.s.c[uid].owner};
      }
    }
    return out;
  }
  /** Command. Gives a player extra Normal Summons this turn. */
  addNormal(p, n = 1) { this.s.players[p].normals += n; }
  /** Command. Returns cards to hand (field creatures, crypt cards ...). Respects the noToHand lock for searches via `g.search`. */
  toHand(uids, o = {}) { return this.moveAll(uids, 'hand', {reason: 'effect', ...o}); }
  /** Command. Puts cards back in their owner's deck (top by default, `bottom: true`, or shuffled with `shuffle: true`). */
  toDeck(uids, o = {}) {
    const out = this.moveAll(uids, 'deck', {reason: 'effect', ...o});
    if (o.shuffle) new Set(out.map(uid => this.s.c[uid].owner)).forEach(p => this.shuffle(p));
    return out;
  }
  /** Command. Discards cards from the hand to the crypt. */
  discard(uids, o = {}) { return this.moveAll(uids, 'crypt', {reason: 'discard', ...o}); }
  moveAll(uids, to, o) { const out = []; for (const uid of [].concat(uids)) if (this.s.c[uid].zone !== to && this.moveCard(uid, to, o)) out.push(uid); return out; }

  /**
   * Command (may ask the player to confirm a replacement). Destroys field cards: sends them to the crypt unless protected.
   * Protection: `safeBattle` (reason battle), `safeEffect` (other reasons), and replace effects (kind 'replace', `for: 'destroy'`).
   * @returns {number[]} uids actually destroyed.
   */
  destroy(uids, o = {}) {
    const reason = o.reason ?? 'effect', out = [];
    for (const uid of [].concat(uids)) {
      const c = this.s.c[uid];
      if (!this.onField(uid)) continue;
      if (this.has(uid, reason === 'battle' ? 'safeBattle' : 'safeEffect') || this.has(uid, 'cantLeave')) continue;
      if (this.replaced(uid, 'destroy', reason, o.by)) continue;
      if (this.moveCard(uid, 'crypt', {reason: 'destroy', by: o.by, destroyBy: reason})) {
        out.push(uid);
        this.emit('destroyed', {uid, p: c.owner, reason, by: o.by ?? null});
      }
    }
    return out;
  }
  /** Command (may ask). Runs the first applicable replace effect for `uid`; true when the action is replaced. */
  replaced(uid, what, reason, by) {
    const victim = this.info(uid);
    for (const holder of this.s.c) {
      if (!FIELD.includes(holder.zone) || !holder.face) continue;
      for (const effect of CARD(holder.id).effects) {
        if (effect.kind !== 'replace' || effect.for !== what) continue;
        const x = this.x(holder.uid, holder.ctrl, {uid, reason, by, victim});
        if (effect.cond && !effect.cond(this, x)) continue;
        if (this.s.used[`${holder.uid}:${effect.id}`] === this.s.turn && effect.once) continue;
        if (effect.optional !== false && !this.yesno(holder.ctrl, `Use ${CARD(holder.id).name} to replace the destruction?`, {src: holder.uid})) continue;
        if (effect.once) this.s.used[`${holder.uid}:${effect.id}`] = this.s.turn;
        this.log(`${CARD(holder.id).name} replaces the destruction of ${victim.name}.`, {kind: 'replace', uid: holder.uid});
        effect.resolve?.(this, x);
        return true;
      }
    }
    return false;
  }

  /** Command. Deals damage to a player. `src` is 'battle' or 'effect'. Returns the damage dealt. */
  damage(p, n, src = 'effect') {
    if (n <= 0 || (src === 'effect' && this.locked(p, 'noEffectDamage')) || (src === 'battle' && this.locked(p, 'noBattleDamage'))) return 0;
    this.s.players[p].life -= n;
    this.emit('damaged', {p, n, src});
    this.log(`${this.s.players[p].name} takes ${n} damage.`, {kind: 'damage', p, n});
    this.checkLife();
    return n;
  }
  /** Command. Restores life. */
  heal(p, n) { if (n > 0) { this.s.players[p].life += n; this.emit('healed', {p, n}); this.log(`${this.s.players[p].name} gains ${n} life.`, {kind: 'heal', p, n}); } return n; }
  /** Command. Pays life as a cost (no damage event). */
  payLife(p, n) { this.s.players[p].life -= n; this.checkLife(); }
  /** Command. Sets the winner when a player has 0 or less life. */
  checkLife() {
    const [a, b] = this.s.players.map(pl => pl.life <= 0);
    if (a && b) this.finish('draw', 'both players reached 0 life');
    else if (a) this.finish(1, `${this.s.players[0].name} reached 0 life`);
    else if (b) this.finish(0, `${this.s.players[1].name} reached 0 life`);
  }
  /** Command. The player loses the duel. */
  lose(p, reason) { this.finish(other(p), `${this.s.players[p].name} ${reason}`); }
  /** Command. The player wins the duel. */
  win(p, reason = 'a special win') { this.finish(p, reason); }
  finish(winner, reason) {
    if (this.s.winner !== null) return;
    this.s.winner = winner; this.s.reason = reason;
    this.log(`Duel over: ${reason}.`, {kind: 'end'});
  }

  // ---------- position, face, control, timed changes ----------
  /** Command. Changes a creature's battle position. */
  setPos(uid, pos) { const c = this.s.c[uid]; if (c.pos !== pos) { c.pos = pos; c.moved = this.s.turn; this.emit('posChanged', {uid, pos}); } }
  /** Command. Turns a face-down card face-up (emits `flipped`). */
  flipUp(uid) { const c = this.s.c[uid]; if (!c.face) { c.face = true; this.emit('flipped', {uid, p: c.ctrl}); this.log(`${this.def(uid).name} is revealed.`, {kind: 'flip', uid}); } }
  /** Command. Gives control of a field creature to another player (needs a free creature slot there). `until: 'end'` returns it at end of turn. */
  takeControl(uid, p, until = null) {
    const c = this.s.c[uid];
    if (c.ctrl === p || this.freeSlot(p, 'mon') === null) return false;
    const old = c.ctrl;
    this.z(old, 'mon')[c.slot] = null;
    const slot = this.freeSlot(p, 'mon');
    c.ctrl = p; c.slot = slot; this.z(p, 'mon')[slot] = uid; c.mv++;
    if (until) c.flags.giveBack = {to: old, turn: this.s.turn};
    this.emit('controlChanged', {uid, p, from: old});
    return true;
  }
  /** Command. A temporary or permanent stat/level change. `until`: 'end' (this turn) or 'forever'. */
  boost(uid, change, until = 'end') { this.s.c[uid].mods.push({...change, until, turn: this.s.turn}); }
  /** Command. Sets a timed ability flag on a card (see `has`). */
  grant(uid, key, until = 'end') { this.s.c[uid].flags[key] = until === 'end' ? this.s.turn : FOREVER; }
  /** Command. Locks a player from something (see `locked`) until the end of this turn, or for `turns` more turns. */
  lock(p, key, turns = 0) { this.s.players[p].locks[key] = this.s.turn + turns; }
  /** Command. Negates a creature's effects (they stop working) until the end of the turn. */
  negateEffects(uid, until = 'end') { this.grant(uid, 'negated', until); }
  /** Command. Adds counters of a kind to a card. */
  addCounter(uid, key, n = 1) { const k = this.s.c[uid].counters; k[key] = (k[key] ?? 0) + n; }
  /** Command. Removes up to n counters; returns how many were removed. */
  removeCounter(uid, key, n = 1) { const k = this.s.c[uid].counters; const r = Math.min(n, k[key] ?? 0); k[key] = (k[key] ?? 0) - r; return r; }
  /** Query. Counters of a kind on a card. */
  counters(uid, key) { return this.s.c[uid].counters[key] ?? 0; }
  /** Command. Attaches a gear card to a creature. */
  equip(gear, target) { this.s.c[gear].on = target; this.log(`${this.def(gear).name} attaches to ${this.def(target).name}.`, {kind: 'equip', uid: gear}); }
  /** Command. Attaches a card under a stack creature as a charge. */
  addCharge(stack, uid) { this.removeFromZone(uid); const c = this.s.c[uid]; c.zone = 'charge'; c.on = stack; c.mv++; this.s.c[stack].charges.push(uid); }
  /** Command. Sends charges of a stack creature to the crypt. Returns the detached uids. */
  detach(stack, n = 1) {
    const out = this.s.c[stack].charges.slice(0, n);
    for (const uid of out) this.moveCard(uid, 'crypt', {reason: 'detach', by: stack});
    return out;
  }
  /** Query. The type of card info for a field-or-other uid, shown in logs: its name. */
  name(uid) { return this.def(uid).name; }
}
