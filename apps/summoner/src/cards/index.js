/**
 * Loads every card file (filling the card registry) and exports the prebuilt decks.
 * Used by the app, the AI worker and the Node scripts, so it must not touch the DOM.
 */
import {deck as tidecallers} from './tidecallers.js';
import {deck as cinderkin} from './cinderkin.js';
import {deck as galeCorsairs} from './gale-corsairs.js';
import {deck as stonewardens} from './stonewardens.js';
import {deck as voltwrights} from './voltwrights.js';
import {deck as hollowCourt} from './hollow-court.js';
import {deck as verdantChoir} from './verdant-choir.js';
import {deck as lumenOrder} from './lumen-order.js';
import {deck as drakehall} from './drakehall.js';
import {deck as marrowSwarm} from './marrow-swarm.js';
import {deck as mirrorglass} from './mirrorglass.js';
import {deck as clockwork} from './clockwork.js';
import {deck as dreamers} from './dreamers.js';
import {deck as thornwood} from './thornwood.js';
import './neutral-a.js';
import './neutral-b.js';

/** The prebuilt archetype decks: {id, name, plan, blurb, main: {cardId: copies}, vault: {cardId: copies}, howToPlay}. */
export const DECKS = [tidecallers, cinderkin, galeCorsairs, stonewardens, voltwrights, hollowCourt, verdantChoir, lumenOrder, drakehall, marrowSwarm, mirrorglass, clockwork, dreamers, thornwood];

/**
 * Pure function. Expands a deck's {id: copies} maps into id lists.
 * @param {{main: Object<string, number>, vault?: Object<string, number>}} deck
 * @returns {{main: string[], vault: string[]}}
 * @example expandDeck({main: {a: 2, b: 1}, vault: {c: 1}}) // {main: ['a','a','b'], vault: ['c']}
 */
export function expandDeck(deck) {
  const expand = counts => Object.entries(counts ?? {}).flatMap(([id, n]) => Array(n).fill(id));
  return {main: expand(deck.main), vault: expand(deck.vault)};
}
