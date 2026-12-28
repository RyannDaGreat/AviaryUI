import '../src/cards/drakehall.js';
import './pool.js';  // Grunt, Pup, Draw Two and Mite are only used as sparring partners
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {deck} from '../src/cards/drakehall.js';
import {deckProblems} from './deck-check-b.js';
import {position, U, take, can, pick, pass, endTurn, zoneIds} from './helpers.js';

const life = (g, p) => g.life(p);

test('deck export: 40 main cards, ids exist, at most 3 copies', () => {
  assert.deepEqual(deckProblems(deck), []);
});

test('Roost Rite: invoke Cindermaw Tyrant by offering hand levels; Tyrant and Cinder Whelp both hit', () => {
  const g = position({players: [{hand: ['roost-rite', 'cindermaw-tyrant', 'gale-courier', 'cinder-whelp']}, {}]});
  take(g, 'activate', {uid: U(g, 0, 'roost-rite', 'hand')});
  pick(g, U(g, 0, 'gale-courier', 'hand'), U(g, 0, 'cinder-whelp', 'hand'));
  assert.deepEqual(zoneIds(g, 0, 'mon'), ['cindermaw-tyrant']);
  assert.equal(g.card(U(g, 0, 'cindermaw-tyrant', 'mon')).summonKind, 'invoke');
  assert.equal(life(g, 1), 8000 - 800 - 400);
});

test('Roost Rite cannot be used when the offers are too low', () => {
  const g = position({players: [{hand: ['roost-rite', 'cindermaw-tyrant', 'cinder-whelp']}, {}]});
  assert.ok(!can(g, 'activate', {uid: U(g, 0, 'roost-rite', 'hand')}));
});

test('Gale Fledgling used as an offer draws a card', () => {
  const g = position({players: [{hand: ['roost-rite', 'cindermaw-tyrant', 'gale-fledgling', 'gale-courier'], deck: ['ash-hatchling']}, {}]});
  take(g, 'activate', {uid: U(g, 0, 'roost-rite', 'hand')});
  pick(g, U(g, 0, 'gale-fledgling', 'hand'), U(g, 0, 'gale-courier', 'hand'));
  assert.deepEqual(zoneIds(g, 0, 'hand'), ['ash-hatchling']);
});

test('Ember Dragonet offered from the field searches an invoke drake', () => {
  const g = position({players: [{hand: ['roost-rite', 'cindermaw-tyrant'], mon: ['ember-dragonet', 'ash-hatchling'], deck: ['skyfire-overlord']}, {}]});
  take(g, 'activate', {uid: U(g, 0, 'roost-rite', 'hand')});
  pick(g, U(g, 0, 'ember-dragonet', 'mon'), U(g, 0, 'ash-hatchling', 'mon'));
  pick(g, U(g, 0, 'skyfire-overlord', 'deck'));
  assert.deepEqual(zoneIds(g, 0, 'hand'), ['skyfire-overlord']);
});

test('Cinder Rite needs an ember invoke drake and adds 500 damage', () => {
  let g = position({players: [{hand: ['cinder-rite', 'stormroost-matriarch', 'gale-courier', 'ash-hatchling']}, {}]});
  assert.ok(!can(g, 'activate', {uid: U(g, 0, 'cinder-rite', 'hand')}), 'only a gale invoke drake in hand');
  g = position({players: [{hand: ['cinder-rite', 'cindermaw-tyrant', 'gale-courier', 'cinder-whelp']}, {}]});
  take(g, 'activate', {uid: U(g, 0, 'cinder-rite', 'hand')});
  pick(g, U(g, 0, 'gale-courier', 'hand'), U(g, 0, 'cinder-whelp', 'hand'));
  assert.equal(life(g, 1), 8000 - 500 - 400 - 800);
});

test('Storm Rite is quick: invoke Stormroost Matriarch on the opponent\'s turn, draw, then search', () => {
  const g = position({tp: 1, players: [
    {hand: ['storm-rite', 'stormroost-matriarch', 'gale-courier', 'ash-hatchling'], deck: ['hall-kindler', 'cinder-rite']},
    {hand: ['grunt']}]});
  take(g, 'summon', {uid: U(g, 1, 'grunt', 'hand')});
  take(g, 'activate', {uid: U(g, 0, 'storm-rite', 'hand')});
  pick(g, U(g, 0, 'gale-courier', 'hand'), U(g, 0, 'ash-hatchling', 'hand'));
  pick(g, U(g, 0, 'cinder-rite', 'deck'));
  assert.deepEqual(zoneIds(g, 0, 'mon'), ['stormroost-matriarch']);
  assert.deepEqual(zoneIds(g, 0, 'hand').sort(), ['cinder-rite', 'hall-kindler']);
});

test('Pyrecrown Wyrm destroys up to 2 enemy creatures when invoked', () => {
  const g = position({players: [{hand: ['roost-rite', 'pyrecrown-wyrm', 'gale-courier', 'hall-kindler']}, {mon: ['grunt', 'pup']}]});
  take(g, 'activate', {uid: U(g, 0, 'roost-rite', 'hand')});
  pick(g, U(g, 0, 'gale-courier', 'hand'), U(g, 0, 'hall-kindler', 'hand'));
  pick(g, U(g, 1, 'grunt', 'mon'), U(g, 1, 'pup', 'mon'));
  assert.deepEqual(zoneIds(g, 1, 'crypt').sort(), ['grunt', 'pup']);
});

