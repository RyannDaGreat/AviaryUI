import {deck} from '../src/cards/gale-corsairs.js';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {position, U, take, can, pick, zoneIds} from './helpers.js';
import {deckTests} from './cards-a-shared.js';

deckTests(deck);

const settle = g => { g.s.pending = null; g.pump(); };

test('Lookout Pip attacks directly past a blocker', () => {
  const g = position({phase: 'battle', players: [{mon: ['lookout-pip', 'cutlass-hand']}, {mon: ['sea-hawk-fledgling']}]});
  assert.ok(can(g, 'attack', {uid: U(g, 0, 'lookout-pip', 'mon'), target: null}));
  assert.ok(!can(g, 'attack', {uid: U(g, 0, 'cutlass-hand', 'mon'), target: null}));
  take(g, 'attack', {uid: U(g, 0, 'lookout-pip', 'mon'), target: null});
  assert.equal(g.life(1), 7200);
});

test('Bosun Marrow attacks twice', () => {
  const g = position({phase: 'battle', players: [{mon: ['bosun-marrow']}, {}]});
  const b = U(g, 0, 'bosun-marrow', 'mon');
  take(g, 'attack', {uid: b, target: null});
  take(g, 'attack', {uid: b, target: null});
  assert.ok(!can(g, 'attack', {uid: b}));
  assert.equal(g.life(1), 8000 - 2400);
});

test('Squall Gull jumps in from the hand when the opponent summons', () => {
  const g = position({players: [{hand: ['cutlass-hand']}, {hand: ['squall-gull']}]});
  take(g, 'summon', {uid: U(g, 0, 'cutlass-hand', 'hand')});
  take(g, 'activate', {uid: U(g, 1, 'squall-gull', 'hand')});
  assert.deepEqual(zoneIds(g, 1, 'mon'), ['squall-gull']);
});

test('Leeward Raider answers a Normal Summon but not a Call', () => {
  let g = position({players: [{hand: ['cutlass-hand']}, {hand: ['leeward-raider']}]});
  take(g, 'summon', {uid: U(g, 0, 'cutlass-hand', 'hand')});
  assert.equal(g.s.pending.ctx, 'respond');
  take(g, 'activate', {uid: U(g, 1, 'leeward-raider', 'hand')});
  assert.deepEqual(zoneIds(g, 1, 'mon'), ['leeward-raider']);
  g = position({players: [{crypt: ['cutlass-hand']}, {hand: ['leeward-raider']}]});
  g.call(U(g, 0, 'cutlass-hand', 'crypt'), {p: 0});
  settle(g);
  assert.equal(g.s.pending.ctx, 'main', 'no window: the Raider only answers Normal Summons');
});

test('Skysail Duelist pierces a guarding creature', () => {
  const g = position({phase: 'battle', players: [{mon: ['skysail-duelist']}, {mon: [{id: 'sea-hawk-fledgling', pos: 'def'}]}]});
  take(g, 'attack', {uid: U(g, 0, 'skysail-duelist', 'mon'), target: U(g, 1, 'sea-hawk-fledgling', 'mon')});
  assert.equal(g.life(1), 8000 - 1200);
});

test('Tempest Hand bounces a creature on Normal Summon', () => {
  const g = position({players: [{hand: ['tempest-hand']}, {mon: ['cutlass-hand']}]});
  take(g, 'summon', {uid: U(g, 0, 'tempest-hand', 'hand')});
  assert.deepEqual(zoneIds(g, 1, 'hand'), ['cutlass-hand']);
});

test('Quartermaster Dunn Calls a crew member of level 3 or lower from the hand', () => {
  const g = position({players: [{hand: ['quartermaster-dunn', 'bosun-marrow', 'admiral-vael-stormbreak']}, {}]});
  take(g, 'summon', {uid: U(g, 0, 'quartermaster-dunn', 'hand')});
  assert.deepEqual(zoneIds(g, 0, 'mon').sort(), ['bosun-marrow', 'quartermaster-dunn']);
});

