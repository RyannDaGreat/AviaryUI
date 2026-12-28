/**
 * Game state and its low-level mutators: creating objects, moving them between zones, life, drawing, damage,
 * counters, continuous effects, events and triggers, replacement effects.
 *
 * State is plain JSON-like data (ids only; card data is shared and frozen). Every mutator that can change
 * characteristics calls `touch`, which invalidates the derived-characteristics cache. See RULES.md.
 */
import {cardDef, hasKeyword} from './cards.js';
import {shuffle, removeFrom, clone} from './util.js';
import {chars, defOf, hasKw, baseChars} from './chars.js';
import {matchObj, evalCond, pName, isAttacking} from './query.js';
import {runInstead} from './effects.js';

export const STEPS = ['untap', 'upkeep', 'draw', 'main1', 'combat_begin', 'declare_attackers', 'declare_blockers', 'first_damage', 'damage', 'combat_end', 'main2', 'end'];
export const STARTING_LIFE = 20;
export const HAND_SIZE = 7;
export const MAX_HAND = 7;
/** Events whose trigger watches its own object unless the ability gives a `subject` filter. */
const SELF_EVENTS = new Set(['etb', 'leaves', 'dies', 'attacks', 'blocks', 'blocked', 'dealsDamage', 'damaged']);
/** Events about a player: the trigger's `who` (default 'you') is compared with the event's player. */
const PLAYER_EVENTS = new Set(['draw', 'gainLife', 'loseLife', 'damagedPlayer', 'discard', 'cast']);

/**
 * Command. Creates a fresh game: shuffles both libraries and sets up the mulligan decision. The first player
 * is random unless `first` is given.
 *
 * @param {{decks: string[][], seed?: number, names?: string[], first?: number, logOn?: boolean}} opts - decks are lists of card ids
 * @returns {object} state, with `pending` set to the first mulligan decision
 */
export function createState({decks, seed = 1, names = ['You', 'Opponent'], first, logOn = true}) {
  const state = {
    rng: seed >>> 0, turn: 0, active: 0, step: 'mulligan', players: [], objs: {}, nextId: 1, ts: 1, bf: [], stack: [],
    priority: 0, passes: 0, pending: null, resolving: null, tq: [], combat: null, cont: [], delayed: [], winner: null,
    log: [], logOn, rev: 0, infoStamp: 0, extraTurns: [], seq: 0, stats: {}, over: null, decks: decks.map((d) => d.slice()), startPlayer: 0,
  };
  for (let p = 0; p < 2; p++) {
    state.players.push({name: names[p], life: STARTING_LIFE, library: [], hand: [], graveyard: [], exile: [], pool: {}, springsPlayed: 0, springLimit: 1, drawn: 0, cast: 0, drawEmpty: false, mulls: 0, kept: false, noDrawNext: false});
  }
  for (let p = 0; p < 2; p++) {
    for (const card of decks[p]) newObj(state, card, p, 'library');
    shuffle(state, state.players[p].library);
  }
  state.active = first === undefined ? (state.rng & 1) : first;
  state.startPlayer = state.active;
  for (let p = 0; p < 2; p++) drawCards(state, p, HAND_SIZE, {silent: true});
  state.priority = state.active;
  state.pending = {type: 'mulligan', player: state.active};
  log(state, `${state.players[state.active].name} goes first.`);
  return state;
}

/**
 * Command. Appends a log line (no-op when logging is off, as in search rollouts).
 *
 * @param {object} state
 * @param {string} text
 * @param {object} [meta] - extra fields (p: player, kind: category)
 */
export function log(state, text, meta) {
  if (!state.logOn) return;
  state.log.push({n: state.log.length, turn: state.turn, step: state.step, text, ...meta});
}

/** Command. Marks characteristics as possibly changed. */
export function touch(state) {
  state.rev++;
}

/**
 * Command. Creates a game object in a zone (top of library, end of other zones).
 *
 * @param {object} state
 * @param {string} card - card id (or any id when `tdef` is given)
 * @param {number} owner
 * @param {string} zone - 'library' | 'hand' | 'graveyard' | 'exile' | 'battlefield'
 * @param {object} [tdef] - frozen token definition
 * @returns {number} oid
 */
export function newObj(state, card, owner, zone, tdef) {
  const id = state.nextId++;
  const o = {id, card, owner, controller: owner, zone, tapped: false, dmg: 0, counters: {}, ts: state.ts++, entered: -1, attached: null, uses: {}, flags: {}};
  if (tdef) o.tdef = tdef;
  state.objs[id] = o;
  if (zone === 'battlefield') state.bf.push(id);
  else if (zone !== 'limbo') state.players[owner][zone].push(id);
  touch(state);
  return id;
}

