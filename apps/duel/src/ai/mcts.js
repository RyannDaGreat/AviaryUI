/**
 * Determinized Monte-Carlo tree search (PIMC-UCT) for hidden information.
 *
 * For each of several determinizations (a guess at the cards the AI cannot see: the opponent's hand and both
 * libraries, drawn from the unseen part of each deck list) the AI grows a UCT tree whose playouts follow the
 * heuristic policy and stop after a fixed number of turns, where `evaluate` scores the position. Root statistics
 * of all determinizations are added up and the most visited action wins.
 */
import {legalActions, apply, canBlock} from '../engine/rules.js';
import {chars, defOf} from '../engine/chars.js';
import {clone, shuffle, tally, rand} from '../engine/util.js';
import {hasKeyword} from '../engine/cards.js';
import {evaluate, permanentValue} from './eval.js';
import {
  playoutStep, sensiblePriorityActions, quickScore, heuristicAttackers, heuristicBlocks, heuristicChoose, bestTargets, chooseBottom,
  shouldKeep, heuristicOrder, heuristicHandsize,
} from './policy.js';

/** UCT exploration constant (rewards are in [0, 1]). */
const EXPLORATION = 0.7;
/** Cap on playout decisions, guards against endless loops. */
const MAX_PLAYOUT_STEPS = 150;
/** At opponent nodes only this many best-scoring actions are explored (plus passing). */
const OPPONENT_WIDTH = 3;
/** At own nodes this many casting options are explored (plus passing). */
const OWN_WIDTH = 7;
/** Determinizations per decision: one per this many iterations, at least 1 and at most MAX_DETS. */
const ITERATIONS_PER_DET = 40;
const MAX_DETS = 8;

/**
 * Query. A guess of the hidden cards: returns a copy of `state` in which the opponent's hand and library and
 * the AI's own library hold a random arrangement of the cards not yet seen from the respective deck lists.
 * Throws if the card counts do not add up (that would be an engine bug).
 *
 * @param {object} state
 * @param {number} me - observer
 * @returns {object} state copy (log off)
 */
export function determinize(state, me) {
  const s = clone(state);
  s.logOn = false;
  s.log = [];
  for (const p of [0, 1]) {
    const hidden = p === me ? [...s.players[p].library] : [...s.players[p].hand, ...s.players[p].library];
    const seen = [];
    for (const id in s.objs) {
      const o = s.objs[id];
      if (o.owner !== p || o.tdef) continue;
      if (p === me ? o.zone === 'library' : o.zone === 'hand' || o.zone === 'library') continue;
      if (o.zone === 'limbo') continue;
      seen.push(o.card);
    }
    const unseen = tally(s.decks[p]);
    for (const c of seen) unseen[c] = (unseen[c] || 0) - 1;
    const pool = [];
    for (const c in unseen) {
      if (unseen[c] < 0) throw new Error('Seen more copies of ' + c + ' than the deck holds');
      for (let i = 0; i < unseen[c]; i++) pool.push(c);
    }
    if (pool.length !== hidden.length) throw new Error(`Hidden card count mismatch for player ${p}: ${pool.length} vs ${hidden.length}`);
    shuffle(s, pool);
    hidden.forEach((id, i) => {
      s.objs[id].card = pool[i];
    });
  }
  return s;
}

/**
 * Query. Candidate attack sets: none, all, each single attacker, and the heuristic choice.
 *
 * @param {object} state - pending attackers
 * @returns {number[][]}
 */
export function attackCandidates(state) {
  const legal = state.pending.legal;
  const reckless = legal.filter((id) => chars(state, id).kw.includes('reckless'));
  const sets = new Map();
  const add = (list) => {
    const l = [...new Set([...reckless, ...list])].sort((a, b) => a - b);
    sets.set(l.join(','), l);
  };
  add([]);
  add(legal);
  add(heuristicAttackers(state));
  for (const id of legal) add([id]);
  const byValue = legal.slice().sort((a, b) => permanentValue(state, b) - permanentValue(state, a));
  for (let k = 2; k < byValue.length; k++) add(byValue.slice(0, k));
  if (byValue.length > 2) add(byValue.slice(0, byValue.length - 1));
  return [...sets.values()];
}

/**
 * Query. Candidate block assignments (lists of [blocker, attacker]): none, the heuristic choice, chump-everything
 * to survive, every single useful block of the biggest attacker, and double blocks on it.
 *
 * @param {object} state - pending blockers
 * @returns {number[][][]}
 */
