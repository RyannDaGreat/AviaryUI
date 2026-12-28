/**
 * Coaches: the guided panel for the tutorial and the puzzle. A coach is plain data: steps with a title, text and a test for
 * "done", or a puzzle goal with tests for solved and failed. Progress is worked out from the game state and the actions taken, so
 * undo and replay need no extra bookkeeping.
 */
import {defOf} from '../engine/chars.js';
import {PUZZLE_POSITION} from './positions.js';

/** Query. Whether a card of the player has arrived on the battlefield (it may have died since: a step stays done). */
const arrived = (game, p, cardId) => Object.values(game.objs).some((o) => o.owner === p && ['battlefield', 'graveyard'].includes(o.zone) && defOf(o).id === cardId);
/** Query. Whether the actions include casting a card. */
const cast = (game, actions, cardId) => actions.some((a) => a.t === 'cast' && game.objs[a.oid] && defOf(game.objs[a.oid]).id === cardId);

export const TUTORIAL = {
  id: 'tutorial',
  kind: 'steps',
  title: 'Tutorial',
  steps: [
    {title: 'Play a spring', text: 'A spring makes one energy. You may play one each turn: click a spring in your hand.', done: (g, acts) => acts.some((a) => a.t === 'play')},
    {title: 'Cast a creature', text: 'Click Spark Imp. It costs one Ember energy, and the energy is paid for you. The spell goes onto the stack, the strip in the turn track above your battlefield.', done: (g, acts) => cast(g, acts, 'ember_spark_imp')},
    {title: 'Resolve the spell', text: 'Both players must pass for the top of the stack to resolve. When you have nothing to respond with, that happens by itself and your imp arrives. When you do, press Resolve (or Space).', done: (g) => arrived(g, 0, 'ember_spark_imp')},
    {title: 'Attack', text: 'Spark Imp has Rush, so it may attack the turn it arrives. Press To combat, click the imp, then press Attack.', done: (g, acts) => acts.some((a) => a.t === 'attack' && a.list.length > 0)},
    {title: 'End the turn', text: 'Keep pressing the main button until your turn ends. The opponent plays its turn; the log shows what it does.', done: (g) => g.turn >= 3},
    {title: 'Build a board', text: 'Play your second spring and cast Hothead Imp (two energy). Creatures you cast stay for later turns, so bigger ones are worth waiting for.', done: (g) => arrived(g, 0, 'ember_hothead_imp')},
    {title: 'Burn something', text: 'Flick of Flame is an instant: cast it any time you have priority. Click it, then click the opponent\'s life or a creature as its target.', done: (g, acts) => cast(g, acts, 'ember_flick_of_flame')},
    {title: 'Win', text: 'Take the opponent\'s life, shown in its bar, from 12 to 0. When it attacks, click your creature, then the attacker, then Block.', done: (g) => g.winner === 0},
  ],
};

/** The puzzle goal. `see` is the turn the puzzle starts on: moving to another turn means the win was missed. */
export const PUZZLE = {
  id: 'puzzle',
  kind: 'puzzle',
  title: 'Puzzle',
  goal: 'Win this turn. The Rival has 8 life and two untapped blockers, and may block however it likes. You have 6 energy and five cards.',
  hint: 'Spells cannot be blocked, but you cannot afford them all. Three attackers against two blockers means one gets through: make sure it hurts, and keep four energy for after combat.',
  see: PUZZLE_POSITION.turn,
  solved: (g) => g.winner === 0,
  failed: (g, see) => g.winner === 1 || g.winner === 'draw' || g.turn !== see,
};

/** The coach of a demo, or null. */
export const COACHES = {tutorial: TUTORIAL, puzzle: PUZZLE};

/**
 * Pure function. Progress of a coach: how many leading steps are done, and the status of a puzzle.
 *
 * @param {object} coach - TUTORIAL or PUZZLE
 * @param {object} game - the state
 * @param {object[]} actions - the actions taken so far
 * @returns {{done: number, status: 'playing' | 'solved' | 'failed'}}
 *
 * @example coachProgress(PUZZLE, {winner: 0, turn: 6}, []) // {done: 0, status: 'solved'}
 * @example coachProgress(PUZZLE, {winner: null, turn: 7}, []) // {done: 0, status: 'failed'}
 */
export function coachProgress(coach, game, actions) {
  if (coach.kind === 'puzzle') return {done: 0, status: coach.solved(game) ? 'solved' : coach.failed(game, coach.see) ? 'failed' : 'playing'};
  let done = 0;
  while (done < coach.steps.length && coach.steps[done].done(game, actions)) done++;
  return {done, status: done === coach.steps.length ? 'solved' : 'playing'};
}
