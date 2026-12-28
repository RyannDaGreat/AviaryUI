/**
 * Hand-built positions for the tutorial and the puzzle. Each is registered as a setup, so a match that starts from one saves
 * and replays like any other. Zones list card ids; see `buildPosition` in `../game/setups.js`.
 */
import {registerSetup, buildPosition} from '../game/setups.js';

const FILLER = 'spring_E';
const library = (n) => Array(n).fill(FILLER);

/** The tutorial: you go first with a short, fixed hand; the opponent has a small board to practise against. */
export const TUTORIAL_POSITION = {
  names: ['You', 'Coach AI'],
  seed: 11,
  turn: 1,
  step: 'main1',
  active: 0,
  players: [
    {life: 20, hand: ['spring_E', 'spring_E', 'spring_E', 'spring_E', 'ember_spark_imp', 'ember_hothead_imp', 'ember_flick_of_flame'], library: library(20)},
    {life: 12, hand: ['spring_E', 'spring_E', 'spring_E', 'ember_brazen_fox', 'ember_scorch_imp'], library: library(20)},
  ],
};

/**
 * The puzzle: win this turn against any blocks. The solution (see `tests/puzzle.test.js`): Flick of Flame to the face, pump
 * Matchstick Fox once so every attacker has 2 power, attack with all three, one gets through, Lava Surge after combat.
 * `node tools/solve.mjs puzzle` finds it by search; with 9 life instead of 8 the search finds no win.
 */
export const PUZZLE_POSITION = {
  names: ['You', 'Rival'],
  seed: 5,
  turn: 6,
  step: 'main1',
  active: 0,
  players: [
    {
      life: 20,
      hand: ['ember_battle_frenzy', 'ember_cinderblade', 'ember_flick_of_flame', 'ember_lava_surge', 'ember_rockhopper_rally'],
      library: library(10),
      battlefield: ['spring_E', 'spring_E', 'spring_E', 'spring_E', 'spring_E', 'spring_E', 'ember_rockhopper_recruit', 'ember_hothead_imp', 'ember_matchstick_fox'],
    },
    {life: 8, hand: [], library: library(10), battlefield: ['ember_brazen_fox', 'ember_magma_brute']},
  ],
};

registerSetup('tutorial', () => buildPosition(TUTORIAL_POSITION));
registerSetup('puzzle', () => buildPosition(PUZZLE_POSITION));
