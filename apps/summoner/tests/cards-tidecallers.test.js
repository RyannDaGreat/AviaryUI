import {deck} from '../src/cards/tidecallers.js';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {position, U, take, can, pick, yes, zoneIds} from './helpers.js';
import {deckTests, refresh} from './cards-a-shared.js';

deckTests(deck);

test('Acolyte: Normal Summon searches a Tidecallers ambush', () => {
  const g = position({players: [{hand: ['tidecaller-acolyte'], deck: ['backwash', 'rimewater-fry']}, {}]});
  take(g, 'summon', {uid: U(g, 0, 'tidecaller-acolyte', 'hand')});
  assert.equal(g.s.pending.type, 'ask');
  pick(g, U(g, 0, 'backwash', 'deck'));
  assert.deepEqual(zoneIds(g, 0, 'hand'), ['backwash']);
});

test('Sage gains a tide counter when its controller activates an ambush; Backwash negates and bounces', () => {
  const g = position({phase: 'battle', players: [{mon: ['rimewater-fry']}, {mon: ['moonpool-sage'], sup: ['backwash']}]});
  const sage = U(g, 1, 'moonpool-sage', 'mon');
  take(g, 'attack', {uid: U(g, 0, 'rimewater-fry', 'mon'), target: sage});
  take(g, 'activate', {uid: U(g, 1, 'backwash', 'sup')});
  assert.equal(g.counters(sage, 'tide'), 1);
  assert.deepEqual(zoneIds(g, 0, 'hand'), ['rimewater-fry'], 'the attacker went back to the hand');
  assert.equal(g.life(1), 8000);
});

test('Sage: remove 2 counters to return an opposing creature to the hand', () => {
  const g = position({players: [{mon: ['moonpool-sage']}, {mon: ['tidal-tortoise']}]});
  const sage = U(g, 0, 'moonpool-sage', 'mon');
  assert.ok(!can(g, 'activate', {uid: sage, eff: 'pull'}), 'needs 2 counters');
  g.addCounter(sage, 'tide', 3); refresh(g);
  take(g, 'activate', {uid: sage, eff: 'pull'});
  assert.deepEqual(zoneIds(g, 1, 'hand'), ['tidal-tortoise']);
  assert.equal(g.counters(sage, 'tide'), 1);
  assert.ok(!can(g, 'activate', {uid: sage, eff: 'pull'}), 'once per turn');
});

test('Drifter: discard 1 on Normal Summon to bounce a creature', () => {
  const g = position({players: [{hand: ['undertow-drifter', 'rimewater-fry']}, {mon: ['tidal-tortoise']}]});
  take(g, 'summon', {uid: U(g, 0, 'undertow-drifter', 'hand')});
  yes(g);
  assert.deepEqual(zoneIds(g, 1, 'hand'), ['tidal-tortoise']);
  assert.deepEqual(zoneIds(g, 0, 'crypt'), ['rimewater-fry']);
});

test('Wisp: send from hand to negate an attack', () => {
  const g = position({phase: 'battle', players: [{mon: ['tidal-tortoise']}, {hand: ['mist-veil-wisp']}]});
  take(g, 'attack', {uid: U(g, 0, 'tidal-tortoise', 'mon'), target: null});
  take(g, 'activate', {uid: U(g, 1, 'mist-veil-wisp', 'hand')});
  assert.equal(g.life(1), 8000);
  assert.deepEqual(zoneIds(g, 1, 'crypt'), ['mist-veil-wisp']);
});

test('Frostveil Spirit lowers only attack-position creatures', () => {
  const g = position({players: [{mon: ['frostveil-spirit']}, {mon: ['tidal-tortoise', {id: 'brinewake-crab', pos: 'def'}]}]});
  assert.equal(g.atk(U(g, 1, 'tidal-tortoise', 'mon')), 1100);
  assert.equal(g.atk(U(g, 1, 'brinewake-crab', 'mon')), 1200);
});

test('Leviathan: weak creatures cannot attack, strong ones can', () => {
  const g = position({phase: 'battle', players: [{mon: ['tidal-tortoise', 'tidecaller-warden']}, {mon: ['moonrise-leviathan']}]});
  assert.ok(!can(g, 'attack', {uid: U(g, 0, 'tidal-tortoise', 'mon')}));
  assert.ok(can(g, 'attack', {uid: U(g, 0, 'tidecaller-warden', 'mon')}));
});

