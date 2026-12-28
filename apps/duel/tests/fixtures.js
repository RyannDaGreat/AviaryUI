/**
 * Test-only cards (ids start with `t_`) and helpers for building rules scenarios. They are independent of the
 * real card pool so rules tests stay stable when the pool changes.
 */
import {registerCards, hasCard} from '../src/engine/cards.js';
import {startGame} from '../src/engine/game.js';
import {apply, legalActions} from '../src/engine/rules.js';
import {newObj, moveTo, createToken, touch} from '../src/engine/core.js';
import {defOf, chars} from '../src/engine/chars.js';
import {normalizeDef} from '../src/engine/cards.js';

const spring = (id, c) => ({id, name: 'Test Spring ' + c, type: 'spring', produces: [c], faction: c});
const creature = (id, cost, pow, tou, extra = {}) => ({id, name: id.slice(2), type: 'creature', cost, pow, tou, faction: 'E', ...extra});

export const TEST_CARDS = [
  spring('t_spF', 'F'), spring('t_spT', 'T'), spring('t_spA', 'A'), spring('t_spE', 'E'), spring('t_spK', 'K'),
  {id: 't_spTapped', name: 'Slow Spring', type: 'spring', produces: ['E'], enters: {tapped: true}},
  creature('t_bear', '1E', 2, 2),
  creature('t_cub', 'E', 1, 1),
  creature('t_giant', '4E', 5, 5),
  creature('t_hasty', '1E', 2, 1, {kw: ['rush']}),
  creature('t_flyer', '2T', 2, 2, {kw: ['glide']}),
  creature('t_reach', '1K', 1, 3, {kw: ['skywatch']}),
  creature('t_lancer', '1F', 2, 2, {kw: ['lance']}),
  creature('t_twin', '2F', 2, 2, {kw: ['twinlance']}),
  creature('t_crusher', '3K', 3, 3, {kw: ['overrun']}),
  creature('t_venom', '1A', 1, 1, {kw: ['venom']}),
  creature('t_warm', '1F', 2, 2, {kw: ['warmth']}),
  creature('t_pack', '2E', 3, 2, {kw: ['pack']}),
  creature('t_wall', '1F', 0, 4, {kw: ['anchor']}),
  creature('t_vig', '2F', 2, 3, {kw: ['steady']}),
  creature('t_veil', '2T', 2, 2, {kw: ['veil']}),
  creature('t_frozen', '3F', 3, 3, {kw: ['permafrost']}),
  creature('t_shieldE', '2F', 2, 2, {kw: ['shield:E']}),
  creature('t_scorcher', '3E', 2, 2, {kw: ['scorch:2']}),
  creature('t_sprout', '2K', 1, 1, {kw: ['sprout:2']}),
  creature('t_siphon', '3A', 2, 2, {kw: ['siphon:2']}),
  creature('t_frenzy', '1E', 2, 2, {kw: ['frenzy:2']}),
  creature('t_reckless', '1E', 3, 1, {kw: ['reckless']}),
  creature('t_unique', '2A', 2, 2, {unique: true}),
  {id: 't_lord', name: 'Lord', type: 'creature', cost: '2F', pow: 2, tou: 2, faction: 'F', subtypes: ['Penguin'], abilities: [{type: 'static', affects: {type: 'creature', controller: 'you', other: true}, pow: 1, tou: 1}]},
  {id: 't_flyGiver', name: 'Wing Giver', type: 'creature', cost: '2T', pow: 1, tou: 1, faction: 'T', abilities: [{type: 'static', affects: {type: 'creature', controller: 'you', other: true}, kw: ['glide']}]},
  {id: 't_dieDraw', name: 'Die Draw', type: 'creature', cost: '2A', pow: 1, tou: 1, faction: 'A', abilities: [{type: 'trigger', on: 'dies', effect: [{op: 'draw', who: 'you', n: 1}]}]},
  {id: 't_etbDraw', name: 'Etb Draw', type: 'creature', cost: '2T', pow: 1, tou: 1, faction: 'T', abilities: [{type: 'trigger', on: 'etb', effect: [{op: 'draw', who: 'you', n: 1}]}]},
  {id: 't_watcher', name: 'Watcher', type: 'creature', cost: '2A', pow: 1, tou: 1, faction: 'A', abilities: [{type: 'trigger', on: 'dies', subject: {type: 'creature', controller: 'you', other: true}, effect: [{op: 'gain', who: 'you', n: 1}]}]},
  {id: 't_tapper', name: 'Tapper', type: 'creature', cost: '1F', pow: 1, tou: 1, faction: 'F', abilities: [{type: 'activated', cost: {tap: true}, targets: [{what: 'creature', filter: {controller: 'opp'}}], effect: [{op: 'tap', sel: 't0'}]}]},
  {id: 't_pinger', name: 'Pinger', type: 'creature', cost: '2E', pow: 1, tou: 1, faction: 'E', abilities: [{type: 'activated', cost: {mana: 'E', tap: true}, targets: [{what: 'any'}], effect: [{op: 'damage', to: 't0', n: 1}]}]},
  {id: 't_sacrifice', name: 'Fodder', type: 'creature', cost: '1A', pow: 1, tou: 1, faction: 'A', abilities: [{type: 'activated', cost: {sacSelf: true}, effect: [{op: 'draw', who: 'you', n: 1}]}]},
  {id: 't_mana', name: 'Mana Relic', type: 'relic', cost: '2', faction: 'N', abilities: [{type: 'mana', produces: ['F', 'T', 'A', 'E', 'K'], tap: true}]},
  {id: 't_bolt', name: 'Bolt', type: 'instant', cost: 'E', faction: 'E', targets: [{what: 'any'}], effect: [{op: 'damage', to: 't0', n: 3}]},
  {id: 't_fireball', name: 'Fireball', type: 'ritual', cost: 'XE', faction: 'E', targets: [{what: 'any'}], effect: [{op: 'damage', to: 't0', n: {x: 1}}]},
  {id: 't_wrath', name: 'Wrath', type: 'ritual', cost: '3A', faction: 'A', effect: [{op: 'destroy', sel: {all: {type: 'creature'}}}]},
  {id: 't_pump', name: 'Pump', type: 'instant', cost: 'K', faction: 'K', targets: [{what: 'creature'}], effect: [{op: 'pump', to: 't0', pow: 3, tou: 3}]},
  {id: 't_counter', name: 'Negate', type: 'instant', cost: '1T', faction: 'T', targets: [{what: 'spell'}], effect: [{op: 'counter', sel: 't0'}]},
  {id: 't_draw2', name: 'Draw Two', type: 'ritual', cost: '2T', faction: 'T', effect: [{op: 'draw', who: 'you', n: 2}]},
  {id: 't_discard', name: 'Mind Rot', type: 'ritual', cost: '1A', faction: 'A', effect: [{op: 'discard', who: 'opp', n: 1}]},
  {id: 't_edict', name: 'Edict', type: 'ritual', cost: '2A', faction: 'A', effect: [{op: 'sacrifice', who: 'opp', filter: {type: 'creature'}, n: 1}]},
  {id: 't_steal', name: 'Mind Seize', type: 'ritual', cost: '3T', faction: 'T', targets: [{what: 'creature', filter: {controller: 'opp'}}], effect: [{op: 'control', sel: 't0', until: 'eot'}, {op: 'untap', sel: 't0'}, {op: 'continuous', sel: 't0', kw: ['rush'], until: 'eot'}]},
  {id: 't_bounce', name: 'Bounce', type: 'instant', cost: '1T', faction: 'T', targets: [{what: 'creature'}], effect: [{op: 'bounce', sel: 't0'}]},
  {id: 't_reanimate', name: 'Raise', type: 'ritual', cost: '2A', faction: 'A', targets: [{what: 'gy', filter: {type: 'creature'}, owner: 'you'}], effect: [{op: 'return', sel: 't0', zone: 'battlefield'}]},
  {id: 't_tokens', name: 'Chicks', type: 'ritual', cost: '2F', faction: 'F', effect: [{op: 'token', who: 'you', n: 3, token: {name: 'Chick', pow: 1, tou: 1, colors: ['F'], subtypes: ['Penguin']}}]},
  {id: 't_scry', name: 'Peer', type: 'ritual', cost: 'T', faction: 'T', effect: [{op: 'scry', n: 2}, {op: 'draw', who: 'you', n: 1}]},
  {id: 't_modal', name: 'Either Or', type: 'instant', cost: '1E', faction: 'E', modes: [{label: 'Bolt', targets: [{what: 'any'}], effect: [{op: 'damage', to: 't0', n: 2}]}, {label: 'Gain', effect: [{op: 'gain', who: 'you', n: 4}]}]},
  {id: 't_kicker', name: 'Kicked Bolt', type: 'instant', cost: '1E', faction: 'E', kicker: {cost: '2'}, targets: [{what: 'any'}], effect: [{op: 'damage', to: 't0', n: {kicked: [2, 5]}}]},
  {id: 't_flash', name: 'Flashback Bolt', type: 'instant', cost: '1E', faction: 'E', flashback: '4E', targets: [{what: 'any'}], effect: [{op: 'damage', to: 't0', n: 2}]},
  {id: 't_snap', name: 'Snap Bear', type: 'creature', cost: '2E', pow: 3, tou: 3, faction: 'E', kw: ['snap']},
  {id: 't_xcost', name: 'X Bear', type: 'creature', cost: 'XK', pow: 0, tou: 0, faction: 'K', abilities: []},
  {id: 't_aura', name: 'Fur Coat', type: 'enchantment', subtypes: ['Aura'], cost: '1F', faction: 'F', attach: {what: 'creature'}, abilities: [{type: 'static', affects: 'attached', pow: 2, tou: 2}]},
  {id: 't_anthem', name: 'Anthem', type: 'enchantment', cost: '2F', faction: 'F', abilities: [{type: 'static', affects: {type: 'creature', controller: 'you'}, pow: 1, tou: 1}]},
  {id: 't_costcut', name: 'Cost Cut', type: 'enchantment', cost: '1T', faction: 'T', abilities: [{type: 'costmod', who: 'you', filter: {type: 'creature'}, reduce: 1}]},
  {id: 't_tax', name: 'Tax', type: 'enchantment', cost: '2A', faction: 'A', abilities: [{type: 'costmod', who: 'opp', filter: {}, add: 1}]},
  {id: 't_prevent', name: 'Fog Bank', type: 'enchantment', cost: '1F', faction: 'F', abilities: [{type: 'replace', event: 'damage', who: 'you', prevent: true}]},
  {id: 't_halve', name: 'Dampener', type: 'enchantment', cost: '1F', faction: 'F', abilities: [{type: 'replace', event: 'damage', who: 'you', halve: true}]},
  {id: 't_rip', name: 'Exile Ward', type: 'enchantment', cost: '1A', faction: 'A', abilities: [{type: 'replace', event: 'dies', subject: {type: 'creature'}, exile: true}]},
  {id: 't_gear', name: 'Test Spear', type: 'relic', subtypes: ['Gear'], cost: '1', faction: 'N', abilities: [{type: 'static', affects: 'attached', pow: 2, tou: 0}, {type: 'activated', timing: 'sorcery', cost: {mana: '1'}, targets: [{what: 'creature', filter: {controller: 'you'}}], effect: [{op: 'attach', sel: 'self', to: 't0'}]}]},
  {id: 't_upkeep', name: 'Upkeeper', type: 'enchantment', cost: '1T', faction: 'T', abilities: [{type: 'trigger', on: 'step', step: 'upkeep', whose: 'you', effect: [{op: 'gain', who: 'you', n: 1}]}]},
  {id: 't_cast', name: 'Cast Watcher', type: 'enchantment', cost: '1T', faction: 'T', abilities: [{type: 'trigger', on: 'cast', who: 'you', effect: [{op: 'draw', who: 'you', n: 1}]}]},
  {id: 't_type', name: 'Type Changer', type: 'enchantment', cost: '1T', faction: 'T', abilities: [{type: 'static', affects: {type: 'creature'}, addSubtypes: ['Penguin'], layer: 'type'}]},
  {id: 't_penguinBuff', name: 'Penguin Fan', type: 'enchantment', cost: '1F', faction: 'F', abilities: [{type: 'static', affects: {sub: 'Penguin'}, pow: 2, tou: 2}]},
  {id: 't_blank', name: 'Blanker', type: 'enchantment', cost: '2T', faction: 'T', abilities: [{type: 'static', affects: {type: 'creature'}, lose: true}]},
  {id: 't_setpt', name: 'Setter', type: 'enchantment', cost: '2T', faction: 'T', abilities: [{type: 'static', affects: {type: 'creature'}, setPow: 1, setTou: 1}]},
  {id: 't_recycler', name: 'Recycler', type: 'creature', cost: '2K', pow: 2, tou: 2, faction: 'K', kw: ['recycle:1', 'revive:2K']},
  {id: 't_tutor', name: 'Tutor', type: 'ritual', cost: '1T', faction: 'T', effect: [{op: 'tutor', filter: {type: 'creature'}, to: 'hand'}]},
  {id: 't_dig', name: 'Dig', type: 'ritual', cost: '1K', faction: 'K', effect: [{op: 'dig', n: 4, filter: {type: 'creature'}, count: 1, to: 'hand', rest: 'graveyard'}]},
  {id: 't_extra', name: 'Extra Turn', type: 'ritual', cost: '5T', faction: 'T', effect: [{op: 'extraTurn'}]},
  {id: 't_fight', name: 'Brawl', type: 'ritual', cost: '1K', faction: 'K', targets: [{what: 'creature', filter: {controller: 'you'}}, {what: 'creature', filter: {controller: 'opp'}}], effect: [{op: 'fight', a: 't0', b: 't1'}]},
  {id: 't_delayed', name: 'Later', type: 'ritual', cost: '1A', faction: 'A', targets: [{what: 'creature'}], effect: [{op: 'delayed', when: 'end', effect: [{op: 'destroy', sel: 't0'}]}]},
  {id: 't_sweep', name: 'Sweep', type: 'ritual', cost: '2E', faction: 'E', effect: [{op: 'damage', to: {all: {type: 'creature'}}, n: 2}]},
  {id: 't_sacCost', name: 'Blood Pact', type: 'instant', cost: 'A', faction: 'A', addCost: {sac: {filter: {type: 'creature'}}}, targets: [{what: 'creature', filter: {controller: 'opp'}}], effect: [{op: 'destroy', sel: 't0'}]},
  {id: 't_may', name: 'Maybe Draw', type: 'ritual', cost: '1T', faction: 'T', effect: [{op: 'may', prompt: 'Draw?', do: [{op: 'draw', who: 'you', n: 1}]}]},
  {id: 't_cu', name: 'Soft Counter', type: 'instant', cost: 'T', faction: 'T', targets: [{what: 'spell'}], effect: [{op: 'counterUnless', sel: 't0', pay: 2}]},
  {id: 't_ifx', name: 'Conditional', type: 'ritual', cost: '1E', faction: 'E', effect: [{op: 'if', cond: {gte: [{count: {type: 'creature', controller: 'you'}}, 2]}, then: [{op: 'damage', to: 'opp', n: 4}], else: [{op: 'damage', to: 'opp', n: 1}]}]},
  {id: 't_freeze', name: 'Freeze', type: 'ritual', cost: '1F', faction: 'F', targets: [{what: 'creature'}], effect: [{op: 'freeze', sel: 't0'}]},
  {id: 't_hexcopy', name: 'Mimic', type: 'creature', cost: '2T', pow: 0, tou: 0, faction: 'T', abilities: [{type: 'static', affects: 'self', copyOf: 't_giant'}]},
  {id: 't_noSpring', name: 'Famine', type: 'enchantment', cost: '2A', faction: 'A', abilities: [{type: 'restrict', who: 'opp', what: 'spring'}]},
  {id: 't_noCreature', name: 'Silence', type: 'enchantment', cost: '2T', faction: 'T', abilities: [{type: 'restrict', who: 'opp', what: 'cast', filter: {type: 'creature'}}]},
];

