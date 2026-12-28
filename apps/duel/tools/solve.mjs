/**
 * Puzzle solver: can player 0 force a win before the current turn ends, whatever the opponent does?
 * A depth-first search over the engine's legal actions: player 0 needs one winning action, the opponent's every reply must
 * lose. Used by the puzzle test and to check a hand-built position before it ships.
 *
 * Usage: node tools/solve.mjs <puzzle id>
 */
import {createHash} from 'node:crypto';
import {legalActions, apply, canBlock} from '../src/engine/rules.js';
import {clone} from '../src/engine/util.js';
import {describeAction} from '../src/ai/describe.js';
import {initState} from '../src/game/setups.js';
import '../src/demos/positions.js';

/** State fields that do not change what can happen next (the log, counters for ordering). */
const SKIP_KEYS = new Set(['log', 'rev', 'seq', 'ts', 'stats']);

/**
 * Query. Every way the defender can block: each blocker blocks one attacker or none. `legalActions` lists only single blocks, but
 * the engine accepts any assignment, and a forced win must beat all of them.
 *
 * @param {object} state - a `blockers` decision is pending
 * @returns {object[]} block actions
 */
export function allBlocks(state) {
  const {blockers, attackers} = state.pending;
  let sets = [[]];
  for (const b of blockers) {
    const options = attackers.filter((at) => canBlock(state, b, at));
    sets = sets.flatMap((pairs) => [pairs, ...options.map((at) => [...pairs, [b, at]])]);
  }
  return sets.map((pairs) => ({t: 'block', pairs}));
}

/** Query. Whether a spell is aimed at its own caster's face: never useful in a win-this-turn search, and it widens the search a lot. */
const aimsAtSelf = (action, player) => action.t === 'cast' && action.targets.includes('P' + player);

/**
 * Query. Searches for a forced win this turn.
 *
 * @param {object} start - state with a decision pending for player 0
 * @param {{player?: number, budget?: number}} [options] - `budget` stops a runaway search (a hard technical limit: the search is exponential)
 * @returns {{win: boolean, line: object[], nodes: number, roots: number}} `roots` counts the first actions that lead to a win
 */
export function solveTurn(start, {player = 0, budget = 2_000_000} = {}) {
  const turn = start.turn;
  let nodes = 0;
  /** Results by position: reaching one position by two orders of the same plays must not be searched twice. */
  const seen = new Map();
  const keyOf = (state) => createHash('md5').update(JSON.stringify(state, (k, v) => (SKIP_KEYS.has(k) ? undefined : v))).digest('base64');  // hashed to keep the table small

  const search = (state) => {
    if (state.winner === player) return [];
    if (state.winner !== null || state.turn !== turn || !state.pending) return null;
    const key = keyOf(state);
    if (seen.has(key)) return seen.get(key);
    if (++nodes > budget) throw new Error('Puzzle search budget exceeded');
    const result = expand(state);
    seen.set(key, result);
    return result;
  };

  const expand = (state) => {
    const mine = state.pending.player === player;
    const actions = state.pending.type === 'blockers' && !mine ? allBlocks(state) : legalActions(state).filter((a) => !(mine && aimsAtSelf(a, player)));
    const ordered = mine ? [...actions.filter((a) => a.t !== 'pass'), ...actions.filter((a) => a.t === 'pass')] : actions;
    let line = null;
    for (const action of ordered) {
      const next = clone(state);
      apply(next, action, {trusted: true});
      const rest = search(next);
      if (mine && rest) return [action, ...rest];
      if (!mine && !rest) return null;
      line = line || [action, ...(rest || [])];
    }
    return mine ? null : line;
  };

  const roots = [];
  let line = null;
  for (const action of legalActions(start).filter((a) => !aimsAtSelf(a, player))) {
    const next = clone(start);
    apply(next, action, {trusted: true});
    const rest = search(next);
    if (rest) { roots.push(action); line = line || [action, ...rest]; }
  }
  return {win: roots.length > 0, line: line || [], nodes, roots: roots.length, rootActions: roots};
}

if (process.argv[1].endsWith('solve.mjs')) {
  const id = process.argv[2];
  const state = initState({setup: id, decks: [[], []]});
  const result = solveTurn(state);
  console.log(id, result.win ? 'SOLVABLE' : 'NOT solvable', `nodes=${result.nodes} winning first actions=${result.roots}`);
  const replay = clone(state);
  for (const action of result.line) {
    console.log('  ' + describeAction(replay, action));
    apply(replay, action, {trusted: true});
  }
}
