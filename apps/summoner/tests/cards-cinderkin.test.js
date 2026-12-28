import {deck} from '../src/cards/cinderkin.js';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {position, U, take, can, pick, zoneIds, endTurn} from './helpers.js';
import {deckTests, refresh} from './cards-a-shared.js';

deckTests(deck);

/** Applies pending triggers after a direct state change made by a test. */
const settle = g => { g.s.pending = null; g.pump(); };

test('Emberwick Imp: 600 damage on Normal Summon', () => {
  const g = position({players: [{hand: ['emberwick-imp']}, {}]});
  take(g, 'summon', {uid: U(g, 0, 'emberwick-imp', 'hand')});
  assert.equal(g.life(1), 7400);
});

test('Flarepup: 700 damage when it goes from the field to the crypt', () => {
  const g = position({players: [{mon: ['flarepup']}, {}]});
  g.destroy(U(g, 0, 'flarepup', 'mon'));
  settle(g);
  assert.equal(g.life(1), 7300);
});

test('Coalheart Salamander: one counter per turn, cash in for 400 each', () => {
  const g = position({players: [{mon: ['coalheart-salamander']}, {}]});
  const s = U(g, 0, 'coalheart-salamander', 'mon');
  assert.ok(!can(g, 'activate', {uid: s, eff: 'blaze'}), 'no counters yet');
  take(g, 'activate', {uid: s, eff: 'stoke'});
  assert.equal(g.counters(s, 'ember'), 1);
  assert.ok(!can(g, 'activate', {uid: s, eff: 'stoke'}), 'once per turn');
  g.addCounter(s, 'ember', 2); refresh(g);
  take(g, 'activate', {uid: s, eff: 'blaze'});
  assert.equal(g.life(1), 6800);
  assert.equal(g.counters(s, 'ember'), 0);
});

test('Pyre Warden: collects a counter from effect damage, then bursts', () => {
  const g = position({players: [{hand: ['cinderfall'], mon: ['pyre-warden']}, {}]});
  const w = U(g, 0, 'pyre-warden', 'mon');
  take(g, 'activate', {uid: U(g, 0, 'cinderfall', 'hand')});
  assert.equal(g.life(1), 7400);
  assert.equal(g.counters(w, 'ember'), 1);
  g.addCounter(w, 'ember', 1); refresh(g);
  take(g, 'activate', {uid: w, eff: 'burst'});
  assert.equal(g.life(1), 6900);
  assert.equal(g.counters(w, 'ember'), 1, 'two spent, one gained from the burst damage');
});

test('Tinderbox Pixie: Normal Summon searches a Cinderkin rite', () => {
  const g = position({players: [{hand: ['tinderbox-pixie'], deck: ['ashmote', 'smolder-vent']}, {}]});
  take(g, 'summon', {uid: U(g, 0, 'tinderbox-pixie', 'hand')});
  pick(g, U(g, 0, 'smolder-vent', 'deck'));
  assert.deepEqual(zoneIds(g, 0, 'hand'), ['smolder-vent']);
});

test('Hearthfire Matron: 300 damage per face-up Cinderkin creature, offer included', () => {
  const g = position({players: [{hand: ['hearthfire-matron'], mon: ['soot-cub', 'ashmote', 'kindle-fox']}, {}]});
  take(g, 'summon', {uid: U(g, 0, 'hearthfire-matron', 'hand')});
  pick(g, U(g, 0, 'ashmote', 'mon'));
  assert.equal(g.life(1), 7100, 'soot cub, kindle fox and the matron: 3 x 300');
});

test('Blazemane Lion: 600 extra damage when it destroys a creature in battle', () => {
  const g = position({phase: 'battle', players: [{mon: ['blazemane-lion']}, {mon: ['ashmote']}]});
  take(g, 'attack', {uid: U(g, 0, 'blazemane-lion', 'mon'), target: U(g, 1, 'ashmote', 'mon')});
  assert.equal(g.life(1), 8000 - 1600 - 600);
});

test('Titan: Call from hand by sending two Cinderkin, then burn the counters', () => {
  const g = position({players: [{hand: ['stoke-the-embers', 'infernal-cairn-titan'], mon: ['coalheart-salamander', 'emberwick-imp', 'kindle-fox']}, {}]});
  const sal = U(g, 0, 'coalheart-salamander', 'mon');
  take(g, 'activate', {uid: U(g, 0, 'stoke-the-embers', 'hand')});
  pick(g, sal);
  take(g, 'activate', {uid: sal, eff: 'stoke'});
  assert.equal(g.counters(sal, 'ember'), 3);
  take(g, 'activate', {uid: U(g, 0, 'infernal-cairn-titan', 'hand'), eff: 'rise'});
  pick(g, U(g, 0, 'emberwick-imp', 'mon'), U(g, 0, 'kindle-fox', 'mon'));
  assert.deepEqual(zoneIds(g, 0, 'mon').sort(), ['coalheart-salamander', 'infernal-cairn-titan']);
  take(g, 'activate', {uid: U(g, 0, 'infernal-cairn-titan', 'mon'), eff: 'inferno'});
  assert.equal(g.counters(sal, 'ember'), 0);
  assert.equal(g.life(1), 8000 - 1200);
});