test('Hall Kindler and Roost Keeper search the right cards', () => {
  let g = position({players: [{hand: ['hall-kindler'], deck: ['roost-rite', 'hall-rummage', 'ash-hatchling']}, {}]});
  take(g, 'summon', {uid: U(g, 0, 'hall-kindler', 'hand')});
  assert.equal(g.s.pending.options.length, 2, 'any Drakehall rite');
  pick(g, U(g, 0, 'hall-rummage', 'deck'));
  g = position({players: [{hand: ['roost-keeper'], deck: ['hall-rummage', 'storm-rite']}, {}]});
  take(g, 'summon', {uid: U(g, 0, 'roost-keeper', 'hand')});
  assert.deepEqual(g.s.pending.options, [U(g, 0, 'storm-rite', 'deck')], 'only invoke rites');
});

test('Hall Rummage draws 2 and discards 1', () => {
  const g = position({players: [{hand: ['hall-rummage'], deck: ['gale-courier', 'ash-hatchling']}, {}]});
  take(g, 'activate', {uid: U(g, 0, 'hall-rummage', 'hand')});
  pick(g, U(g, 0, 'gale-courier', 'deck'));  // the question is asked before the draw is committed, so the card still shows in the deck
  assert.deepEqual(zoneIds(g, 0, 'hand'), ['ash-hatchling']);
  assert.deepEqual(zoneIds(g, 0, 'crypt').sort(), ['gale-courier', 'hall-rummage']);
});

test('Cinder Return puts an invoke drake from the crypt back in the hand', () => {
  const g = position({players: [{hand: ['cinder-return'], crypt: ['cindermaw-tyrant']}, {}]});
  take(g, 'activate', {uid: U(g, 0, 'cinder-return', 'hand')});
  assert.deepEqual(zoneIds(g, 0, 'hand'), ['cindermaw-tyrant']);
});

test('Twinfire Pact merges Twinfire Dragonlord from two drakes: 1000 damage, pierce', () => {
  const g = position({players: [{hand: ['twinfire-pact'], mon: ['ash-hatchling', 'gale-courier'], vault: ['twinfire-dragonlord']}, {}]});
  take(g, 'activate', {uid: U(g, 0, 'twinfire-pact', 'hand')});
  pick(g, U(g, 0, 'ash-hatchling', 'mon'));
  assert.deepEqual(zoneIds(g, 0, 'mon'), ['twinfire-dragonlord']);
  assert.equal(life(g, 1), 7000);
  assert.ok(g.has(U(g, 0, 'twinfire-dragonlord', 'mon'), 'pierce'));
});

test('Smoke Veil, Brazier Trap, Flue Seal respond at their windows', () => {
  let g = position({phase: 'battle', tp: 1, players: [{sup: [{id: 'smoke-veil', face: false}]}, {mon: ['grunt']}]});
  take(g, 'attack', {uid: U(g, 1, 'grunt', 'mon'), target: null});
  take(g, 'activate', {uid: U(g, 0, 'smoke-veil', 'sup')});
  assert.equal(life(g, 0), 8000);
  g = position({tp: 1, players: [{sup: [{id: 'brazier-trap', face: false}]}, {hand: ['grunt']}]});
  take(g, 'summon', {uid: U(g, 1, 'grunt', 'hand')});
  take(g, 'activate', {uid: U(g, 0, 'brazier-trap', 'sup')});
  assert.equal(life(g, 1), 7200);
  g = position({tp: 1, players: [{sup: [{id: 'flue-seal', face: false}]}, {hand: ['draw-two'], deck: ['mite', 'mite']}]});
  take(g, 'activate', {uid: U(g, 1, 'draw-two', 'hand')});
  take(g, 'activate', {uid: U(g, 0, 'flue-seal', 'sup')});
  assert.equal(g.z(1, 'hand').length, 0, 'Draw Two was negated');
});

test('Wingbeat Gust banishes the attacker; it comes back on its owner\'s next turn', () => {
  const g = position({phase: 'battle', tp: 1, players: [{sup: [{id: 'wingbeat-gust', face: false}]}, {mon: ['grunt']}]});
  take(g, 'attack', {uid: U(g, 1, 'grunt', 'mon'), target: null});
  take(g, 'activate', {uid: U(g, 0, 'wingbeat-gust', 'sup')});
  assert.deepEqual(zoneIds(g, 1, 'void'), ['grunt']);
  assert.equal(life(g, 0), 8000);
  endTurn(g); endTurn(g);
  assert.deepEqual(zoneIds(g, 1, 'mon'), ['grunt']);
});

test('full combo: Kindler finds Roost Rite, Rite invokes Skyfire Overlord (1500 + 400 damage), Overlord attacks directly', () => {
  const g = position({players: [{hand: ['hall-kindler', 'gale-courier', 'cinder-whelp', 'skyfire-overlord'], deck: ['roost-rite']}, {mon: ['grunt']}]});
  take(g, 'summon', {uid: U(g, 0, 'hall-kindler', 'hand')});
  pick(g, U(g, 0, 'roost-rite', 'deck'));
  take(g, 'activate', {uid: U(g, 0, 'roost-rite', 'hand')});
  pick(g, U(g, 0, 'hall-kindler', 'mon'), U(g, 0, 'gale-courier', 'hand'), U(g, 0, 'cinder-whelp', 'hand'));
  assert.equal(life(g, 1), 8000 - 1500 - 400);
  take(g, 'phase', {to: 'battle'});
  take(g, 'attack', {uid: U(g, 0, 'skyfire-overlord', 'mon'), target: null});
  assert.equal(life(g, 1), 8000 - 1500 - 400 - 3800);
});

test('pass helper sanity: an unanswered window lets the summon through', () => {
  const g = position({tp: 1, players: [{sup: [{id: 'brazier-trap', face: false}]}, {hand: ['grunt']}]});
  take(g, 'summon', {uid: U(g, 1, 'grunt', 'hand')});
  pass(g);
  assert.equal(life(g, 1), 8000);
});
