/**
 * Heuristic decision policy: fast rules for every kind of decision. It is the playout policy inside the tree
 * search and the whole brain of the greedy baseline (which adds a 1-ply look-ahead on top).
 */
import {chars, defOf, hasKw} from '../engine/chars.js';
import {legalActions, apply, legalAttackers, canBlock, legalBlockers} from '../engine/rules.js';
import {clone, rand} from '../engine/util.js';
import {hasKeyword} from '../engine/cards.js';
import {cardValue, permanentValue, evaluate, polarityOf, polarityOfOps, targetsSensible} from './eval.js';

/** Springs in an opening hand (of 7) that are good enough to keep. */
const KEEP_SPRINGS_MIN = 2;
const KEEP_SPRINGS_MAX = 5;
/** Chance (0..1) that a playout step skips a casting option, so playouts are not all identical. */
const PLAYOUT_SKIP = 0.08;
/** Life under which the AI stops trading and starts chump blocking. */
const PANIC_LIFE = 8;
/** Cap on enumerated actions per card inside playouts (speed). */
const PLAYOUT_CAP = 12;
/** Steps allowed while settling a simulated stack (guards against loops). */
const SETTLE_STEPS = 40;

/**
 * Query. The acting player's sensible priority actions: legal actions minus nonsense targets.
 *
 * @param {object} state
 * @param {number} cap - combinations per card
 * @returns {object[]}
 */
export function sensiblePriorityActions(state, cap = PLAYOUT_CAP) {
  const p = state.pending.player;
  const out = [];
  for (const a of legalActions(state, {cap})) {
    if (a.t === 'cast') {
      const o = state.objs[a.oid];
      const pol = polarityOf(defOf(o), {kind: 'spell', mode: a.mode});
      if (!targetsSensible(state, p, a.targets, pol)) continue;
    } else if (a.t === 'act') {
      const c = chars(state, a.oid);
      const ab = c.abilities.find((x) => x.i === a.i);
      if (ab && ab.targets && !targetsSensible(state, p, a.targets, polarityOf(defOf(state.objs[a.oid]), {kind: 'ability', ab}))) continue;
    }
    out.push(a);
  }
  return out;
}

/**
 * Query. Does the action tap or spend something the AI wants to keep (heuristic skip list)? Sacrifice costs of
 * valuable permanents are avoided.
 */
function costsTooMuch(state, a, p) {
  if (a.sac && a.sac.some((id) => permanentValue(state, id) > 1.6)) return true;
  if (a.t === 'act' && a.sac) return true;
  return false;
}

/**
 * Query. Quick score for a priority action: bigger is better.
 *
 * @param {object} state
 * @param {object} a - cast / act / play action
 * @returns {number}
 */
export function quickScore(state, a) {
  if (a.t === 'play') return 100;
  const o = state.objs[a.oid];
  const def = defOf(o);
  if (a.t === 'cast') {
    const base = def.type === 'creature' ? 6 : def.type === 'enchantment' || def.type === 'relic' ? 4 : 3;
    return base + def.cmc + (a.kicked ? 1 : 0) + (a.x || 0) * 0.5 + (a.flashback ? -1 : 0);
  }
  return 2 + (a.x || 0) * 0.2;
}

/** Query. Total power of opponent creatures that could attack next turn, ignoring blockers. */
function threatPower(state, p) {
  let t = 0;
  for (const id of state.bf) {
    const c = chars(state, id);
    if (c.controller !== p && c.types.includes('creature') && !hasKeyword(c.kw, 'anchor')) t += Math.max(0, c.pow);
  }
  return t;
}

/**
 * Query. The attack set the heuristic prefers. Creatures attack when no untapped enemy blocker can kill them,
 * when they are evasive, or when everything together is lethal; enough defenders stay home when racing is bad.
 *
 * @param {object} state - with a pending `attackers` decision
 * @returns {number[]} oids
 */