test('Warden gets +500 ATK with two face-down ambushes', () => {
  let g = position({players: [{mon: ['tidecaller-warden'], sup: ['backwash']}, {}]});
  assert.equal(g.atk(U(g, 0, 'tidecaller-warden', 'mon')), 2200);
  g = position({players: [{mon: ['tidecaller-warden'], sup: ['backwash', 'cold-snap']}, {}]});
  assert.equal(g.atk(U(g, 0, 'tidecaller-warden', 'mon')), 2700);
});

test('Colossus: Call from hand with 4 tide counters, then return up to 2 creatures', () => {
  const g = position({players: [{hand: ['deepwater-colossus'], mon: ['moonpool-sage']}, {mon: ['tidal-tortoise', 'brinewake-crab', 'rimewater-fry']}]});
  const sage = U(g, 0, 'moonpool-sage', 'mon');
  assert.ok(!can(g, 'activate', {uid: U(g, 0, 'deepwater-colossus', 'hand'), eff: 'rise'}));
  g.addCounter(sage, 'tide', 4); refresh(g);
  take(g, 'activate', {uid: U(g, 0, 'deepwater-colossus', 'hand'), eff: 'rise'});
  assert.equal(g.counters(sage, 'tide'), 0);
  assert.equal(g.s.pending.type, 'ask');
  pick(g, U(g, 1, 'tidal-tortoise', 'mon'), U(g, 1, 'brinewake-crab', 'mon'));
  assert.deepEqual(zoneIds(g, 1, 'mon'), ['rimewater-fry']);
  assert.equal(zoneIds(g, 1, 'hand').length, 2);
  assert.ok(zoneIds(g, 0, 'mon').includes('deepwater-colossus'));
});

test('Drowned Welcome negates and destroys a summon when a Tidecallers creature is face-up', () => {
  const g = position({players: [{hand: ['tidal-tortoise']}, {mon: ['rimewater-fry'], sup: ['drowned-welcome']}]});
  take(g, 'summon', {uid: U(g, 0, 'tidal-tortoise', 'hand')});
  take(g, 'activate', {uid: U(g, 1, 'drowned-welcome', 'sup')});
  assert.deepEqual(zoneIds(g, 0, 'mon'), []);
  assert.deepEqual(zoneIds(g, 0, 'crypt'), ['tidal-tortoise']);
});

test('Cold Snap: the opponent has no attacks after going to battle', () => {
  const g = position({players: [{mon: ['tidal-tortoise']}, {sup: ['cold-snap']}]});
  take(g, 'phase', {to: 'battle'});
  take(g, 'activate', {uid: U(g, 1, 'cold-snap', 'sup')});
  assert.equal(g.s.phase, 'battle');
  assert.ok(!can(g, 'attack'));
  assert.ok(can(g, 'phase', {to: 'main2'}));
});

test('Mistfall spends a counter and negates a rite', () => {
  const g = position({players: [{hand: ['rising-tide'], mon: ['rimewater-fry']}, {mon: ['moonpool-sage'], sup: ['mistfall']}]});
  const sage = U(g, 1, 'moonpool-sage', 'mon');
  g.addCounter(sage, 'tide', 1);
  take(g, 'activate', {uid: U(g, 0, 'rising-tide', 'hand')});
  take(g, 'activate', {uid: U(g, 1, 'mistfall', 'sup')});
  assert.equal(g.counters(sage, 'tide'), 1, 'one counter spent, and Sage gained one for activating the ambush');
  assert.equal(g.counters(U(g, 0, 'rimewater-fry', 'mon'), 'tide'), 0, 'Rising Tide was negated');
  assert.deepEqual(zoneIds(g, 0, 'crypt'), ['rising-tide']);
});

test('Mistfall cannot be activated without a tide counter', () => {
  const g = position({players: [{hand: ['rising-tide'], mon: ['rimewater-fry']}, {sup: ['mistfall']}]});
  take(g, 'activate', {uid: U(g, 0, 'rising-tide', 'hand')});
  assert.equal(g.s.pending.ctx, 'main', 'no response window opens');
});

test('Flash Freeze turns a creature to guard, negates it and stops its attack', () => {
  const g = position({players: [{hand: ['flash-freeze']}, {mon: ['tidal-tortoise']}]});
  take(g, 'activate', {uid: U(g, 0, 'flash-freeze', 'hand')});
  const t = U(g, 1, 'tidal-tortoise', 'mon');
  assert.equal(g.card(t).pos, 'def');
  assert.ok(g.has(t, 'cantAttack') && g.has(t, 'negated'));
});