test('Admiral: Call from the hand, pierce, and a second attack only next to another lead', () => {
  let g = position({players: [{hand: ['admiral-vael-stormbreak'], mon: ['lookout-pip', 'corsair-deckhand', 'cutlass-hand']}, {}]});
  take(g, 'activate', {uid: U(g, 0, 'admiral-vael-stormbreak', 'hand'), eff: 'raise'});
  pick(g, U(g, 0, 'corsair-deckhand', 'mon'), U(g, 0, 'cutlass-hand', 'mon'));
  const admiral = U(g, 0, 'admiral-vael-stormbreak', 'mon');
  assert.ok(g.has(admiral, 'pierce'));
  assert.equal(g.attacksAllowed(admiral), 2, 'Lookout Pip is another lead');
  g = position({players: [{hand: ['admiral-vael-stormbreak'], mon: ['corsair-deckhand', 'cutlass-hand']}, {}]});
  take(g, 'activate', {uid: U(g, 0, 'admiral-vael-stormbreak', 'hand'), eff: 'raise'});
  assert.equal(g.attacksAllowed(U(g, 0, 'admiral-vael-stormbreak', 'mon')), 1);
});

test('Chord: Cannonade Reaver from a lead and a level 2 crew member, then a direct hit', () => {
  const g = position({players: [{mon: ['lookout-pip', 'sea-hawk-fledgling'], vault: ['cannonade-reaver']}, {mon: ['cutlass-hand']}]});
  take(g, 'chord', {uid: U(g, 0, 'cannonade-reaver', 'vault')});
  pick(g, U(g, 0, 'sea-hawk-fledgling', 'mon'));
  assert.deepEqual(zoneIds(g, 0, 'mon'), ['cannonade-reaver']);
  take(g, 'phase', {to: 'battle'});
  take(g, 'attack', {uid: U(g, 0, 'cannonade-reaver', 'mon'), target: null});
  assert.equal(g.life(1), 8000 - 2300);
});

test('Stormwake Galleon needs a lead of level 3 or higher', () => {
  let g = position({players: [{mon: ['lookout-pip', 'cutlass-hand', 'sea-hawk-fledgling', 'corsair-deckhand'], vault: ['stormwake-galleon']}, {}]});
  assert.ok(!can(g, 'chord'), 'Pip is only level 2');
  g = position({players: [{mon: ['bosun-marrow', 'cutlass-hand', 'sea-hawk-fledgling'], vault: ['stormwake-galleon']}, {}]});
  assert.ok(can(g, 'chord', {uid: U(g, 0, 'stormwake-galleon', 'vault')}));
});

test('Twin Cutlasses give a second attack; Squall Line adds 300 ATK to crew only', () => {
  let g = position({phase: 'main1', players: [{hand: ['twin-cutlasses'], mon: ['cutlass-hand']}, {}]});
  take(g, 'activate', {uid: U(g, 0, 'twin-cutlasses', 'hand')});
  assert.equal(g.attacksAllowed(U(g, 0, 'cutlass-hand', 'mon')), 2);
  g = position({players: [{terrain: 'squall-line', mon: ['cutlass-hand']}, {mon: ['cutlass-hand']}]});
  assert.equal(g.atk(U(g, 0, 'cutlass-hand', 'mon')), 1700);
  assert.equal(g.atk(U(g, 1, 'cutlass-hand', 'mon')), 1700, 'the opponent here is also a Gale-Corsair');
});

test('Overboard bounces; Fog Cover grants a direct attack; Fair Winds loots', () => {
  let g = position({players: [{hand: ['overboard']}, {mon: ['cutlass-hand']}]});
  take(g, 'activate', {uid: U(g, 0, 'overboard', 'hand')});
  assert.deepEqual(zoneIds(g, 1, 'hand'), ['cutlass-hand']);
  g = position({players: [{hand: ['fog-cover'], mon: ['cutlass-hand']}, {mon: ['sea-hawk-fledgling']}]});
  take(g, 'activate', {uid: U(g, 0, 'fog-cover', 'hand')});
  take(g, 'phase', {to: 'battle'});
  assert.ok(can(g, 'attack', {uid: U(g, 0, 'cutlass-hand', 'mon'), target: null}));
  g = position({players: [{hand: ['fair-winds'], deck: ['cutlass-hand', 'lookout-pip']}, {}]});
  take(g, 'activate', {uid: U(g, 0, 'fair-winds', 'hand')});
  pick(g, U(g, 0, 'cutlass-hand', 'deck'));  // the question is asked from the rolled-back state: the card is still in the deck
  assert.deepEqual(zoneIds(g, 0, 'hand'), ['lookout-pip']);
  assert.deepEqual(zoneIds(g, 0, 'crypt').sort(), ['cutlass-hand', 'fair-winds']);
});