export function blockCandidates(state) {
  const {attackers, blockers} = state.pending;
  const sets = new Map();
  const add = (pairs) => sets.set(JSON.stringify(pairs), pairs);
  add([]);
  add(heuristicBlocks(state));
  const big = attackers.slice().sort((a, b) => chars(state, b).pow - chars(state, a).pow);
  for (const at of big.slice(0, 2)) {
    const able = blockers.filter((b) => canBlock(state, b, at));
    for (const b of able) if (!hasKeyword(chars(state, at).kw, 'pack')) add([[b, at]]);
    if (able.length >= 2) {
      const sorted = able.slice().sort((a, b) => permanentValue(state, a) - permanentValue(state, b));
      add([[sorted[0], at], [sorted[1], at]]);
      add([[sorted[sorted.length - 1], at], [sorted[sorted.length - 2], at]]);
    }
  }
  // every attacker blocked by the cheapest able creature
  const chump = [];
  const used = new Set();
  for (const at of big) {
    const b = blockers.filter((x) => !used.has(x) && canBlock(state, x, at) && !hasKeyword(chars(state, at).kw, 'pack')).sort((a, b) => permanentValue(state, a) - permanentValue(state, b))[0];
    if (b !== undefined) {
      used.add(b);
      chump.push([b, at]);
    }
  }
  if (chump.length) add(chump);
  return [...sets.values()];
}

/**
 * Query. The actions the search considers at a decision, with a prior score used to order expansion.
 *
 * @param {object} state
 * @param {number} me - the searching player (opponent nodes are narrower)
 * @returns {{a: object, prior: number}[]}
 */