export function heuristicAttackers(state) {
  const p = state.pending.player;
  const legal = state.pending.legal;
  const opp = 1 - p;
  const blockers = state.bf.filter((id) => {
    const c = chars(state, id);
    return c.controller === opp && c.types.includes('creature') && !state.objs[id].tapped && !hasKeyword(c.kw, 'meek');
  });
  const oppLife = state.players[opp].life;
  const myLife = state.players[p].life;
  const mine = legal.map((id) => ({id, c: chars(state, id), v: permanentValue(state, id)}));
  const total = mine.reduce((s, m) => s + Math.max(0, m.c.pow), 0);
  const reckless = legal.filter((id) => hasKw(state, id, 'reckless'));
  if (total >= oppLife && blockers.length <= 1) return legal.slice();
  const safe = [];
  for (const m of mine) {
    if (m.c.pow <= 0) continue;
    const able = blockers.filter((b) => canBlock(state, b, m.id));
    if (!able.length) {
      safe.push(m);
      continue;
    }
    const venomCount = hasKeyword(m.c.kw, 'venom');
    const dies = able.some((b) => {
      const bc = chars(state, b);
      return bc.pow >= m.c.tou || hasKeyword(bc.kw, 'venom');
    }) && !hasKeyword(m.c.kw, 'permafrost');
    const first = hasKeyword(m.c.kw, 'lance') || hasKeyword(m.c.kw, 'twinlance');
    const kills = able.every((b) => m.c.pow >= chars(state, b).tou || venomCount);
    if (!dies || (first && able.every((b) => m.c.pow >= chars(state, b).tou)) || kills) {
      if (!dies || kills) safe.push(m);
      continue;
    }
    // risky: attack only when the trade is worth it and we are ahead
    const best = able.reduce((x, b) => Math.max(x, permanentValue(state, b)), 0);
    if (m.v <= best * 0.8 && oppLife <= total + 3) safe.push(m);
  }
  let attackers = safe.map((m) => m.id);
  // keep defenders back if the opponent could kill us on the swing back
  const enemyPower = threatPower(state, p);
  const stayHome = mine.filter((m) => !attackers.includes(m.id));
  const remainingBlockers = stayHome.length;
  if (enemyPower >= myLife && remainingBlockers === 0 && attackers.length && total < oppLife) {
    const keep = safe.slice().sort((a, b) => a.v - b.v)[0];
    if (keep && attackers.length > 1) attackers = attackers.filter((id) => id !== keep.id);
  }
  for (const id of reckless) if (!attackers.includes(id)) attackers.push(id);
  return attackers;
}

/**
 * Query. Chosen blocks as [blocker, attacker] pairs.
 *
 * @param {object} state - with a pending `blockers` decision
 * @returns {number[][]}
 */
export function heuristicBlocks(state) {
  const p = state.pending.player;
  const attackers = state.pending.attackers.map((id) => ({id, c: chars(state, id)})).sort((a, b) => b.c.pow - a.c.pow);
  const free = state.pending.blockers.map((id) => ({id, c: chars(state, id), v: permanentValue(state, id)}));
  const pairs = [];
  const myLife = state.players[p].life;
  const incoming = attackers.reduce((s, a) => s + Math.max(0, a.c.pow), 0);
  let unblockedDamage = incoming;
  const used = new Set();
  const lethalDanger = incoming >= myLife;
  const pickBlocker = (a) => {
    const usable = free.filter((b) => !used.has(b.id) && canBlock(state, b.id, a.id));
    if (!usable.length) return null;
    const killsIt = (b) => b.c.pow >= a.c.tou || hasKeyword(b.c.kw, 'venom');
    const survives = (b) => a.c.pow < b.c.tou && !hasKeyword(a.c.kw, 'venom') || hasKeyword(b.c.kw, 'permafrost');
    const safeKill = usable.filter((b) => killsIt(b) && survives(b)).sort((x, y) => x.v - y.v)[0];
    if (safeKill) return safeKill;
    const safe = usable.filter((b) => survives(b)).sort((x, y) => x.v - y.v)[0];
    if (safe) return safe;
    const av = permanentValue(state, a.id);
    const trade = usable.filter((b) => killsIt(b) && b.v <= av * 1.1).sort((x, y) => x.v - y.v)[0];
    if (trade) return trade;
    if (lethalDanger || myLife - unblockedDamage < PANIC_LIFE) return usable.sort((x, y) => x.v - y.v)[0];
    return null;
  };
  for (const a of attackers) {
    if (hasKeyword(a.c.kw, 'pack')) {
      const usable = free.filter((b) => !used.has(b.id) && canBlock(state, b.id, a.id)).sort((x, y) => x.v - y.v);
      if (usable.length >= 2 && (lethalDanger || myLife - unblockedDamage < PANIC_LIFE)) {
        for (const b of usable.slice(0, 2)) {
          used.add(b.id);
          pairs.push([b.id, a.id]);
        }
        unblockedDamage -= a.c.pow;
      }
      continue;
    }
    const b = pickBlocker(a);
    if (b) {
      used.add(b.id);
      pairs.push([b.id, a.id]);
      unblockedDamage -= a.c.pow;
    }
  }
  return pairs;
}