/** Query. The zone array that holds an object. */
export function zoneArray(state, o) {
  if (o.zone === 'battlefield') return state.bf;
  if (o.zone === 'stack') return null;
  return state.players[o.owner][o.zone];
}

/**
 * Query. Name of the object for logs.
 */
export function nameOf(state, oid) {
  const o = state.objs[oid];
  return o ? defOf(o).name : '?';
}

/**
 * Command. Registers a delayed or normal event and puts triggered abilities it fires into `state.tq`.
 *
 * @param {object} state
 * @param {{type: string, oid?: number, player?: number, lki?: object, [k: string]: any}} ev
 */
export function emit(state, ev) {
  const lkiCf = ev.lki ? (id) => (id === ev.oid ? ev.lki : chars(state, id)) : undefined;
  const sources = state.bf.slice();
  if (ev.lki && !sources.includes(ev.oid)) sources.push(ev.oid);
  for (const src of sources) {
    const c = src === ev.oid && ev.lki ? ev.lki : chars(state, src);
    for (const ab of c.abilities) {
      if (ab.type !== 'trigger' || ab.on !== ev.type) continue;
      if (!triggerMatches(state, src, c, ab, ev, lkiCf)) continue;
      state.tq.push({src, controller: c.controller, ab, ev: slimEvent(ev), srcName: c.name});
      if (ab.limit && state.objs[src]) state.objs[src].uses['t' + ab.i] = (state.objs[src].uses['t' + ab.i] || 0) + 1;  // limit: times per turn
    }
  }
}

/** Pure function. Event without its heavy look-back data, for storing on the stack. */
function slimEvent(ev) {
  const {lki, ...rest} = ev;
  return lki ? {...rest, lkiTypes: lki.types, lkiPow: lki.pow} : rest;
}

/**
 * Query. Whether trigger `ab` of object `src` fires for event `ev`.
 */
function triggerMatches(state, src, c, ab, ev, cf) {
  const ctx = {state, you: c.controller, source: src, cf, ev};
  const subj = ab.subject === undefined ? (SELF_EVENTS.has(ab.on) ? 'self' : null) : ab.subject;
  if (subj && ev.oid !== undefined) {
    if (subj === 'self') {
      if (ev.oid !== src) return false;
    } else if (!matchObj(ctx, ev.oid, subj)) return false;
  }
  const who = ab.who || (PLAYER_EVENTS.has(ab.on) ? 'you' : null);
  if (who && ev.player !== undefined) {
    if (who === 'you' && ev.player !== c.controller) return false;
    if (who === 'opp' && ev.player === c.controller) return false;
  }
  if (ab.on === 'step') {
    if (ab.step !== ev.step) return false;
    if (ab.whose === 'you' && ev.player !== c.controller) return false;
    if (ab.whose === 'opp' && ev.player === c.controller) return false;
  }
  if (ab.combat !== undefined && !!ev.combat !== ab.combat) return false;
  if (ab.toPlayer !== undefined && ((typeof ev.target === 'string') !== ab.toPlayer)) return false;
  if (ab.cond && !evalCond(ctx, ab.cond)) return false;
  if (ab.limit && (state.objs[src] && (state.objs[src].uses['t' + ab.i] || 0) >= ab.limit)) return false;
  return true;
}

/**
 * Command. Adds a continuous effect (from a resolved spell or ability).
 *
 * @param {object} state
 * @param {{parts: object[], affects?: number[], filter?: object, controller: number, until?: string, src?: number, repl?: object}} ce
 */
export function addCont(state, ce) {
  state.cont.push({...ce, ts: state.ts++, turn: state.turn});
  touch(state);
}

/**
 * Command. Removes continuous effects whose duration ended. `when` is 'cleanup' (end of turn) or 'turnstart'.
 *
 * @param {object} state
 * @param {'cleanup'|'turnstart'} when
 */
export function expireCont(state, when) {
  const before = state.cont.length;
  state.cont = state.cont.filter((ce) => {
    if (ce.until === 'eot') return when !== 'cleanup';
    if (ce.until === 'yourNext') return !(when === 'turnstart' && state.active === ce.controller && state.turn > ce.turn);
    return true;
  });
  if (state.cont.length !== before) touch(state);
}

/**
 * Query. Replacement effects of a kind that currently apply, as `{rep, src, controller}`.
 */