test('Kilnbound Hellhound: merge through Emberforge Rite, 1000 damage', () => {
  const g = position({players: [{hand: ['emberforge-rite'], mon: ['soot-cub', 'kindle-fox'], vault: ['kilnbound-hellhound']}, {}]});
  take(g, 'activate', {uid: U(g, 0, 'emberforge-rite', 'hand')});
  pick(g, U(g, 0, 'soot-cub', 'mon'));
  assert.deepEqual(zoneIds(g, 0, 'mon'), ['kilnbound-hellhound']);
  assert.equal(g.life(1), 7000);
});

test('Ashenheart Pyrelord: discard to destroy a creature and burn half its ATK', () => {
  const g = position({players: [{hand: ['ashmote'], mon: ['ashenheart-pyrelord']}, {mon: ['kindle-fox']}]});
  take(g, 'activate', {uid: U(g, 0, 'ashenheart-pyrelord', 'mon')});
  assert.deepEqual(zoneIds(g, 1, 'crypt'), ['kindle-fox']);
  assert.equal(g.life(1), 7250);
  assert.deepEqual(zoneIds(g, 0, 'crypt'), ['ashmote']);
});

test('Cinderfall counts creatures; Scorched Pact pays life for two cards', () => {
  let g = position({players: [{hand: ['cinderfall'], mon: ['ashmote', 'soot-cub']}, {}]});
  take(g, 'activate', {uid: U(g, 0, 'cinderfall', 'hand')});
  assert.equal(g.life(1), 6800);
  g = position({players: [{hand: ['scorched-pact']}, {}]});
  take(g, 'activate', {uid: U(g, 0, 'scorched-pact', 'hand')});
  assert.equal(g.life(0), 7000);
  assert.equal(zoneIds(g, 0, 'hand').length, 2);
});

test('Smolder Vent burns at the end of its controller\'s turn', () => {
  const g = position({players: [{hand: ['smolder-vent']}, {}]});
  take(g, 'activate', {uid: U(g, 0, 'smolder-vent', 'hand')});
  assert.equal(g.life(1), 8000);
  endTurn(g);
  assert.equal(g.life(1), 7600);
});

test('Phoenix Ash: Call from the crypt and burn 500', () => {
  const g = position({players: [{hand: ['phoenix-ash'], crypt: ['flarepup']}, {}]});
  take(g, 'activate', {uid: U(g, 0, 'phoenix-ash', 'hand')});
  assert.deepEqual(zoneIds(g, 0, 'mon'), ['flarepup']);
  assert.equal(g.life(1), 7500);
});

test('Scorch Retort burns half the attacker ATK; Kindling Trap burns per level', () => {
  let g = position({phase: 'battle', players: [{mon: ['kindle-fox']}, {sup: ['scorch-retort']}]});
  take(g, 'attack', {uid: U(g, 0, 'kindle-fox', 'mon'), target: null});
  take(g, 'activate', {uid: U(g, 1, 'scorch-retort', 'sup')});
  assert.equal(g.life(0), 7250);
  assert.equal(g.life(1), 6500);
  g = position({players: [{hand: ['kindle-fox']}, {sup: ['kindling-trap']}]});
  take(g, 'summon', {uid: U(g, 0, 'kindle-fox', 'hand')});
  take(g, 'activate', {uid: U(g, 1, 'kindling-trap', 'sup')});
  assert.equal(g.life(0), 7400);
});

test('Smoldering Tripwire: burns on the attack, then on every destroyed creature of the opponent', () => {
  const g = position({phase: 'battle', players: [{mon: ['kindle-fox', 'ashmote']}, {sup: ['smoldering-tripwire']}]});
  take(g, 'attack', {uid: U(g, 0, 'kindle-fox', 'mon'), target: null});
  take(g, 'activate', {uid: U(g, 1, 'smoldering-tripwire', 'sup')});
  assert.equal(g.life(0), 7500);
  g.destroy(U(g, 0, 'ashmote', 'mon'));
  settle(g);
  assert.equal(g.life(0), 7200);
});

test('Ashfall Hex negates a rite and burns', () => {
  const g = position({players: [{hand: ['scorched-pact']}, {sup: ['ashfall-hex']}]});
  take(g, 'activate', {uid: U(g, 0, 'scorched-pact', 'hand')});
  take(g, 'activate', {uid: U(g, 1, 'ashfall-hex', 'sup')});
  assert.equal(g.life(0), 8000 - 1000 - 500);
  assert.equal(zoneIds(g, 0, 'hand').length, 0, 'the draw was negated');
});

test('Smoke Screen negates the attack and charges every Cinderkin creature', () => {
  const g = position({phase: 'battle', players: [{mon: ['kindle-fox']}, {mon: ['soot-cub', 'ashmote'], sup: ['smoke-screen']}]});
  take(g, 'attack', {uid: U(g, 0, 'kindle-fox', 'mon'), target: U(g, 1, 'ashmote', 'mon')});
  take(g, 'activate', {uid: U(g, 1, 'smoke-screen', 'sup')});
  assert.equal(g.counters(U(g, 1, 'soot-cub', 'mon'), 'ember'), 1);
  assert.equal(g.counters(U(g, 1, 'ashmote', 'mon'), 'ember'), 1);
  assert.equal(zoneIds(g, 1, 'mon').length, 2);
});