/**
 * Query. Which cards of a 7-card opening hand to keep: springs between 2 and 5.
 *
 * @param {object} state
 * @param {number} p
 * @returns {boolean} true = keep
 */
export function shouldKeep(state, p) {
  const hand = state.players[p].hand;
  const springs = hand.filter((id) => defOf(state.objs[id]).type === 'spring').length;
  const n = hand.length;
  if (state.players[p].mulls >= 2) return true;
  return springs >= KEEP_SPRINGS_MIN - (7 - n > 1 ? 1 : 0) && springs <= KEEP_SPRINGS_MAX + (7 - n);
}

/**
 * Query. Cards to put on the bottom after a mulligan: surplus springs first, then the least valuable.
 *
 * @returns {number[]}
 */
export function chooseBottom(state, p, n) {
  const hand = state.players[p].hand.slice();
  const springs = hand.filter((id) => defOf(state.objs[id]).type === 'spring');
  const keepSprings = Math.min(springs.length, 3);
  const scored = hand.map((id) => {
    const d = defOf(state.objs[id]);
    let v = cardValue(d);
    if (d.type === 'spring') v = springs.indexOf(id) < keepSprings ? 5 : 0.2;
    else if (d.cmc >= 6) v -= 1;
    return {id, v};
  });
  return scored.sort((a, b) => a.v - b.v).slice(0, n).map((x) => x.id);
}

/**
 * Query. Picks for a `choose` decision, by heuristic.
 *
 * @param {object} state
 * @param {object} pend - pending choose
 * @returns {any[]} picks
 */
export function heuristicChoose(state, pend) {
  const p = pend.player;
  if (pend.kind === 'yesno') return [true];
  if (pend.kind === 'option') return [0];
  const opts = pend.options;
  const min = pend.min === undefined ? 1 : pend.min;
  const max = pend.max === undefined ? min : pend.max;
  const own = (id) => state.objs[id] && (state.objs[id].zone === 'battlefield' ? chars(state, id).controller === p : state.objs[id].owner === p);
  const valueOf = (id) => {
    const o = state.objs[id];
    return o.zone === 'battlefield' ? permanentValue(state, id) : cardValue(defOf(o));
  };
  const prompt = (pend.prompt || '').toLowerCase();
  if (prompt.startsWith('scry')) {
    // bottom cards we do not want: springs when we have plenty, very expensive cards when short on springs
    const springs = state.bf.filter((id) => chars(state, id).controller === p && chars(state, id).types.includes('spring')).length;
    const bottom = opts.filter((id) => {
      const d = defOf(state.objs[id]);
      return d.type === 'spring' ? springs >= 5 : d.cmc > springs + 3;
    });
    return bottom.slice(0, max);
  }
  const ascending = opts.slice().sort((a, b) => valueOf(a) - valueOf(b));
  const losing = prompt.startsWith('discard') || prompt.startsWith('sacrifice');
  // our own cards we must give up: the cheapest first; anything else (taking a card, choosing the opponent's
  // discard) the most valuable first
  const ordered = losing && own(opts[0]) ? ascending : ascending.slice().reverse();
  const want = losing ? min : Math.max(min, Math.min(max, opts.length));
  return ordered.slice(0, want);
}

/**
 * Query. The best damage-assignment order of blockers: the ones we can kill most cheaply and that are most valuable first.
 */
export function heuristicOrder(state, pend) {
  return pend.blockers.slice().sort((a, b) => permanentValue(state, b) / Math.max(1, chars(state, b).tou) - permanentValue(state, a) / Math.max(1, chars(state, a).tou));
}

/**
 * Command. Plays a fast heuristic playout decision on `state` (mutates it). Used by tree-search playouts.
 *
 * @param {object} state
 */
