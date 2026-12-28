/**
 * Starting positions. A normal match starts from two shuffled decks; a puzzle starts from a position built by hand.
 * `initState(config)` is the only way a match gets its first state, so saving and replaying work for both.
 */
import '../cards/index.js';
import {startGame} from '../engine/game.js';
import {advance} from '../engine/rules.js';
import {createState, newObj} from '../engine/core.js';

/** Hand-built positions by id. Each takes the match config and returns a state with a pending decision. */
export const SETUPS = {};

/**
 * Command. Registers a hand-built position.
 *
 * @param {string} id
 * @param {(config: object) => object} build
 */
export function registerSetup(id, build) {
  SETUPS[id] = build;
}

/**
 * Command. Creates the state a match starts from.
 *
 * @param {{decks: string[][], seed?: number, names?: string[], first?: number, setup?: string}} config
 * @returns {object} state with the first decision pending
 */
export function initState(config) {
  if (config.setup) {
    const build = SETUPS[config.setup];
    if (!build) throw new Error('Unknown setup ' + config.setup);
    return build(config);
  }
  return startGame({decks: config.decks, seed: config.seed, names: config.names, first: config.first});
}

/**
 * Command. Builds a position from a description: both players' zones, life, the turn and step. Used for puzzles and
 * the tutorial. Zones list card ids; battlefield entries may be `{card, tapped?, counters?, sick?}`.
 *
 * @param {{names?: string[], seed?: number, turn?: number, step?: string, active?: number,
 *   players: {life?: number, hand?: string[], library?: string[], battlefield?: (string | object)[], graveyard?: string[]}[]}} spec
 * @returns {object} state, advanced to its first decision
 */
export function buildPosition(spec) {
  const state = createState({decks: [[], []], names: spec.names, seed: spec.seed || 1, first: spec.active || 0});
  state.pending = null;
  state.log.length = 0;
  state.turn = spec.turn || 3;
  state.step = spec.step || 'main1';
  state.active = spec.active || 0;
  state.priority = state.active;
  state.passes = 0;
  state.sub = 'priority';
  state.firstTurn = state.turn === 1;
  state.players.forEach((pl, p) => {
    const want = spec.players[p];
    pl.life = want.life === undefined ? pl.life : want.life;
    pl.kept = true;
    pl.drawEmpty = false;  // createState drew a hand from the empty decks
    for (const card of want.library || []) newObj(state, card, p, 'library');
    for (const card of want.hand || []) newObj(state, card, p, 'hand');
    for (const card of want.graveyard || []) newObj(state, card, p, 'graveyard');
    for (const entry of want.battlefield || []) {
      const {card, tapped = false, counters = {}, sick = false} = typeof entry === 'string' ? {card: entry} : entry;
      const oid = newObj(state, card, p, 'battlefield');
      const o = state.objs[oid];
      o.tapped = tapped;
      o.counters = {...counters};
      o.entered = sick ? state.turn : state.turn - 1;
    }
    pl.springsPlayed = 0;
  });
  state.pending = {type: 'priority', player: state.active};
  advance(state);
  return state;
}
