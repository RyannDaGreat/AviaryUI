import {position as build} from '../src/engine/position.js';
import {allCards, hasCard} from '../src/engine/registry.js';
/** A harmless creature used to pad decks: "Mite" in the test pool, else the first main-deck creature registered. */
const filler = () => (hasCard('mite') ? 'mite' : allCards().find(c => c.type === 'creature' && !c.vault).id);
/** position() with filler cards in both decks so nobody decks out by accident (pass fill: null to switch it off). */
export const position = spec => build({fill: filler(), ...spec});

/** The uid of the first card with this id in a player's zone. */
export function U(g, p, id, zone) {
  const uid = g.find(p, zone, c => c.id === id)[0];
  if (uid === undefined) throw new Error(`no ${id} in player ${p} ${zone}`);
  return uid;
}
/** Index of the first menu option with this type and props, or -1. */
export function optIndex(g, type, props = {}) {
  return g.s.pending.options.findIndex(a => a.type === type && Object.entries(props).every(([k, v]) => a[k] === v));
}
export const can = (g, type, props) => g.s.pending?.type === 'menu' && optIndex(g, type, props) >= 0;
/** Takes a menu option; throws with the menu text when it is not there. */
export function take(g, type, props = {}) {
  if (g.s.pending?.type !== 'menu') throw new Error(`no menu pending: ${JSON.stringify(g.s.pending)}`);
  const i = optIndex(g, type, props);
  if (i < 0) throw new Error(`no ${type} ${JSON.stringify(props)}; options: ${g.s.pending.options.map(a => g.describe(a)).join(' | ')}`);
  g.step(i);
}
/** Answers the pending question: picks uids. */
export function pick(g, ...uids) {
  if (g.s.pending?.type !== 'ask') throw new Error(`no question pending: ${JSON.stringify(g.s.pending)}`);
  g.step(uids);
}
export const yes = g => g.step(true);
export const no = g => g.step(false);
export function pass(g) { take(g, 'pass'); }
/** Moves from the main phase through to the opponent's main phase 1 (no actions). */
export function endTurn(g) {
  take(g, 'phase', {to: 'end'});
  for (;;) {
    const pend = g.s.pending;
    if (pend?.type === 'menu' && pend.ctx === 'respond') pass(g);
    else if (pend?.type === 'ask' && /hand limit/.test(pend.title)) pick(g, ...pend.options.slice(0, pend.min));
    else break;
  }
}
export const pending = g => g.s.pending;
export const zoneIds = (g, p, zone) => g.list(p, zone).map(u => g.s.c[u].id);