export function playoutStep(state) {
  const pend = state.pending;
  const p = pend.player;
  switch (pend.type) {
    case 'mulligan': return apply(state, {t: shouldKeep(state, p) ? 'keep' : 'mulligan'}, {trusted: true});
    case 'bottom': return apply(state, {t: 'bottom', cards: chooseBottom(state, p, pend.n)}, {trusted: true});
    case 'attackers': return apply(state, {t: 'attack', list: heuristicAttackers(state)}, {trusted: true});
    case 'blockers': return apply(state, {t: 'block', pairs: heuristicBlocks(state)}, {trusted: true});
    case 'order': return apply(state, {t: 'order', order: heuristicOrder(state, pend)}, {trusted: true});
    case 'handsize': return apply(state, {t: 'choose', picks: heuristicHandsize(state, pend)}, {trusted: true});
    case 'choose': return apply(state, {t: 'choose', picks: heuristicChoose(state, pend)}, {trusted: true});
    case 'targets': return apply(state, {t: 'targets', targets: bestTargets(state, pend)}, {trusted: true});
    case 'priority': break;
    default: throw new Error('playoutStep: unknown pending ' + pend.type);
  }
  const acts = sensiblePriorityActions(state);
  let best = null;
  let bestScore = -Infinity;
  for (const a of acts) {
    if (a.t === 'pass') continue;
    if (costsTooMuch(state, a, p)) continue;
    if (state.stack.length && state.stack[state.stack.length - 1].controller === p && a.t !== 'play') continue; // do not pile onto my own spell
    let sc = quickScore(state, a);
    if (a.t === 'cast' && defOf(state.objs[a.oid]).type === 'instant' && state.active !== p) sc -= 1;
    if (rand(state) < PLAYOUT_SKIP && a.t !== 'play') continue;
    if (sc > bestScore) {
      bestScore = sc;
      best = a;
    }
  }
  apply(state, best || {t: 'pass'}, {trusted: true});
}

/** Query. Cards to discard at hand size: lowest value first. */
export function heuristicHandsize(state, pend) {
  const hand = state.players[pend.player].hand.slice();
  return hand.sort((a, b) => cardValue(defOf(state.objs[a])) - cardValue(defOf(state.objs[b]))).slice(0, pend.n);
}

/**
 * Query. Picks a combo for a trigger-target decision: the first sensible combination ranked by target value.
 */
export function bestTargets(state, pend) {
  const p = pend.player;
  const pol = polarityOfAb(state, pend);
  const sensible = pend.combos.filter((c) => targetsSensible(state, p, c, pol));
  const pool = sensible.length ? sensible : pend.combos;
  let best = pool[0];
  let bestV = -Infinity;
  for (const c of pool) {
    let v = 0;
    for (const t of c) {
      if (t === null) continue;
      if (typeof t === 'string') v += +t.slice(1) === p ? 0 : 1.2;
      else v += state.objs[t].zone === 'battlefield' ? permanentValue(state, t) : cardValue(defOf(state.objs[t]));
    }
    if (v > bestV) {
      bestV = v;
      best = c;
    }
  }
  return best;
}

/** Query. Polarity of a pending trigger's targets. */
function polarityOfAb(state, pend) {
  return polarityOfAbility(pend.ab);
}

/** Query. Polarity list for an ability object. */
function polarityOfAbility(ab) {
  return polarityOfOps(ab.effect || [], (ab.targets || []).length);
}

/**
 * Query. Copy of the state after `action`, with the stack settled by both players passing and simple decisions
 * answered by the policy. Used for 1-ply look-ahead.
 *
 * @param {object} state
 * @param {object} action
 * @returns {object} new state (log off)
 */
export function simulate(state, action) {
  const s = clone(state);
  s.logOn = false;
  s.log = [];
  apply(s, action, {trusted: true});
  settle(s, 0);
  return s;
}

/**
 * Command. Passes priority until the stack is empty (or something other than a priority decision with a stack
 * appears), answering choices with the policy.
 *
 * @param {object} s - mutated
 * @param {number} minStack - stack size to settle down to
 */
export function settle(s, minStack) {
  let guard = 0;
  while (s.winner === null && s.pending && guard++ < SETTLE_STEPS) {
    const t = s.pending.type;
    if (t === 'priority') {
      if (s.stack.length <= minStack) return;
      apply(s, {t: 'pass'}, {trusted: true});
    } else if (t === 'choose' || t === 'targets' || t === 'order' || t === 'handsize') playoutStep(s);
    else return;
  }
}

export {legalAttackers, legalBlockers, evaluate};
