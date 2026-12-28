/**
 * The card pool. Each faction file exports `CARDS`, an array of card definitions (see RULES.md, "Card data
 * format"). Importing this module registers every card once. Explicit imports (not a glob) so it runs in Node too.
 */
import {registerCards, allCards} from '../engine/cards.js';
import {CARDS as frost} from './frost.js';
import {CARDS as tide} from './tide.js';
import {CARDS as abyss} from './abyss.js';
import {CARDS as ember} from './ember.js';
import {CARDS as kelp} from './kelp.js';
import {CARDS as gold} from './gold.js';
import {CARDS as neutral} from './neutral.js';

registerCards([...frost, ...tide, ...abyss, ...ember, ...kelp, ...gold, ...neutral]);

/** All registered card definitions (normalized, frozen), excluding test cards. */
export const ALL_CARDS = allCards().filter((d) => !d.id.startsWith('t_'));