if (!hasCard('t_bear')) registerCards(TEST_CARDS);

/**
 * Command. Starts a game from two decks and removes the mulligan decisions. By default each player's deck is
 * 40 test springs (so libraries do not run out) and hands are empty; use `put` to place cards.
 *
 * @param {{seed?: number, first?: number}} [opts]
 * @returns {object} state at the first priority decision of turn 1 (upkeep passed, main phase when `toMain`)
 */
export function scenario({seed = 1, first = 0} = {}) {
  const filler = () => Array(40).fill('t_spE');
  const s = startGame({decks: [filler(), filler()], seed, first, names: ['A', 'B']});
  apply(s, {t: 'keep'});
  apply(s, {t: 'keep'});
  // empty the hands so tests control them
  for (const p of [0, 1]) {
    for (const id of s.players[p].hand.splice(0)) {
      s.objs[id].zone = 'library';
      s.players[p].library.push(id);
    }
  }
  touch(s);
  return s;
}

/**
 * Command. Puts a new card object in a zone for a player; on the battlefield it is not summoning sick.
 *
 * @returns {number} oid
 */
export function put(s, p, card, zone = 'hand', {tapped = false, sick = false} = {}) {
  const id = newObj(s, card, p, zone);
  const o = s.objs[id];
  if (zone === 'battlefield') {
    o.entered = sick ? s.turn : -1;
    o.tapped = tapped;
    o.controller = p;
  }
  touch(s);
  return id;
}

