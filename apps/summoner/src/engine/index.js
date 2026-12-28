/** Public engine API. Import cards first (src/cards/index.js) so the registry is filled. */
import {Game} from './game.js';
import './flow.js';
export {Game, RULES, PHASES, FIELD, NeedAnswer} from './game.js';
export {defineCard, CARD, allCards, hasCard, slug, ELEMENTS, KINDS, TYPES, SUBS} from './registry.js';
export {canSum, subsets, assign, other} from './util.js';
export default Game;