function replacementsOf(state, kind) {
  const out = [];
  for (const src of state.bf) {
    const c = chars(state, src);
    for (const ab of c.abilities) if (ab.type === 'replace' && ab.event === kind) out.push({rep: ab, src, controller: c.controller});
  }
  for (const ce of state.cont) if (ce.repl && ce.repl.event === kind) out.push({rep: ce.repl, src: ce.src, controller: ce.controller});
  return out;
}

/**
 * Command. Runs all replacement effects of `kind` over event data `ev` (mutated). `ev.oid` is the subject
 * object (or undefined for a player event), `ev.player` the subject player, `ev.source` the damage source.
 * Fields they may set: amount, prevented, to ('exile'|'hand'|'library'), tapped, counters, instead (ops).
 *
 * @param {object} state
 * @param {string} kind - 'damage' | 'dies' | 'toGraveyard' | 'draw' | 'gain' | 'lose' | 'enter' | 'destroy'
 * @param {object} ev
 * @returns {object} the same `ev`
 */
export function applyReplacements(state, kind, ev) {
  for (const {rep, src, controller} of replacementsOf(state, kind)) {
    const ctx = {state, you: controller, source: src, ev};
    if (rep.subject && ev.oid !== undefined) {
      if (rep.subject === 'self' ? ev.oid !== src : !matchObj({...ctx, cf: ev.lki ? (id) => (id === ev.oid ? ev.lki : chars(state, id)) : undefined}, ev.oid, rep.subject)) continue;
    } else if (rep.subject) continue;  // a creature-subject replacement never touches player events
    if (rep.who) {
      if (ev.player === undefined) continue;  // a player-scoped replacement never touches object events
      if (rep.who === 'you' && ev.player !== controller) continue;
      if (rep.who === 'opp' && ev.player === controller) continue;
    }
    if (rep.source && (ev.source === undefined || ev.source === null || !matchObj(ctx, ev.source, rep.source))) continue;
    if (rep.combat !== undefined && !!ev.combat !== rep.combat) continue;
    if (rep.cond && !evalCond(ctx, rep.cond)) continue;
    if (rep.prevent === true) ev.prevented = true;
    else if (typeof rep.prevent === 'number') ev.amount = Math.max(0, ev.amount - rep.prevent);
    if (rep.plus) ev.amount += rep.plus;
    if (rep.double) ev.amount *= 2;
    if (rep.halve) ev.amount = Math.floor(ev.amount / 2);
    if (rep.exile) ev.to = 'exile';
    if (rep.to) ev.to = rep.to;
    if (rep.tapped) ev.tapped = true;
    if (rep.counters) {
      ev.counters = {...ev.counters};
      for (const k in rep.counters) ev.counters[k] = (ev.counters[k] || 0) + rep.counters[k];  // adds to counters already coming (Sprout)
    }    if (rep.regenerate) ev.regenerate = true;
    if (rep.instead) ev.instead = (ev.instead || []).concat([{ops: rep.instead, controller, src}]);
  }
  return ev;
}

/**
 * Command. Moves an object to another zone, firing leave/die/enter events and replacement effects.
 *
 * @param {object} state
 * @param {number} oid
 * @param {string} zone - 'hand' | 'graveyard' | 'exile' | 'library' | 'battlefield' | 'stack'
 * @param {{pos?: 'top'|'bottom', controller?: number, tapped?: boolean, attachTo?: number, counters?: object, cause?: string, noReplace?: boolean}} [opts]
 * @returns {string} the zone the object ended up in
 */
