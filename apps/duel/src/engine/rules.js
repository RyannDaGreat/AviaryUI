/**
 * Turn structure, priority, the stack, state-based actions, casting and activating, combat, and the decision
 * API (`legalActions` / `apply`). A game advances by itself until a player must decide (`state.pending`).
 */
import {
  createState, log, touch, moveTo, emit, nameOf, destroy, sacrifice, changeLife, drawCards, expireCont, zoneArray,
  isSick, HAND_SIZE, MAX_HAND, addCounters, dealDamage, STEPS,
} from './core.js';
import {chars, defOf, hasKw} from './chars.js';
import {matchObj, evalCond, isP, pName, pIdx, bfMatching} from './query.js';
import {parseCost, applyCostMods, maxX, planPayment} from './mana.js';
import {manaSources, canPay, payMana} from './payment.js';
import {
  runItem, NeedChoice, targetCombos, targetOptions, revalidateTargets, sourceColors,
} from './effects.js';
import {shuffle, removeFrom, arr} from './util.js';
import {hasKeyword, cardDef} from './cards.js';

const MAX_MULLIGANS = 6;
const COMBO_CAP = 60;
/** X values below the largest that the AI's search tries (search breadth). A person and the legality check use Infinity: any X from 0. */
const AI_X_SPAN = 8;

// ---------------------------------------------------------------------------------------------------------------
// Public entry points

/**
 * Command. Applies one action chosen from `legalActions(state)` (or an equivalent hand-built one) and advances
 * the game to the next decision. Throws on an illegal action.
 *
 * @param {object} state - mutated
 * @param {object} action - `{t: 'pass'|'play'|'cast'|'act'|'attack'|'block'|'order'|'choose'|'targets'|'keep'|'mulligan'|'bottom'|..., ...}`
 * @param {{trusted?: boolean}} [opts] - trusted: the action was taken from `legalActions`, skip legality search (speed)
 * @returns {object} the same state
 */
export function apply(state, action, {trusted = false} = {}) {
  const pend = state.pending;
  if (!pend) throw new Error('No decision is pending');
  state.pending = null;
  trustActions = trusted;
  try {
    HANDLERS[pend.type](state, pend, action);
  } catch (e) {
    state.pending = pend;
    throw e;
  } finally {
    trustActions = false;
  }
  advance(state);
  return state;
}

/** True while `apply` runs with `trusted`: the action came from `legalActions`, so skip re-validation. */
let trustActions = false;

/**
 * Command. Runs the game forward until a decision is pending or the game is over. Call once after `createState`.
 *
 * @param {object} state
 */