test('Ebb and Flow: spend 2 counters, draw 2', () => {
  const g = position({players: [{hand: ['ebb-and-flow'], mon: ['moonpool-sage'], deck: ['rimewater-fry', 'tidal-tortoise']}, {}]});
  assert.ok(!can(g, 'activate', {uid: U(g, 0, 'ebb-and-flow', 'hand')}));
  g.addCounter(U(g, 0, 'moonpool-sage', 'mon'), 'tide', 2); refresh(g);
  take(g, 'activate', {uid: U(g, 0, 'ebb-and-flow', 'hand')});
  assert.equal(zoneIds(g, 0, 'hand').length, 2);
  assert.equal(g.counters(U(g, 0, 'moonpool-sage', 'mon'), 'tide'), 0);
});

test('Glacial Undercurrent negates an attack and keeps lowering ATK while face-up', () => {
  const g = position({phase: 'battle', players: [{mon: ['tidal-tortoise']}, {sup: ['glacial-undercurrent']}]});
  take(g, 'attack', {uid: U(g, 0, 'tidal-tortoise', 'mon'), target: null});
  take(g, 'activate', {uid: U(g, 1, 'glacial-undercurrent', 'sup')});
  assert.equal(g.life(1), 8000);
  assert.equal(g.atk(U(g, 0, 'tidal-tortoise', 'mon')), 1100);
  assert.deepEqual(zoneIds(g, 1, 'sup'), ['glacial-undercurrent']);
});

test('Kraken: negates an attack and returns the attacker (once per turn)', () => {
  const g = position({phase: 'battle', players: [{mon: ['tidal-tortoise']}, {mon: ['rimecrown-kraken']}]});
  take(g, 'attack', {uid: U(g, 0, 'tidal-tortoise', 'mon'), target: U(g, 1, 'rimecrown-kraken', 'mon')});
  take(g, 'activate', {uid: U(g, 1, 'rimecrown-kraken', 'mon')});
  assert.deepEqual(zoneIds(g, 0, 'hand'), ['tidal-tortoise']);
  assert.equal(g.life(0), 8000);
});

test('combo: Rising Tide counters, Confluence merges Empress, whole board returns, 3300 direct', () => {
  const g = position({players: [{hand: ['tidal-confluence', 'rising-tide'], mon: ['moonpool-sage', 'brinewake-crab'], vault: ['tidestorm-empress']},
    {mon: ['tidal-tortoise', 'moonrise-leviathan'], vault: ['rimecrown-kraken']}]});
  take(g, 'activate', {uid: U(g, 0, 'rising-tide', 'hand')});
  pick(g, U(g, 0, 'moonpool-sage', 'mon'));
  assert.equal(g.counters(U(g, 0, 'moonpool-sage', 'mon'), 'tide'), 2);
  take(g, 'activate', {uid: U(g, 0, 'tidal-confluence', 'hand')});
  assert.deepEqual(zoneIds(g, 0, 'mon'), ['tidestorm-empress']);
  assert.deepEqual(zoneIds(g, 1, 'mon'), []);
  assert.equal(zoneIds(g, 1, 'hand').length, 2);
  take(g, 'phase', {to: 'battle'});
  take(g, 'attack', {uid: U(g, 0, 'tidestorm-empress', 'mon'), target: null});
  assert.equal(g.life(1), 4700);
});

test('Tidal Confluence is not offered when no materials fit, and rites are never materials', () => {
  const g = position({players: [{hand: ['tidal-confluence', 'rising-tide'], mon: ['moonpool-sage'], vault: ['tidestorm-empress']}, {}]});
  assert.ok(!can(g, 'activate', {uid: U(g, 0, 'tidal-confluence', 'hand')}));
});

test('Merging a Vault creature then returning it sends it back to the Vault, not the hand', () => {
  const g = position({players: [{mon: ['moonpool-sage']}, {mon: ['rimecrown-kraken']}]});
  g.addCounter(U(g, 0, 'moonpool-sage', 'mon'), 'tide', 2); refresh(g);
  take(g, 'activate', {uid: U(g, 0, 'moonpool-sage', 'mon'), eff: 'pull'});
  assert.deepEqual(zoneIds(g, 1, 'vault'), ['rimecrown-kraken']);
  assert.deepEqual(zoneIds(g, 1, 'hand'), []);
});