export function moveTo(state, oid, zone, opts = {}) {
  const o = state.objs[oid];
  const from = o.zone;
  let dest = zone;
  let lki = null;
  if (from === 'battlefield') {
    lki = {...chars(state, oid), kw: chars(state, oid).kw.slice(), counters: {...o.counters}};
  }
  if (!opts.noReplace && dest === 'graveyard') {
    const ev = applyReplacements(state, 'toGraveyard', {oid, to: undefined, lki, player: o.owner});
    if (from === 'battlefield') {
      const ev2 = applyReplacements(state, 'dies', {oid, to: ev.to, lki, player: o.controller});
      if (ev2.to) ev.to = ev2.to;
    }
    if (ev.to) dest = ev.to === 'hand' ? 'hand' : ev.to === 'library' ? 'library' : 'exile';
  }
  if (from === 'battlefield' && dest !== 'battlefield') {
    removeFrom(state.bf, oid);
    if (state.combat) {
      state.combat.attackers = state.combat.attackers.filter((a) => a.oid !== oid);
      for (const a of state.combat.attackers) {
        a.blockers = a.blockers.filter((b) => b !== oid);
        a.order = a.order.filter((b) => b !== oid);
      }
    }
    for (const id of state.bf) if (state.objs[id].attached === oid) state.objs[id].attached = null;
  } else if (from === 'stack' || from === 'limbo') {
    // the stack item is removed by the caller; limbo objects are in no list
  } else if (from !== 'battlefield') {
    removeFrom(state.players[o.owner][from], oid);
  }
  o.zone = dest;
  o.ts = state.ts++;
  o.tapped = false;
  o.dmg = 0;
  o.attached = null;
  o.flags = {};
  o.uses = {};
  if (dest !== 'battlefield') {
    o.counters = {};
    o.controller = o.owner;
  }
  if (dest === 'battlefield') {
    const def = defOf(o);
    const ev = applyReplacements(state, 'enter', {oid, lki: baseChars(o, def), tapped: !!opts.tapped || !!(def.enters && def.enters.tapped), counters: {...(def.enters && def.enters.counters), ...opts.counters}, player: opts.controller !== undefined ? opts.controller : o.owner});
    o.controller = opts.controller !== undefined ? opts.controller : o.owner;
    o.tapped = ev.tapped;
    o.counters = {...ev.counters};
    o.entered = state.turn;
    o.attached = opts.attachTo === undefined ? null : opts.attachTo;
    state.bf.push(oid);
  } else if (dest === 'library') {
    const lib = state.players[o.owner].library;
    if (!o.tdef) {  // a token put in a library just ceases to exist (deleted below)
      if (opts.pos === 'bottom') lib.unshift(oid);
      else lib.push(oid);
    }
  } else if (dest !== 'stack' && !o.tdef) {
    state.players[o.owner][dest].push(oid);
  }
  touch(state);
  if (from === 'battlefield' && dest !== 'battlefield') {
    emit(state, {type: 'leaves', oid, to: dest, lki, player: lki.controller});
    if (dest === 'graveyard') emit(state, {type: 'dies', oid, lki, player: lki.controller});
    if (o.tdef) delete state.objs[oid];
  } else if (dest === 'battlefield') {
    emit(state, {type: 'etb', oid, player: o.controller, from});
  }
  return dest;
}

/**
 * Command. Changes a player's life, with replacement effects and events. Returns the amount actually changed.
 *
 * @param {object} state
 * @param {number} p - player index
 * @param {number} delta - positive gains, negative loses
 * @param {number} [source] - source oid (for lifegain triggers)
 * @returns {number} actual (absolute) amount
 */
export function changeLife(state, p, delta, source) {
  if (delta === 0) return 0;
  const kind = delta > 0 ? 'gain' : 'lose';
  const ev = applyReplacements(state, kind, {player: p, amount: Math.abs(delta), source});
  if (ev.prevented || ev.amount <= 0) return 0;
  state.players[p].life += delta > 0 ? ev.amount : -ev.amount;
  touch(state);
  emit(state, {type: delta > 0 ? 'gainLife' : 'loseLife', player: p, amount: ev.amount, source});
  return ev.amount;
}

/**
 * Command. Draws `n` cards for player `p`. Drawing from an empty library marks the player to lose at the next
 * state-based check.
 *
 * @param {object} state
 * @param {number} p
 * @param {number} n
 * @param {{silent?: boolean}} [opts] - silent: no events/replacements (opening hand)
 * @returns {number} cards drawn
 */
export function drawCards(state, p, n, {silent = false} = {}) {
  const pl = state.players[p];
  let drawn = 0;
  for (let i = 0; i < n; i++) {
    if (!silent) {
      const ev = applyReplacements(state, 'draw', {player: p});
      if (ev.instead) {
        for (const r of ev.instead) runInstead(state, r);
        continue;
      }
      if (ev.prevented) continue;
    }
    if (pl.library.length === 0) {
      pl.drawEmpty = true;
      continue;
    }
    const oid = pl.library.pop();
    state.objs[oid].zone = 'hand';
    pl.hand.push(oid);
    drawn++;
    if (!silent) {
      pl.drawn++;
      emit(state, {type: 'draw', player: p, oid});
    }
  }
  if (drawn) touch(state);
  return drawn;
}

/**
 * Command. Moves the top `n` cards of a library to the graveyard.
 *
 * @returns {number} cards milled
 */
export function millCards(state, p, n) {
  const lib = state.players[p].library;
  let k = 0;
  for (let i = 0; i < n && lib.length; i++) {
    moveTo(state, lib[lib.length - 1], 'graveyard');
    k++;
  }
  return k;
}

