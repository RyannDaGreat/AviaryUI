/**
 * Names and descriptions the interface needs about the AI, kept apart from the search code so the page does not load it.
 */
import {defOf} from '../engine/chars.js';
import {isP, pIdx} from '../engine/query.js';

/** Play-strength settings per level. */
export const LEVELS = {
  easy: {name: 'Easy', blurb: 'Plays sensible cards but attacks at random, forgets to block, and never looks ahead.', kind: 'rookie'},
  medium: {name: 'Medium', blurb: 'Looks one move ahead and attacks and blocks with care.', kind: 'greedy'},
  hard: {name: 'Hard', blurb: 'Searches about 160 futures per decision and plays the strongest game it can.', kind: 'mcts', iterations: 160, horizonTurns: 2},
};

/**
 * Query. Readable text for an action, naming the cards.
 *
 * @param {object} state
 * @param {object} a
 * @returns {string}
 */
export function describeAction(state, a) {
  const name = (id) => (state.objs[id] ? defOf(state.objs[id]).name : '?');
  const tgt = (t) => (t === null ? 'nothing' : isP(t) ? state.players[pIdx(t)].name : name(t));
  switch (a.t) {
    case 'pass': return state.stack.length ? 'Let it resolve' : 'Pass';
    case 'play': return `Play ${name(a.oid)}`;
    case 'cast': return `Cast ${name(a.oid)}${a.targets && a.targets.length ? ' on ' + a.targets.map(tgt).join(', ') : ''}${a.x !== undefined ? ` with X=${a.x}` : ''}${a.kicked ? ' kicked' : ''}${a.flashback ? ' from the graveyard' : ''}`;
    case 'act': return `Use ${name(a.oid)}${a.targets && a.targets.length ? ' on ' + a.targets.map(tgt).join(', ') : ''}`;
    case 'attack': return a.list.length ? `Attack with ${a.list.map(name).join(', ')}` : 'Do not attack';
    case 'block': return a.pairs.length ? a.pairs.map(([b, at]) => `${name(b)} blocks ${name(at)}`).join('; ') : 'No blocks';
    case 'order': return 'Order the blockers: ' + a.order.map(name).join(', ');
    case 'keep': return 'Keep this hand';
    case 'mulligan': return 'Mulligan';
    case 'bottom': return 'Put on the bottom: ' + a.cards.map(name).join(', ');
    case 'targets': return 'Target ' + a.targets.map(tgt).join(', ');
    case 'choose': return 'Choose ' + a.picks.map((x) => (typeof x === 'number' && state.objs[x] ? name(x) : String(x))).join(', ');
    default: return a.t;
  }
}

export {LEVELS as AI_LEVELS};
