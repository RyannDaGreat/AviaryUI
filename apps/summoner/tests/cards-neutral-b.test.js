import '../src/cards/neutral-b.js';
import './pool.js';  // Grunt, Giant, Pup, Mite are only used as sparring partners
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {position, U, take, can, pick} from './helpers.js';

const ids = (g, p, zone) => g.list(p, zone).map(u => g.s.c[u].id).sort();

test('Traveler\'s Ledger finds a creature of level 4 or lower only', () => {
  const g = position({players: [{hand: ['travelers-ledger'], deck: ['giant', 'grunt'], fill: 0}, {}]});
  take(g, 'activate', {uid: U(g, 0, 'travelers-ledger', 'hand')});
  assert.deepEqual(g.s.pending.options, [U(g, 0, 'grunt', 'deck')]);
  pick(g, U(g, 0, 'grunt', 'deck'));
  assert.deepEqual(ids(g, 0, 'hand'), ['grunt']);
});

test('Avalanche Writ destroys every creature on both sides, and needs a creature on the field', () => {
  let g = position({players: [{hand: ['avalanche-writ']}, {}]});
  assert.ok(!can(g, 'activate', {uid: U(g, 0, 'avalanche-writ', 'hand')}));
  g = position({players: [{hand: ['avalanche-writ'], mon: ['grunt', 'pup']}, {mon: ['giant']}]});
  take(g, 'activate', {uid: U(g, 0, 'avalanche-writ', 'hand')});
  assert.deepEqual(ids(g, 0, 'mon'), []);
  assert.deepEqual(ids(g, 1, 'mon'), []);
  assert.equal(g.z(0, 'crypt').length, 3);
});

test('Sudden Fog negates an attack', () => {
  const g = position({phase: 'battle', tp: 1, players: [{sup: [{id: 'sudden-fog', face: false}]}, {mon: ['giant']}]});
  take(g, 'attack', {uid: U(g, 1, 'giant', 'mon'), target: null});
  take(g, 'activate', {uid: U(g, 0, 'sudden-fog', 'sup')});
  assert.equal(g.life(0), 8000);
});

test('Dustroad Hauler needs one offer and loots on summon (the lone card in hand is discarded without a question)', () => {
  const g = position({players: [{hand: ['dustroad-hauler'], mon: ['pup'], deck: ['grunt']}, {}]});
  take(g, 'summon', {uid: U(g, 0, 'dustroad-hauler', 'hand')});
  assert.deepEqual(ids(g, 0, 'mon'), ['dustroad-hauler']);
  assert.deepEqual(ids(g, 0, 'crypt'), ['grunt', 'pup']);
});