/**
 * Command. Deals damage from a source (object id, or null) to a target (object id or 'P0'/'P1').
 * Applies protection, replacement effects, lifelink, deathtouch, and fires events.
 *
 * @param {object} state
 * @param {number|null} src
 * @param {number|string} target
 * @param {number} amount
 * @param {{combat?: boolean}} [opts]
 * @returns {number} damage actually dealt
 */
export function dealDamage(state, src, target, amount, {combat = false} = {}) {
  if (amount <= 0) return 0;
  const isPlayer = typeof target === 'string';
  const ev = applyReplacements(state, 'damage', isPlayer ? {player: +target.slice(1), source: src, amount, combat} : {oid: target, source: src, amount, combat});
  if (ev.prevented || ev.amount <= 0) return 0;
  const srcC = src !== null && state.objs[src] ? chars(state, src) : null;
  if (!isPlayer) {
    const tc = chars(state, target);
    if (srcC && protectedFrom(tc, srcC)) return 0;
  }
  const n = ev.amount;
  if (isPlayer) changeLife(state, +target.slice(1), -n, src);
  else {
    const o = state.objs[target];
    o.dmg += n;
    if (srcC && hasKeyword(srcC.kw, 'venom')) o.flags.venom = true;
    emit(state, {type: 'damaged', oid: target, source: src, amount: n, combat});
  }
  if (srcC && hasKeyword(srcC.kw, 'warmth')) changeLife(state, srcC.controller, n, src);
  if (src !== null) emit(state, {type: 'dealsDamage', oid: src, target, amount: n, combat});
  if (isPlayer) emit(state, {type: 'damagedPlayer', player: +target.slice(1), source: src, amount: n, combat});
  return n;
}

/**
 * Pure function. Whether characteristics `tc` have protection (Shield) from the source's colours.
 *
 * @example protectedFrom({kw: ['shield:E']}, {colors: ['E']}) // true
 */
export function protectedFrom(tc, sc) {
  for (const k of tc.kw) if (k.startsWith('shield:') && sc.colors.includes(k.slice(7))) return true;
  return false;
}

/**
 * Command. Adds (or removes, with negative n) counters, annihilating +1/+1 against -1/-1 happens in SBA.
 */
export function addCounters(state, oid, kind, n) {
  const o = state.objs[oid];
  if (!o) return;
  o.counters[kind] = Math.max(0, (o.counters[kind] || 0) + n);
  if (!o.counters[kind]) delete o.counters[kind];
  touch(state);
}

/**
 * Command. Destroys a permanent (not if Permafrost; replacement effects may stop it). Returns whether it died.
 */
export function destroy(state, oid) {
  const o = state.objs[oid];
  if (!o || o.zone !== 'battlefield') return false;
  if (hasKw(state, oid, 'permafrost')) return false;
  const ev = applyReplacements(state, 'destroy', {oid});
  if (ev.prevented) return false;
  if (ev.regenerate) {
    o.tapped = true;
    o.dmg = 0;
    if (state.combat) state.combat.attackers = state.combat.attackers.filter((a) => a.oid !== oid);
    return false;
  }
  moveTo(state, oid, 'graveyard');
  return true;
}

/**
 * Command. Sacrifices a permanent (ignores Permafrost). Returns whether it moved.
 */
export function sacrifice(state, oid) {
  const o = state.objs[oid];
  if (!o || o.zone !== 'battlefield') return false;
  moveTo(state, oid, 'graveyard', {cause: 'sacrifice'});
  return true;
}

/**
 * Command. Creates a token for `controller`. Tokens are removed when they leave the battlefield.
 *
 * @param {object} state
 * @param {number} controller
 * @param {object} tdef - frozen normalized token definition
 * @returns {number} oid
 */
export function createToken(state, controller, tdef) {
  const id = newObj(state, 'token:' + tdef.name, controller, 'limbo', tdef);
  moveTo(state, id, 'battlefield', {controller});
  return id;
}

/**
 * Query. Index of the other player.
 */
export const other = (p) => 1 - p;

/**
 * Query. Every object a player controls on the battlefield, in battlefield order.
 */
export function controlled(state, p) {
  return state.bf.filter((id) => chars(state, id).controller === p);
}

/**
 * Query. Summoning sickness: a creature that has not been under its controller's control since the start of
 * their most recent turn cannot attack or use tap abilities, unless it has Rush.
 */
export function isSick(state, oid) {
  const o = state.objs[oid];
  const c = chars(state, oid);
  if (!c.types.includes('creature')) return false;
  if (hasKeyword(c.kw, 'rush')) return false;
  return o.entered === state.turn && state.active === c.controller;
}

export {cardDef, clone, pName, isAttacking};
