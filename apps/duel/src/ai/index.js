/**
 * The AI players. A level is a name plus a `decide(state)` function that returns `{action, why}` for the
 * decision pending in `state` (the AI is always the pending player). `why` is a plain-English explanation.
 */
import {chars, defOf} from '../engine/chars.js';
import {LEVELS, describeAction} from './describe.js';
import {evaluate} from './eval.js';
import {
  sensiblePriorityActions, simulate, heuristicAttackers, heuristicBlocks, heuristicChoose, heuristicOrder, heuristicHandsize, bestTargets,
  chooseBottom, shouldKeep, playoutStep, quickScore,
} from './policy.js';
import {searchDecision} from './mcts.js';
import {apply, legalActions} from '../engine/rules.js';
import {clone, rand} from '../engine/util.js';

/** Chance that the Easy level ignores a good play. */
const ROOKIE_MISTAKE = 0.3;
/** Difference in score (0..1) a play must beat doing nothing by, for the one-move-ahead level. */
const GREEDY_MARGIN = 0.002;

/**
 * Query. A one-move-ahead decision: the best-scoring action by simulating each and evaluating the result.
 *
 * @param {object} state
 * @param {number} margin - minimum improvement over passing to act
 * @returns {{action: object, why: string}}
 */
function greedyPriority(state, margin) {
  const me = state.pending.player;
  const acts = sensiblePriorityActions(state).filter((a) => a.t !== 'pass');
  const plays = acts.filter((a) => a.t === 'play');
  if (plays.length) {
    let best = plays[0];
    let bv = -1;
    for (const a of plays) {
      const v = evaluate(simulate(state, a), me);
      if (v > bv) {
        bv = v;
        best = a;
      }
    }
    return {action: best, why: `${describeAction(state, best)}: playing a spring.`};
  }
  const base = evaluate(simulate(state, {t: 'pass'}), me);
  let best = null;
  let bestV = base + margin;
  for (const a of acts) {
    const v = evaluate(simulate(state, a), me);
    if (v > bestV) {
      bestV = v;
      best = a;
    }
  }
  if (!best) return {action: {t: 'pass'}, why: 'Nothing improves my position, so I pass.'};
  return {action: best, why: `${describeAction(state, best)}: my position score goes from ${pct(base)} to ${pct(bestV)}.`};
}

const pct = (v) => Math.round(v * 100) + '%';

/**
 * Query. Non-priority decisions by heuristic, with a sentence of reasoning.
 */
function heuristicDecision(state) {
  const pend = state.pending;
  const p = pend.player;
  switch (pend.type) {
    case 'mulligan': {
      const keep = shouldKeep(state, p);
      const springs = state.players[p].hand.filter((id) => defOf(state.objs[id]).type === 'spring').length;
      return {action: {t: keep ? 'keep' : 'mulligan'}, why: keep ? `Keep: ${springs} springs in ${state.players[p].hand.length} cards.` : `Mulligan: ${springs} springs in ${state.players[p].hand.length} cards is too few or too many.`};
    }
    case 'bottom': return {action: {t: 'bottom', cards: chooseBottom(state, p, pend.n)}, why: 'Bottom the cards that help least.'};
    case 'attackers': {
      const list = heuristicAttackers(state);
      return {action: {t: 'attack', list}, why: list.length ? 'These attackers are safe or win the race.' : 'No attacker is safe against their blockers.'};
    }
    case 'blockers': {
      const pairs = heuristicBlocks(state);
      return {action: {t: 'block', pairs}, why: pairs.length ? 'Blocks that win trades, save life or cost little.' : 'No block is worth it.'};
    }
    case 'order': return {action: {t: 'order', order: heuristicOrder(state, pend)}, why: 'Kill the most valuable blocker first.'};
    case 'handsize': return {action: {t: 'choose', picks: heuristicHandsize(state, pend)}, why: 'Discard the cards I value least.'};
    case 'choose': return {action: {t: 'choose', picks: heuristicChoose(state, pend)}, why: 'Best option by card value.'};
    case 'targets': return {action: {t: 'targets', targets: bestTargets(state, pend)}, why: 'The most valuable target.'};
    default: throw new Error('heuristicDecision: ' + pend.type);
  }
}

/**
 * Query. Chooses an action for the pending decision at the given level.
 *
 * @param {object} state - pending decision belongs to the AI player
 * @param {string} level - key of LEVELS
 * @returns {{action: object, why: string, stats?: object[]}}
 */
export function decide(state, level) {
  const cfg = LEVELS[level];
  if (!cfg) throw new Error('Unknown AI level ' + level);
  const pend = state.pending;
  if (cfg.kind === 'rookie') {
    if (pend.type === 'priority') {
      const acts = sensiblePriorityActions(state).filter((a) => a.t !== 'pass');
      const plays = acts.filter((a) => a.t === 'play');
      if (plays.length) return {action: plays[0], why: 'Play a spring.'};
      const casts = acts.filter((a) => rand(state) > ROOKIE_MISTAKE).sort((a, b) => quickScore(state, b) - quickScore(state, a));
      if (casts.length) return {action: casts[0], why: `${describeAction(state, casts[0])}: the biggest thing I can afford.`};
      return {action: {t: 'pass'}, why: 'Nothing to do.'};
    }
    if (pend.type === 'attackers') {  // a beginner attacks without checking what the blockers can do
      const options = legalActions(state);
      const pick = options[Math.floor(rand(state) * options.length)];
      return {action: pick, why: pick.list.length ? 'Attack with whatever feels brave.' : 'I would rather not attack.'};
    }
    if (pend.type === 'blockers' && rand(state) < ROOKIE_MISTAKE) return {action: {t: 'block', pairs: []}, why: 'Forgot to block.'};
    return heuristicDecision(state);
  }
  if (cfg.kind === 'greedy') {
    if (pend.type === 'priority') return greedyPriority(state, GREEDY_MARGIN);
    return heuristicDecision(state);
  }
  const r = searchDecision(state, {iterations: cfg.iterations, horizonTurns: cfg.horizonTurns, determinizations: cfg.determinizations, maxMs: cfg.maxMs || 6000});
  const top = r.stats.slice(0, 3).map((s) => `${describeAction(state, s.action)} ${pct(s.value)} (${s.visits})`).join(' | ');
  return {action: r.action, stats: r.stats.slice(0, 5), why: r.forced ? 'Only one option.' : `${describeAction(state, r.action)}. Searched ${r.iterations} futures: ${top}`};
}

export {LEVELS as AI_LEVELS, describeAction};