export function candidates(state, me) {
  const pend = state.pending;
  const p = pend.player;
  switch (pend.type) {
    case 'mulligan': return [{a: {t: shouldKeep(state, p) ? 'keep' : 'mulligan'}, prior: 1}];
    case 'bottom': return [{a: {t: 'bottom', cards: chooseBottom(state, p, pend.n)}, prior: 1}];
    case 'attackers': return attackCandidates(state).map((list, i) => ({a: {t: 'attack', list}, prior: -i}));
    case 'blockers': return blockCandidates(state).map((pairs, i) => ({a: {t: 'block', pairs}, prior: -i}));
    case 'order': return [{a: {t: 'order', order: heuristicOrder(state, pend)}, prior: 1}];
    case 'handsize': return [{a: {t: 'choose', picks: heuristicHandsize(state, pend)}, prior: 1}];
    case 'targets': return rankedTargets(state, pend).map((targets, i) => ({a: {t: 'targets', targets}, prior: -i}));
    case 'choose':
      if (pend.kind === 'yesno') return [{a: {t: 'choose', picks: [true]}, prior: 2}, {a: {t: 'choose', picks: [false]}, prior: 1}];
      if (pend.kind === 'option') return pend.options.map((_, i) => ({a: {t: 'choose', picks: [i]}, prior: -i}));
      return [{a: {t: 'choose', picks: heuristicChoose(state, pend)}, prior: 1}];
    default: break;
  }
  const all = sensiblePriorityActions(state);
  const pass = {a: {t: 'pass'}, prior: 4.5};
  const acts = all.filter((a) => a.t !== 'pass').map((a) => ({a, prior: quickScore(state, a)}));
  const width = p === me ? OWN_WIDTH : OPPONENT_WIDTH;
  acts.sort((x, y) => y.prior - x.prior);
  const plays = acts.filter((x) => x.a.t === 'play');
  const rest = acts.filter((x) => x.a.t !== 'play');
  // one spring play is as good as another: keep one per colour set
  const seen = new Set();
  const playsUnique = plays.filter((x) => {
    const k = state.objs[x.a.oid].card;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  return [...playsUnique, ...rest.slice(0, width), pass];
}

/** Query. Target combinations for a trigger, best first, at most 4. */
function rankedTargets(state, pend) {
  const best = bestTargets(state, pend);
  const out = [best];
  for (const c of pend.combos) if (out.length < 4 && c !== best) out.push(c);
  return out;
}

const keyOf = (a) => JSON.stringify(a);

class Node {
  constructor(parent, action, key) {
    this.parent = parent;
    this.action = action;
    this.key = key;
    this.visits = 0;
    this.sum = 0; // reward for the player who chose `action`
    this.children = new Map();
    this.untried = null;
    this.mover = null;
  }
}

/**
 * Command. Runs one playout from `state` (mutated) until the horizon and returns the evaluation for `me`.
 */
function playout(state, me, horizonTurn) {
  let steps = 0;
  while (state.winner === null && state.pending && steps++ < MAX_PLAYOUT_STEPS) {
    if (state.turn >= horizonTurn && state.step === 'main1' && state.pending.type === 'priority') break;
    playoutStep(state);
  }
  return evaluate(state, me);
}

/**
 * Command. One UCT tree search on a determinized state; adds visit/reward counts to `stats` (a Map keyed by root
 * action key).
 *
 * @param {object} root - determinized state (not mutated)
 * @param {number} me
 * @param {number} iterations
 * @param {number} horizonTurns - turns to look ahead in playouts
 * @param {Map<string, {action: object, visits: number, sum: number}>} stats
 * @param {number} deadline - ms timestamp to stop at
 */
function searchOne(root, me, iterations, horizonTurns, stats, deadline) {
  const top = new Node(null, null, '');
  const rootCands = candidates(root, me);
  top.untried = rootCands.slice().sort((a, b) => b.prior - a.prior);
  top.mover = root.pending.player;
  const horizonTurn = root.turn + horizonTurns;
  for (let it = 0; it < iterations; it++) {
    if (Date.now() > deadline) break;
    const s = clone(root);
    let node = top;
    // selection and expansion
    for (;;) {
      if (s.winner !== null || !s.pending) break;
      if (node.untried === null) {
        node.mover = s.pending.player;
        node.untried = candidates(s, me).sort((a, b) => b.prior - a.prior);
      }
      if (node.untried.length) {
        const {a} = node.untried.shift();
        const child = new Node(node, a, keyOf(a));
        node.children.set(child.key, child);
        apply(s, a, {trusted: true});
        node = child;
        break;
      }
      // all expanded: UCB
      let best = null;
      let bestU = -Infinity;
      const lnN = Math.log(node.visits + 1);
      for (const ch of node.children.values()) {
        const u = ch.sum / Math.max(1, ch.visits) + EXPLORATION * Math.sqrt(lnN / Math.max(1, ch.visits));
        if (u > bestU) {
          bestU = u;
          best = ch;
        }
      }
      if (!best) break;
      apply(s, best.action, {trusted: true});
      node = best;
      if (s.turn >= horizonTurn && s.step === 'main1') break;
    }
    const v = playout(s, me, horizonTurn);
    // backpropagation: reward for the mover who chose each edge
    for (let n = node; n.parent; n = n.parent) {
      n.visits++;
      n.parent.visits += 0; // parent visits are counted when its own edge is backed up
      n.sum += n.parent.mover === me ? v : 1 - v;
    }
    top.visits++;
  }
  for (const ch of top.children.values()) {
    const e = stats.get(ch.key) || {action: ch.action, visits: 0, sum: 0};
    e.visits += ch.visits;
    e.sum += ch.sum;
    stats.set(ch.key, e);
  }
}

/**
 * Command-free query (clones internally). Chooses an action for the pending decision by determinized search.
 *
 * @param {object} state - state with a pending decision for `me`
 * @param {{iterations?: number, horizonTurns?: number, maxMs?: number, determinizations?: number}} [opts] - `determinizations` defaults to one per ITERATIONS_PER_DET iterations
 * @returns {{action: object, stats: {action: object, visits: number, value: number}[], iterations: number}}
 */
export function searchDecision(state, opts = {}) {
  const {iterations = 200, horizonTurns = 2, maxMs = 4000, determinizations} = opts;
  const me = state.pending.player;
  const rootCands = candidates(state, me);
  if (rootCands.length === 1) return {action: rootCands[0].a, stats: [{action: rootCands[0].a, visits: 0, value: 0.5}], iterations: 0, forced: true};
  const dets = determinizations || Math.max(1, Math.min(MAX_DETS, Math.round(iterations / ITERATIONS_PER_DET)));
  const per = Math.ceil(iterations / dets);
  const stats = new Map();
  const deadline = Date.now() + maxMs;
  for (let d = 0; d < dets; d++) {
    const det = determinize(state, me);
    det.rng = (state.rng + 7919 * (d + 1)) >>> 0;
    searchOne(det, me, per, horizonTurns, stats, deadline);
  }
  const list = [...stats.values()].map((e) => ({action: e.action, visits: e.visits, value: e.visits ? e.sum / e.visits : 0}));
  list.sort((a, b) => b.visits - a.visits || b.value - a.value);
  if (!list.length) return {action: rootCands[0].a, stats: [], iterations: 0};
  return {action: list[0].action, stats: list, iterations};
}

export {rand, defOf, legalActions};