export function advance(state) {
  let guard = 0;
  while (!state.pending && state.winner === null) {
    if (++guard > 200000) throw new Error('Game loop did not settle (step ' + state.step + ')');
    if (state.resolving) {
      finishResolving(state);
      continue;
    }
    if (checkSBA(state)) continue;
    if (flushTriggers(state)) continue;
    if (state.winner !== null) return;
    if (state.step === 'mulligan') return;
    if (state.sub === 'cleanup2') {
      state.sub = 'wait';
      finishCleanup(state);
      continue;
    }
    if (state.sub === 'enter') {
      enterStep(state);
      continue;
    }
    if (state.sub === 'priority') {
      state.pending = {type: 'priority', player: state.priority};
      return;
    }
    if (state.sub === 'leave') {
      leaveStep(state);
      continue;
    }
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Mulligan

const HANDLERS = {
  mulligan(state, pend, a) {
    const p = pend.player;
    const pl = state.players[p];
    if (a.t === 'mulligan') {
      if (pl.mulls >= MAX_MULLIGANS) throw new Error('No more mulligans');
      for (const id of pl.hand.splice(0)) {
        state.objs[id].zone = 'library';
        pl.library.push(id);
      }
      shuffle(state, pl.library);
      drawCards(state, p, HAND_SIZE, {silent: true});
      pl.mulls++;
      log(state, `${pl.name} mulligans (${pl.mulls}).`, {p});
      state.pending = {type: 'mulligan', player: p};
    } else if (a.t === 'keep') {
      if (pl.mulls > 0) state.pending = {type: 'bottom', player: p, n: pl.mulls};
      else afterKeep(state, p);
    } else throw new Error('Expected keep or mulligan');
  },
  bottom(state, pend, a) {
    const p = pend.player;
    const pl = state.players[p];
    if (a.t !== 'bottom' || a.cards.length !== pend.n || new Set(a.cards).size !== pend.n || !a.cards.every((c) => pl.hand.includes(c))) throw new Error('Choose exactly ' + pend.n + ' cards from your hand');
    for (const id of a.cards) {
      removeFrom(pl.hand, id);
      state.objs[id].zone = 'library';
      pl.library.unshift(id);
    }
    log(state, `${pl.name} keeps ${pl.hand.length} cards.`, {p});
    afterKeep(state, p);
  },
  priority: handlePriority,
  attackers: handleAttackers,
  blockers: handleBlockers,
  order: handleOrder,
  choose: handleChoose,
  targets(state, pend, a) {
    if (a.t !== 'targets') throw new Error('Expected targets');
    const ok = pend.combos.some((c) => c.length === a.targets.length && c.every((x, i) => x === a.targets[i]));
    if (!ok) throw new Error('Illegal targets');
    state.tq[0].chosen = a.targets;
  },
  handsize(state, pend, a) {
    const pl = state.players[pend.player];
    if (a.t !== 'choose' || a.picks.length !== pend.n || new Set(a.picks).size !== pend.n || !a.picks.every((c) => pl.hand.includes(c))) throw new Error('Choose exactly ' + pend.n + ' cards to discard');
    for (const id of a.picks) {
      log(state, `${pl.name} discards ${nameOf(state, id)}.`, {p: pend.player});
      moveTo(state, id, 'graveyard');
      emit(state, {type: 'discard', player: pend.player, oid: id});
    }
    state.sub = 'cleanup2';
  },
};

/** Command. After a player keeps: next player decides, or the game begins. */
function afterKeep(state, p) {
  state.players[p].kept = true;
  const next = 1 - p;
  if (!state.players[next].kept) state.pending = {type: 'mulligan', player: next};
  else beginGame(state);
}

/** Command. Starts turn 1. */
function beginGame(state) {
  state.turn = 0;
  state.active = state.startPlayer;
  startTurn(state, state.active, true);
}

// ---------------------------------------------------------------------------------------------------------------
// Turn structure

/** Command. Begins a new turn for player `p`: untap runs in the untap step. */
function startTurn(state, p, first = false) {
  state.turn++;
  state.active = p;
  for (const pl of state.players) {
    pl.springsPlayed = 0;
    pl.springLimit = 1;
    pl.drawn = 0;
    pl.cast = 0;
  }
  for (const id of state.bf) state.objs[id].uses = {};
  state.firstTurn = first;
  expireCont(state, 'turnstart');
  setStep(state, 'untap');
  log(state, `Turn ${state.turn}: ${state.players[p].name}.`, {p, kind: 'turn'});
}

/** Command. Enters a step (its actions run in `enterStep`). */
function setStep(state, step) {
  state.step = step;
  state.sub = 'enter';
  state.passes = 0;
  state.priority = state.active;
}

const NO_PRIORITY = new Set(['untap']);

/** Command. Runs the actions at the start of the current step. */
function enterStep(state) {
  const p = state.active;
  const pl = state.players[p];
  switch (state.step) {
    case 'untap':
      for (const id of state.bf) {
        const o = state.objs[id];
        if (chars(state, id).controller !== p) continue;
        if (o.flags.frozen) {
          o.flags.frozen = false;
          continue;
        }
        o.tapped = false;
      }
      touch(state);
      state.sub = 'leave';
      return;
    case 'upkeep':
      fireDelayed(state, 'upkeep');
      break;
    case 'draw':
      if (!(state.firstTurn && state.turn === 1)) drawCards(state, p, 1);
      break;
    case 'combat_begin':
      state.combat = null;
      break;
    case 'declare_attackers': {
      const legal = legalAttackers(state, p);
      if (!legal.length) {
        state.sub = 'leave';
        state.skipCombat = true;
        return;
      }
      state.sub = 'wait';
      state.pending = {type: 'attackers', player: p, legal};
      return;
    }
    case 'declare_blockers': {
      const defender = 1 - p;
      const legal = state.combat ? state.combat.attackers.map((a) => a.oid) : [];
      const blockers = legalBlockers(state, defender);
      if (!legal.length || !blockers.length) {
        state.sub = 'priority';
        markBlocked(state);
        break;
      }
      state.sub = 'wait';
      state.pending = {type: 'blockers', player: defender, attackers: legal, blockers};
      return;
    }
    case 'first_damage':
      dealCombatDamage(state, true);
      break;
    case 'damage':
      dealCombatDamage(state, false);
      break;
    case 'combat_end':
      break;
    case 'end':
      fireDelayed(state, 'end');
      break;
    default:
      break;
  }
  emit(state, {type: 'step', step: state.step, player: p});
  state.sub = NO_PRIORITY.has(state.step) ? 'leave' : 'priority';
  state.priority = p;
  state.passes = 0;
}

/** Command. Queues delayed triggers of the given kind for the active player's turn. */
function fireDelayed(state, when) {
  const keep = [];
  for (const d of state.delayed) {
    if (d.when === when && (when === 'end' || d.controller === state.active)) {
      state.tq.push({src: d.src, controller: d.controller, srcName: d.srcName, ab: {type: 'trigger', i: 0, effect: d.ops, delayed: true}, ev: {type: 'delayed'}, chosen: d.targets});
    } else keep.push(d);
  }
  state.delayed = keep;
}

/** Command. Leaves the current step: empties pools, moves to the next step or the next turn. */
function leaveStep(state) {
  for (const pl of state.players) pl.pool = {};
  const next = nextStep(state);
  if (next === 'cleanup') {
    cleanup(state);
    return;
  }
  setStep(state, next);
}

/**
 * Query. The step that follows the current one.
 */
function nextStep(state) {
  const s = state.step;
  const c = state.combat;
  switch (s) {
    case 'untap': return 'upkeep';
    case 'upkeep': return 'draw';
    case 'draw': return 'main1';
    case 'main1': return 'combat_begin';
    case 'combat_begin': return 'declare_attackers';
    case 'declare_attackers':
      if (state.skipCombat || !c || !c.attackers.length) {
        state.skipCombat = false;
        state.combat = null;
        return 'main2';
      }
      return 'declare_blockers';
    case 'declare_blockers': return anyFirstStrike(state) ? 'first_damage' : 'damage';
    case 'first_damage': return 'damage';
    case 'damage': return 'combat_end';
    case 'combat_end':
      state.combat = null;
      return 'main2';
    case 'main2': return 'end';
    case 'end': return 'cleanup';
    default: throw new Error('No step after ' + s);
  }
}

/** Command. Cleanup: discard to hand size, end "until end of turn" effects, then the next turn. */
function cleanup(state) {
  const p = state.active;
  const pl = state.players[p];
  if (pl.hand.length > MAX_HAND) {
    state.pending = {type: 'handsize', player: p, n: pl.hand.length - MAX_HAND};
    state.sub = 'wait';
    return;
  }
  finishCleanup(state);
}

/** Command. Second half of cleanup (after any discard). */
function finishCleanup(state) {
  const p = state.active;
  for (const id of state.bf) {
    const o = state.objs[id];
    o.dmg = 0;
    o.flags.venom = false;
  }
  expireCont(state, 'cleanup');
  touch(state);
  const extra = state.extraTurns.shift();
  startTurn(state, extra !== undefined ? extra : 1 - p);
}

// ---------------------------------------------------------------------------------------------------------------
// State-based actions and triggers

/**
 * Command. Applies state-based actions until none apply. Returns true if anything changed.
 *
 * @param {object} state
 * @returns {boolean}
 */
export function checkSBA(state) {
  let any = false;
  for (let guard = 0; guard < 100; guard++) {
    let changed = false;
    const lost = [0, 1].filter((p) => state.players[p].life <= 0 || state.players[p].drawEmpty || state.players[p].forcedLoss);
    if (lost.length) {
      state.winner = lost.length === 2 ? 'draw' : 1 - lost[0];
      log(state, lost.length === 2 ? 'The game is a draw.' : `${state.players[lost[0]].name} loses.`, {kind: 'end'});
      return true;
    }
    for (const id of state.bf.slice()) {
      const o = state.objs[id];
      if (!o || o.zone !== 'battlefield') continue;
      const c = chars(state, id);
      if (c.types.includes('creature')) {
        if (c.tou <= 0) {
          log(state, `${c.name} dies.`);
          moveTo(state, id, 'graveyard');
          changed = true;
        } else if ((o.dmg >= c.tou || (o.dmg > 0 && o.flags.venom)) && !hasKeyword(c.kw, 'permafrost')) {
          if (destroy(state, id)) {
            log(state, `${c.name} dies.`);
            changed = true;
          } else if (o.dmg) {
            o.dmg = 0;
            changed = true;
          }
        }
      }
      if (o.counters.p1 > 0 && o.counters.m1 > 0) {
        const n = Math.min(o.counters.p1, o.counters.m1);
        addCounters(state, id, 'p1', -n);
        addCounters(state, id, 'm1', -n);
        changed = true;
      }
    }
    for (const id of state.bf.slice()) {
      const o = state.objs[id];
      if (!o || o.zone !== 'battlefield') continue;
      const c = chars(state, id);
      if (c.subtypes.includes('Aura') && c.types.includes('enchantment')) {
        if (o.attached === null || !state.objs[o.attached] || state.objs[o.attached].zone !== 'battlefield') {
          log(state, `${c.name} falls off and goes to the graveyard.`);
          moveTo(state, id, 'graveyard');
          changed = true;
        }
      } else if (o.attached !== null && c.subtypes.includes('Gear')) {
        const t = state.objs[o.attached];
        if (!t || t.zone !== 'battlefield' || !chars(state, o.attached).types.includes('creature')) {
          o.attached = null;
          touch(state);
          changed = true;
        }
      }
    }
    const seen = new Map();
    for (const id of state.bf.slice()) {
      const c = chars(state, id);
      if (!c.unique) continue;
      const key = c.controller + ':' + c.name;
      if (seen.has(key)) {
        const older = seen.get(key);
        log(state, `${c.name} is unique: the older copy goes to the graveyard.`);
        moveTo(state, older, 'graveyard');
        seen.set(key, id);
        changed = true;
      } else seen.set(key, id);
    }
    if (!changed) break;
    any = true;
  }
  return any;
}

/**
 * Command. Moves queued triggers onto the stack (active player's first, so they resolve last), asking for
 * targets when needed. Returns true if something was pushed or a decision is pending.
 *
 * @param {object} state
 * @returns {boolean}
 */
function flushTriggers(state) {
  if (!state.tq.length) return false;
  if (!state.tqSorted) {
    const ap = state.active;
    state.tq = [...state.tq.filter((t) => t.controller === ap), ...state.tq.filter((t) => t.controller !== ap)];
    state.tqSorted = true;
  }
  while (state.tq.length) {
    const t = state.tq[0];
    const specs = arr(t.ab.targets);
    let targets = [];
    if (t.chosen) targets = t.chosen;
    else if (specs.length) {
      const colors = t.src !== undefined && state.objs[t.src] ? sourceColors(state, t.src) : [];
      const combos = targetCombos(state, specs, t.controller, t.src, colors);
      if (!combos.length) {
        log(state, `${t.srcName}'s ability has no target.`);
        state.tq.shift();
        continue;
      }
      if (combos.length > 1) {
        state.pending = {type: 'targets', player: t.controller, specs, combos, source: t.src, srcName: t.srcName, ab: t.ab};
        return true;
      }
      targets = combos[0];
    }
    state.tq.shift();
    pushAbility(state, t.controller, t.src, t.ab, targets, 0, t.ev, t.srcName);
    log(state, `${t.srcName} triggers.`, {kind: 'trigger'});
  }
  state.tqSorted = false;
  state.passes = 0;
  state.priority = state.active;
  return true;
}

/** Command. Puts an ability on the stack. */
function pushAbility(state, controller, src, ab, targets, x, ev, srcName, extra = {}) {
  const item = {kind: 'ability', id: state.seq++, src, controller, ab, targets, x, ev, srcName, srcColors: src !== undefined && state.objs[src] ? sourceColors(state, src).slice() : [], ...extra};
  state.stack.push(item);
  touch(state);
  return item;
}

// ---------------------------------------------------------------------------------------------------------------
// Resolving the stack

/** Command. Removes and begins resolving the top stack item. */
function resolveTop(state) {
  const item = state.stack.pop();
  state.resolving = item;
  touch(state);
}

/**
 * Query. The effect ops and target specs for a stack item.
 */
function itemProgram(state, item) {
  if (item.kind === 'ability') return {ops: item.ab.effect || [], specs: arr(item.ab.targets)};
  const def = defOf(state.objs[item.oid]);
  if (def.modes) {
    const m = def.modes[item.mode || 0];
    return {ops: m.effect, specs: arr(m.targets)};
  }
  const specs = def.attach ? [def.attach] : arr(def.targets);
  return {ops: def.effect || [], specs};
}

/** Command. Runs the resolving item; pauses on a decision; then puts the spell in its final zone. */
function finishResolving(state) {
  const item = state.resolving;
  const {ops, specs} = itemProgram(state, item);
  if (!item.validated) {
    item.validated = true;
    if (specs.length) {
      const o = item.kind === 'spell' ? item.oid : item.src;
      const colors = item.kind === 'spell' ? sourceColors(state, item.oid) : item.srcColors;
      item.targets = revalidateTargets(state, specs, item.targets, item.controller, o, colors);
      item.fizzled = item.targets.every((t) => t === null) && specs.some((s) => s.min !== 0);
      if (item.fizzled) log(state, `${item.kind === 'spell' ? nameOf(state, item.oid) : item.srcName} fizzles: its targets are gone.`);
    }
    if (item.kind === 'ability' && item.ab.cond && !item.fizzled) {
      const ctx = {state, you: item.controller, source: item.src, ev: item.ev, targets: item.targets, x: item.x};
      if (!evalCond(ctx, item.ab.cond)) item.fizzled = true;
    }
  }
  if (!item.fizzled) {
    try {
      runItem(state, item, ops);
    } catch (e) {
      if (!(e instanceof NeedChoice)) throw e;
      if (e.spec.reveal) state.infoStamp++;  // the player now sees hidden cards: the UI must not offer undo past this
      state.pending = {type: 'choose', player: e.spec.player, ...e.spec, source: item.kind === 'spell' ? item.oid : item.src};
      return;
    }
  }
  state.resolving = null;
  if (item.kind === 'spell') disposeSpell(state, item);
  state.passes = 0;
  state.priority = state.active;
}

/** Command. After a spell resolves: permanents enter the battlefield, other spells go to the graveyard. */
function disposeSpell(state, item) {
  const o = state.objs[item.oid];
  if (!o || o.zone !== 'stack') return;
  const def = defOf(o);
  if (def.type === 'creature' || def.type === 'enchantment' || def.type === 'relic' || def.type === 'spring') {
    if (item.fizzled && def.attach) {
      log(state, `${def.name} goes to the graveyard.`);
      moveTo(state, item.oid, 'graveyard');
      return;
    }
    const attachTo = def.attach && item.targets[0] !== null && !isP(item.targets[0]) ? item.targets[0] : undefined;
    log(state, `${def.name} enters the battlefield.`, {p: item.controller});
    const counters = def.enters && def.enters.xCounters ? {[def.enters.xCounters]: item.x} : undefined;
    moveTo(state, item.oid, 'battlefield', {controller: item.controller, attachTo, counters});
  } else {
    moveTo(state, item.oid, item.flashback ? 'exile' : 'graveyard', {noReplace: !!item.flashback});
  }
}

/** Command. Handles the answer to a pending `choose` decision. */
function handleChoose(state, pend, a) {
  if (a.t !== 'choose') throw new Error('Expected a choice');
  const picks = a.picks;
  if (pend.kind === 'cards') {
    const max = pend.max === undefined ? pend.min === undefined ? 1 : pend.min : pend.max;
    const min = pend.min === undefined ? 1 : pend.min;
    if (picks.length < min || picks.length > max || new Set(picks).size !== picks.length || !picks.every((x) => pend.options.includes(x))) throw new Error('Illegal choice');
  } else if (pend.kind === 'yesno') {
    if (picks.length !== 1 || typeof picks[0] !== 'boolean') throw new Error('Choose yes or no');
  } else if (pend.kind === 'option') {
    if (picks.length !== 1 || !(picks[0] >= 0 && picks[0] < pend.options.length)) throw new Error('Choose an option');
  }
  state.resolving.answers[pend.key] = picks;
}

// ---------------------------------------------------------------------------------------------------------------
// Priority actions

/** Query. Can `p` act at sorcery speed now (own main phase, empty stack)? */
export function sorceryTiming(state, p) {
  return state.active === p && (state.step === 'main1' || state.step === 'main2') && state.stack.length === 0 && !state.resolving;
}

/** Query. Total cost modification (reduce, add) from costmod abilities for a spell card cast by `p`. */
function costModsFor(state, p, oid) {
  let reduce = 0;
  let add = 0;
  for (const src of state.bf) {
    const c = chars(state, src);
    for (const ab of c.abilities) {
      if (ab.type !== 'costmod') continue;
      const who = ab.who || 'you';
      if (who === 'you' && c.controller !== p) continue;
      if (who === 'opp' && c.controller === p) continue;
      const ctx = {state, you: c.controller, source: src};
      if (ab.filter && !matchObj(ctx, oid, ab.filter)) continue;
      if (ab.cond && !evalCond(ctx, ab.cond)) continue;
      reduce += ab.reduce || 0;
      add += ab.add || 0;
    }
  }
  return {reduce, add};
}

/**
 * Query. The parsed cost to cast card `oid` for player `p` with X, kicker and flashback applied.
 *
 * @param {object} state
 * @param {number} p
 * @param {number} oid
 * @param {{x?: number, kicked?: boolean, flashback?: boolean}} [opts]
 * @returns {{generic: number, pips: object, x: number, cmc: number}}
 */
export function spellCost(state, p, oid, {x = 0, kicked = false, flashback = false} = {}) {
  const def = defOf(state.objs[oid]);
  let base = flashback ? parseCost(def.flashback) : def.costP;
  if (kicked && def.kicker) {
    const k = parseCost(def.kicker.cost);
    const pips = {...base.pips};
    for (const c in k.pips) pips[c] = (pips[c] || 0) + k.pips[c];
    base = {generic: base.generic + k.generic, pips, x: base.x, cmc: base.cmc + k.cmc};
  }
  return applyCostMods(base, {x, ...costModsFor(state, p, oid)});
}

/** Query. Can the player cast this spell card at this moment (timing only)? */
function spellTimingOk(state, p, oid, def) {
  if (def.type === 'instant' || hasKeyword(chars(state, oid).kw, 'snap')) return true;
  return sorceryTiming(state, p);
}

/** Query. Restrictions from `restrict` abilities: can player `p` cast this card? */
function castRestricted(state, p, oid) {
  for (const src of state.bf) {
    const c = chars(state, src);
    for (const ab of c.abilities) {
      if (ab.type !== 'restrict' || ab.what !== 'cast') continue;
      const who = ab.who || 'opp';
      if (who === 'you' && c.controller !== p) continue;
      if (who === 'opp' && c.controller === p) continue;
      if (ab.cond && !evalCond({state, you: c.controller, source: src}, ab.cond)) continue;
      if (matchObj({state, you: c.controller, source: src}, oid, ab.filter)) return true;
    }
  }
  return false;
}

/** Query. Is playing springs forbidden for `p`? */
function springRestricted(state, p) {
  for (const src of state.bf) {
    const c = chars(state, src);
    for (const ab of c.abilities) {
      if (ab.type !== 'restrict' || ab.what !== 'spring') continue;
      const who = ab.who || 'opp';
      if ((who === 'you' && c.controller !== p) || (who === 'opp' && c.controller === p)) continue;
      return true;
    }
  }
  return false;
}

/**
 * Query. Additional-cost options for a spell or ability cost description `ac` (`{sac, discard, life, ...}`):
 * the sets of objects that could be chosen for the sacrifice/discard parts, in enumeration order.
 *
 * @returns {{sac: number[][], discard: number[][]} | null} null when the extra cost cannot be paid
 */
function extraCostChoices(state, p, ac, srcOid, cap = 12) {
  const out = {sac: [[]], discard: [[]]};
  if (!ac) return out;
  const ctx = {state, you: p, source: srcOid};
  if (ac.life && state.players[p].life <= ac.life) return null;
  if (ac.sac) {
    const n = ac.sac.n || 1;
    const cands = state.bf.filter((id) => chars(state, id).controller === p && id !== srcOid && matchObj(ctx, id, ac.sac.filter));
    if (cands.length < n) return null;
    out.sac = combinations(cands, n, cap);
  }
  if (ac.discard) {
    const n = ac.discard.n || 1;
    const cands = state.players[p].hand.filter((id) => id !== srcOid && matchObj(ctx, id, ac.discard.filter));
    if (cands.length < n) return null;
    out.discard = combinations(cands, n, cap);
  }
  return out;
}

/**
 * Pure function. First `cap` combinations of size `k` of `list`.
 *
 * @example combinations([1, 2, 3], 2, 10) // [[1, 2], [1, 3], [2, 3]]
 */
export function combinations(list, k, cap = 50) {
  const out = [];
  const rec = (start, cur) => {
    if (out.length >= cap) return;
    if (cur.length === k) {
      out.push(cur.slice());
      return;
    }
    for (let i = start; i < list.length; i++) {
      cur.push(list[i]);
      rec(i + 1, cur);
      cur.pop();
    }
  };
  rec(0, []);
  return out;
}

/**
 * Query. Enumerates the ways to cast card `oid` right now for the pending player (all modes, X values, kicker,
 * target combinations, extra costs), up to `cap` actions.
 *
 * @param {object} state
 * @param {number} p
 * @param {number} oid
 * @param {number} [cap]
 * @param {number} [xSpan] - X values tried below the largest payable X
 * @returns {object[]} cast actions
 */
export function castActions(state, p, oid, cap = COMBO_CAP, xSpan = AI_X_SPAN) {
  const o = state.objs[oid];
  const def = defOf(o);
  if (def.type === 'spring') return [];
  const flashback = o.zone === 'graveyard';
  if (flashback && !def.flashback) return [];
  if (o.zone !== 'hand' && !flashback) return [];
  if (!spellTimingOk(state, p, oid, def) || castRestricted(state, p, oid)) return [];
  const out = [];
  const srcColors = def.colors;
  const modes = def.modes ? def.modes.map((m, i) => i) : [undefined];
  const kickOptions = def.kicker && !flashback ? [false, true] : [false];
  for (const mode of modes) {
    const specs = def.modes ? arr(def.modes[mode].targets) : def.attach ? [def.attach] : arr(def.targets);
    const combos = targetCombos(state, specs, p, oid, srcColors, cap);
    if (!combos.length) continue;
    for (const kicked of kickOptions) {
      const base = spellCost(state, p, oid, {kicked, flashback});
      const raw = flashback ? parseCost(def.flashback) : def.costP;
      let xs = [0];
      if (raw.x > 0) {
        const m = maxX(applyCostMods(raw, {...costModsFor(state, p, oid)}), manaSources(state, p), state.players[p].pool);
        if (m < 0) continue;
        xs = [];
        for (let x = m; x >= Math.max(0, m - xSpan); x--) xs.push(x);
      } else if (!canPay(state, p, base)) continue;
      const extra = extraCostChoices(state, p, def.addCost, oid);
      if (!extra) continue;
      for (const x of xs) {
        if (raw.x > 0 && !canPay(state, p, spellCost(state, p, oid, {x, kicked, flashback}))) continue;
        for (const targets of combos) for (const sac of extra.sac) for (const discard of extra.discard) {
          const a = {t: 'cast', oid, targets};
          if (mode !== undefined) a.mode = mode;
          if (raw.x > 0) a.x = x;
          if (kicked) a.kicked = true;
          if (flashback) a.flashback = true;
          if (sac.length) a.sac = sac;
          if (discard.length) a.discard = discard;
          out.push(a);
          if (out.length >= cap) return out;
        }
      }
    }
  }
  return out;
}

/**
 * Query. Enumerates activations of ability `ab` on object `oid` (`cap` and `xSpan` as in castActions).
 *
 * @returns {object[]} act actions
 */
export function actActions(state, p, oid, ab, cap = COMBO_CAP, xSpan = AI_X_SPAN) {
  const o = state.objs[oid];
  const zone = ab.zone || 'battlefield';
  if (o.zone !== zone) return [];
  const c = chars(state, oid);
  if (zone === 'battlefield' && c.controller !== p) return [];
  if (zone !== 'battlefield' && o.owner !== p) return [];
  if (ab.timing === 'sorcery' && !sorceryTiming(state, p)) return [];
  if (ab.limit && (o.uses[ab.i] || 0) >= ab.limit) return [];
  const cost = ab.cost || {};
  if (cost.tap && (o.tapped || isSick(state, oid))) return [];
  if (cost.removeCounter && (o.counters[cost.removeCounter.kind] || 0) < (cost.removeCounter.n || 1)) return [];
  if (cost.life && state.players[p].life <= cost.life) return [];
  if (ab.cond && !evalCond({state, you: p, source: oid}, ab.cond)) return [];
  const mana = parseCost(cost.mana || '');
  let xs = [0];
  const avail = manaSources(state, p).filter((s) => !(cost.tap && s.oid === oid));
  if (mana.x > 0) {
    const m = maxX(mana, avail, state.players[p].pool);
    if (m < 0) return [];
    xs = [];
    for (let x = m; x >= Math.max(0, m - xSpan); x--) xs.push(x);
  } else if (cost.mana && !planPayment(mana, avail, state.players[p].pool)) return [];  // the permanent's own tap cannot also pay
  const extra = extraCostChoices(state, p, cost, oid);
  if (!extra) return [];
  const srcColors = c.colors;
  const combos = targetCombos(state, arr(ab.targets), p, oid, srcColors, cap);
  if (!combos.length) return [];
  const out = [];
  for (const x of xs) for (const targets of combos) for (const sac of extra.sac) for (const discard of extra.discard) {
    const a = {t: 'act', oid, i: ab.i, targets};
    if (mana.x > 0) a.x = x;
    if (sac.length) a.sac = sac;
    if (discard.length) a.discard = discard;
    out.push(a);
    if (out.length >= cap) return out;
  }
  return out;
}

/**
 * Query. All legal actions for the pending decision. For `priority`: pass, play springs, casts, activations.
 * Other decision types list their own forms (see HANDLERS).
 *
 * @param {object} state
 * @param {{cap?: number}} [opts] - `cap` limits combinations per card (target x X x extra-cost)
 * @returns {object[]}
 */
export function legalActions(state, {cap = COMBO_CAP} = {}) {
  const pend = state.pending;
  if (!pend) return [];
  const p = pend.player;
  switch (pend.type) {
    case 'mulligan': return [{t: 'keep'}, ...(state.players[p].mulls < MAX_MULLIGANS ? [{t: 'mulligan'}] : [])];
    case 'bottom': return combinations(state.players[p].hand, pend.n, cap).map((cards) => ({t: 'bottom', cards}));
    case 'targets': return pend.combos.map((targets) => ({t: 'targets', targets}));
    case 'handsize': return combinations(state.players[p].hand, pend.n, cap).map((picks) => ({t: 'choose', picks}));
    case 'choose': return chooseActions(pend, cap);
    case 'attackers': return [...(pend.legal.some((id) => hasKw(state, id, 'reckless')) ? [] : [{t: 'attack', list: []}]), ...attackerSets(state, pend.legal, cap)];
    case 'blockers': return [{t: 'block', pairs: []}, ...blockerSets(state, pend, cap)];
    case 'order': return permutations(pend.blockers, cap).map((order) => ({t: 'order', order}));
    case 'priority': break;
    default: throw new Error('Unknown pending type ' + pend.type);
  }
  const out = [{t: 'pass'}];
  const pl = state.players[p];
  if (sorceryTiming(state, p) && pl.springsPlayed < pl.springLimit && !springRestricted(state, p)) {
    for (const oid of pl.hand) if (defOf(state.objs[oid]).type === 'spring') out.push({t: 'play', oid});
  }
  for (const oid of pl.hand) out.push(...castActions(state, p, oid, cap));
  for (const oid of pl.graveyard) {
    const d = defOf(state.objs[oid]);
    if (d.flashback) out.push(...castActions(state, p, oid, cap));
  }
  for (const oid of state.bf) {
    const c = chars(state, oid);
    if (c.controller !== p) continue;
    for (const ab of c.abilities) if (ab.type === 'activated') out.push(...actActions(state, p, oid, ab, cap));
  }
  for (const oid of [...pl.hand, ...pl.graveyard]) {
    const d = defOf(state.objs[oid]);
    for (const ab of d.abilities) if (ab.type === 'activated' && ab.zone && ab.zone !== 'battlefield') out.push(...actActions(state, p, oid, ab, cap));
  }
  return out;
}

/** Query. Actions for a pending `choose`: all pick sets (capped). */
function chooseActions(pend, cap) {
  if (pend.kind === 'yesno') return [{t: 'choose', picks: [true]}, {t: 'choose', picks: [false]}];
  if (pend.kind === 'option') return pend.options.map((_, i) => ({t: 'choose', picks: [i]}));
  const out = [];
  const min = pend.min === undefined ? 1 : pend.min;
  const max = pend.max === undefined ? min : pend.max;
  for (let k = min; k <= max; k++) for (const c of combinations(pend.options, k, cap)) out.push({t: 'choose', picks: c});
  return out.slice(0, cap);
}

/**
 * Pure function. First `cap` permutations of a list.
 *
 * @example permutations([1, 2, 3], 4) // [[1,2,3],[1,3,2],[2,1,3],[2,3,1]]
 */
export function permutations(list, cap = 24) {
  const out = [];
  const rec = (cur, rest) => {
    if (out.length >= cap) return;
    if (!rest.length) {
      out.push(cur);
      return;
    }
    for (let i = 0; i < rest.length; i++) rec([...cur, rest[i]], [...rest.slice(0, i), ...rest.slice(i + 1)]);
  };
  rec([], list);
  return out;
}

/** Command. Handles a priority action. */
function handlePriority(state, pend, a) {
  const p = pend.player;
  const pl = state.players[p];
  switch (a.t) {
    case 'pass': {
      state.passes++;
      if (state.passes >= 2) {
        if (state.stack.length) {
          resolveTop(state);
          state.passes = 0;
        } else state.sub = 'leave';
      } else state.priority = 1 - p;
      return;
    }
    case 'play': {
      const o = state.objs[a.oid];
      if (!o || o.zone !== 'hand' || o.owner !== p) throw new Error('Card is not in your hand');
      if (defOf(o).type !== 'spring') throw new Error('Not a spring');
      if (!sorceryTiming(state, p) || pl.springsPlayed >= pl.springLimit || springRestricted(state, p)) throw new Error('You cannot play a spring now');
      pl.springsPlayed++;
      log(state, `${pl.name} plays ${defOf(o).name}.`, {p});
      moveTo(state, a.oid, 'battlefield', {controller: p});
      state.passes = 0;
      state.priority = p;
      return;
    }
    case 'cast': return doCast(state, p, a);
    case 'act': return doActivate(state, p, a);
    default: throw new Error('Unknown action ' + a.t);
  }
}

/** Command. Casts a spell: validates against `castActions`, pays, and puts it on the stack. */
function doCast(state, p, a) {
  const o = state.objs[a.oid];
  if (!o) throw new Error('No such card');
  const def = defOf(o);
  a.targets = a.targets || [];
  if (!trustActions && !castActions(state, p, a.oid, 4000, Infinity).some((l) => sameCast(l, a))) throw new Error('Illegal cast of ' + def.name);
  const cost = spellCost(state, p, a.oid, {x: a.x || 0, kicked: !!a.kicked, flashback: !!a.flashback});
  const from = o.zone;
  if (!payMana(state, p, cost)) throw new Error('Cannot pay for ' + def.name);
  payExtraCosts(state, p, def.addCost, a.oid, a);
  moveTo(state, a.oid, 'stack', {noReplace: true});
  const item = {kind: 'spell', id: state.seq++, oid: a.oid, controller: p, targets: a.targets.slice(), x: a.x || 0, kicked: !!a.kicked, mode: a.mode, flashback: !!a.flashback, from};
  state.stack.push(item);
  state.players[p].cast++;
  const tn = a.targets.map((t) => (isP(t) ? state.players[pIdx(t)].name : t === null ? null : nameOf(state, t))).filter((x) => x !== null);
  log(state, `${state.players[p].name} casts ${def.name}${tn.length ? ' targeting ' + tn.join(', ') : ''}${a.x !== undefined ? ' (X=' + a.x + ')' : ''}.`, {p, kind: 'cast'});
  emit(state, {type: 'cast', oid: a.oid, player: p});
  state.passes = 0;
  state.priority = p;
  touch(state);
}

/** Pure function. Whether two cast actions are the same choice. */
function sameCast(l, a) {
  const same = (x, y) => JSON.stringify(x || null) === JSON.stringify(y || null);
  return l.oid === a.oid && same(l.targets, a.targets) && (l.mode || 0) === (a.mode || 0) && (l.x || 0) === (a.x || 0) && !!l.kicked === !!a.kicked && !!l.flashback === !!a.flashback && same(sorted(l.sac), sorted(a.sac)) && same(sorted(l.discard), sorted(a.discard));
}

const sorted = (l) => (l ? l.slice().sort((x, y) => x - y) : null);

/** Command. Pays the non-mana parts of a cost. */
function payExtraCosts(state, p, ac, srcOid, a) {
  if (!ac) return;
  if (ac.life) changeLife(state, p, -ac.life, srcOid);
  for (const id of a.sac || []) {
    log(state, `${nameOf(state, id)} is sacrificed.`, {p});
    sacrifice(state, id);
  }
  for (const id of a.discard || []) {
    log(state, `${state.players[p].name} discards ${nameOf(state, id)}.`, {p});
    moveTo(state, id, 'graveyard');
    emit(state, {type: 'discard', player: p, oid: id});
  }
}

/** Command. Activates an ability (not a mana ability): pays costs and puts it on the stack. */
function doActivate(state, p, a) {
  const o = state.objs[a.oid];
  if (!o) throw new Error('No such permanent');
  const zone = o.zone;
  const c = zone === 'battlefield' ? chars(state, a.oid) : {abilities: defOf(o).abilities, colors: defOf(o).colors, name: defOf(o).name};
  const ab = c.abilities.find((x) => x.i === a.i && x.type === 'activated');
  if (!ab) throw new Error('No such ability');
  a.targets = a.targets || [];
  if (!trustActions) {
    const legal = actActions(state, p, a.oid, ab, 4000, Infinity);
    const match = legal.find((l) => JSON.stringify(l.targets) === JSON.stringify(a.targets) && (l.x || 0) === (a.x || 0) && JSON.stringify(sorted(l.sac)) === JSON.stringify(sorted(a.sac)) && JSON.stringify(sorted(l.discard)) === JSON.stringify(sorted(a.discard)));
    if (!match) throw new Error('Illegal activation of ' + c.name);
  }
  const cost = ab.cost || {};
  if (cost.mana) {
    const mc = applyCostMods(parseCost(cost.mana), {x: a.x || 0});
    const sources = manaSources(state, p).filter((s) => !(cost.tap && s.oid === a.oid));
    if (!payMana(state, p, mc, sources)) throw new Error('Cannot pay');
  }
  if (cost.tap) o.tapped = true;
  if (cost.removeCounter) addCounters(state, a.oid, cost.removeCounter.kind, -(cost.removeCounter.n || 1));
  payExtraCosts(state, p, {life: cost.life, sac: cost.sac, discard: cost.discard}, a.oid, a);
  const srcName = c.name;
  const srcColors = c.colors.slice();
  if (cost.discardSelf) {
    moveTo(state, a.oid, 'graveyard');
    emit(state, {type: 'discard', player: p, oid: a.oid});
  }
  if (cost.sacSelf) sacrifice(state, a.oid);
  if (cost.exileSelf) moveTo(state, a.oid, 'exile', {noReplace: true});
  if (state.objs[a.oid]) o.uses[ab.i] = (o.uses[ab.i] || 0) + 1;
  const item = pushAbility(state, p, a.oid, ab, a.targets.slice(), a.x || 0, undefined, srcName);
  item.srcColors = srcColors;
  log(state, `${state.players[p].name} activates ${srcName}.`, {p, kind: 'activate'});
  state.passes = 0;
  state.priority = p;
}

// ---------------------------------------------------------------------------------------------------------------
// Combat

/**
 * Query. Creatures `p` may attack with now.
 *
 * @returns {number[]} oids
 */
export function legalAttackers(state, p) {
  return state.bf.filter((id) => {
    const o = state.objs[id];
    const c = chars(state, id);
    return c.controller === p && c.types.includes('creature') && !o.tapped && !isSick(state, id) && !hasKeyword(c.kw, 'anchor');
  });
}

/**
 * Query. Creatures `p` may block with now (before choosing which attacker).
 *
 * @returns {number[]} oids
 */
export function legalBlockers(state, p) {
  return state.bf.filter((id) => {
    const o = state.objs[id];
    const c = chars(state, id);
    return c.controller === p && c.types.includes('creature') && !o.tapped && !hasKeyword(c.kw, 'meek');
  });
}

/**
 * Query. May `blocker` block `attacker` (ignoring Pack's two-blocker rule)?
 */
export function canBlock(state, blocker, attacker) {
  const b = chars(state, blocker);
  const a = chars(state, attacker);
  if (hasKeyword(a.kw, 'slip')) return false;
  if (hasKeyword(a.kw, 'glide') && !hasKeyword(b.kw, 'glide') && !hasKeyword(b.kw, 'skywatch')) return false;
  if (hasKeyword(a.kw, 'dread') && !(b.colors.includes('A') || b.types.includes('relic'))) return false;
  for (const k of a.kw) if (k.startsWith('shield:') && b.colors.includes(k.slice(7))) return false;
  return true;
}

/** Query. Can this attacking creature be blocked by exactly this set (Pack needs two or more)? */
function blockSetOk(state, attacker, blockers) {
  const a = chars(state, attacker);
  if (hasKeyword(a.kw, 'pack') && blockers.length === 1) return false;
  return blockers.every((b) => canBlock(state, b, attacker));
}

/** Query. Candidate attack sets for the AI/legal list: none excluded; capped. */
function attackerSets(state, legal, cap) {
  const must = legal.filter((id) => hasKw(state, id, 'reckless'));
  const mustSet = new Set(must);
  const optional = legal.filter((id) => !mustSet.has(id));
  const out = [];
  const n = optional.length;
  if (n <= 6) {
    for (let mask = 0; mask < 1 << n; mask++) {
      const list = must.concat(optional.filter((_, i) => mask & (1 << i)));
      if (list.length) out.push({t: 'attack', list});
    }
  } else {
    out.push({t: 'attack', list: legal.slice()});
    for (const id of optional) out.push({t: 'attack', list: [...must, id]});
    for (let k = 2; k < n; k++) out.push({t: 'attack', list: [...must, ...optional.slice(0, k)]});
    if (must.length) out.push({t: 'attack', list: must});
  }
  const noneAllowed = !must.length;
  return noneAllowed ? out.slice(0, cap * 4) : out.slice(0, cap * 4);
}

/** Command. Handles the declare-attackers decision. */
function handleAttackers(state, pend, a) {
  if (a.t !== 'attack') throw new Error('Expected an attack declaration');
  const list = a.list;
  if (new Set(list).size !== list.length || !list.every((id) => pend.legal.includes(id))) throw new Error('Illegal attackers');
  const must = pend.legal.filter((id) => hasKw(state, id, 'reckless'));
  if (!must.every((id) => list.includes(id))) throw new Error('Reckless creatures must attack');
  state.sub = 'priority';
  if (!list.length) {
    state.skipCombat = true;
    state.sub = 'leave';
    return;
  }
  state.combat = {attackers: list.map((oid) => ({oid, blockers: [], blocked: false, order: []}))};
  for (const oid of list) {
    const o = state.objs[oid];
    if (!hasKw(state, oid, 'steady')) o.tapped = true;
    o.flags.attacked = true;
  }
  touch(state);
  log(state, `${state.players[state.active].name} attacks with ${list.map((id) => nameOf(state, id)).join(', ')}.`, {p: state.active, kind: 'attack'});
  for (const oid of list) emit(state, {type: 'attacks', oid, player: state.active});
  state.priority = state.active;
  state.passes = 0;
}

/** Command. After blockers are chosen: marks attackers that were blocked. */
function markBlocked(state) {
  if (!state.combat) return;
  for (const at of state.combat.attackers) at.blocked = at.blockers.length > 0;
}

/** Query. Candidate block assignments for the AI/legal list: none, plus every single block (capped). */
function blockerSets(state, pend, cap) {
  const out = [];
  for (const at of pend.attackers) for (const b of pend.blockers) if (canBlock(state, b, at) && blockSetOk(state, at, [b])) out.push({t: 'block', pairs: [[b, at]]});
  return out.slice(0, cap * 4);
}

/** Command. Handles the declare-blockers decision. */
function handleBlockers(state, pend, a) {
  if (a.t !== 'block') throw new Error('Expected a block declaration');
  const byAttacker = new Map();
  const used = new Set();
  for (const [b, at] of a.pairs) {
    if (!pend.blockers.includes(b) || !pend.attackers.includes(at)) throw new Error('Illegal block');
    if (used.has(b)) throw new Error('A creature can block only one attacker');
    used.add(b);
    if (!byAttacker.has(at)) byAttacker.set(at, []);
    byAttacker.get(at).push(b);
  }
  for (const [at, bs] of byAttacker) if (!blockSetOk(state, at, bs)) throw new Error(`${nameOf(state, at)} cannot be blocked that way`);
  for (const at of state.combat.attackers) {
    const bs = byAttacker.get(at.oid) || [];
    at.blockers = bs.slice();
    at.order = bs.slice();
    at.blocked = bs.length > 0;
  }
  for (const [at, bs] of byAttacker) {
    log(state, `${bs.map((b) => nameOf(state, b)).join(' and ')} block${bs.length === 1 ? 's' : ''} ${nameOf(state, at)}.`, {p: pend.player, kind: 'block'});
    for (const b of bs) emit(state, {type: 'blocks', oid: b, attacker: at, player: pend.player});
    emit(state, {type: 'blocked', oid: at, blockers: bs.slice(), player: state.active});
  }
  const multi = state.combat.attackers.filter((x) => x.blockers.length > 1);
  if (multi.length) {
    state.pendingOrder = multi.map((x) => x.oid);
    const first = state.pendingOrder.shift();
    state.pending = {type: 'order', player: state.active, attacker: first, blockers: state.combat.attackers.find((x) => x.oid === first).blockers.slice()};
    return;
  }
  state.sub = 'priority';
  state.priority = state.active;
  state.passes = 0;
}

/** Command. Handles the damage-assignment order decision for one attacker. */
function handleOrder(state, pend, a) {
  if (a.t !== 'order' || a.order.length !== pend.blockers.length || !a.order.every((b) => pend.blockers.includes(b))) throw new Error('Illegal order');
  state.combat.attackers.find((x) => x.oid === pend.attacker).order = a.order.slice();
  if (state.pendingOrder && state.pendingOrder.length) {
    const next = state.pendingOrder.shift();
    state.pending = {type: 'order', player: state.active, attacker: next, blockers: state.combat.attackers.find((x) => x.oid === next).blockers.slice()};
    return;
  }
  state.pendingOrder = null;
  state.sub = 'priority';
  state.priority = state.active;
  state.passes = 0;
}

/** Query. Does any attacker or blocker have Lance or Twin Lance (so there is a first-damage step)? */
function anyFirstStrike(state) {
  if (!state.combat) return false;
  for (const at of state.combat.attackers) {
    if (hasKw(state, at.oid, 'lance') || hasKw(state, at.oid, 'twinlance')) return true;
    for (const b of at.blockers) if (hasKw(state, b, 'lance') || hasKw(state, b, 'twinlance')) return true;
  }
  return false;
}

/**
 * Command. Deals one round of combat damage. In the first round only Lance/Twin Lance creatures deal damage; in
 * the normal round, everything else, plus Twin Lance creatures again. All damage of a round is assigned first
 * and then dealt together.
 *
 * @param {object} state
 * @param {boolean} first - first-damage round
 */
function dealCombatDamage(state, first) {
  const combat = state.combat;
  if (!combat) return;
  const deals = (id) => {
    const lance = hasKw(state, id, 'lance');
    const twin = hasKw(state, id, 'twinlance');
    return first ? lance || twin : !lance;
  };
  const hits = [];
  const defender = 1 - state.active;
  for (const at of combat.attackers) {
    const o = state.objs[at.oid];
    if (!o || o.zone !== 'battlefield') continue;
    const c = chars(state, at.oid);
    if (deals(at.oid) && c.pow > 0) {
      const venom = hasKeyword(c.kw, 'venom');
      const overrun = hasKeyword(c.kw, 'overrun');
      let left = c.pow;
      const blockers = at.order.filter((b) => state.objs[b] && state.objs[b].zone === 'battlefield');
      if (!at.blocked) hits.push([at.oid, pName(defender), left]);
      else if (!blockers.length) {
        if (overrun) hits.push([at.oid, pName(defender), left]);
      } else {
        blockers.forEach((b, i) => {
          const bc = chars(state, b);
          const bo = state.objs[b];
          const lethal = venom ? 1 : Math.max(1, bc.tou - bo.dmg);
          const last = i === blockers.length - 1;
          const give = last && !overrun ? left : Math.min(left, lethal);
          if (give > 0) hits.push([at.oid, b, give]);
          left -= give;
        });
        if (overrun && left > 0) hits.push([at.oid, pName(defender), left]);
      }
    }
    for (const b of at.blockers) {
      const bo = state.objs[b];
      if (!bo || bo.zone !== 'battlefield' || !deals(b)) continue;
      const bc = chars(state, b);
      if (bc.pow > 0) hits.push([b, at.oid, bc.pow]);
    }
  }
  for (const [src, tgt, n] of hits) {
    if (!state.objs[src]) continue;
    if (typeof tgt !== 'string' && !state.objs[tgt]) continue;
    dealDamage(state, src, tgt, n, {combat: true});
  }
  if (hits.length) log(state, `Combat damage: ${hits.map(([s, t, n]) => `${nameOf(state, s)} deals ${n} to ${isP(t) ? state.players[pIdx(t)].name : nameOf(state, t)}`).join('; ')}.`, {kind: 'damage'});
}

export {createState, STEPS, cardDef, zoneArray, bfMatching, targetOptions};
