import '../src/cards/neutral-a.js';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {position, U, take, can, zoneIds} from './helpers.js';

test('Traveler\'s Pack draws 2 and stops your attacks this turn', () => {
  const g = position({players: [{hand: ['travelers-pack'], mon: ['crossroads-courier'], deck: ['crossroads-courier', 'crossroads-courier']}, {}]});
  take(g, 'activate', {uid: U(g, 0, 'travelers-pack', 'hand')});
  assert.equal(zoneIds(g, 0, 'hand').length, 2);
  take(g, 'phase', {to: 'battle'});
  assert.ok(!can(g, 'attack'));
});

test('Writ of Removal pays 1000 life and destroys a creature; it is not offered at 1000 life or less', () => {
  let g = position({players: [{hand: ['writ-of-removal']}, {mon: ['crossroads-courier']}]});
  take(g, 'activate', {uid: U(g, 0, 'writ-of-removal', 'hand')});
  assert.equal(g.life(0), 7000);
  assert.deepEqual(zoneIds(g, 1, 'mon'), []);
  g = position({life: [1000, 8000], players: [{hand: ['writ-of-removal']}, {mon: ['crossroads-courier']}]});
  assert.ok(!can(g, 'activate', {uid: U(g, 0, 'writ-of-removal', 'hand')}));
});

test('Veto Seal: discard 1 to negate any activation', () => {
  const g = position({players: [{hand: ['writ-of-removal'], mon: []}, {mon: ['crossroads-courier'], hand: ['crossroads-courier'], sup: ['veto-seal']}]});
  take(g, 'activate', {uid: U(g, 0, 'writ-of-removal', 'hand')});
  take(g, 'activate', {uid: U(g, 1, 'veto-seal', 'sup')});
  assert.deepEqual(zoneIds(g, 1, 'mon'), ['crossroads-courier'], 'the writ was negated');
  assert.deepEqual(zoneIds(g, 1, 'crypt').sort(), ['crossroads-courier', 'veto-seal']);
});

test('Veto Seal needs a card to discard', () => {
  const g = position({players: [{hand: ['writ-of-removal']}, {mon: ['crossroads-courier'], sup: ['veto-seal']}]});
  take(g, 'activate', {uid: U(g, 0, 'writ-of-removal', 'hand')});
  assert.equal(g.s.pending.ctx, 'main', 'no response window: nothing to discard');
});

test('Crossroads Courier gains 500 life on Normal Summon', () => {
  const g = position({players: [{hand: ['crossroads-courier']}, {}]});
  take(g, 'summon', {uid: U(g, 0, 'crossroads-courier', 'hand')});
  assert.equal(g.life(0), 8500);
});