test('Muster on Deck Calls a crew member from the deck', () => {
  const g = position({players: [{hand: ['muster-on-deck'], deck: ['lookout-pip']}, {}]});
  take(g, 'activate', {uid: U(g, 0, 'muster-on-deck', 'hand')});
  pick(g, U(g, 0, 'lookout-pip', 'deck'));
  assert.deepEqual(zoneIds(g, 0, 'mon'), ['lookout-pip']);
});

test('Cannon Volley returns a summoned creature; Cut the Lines negates a rite', () => {
  let g = position({players: [{hand: ['cutlass-hand']}, {sup: ['cannon-volley']}]});
  take(g, 'summon', {uid: U(g, 0, 'cutlass-hand', 'hand')});
  take(g, 'activate', {uid: U(g, 1, 'cannon-volley', 'sup')});
  assert.deepEqual(zoneIds(g, 0, 'hand'), ['cutlass-hand']);
  assert.deepEqual(zoneIds(g, 0, 'mon'), []);
  g = position({players: [{hand: ['fair-winds'], deck: ['cutlass-hand', 'lookout-pip']}, {sup: ['cut-the-lines']}]});
  take(g, 'activate', {uid: U(g, 0, 'fair-winds', 'hand')});
  take(g, 'activate', {uid: U(g, 1, 'cut-the-lines', 'sup')});
  assert.deepEqual(zoneIds(g, 0, 'hand'), [], 'Fair Winds was negated');
  assert.deepEqual(zoneIds(g, 0, 'crypt'), ['fair-winds']);
});

test('Sidestep negates an attack and draws; Ambush Fleet Calls a crew member', () => {
  let g = position({phase: 'battle', players: [{mon: ['cutlass-hand']}, {sup: ['sidestep'], deck: ['lookout-pip']}]});
  take(g, 'attack', {uid: U(g, 0, 'cutlass-hand', 'mon'), target: null});
  take(g, 'activate', {uid: U(g, 1, 'sidestep', 'sup')});
  assert.equal(g.life(1), 8000);
  assert.deepEqual(zoneIds(g, 1, 'hand'), ['lookout-pip']);
  g = position({players: [{hand: ['cutlass-hand']}, {hand: ['skysail-duelist'], sup: ['ambush-fleet']}]});
  take(g, 'summon', {uid: U(g, 0, 'cutlass-hand', 'hand')});
  take(g, 'activate', {uid: U(g, 1, 'ambush-fleet', 'sup')});
  assert.deepEqual(zoneIds(g, 1, 'mon'), ['skysail-duelist']);
});

test('combo: Dunn calls Raider, Raider and Bosun chord into Windqueen Sable, bounce, two swings', () => {
  const g = position({players: [{hand: ['quartermaster-dunn', 'leeward-raider', 'sea-hawk-fledgling'], mon: ['bosun-marrow'], vault: ['windqueen-sable']}, {mon: ['cutlass-hand']}]});
  take(g, 'summon', {uid: U(g, 0, 'quartermaster-dunn', 'hand')});
  pick(g, U(g, 0, 'leeward-raider', 'hand'));
  take(g, 'chord', {uid: U(g, 0, 'windqueen-sable', 'vault')});
  pick(g, U(g, 0, 'leeward-raider', 'mon'));
  assert.deepEqual(zoneIds(g, 1, 'mon'), [], 'Sable returned their blocker');
  take(g, 'phase', {to: 'battle'});
  const sable = U(g, 0, 'windqueen-sable', 'mon');
  take(g, 'attack', {uid: sable, target: null});
  take(g, 'attack', {uid: sable, target: null});
  take(g, 'attack', {uid: U(g, 0, 'quartermaster-dunn', 'mon'), target: null});
  assert.equal(g.life(1), 8000 - 2900 - 2900 - 1500);
});