/** Command. Passes priority until the given step of the given turn owner (stops at a decision of another kind). */
export function passUntil(s, step, {active = undefined} = {}) {
  let guard = 0;
  while (s.winner === null && !(s.step === step && s.pending && s.pending.type === 'priority' && (active === undefined || s.active === active))) {
    if (++guard > 500) throw new Error('passUntil stuck at ' + s.step + ' pending ' + (s.pending && s.pending.type));
    const pend = s.pending;
    if (pend.type === 'priority') apply(s, {t: 'pass'});
    else if (pend.type === 'attackers') apply(s, {t: 'attack', list: []});
    else if (pend.type === 'blockers') apply(s, {t: 'block', pairs: []});
    else if (pend.type === 'choose') apply(s, legalActions(s)[0]);
    else throw new Error('passUntil cannot handle ' + pend.type);
  }
}

/** Command. Casts a card with given targets by finding it in the legal actions. */
export function cast(s, oid, targets = [], extra = {}) {
  const acts = legalActions(s).filter((a) => a.t === 'cast' && a.oid === oid && JSON.stringify(a.targets) === JSON.stringify(targets) && Object.entries(extra).every(([k, v]) => a[k] === v));
  if (!acts.length) throw new Error('Cannot cast ' + defOf(s.objs[oid]).name + ' targets ' + JSON.stringify(targets) + ' with ' + JSON.stringify(extra));
  apply(s, acts[0]);
}

/** Command. Both players pass until the stack is empty again (everything on it resolves). */
export function resolveAll(s) {
  let guard = 0;
  while (s.stack.length || s.resolving) {
    if (++guard > 100) throw new Error('stack does not clear');
    if (s.pending.type === 'priority') apply(s, {t: 'pass'});
    else apply(s, legalActions(s)[0]);
  }
}

/** Query. Number of permanents with card id `card` that `p` controls. */
export function countBf(s, p, card) {
  return s.bf.filter((id) => s.objs[id].card === card && chars(s, id).controller === p).length;
}

/** Query. Id of the first battlefield object with this card id. */
export function findBf(s, card) {
  return s.bf.find((id) => s.objs[id].card === card);
}

export {apply, legalActions, chars, createToken, moveTo, normalizeDef, startGame};
