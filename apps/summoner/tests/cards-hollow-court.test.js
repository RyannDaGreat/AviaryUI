import {deck} from '../src/cards/hollow-court.js';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {position, U, take, can, pick, zoneIds} from './helpers.js';
import {deckTests} from './cards-a-shared.js';

deckTests(deck);

const settle = g => { g.s.pending = null; g.pump(); };

test('Dirge Acolyte sends 3 cards from the deck to the crypt', () => {
  const g = position({players: [{hand: ['dirge-acolyte'], deck: ['pale-reaver', 'hollow-footman', 'cairn-wisp']}, {}]});
  take(g, 'summon', {uid: U(g, 0, 'dirge-acolyte', 'hand')});
  assert.deepEqual(zoneIds(g, 0, 'crypt'), ['pale-reaver', 'hollow-footman', 'cairn-wisp']);
});

test('Crypt Sexton: banish it from the crypt to fetch a Hollow Court rite', () => {
  const g = position({players: [{crypt: ['crypt-sexton'], deck: ['hollow-study', 'cairn-wisp']}, {}]});
  take(g, 'activate', {uid: U(g, 0, 'crypt-sexton', 'crypt')});
  pick(g, U(g, 0, 'hollow-study', 'deck'));
  assert.deepEqual(zoneIds(g, 0, 'void'), ['crypt-sexton']);
  assert.deepEqual(zoneIds(g, 0, 'hand'), ['hollow-study']);
});

test('Restless Phantom comes back in guard position when it is discarded', () => {
  const g = position({players: [{hand: ['hollow-study', 'restless-phantom'], deck: ['cairn-wisp', 'cairn-wisp']}, {}]});
  take(g, 'activate', {uid: U(g, 0, 'hollow-study', 'hand')});
  assert.deepEqual(zoneIds(g, 0, 'mon'), ['restless-phantom']);
  assert.equal(g.card(U(g, 0, 'restless-phantom', 'mon')).pos, 'def');
  assert.equal(zoneIds(g, 0, 'hand').length, 2, 'Hollow Study drew 2');
});

test('Pallid Archivist: discard 1 to draw 1, once per turn', () => {
  const g = position({players: [{hand: ['cairn-wisp'], mon: ['pallid-archivist'], deck: ['hollow-footman']}, {}]});
  take(g, 'activate', {uid: U(g, 0, 'pallid-archivist', 'mon')});
  assert.deepEqual(zoneIds(g, 0, 'hand'), ['hollow-footman']);
  assert.ok(!can(g, 'activate', {uid: U(g, 0, 'pallid-archivist', 'mon')}));
});

test('Gravebound Knight grows with the creatures in the crypt (rites do not count)', () => {
  const g = position({players: [{mon: ['gravebound-knight'], crypt: ['cairn-wisp', 'hollow-footman', 'hollow-study']}, {}]});
  assert.equal(g.atk(U(g, 0, 'gravebound-knight', 'mon')), 1700);
});

test('Bell-Tolling Revenant Calls a small creature from the crypt', () => {
  const g = position({players: [{hand: ['bell-tolling-revenant'], mon: ['cairn-wisp'], crypt: ['hollow-footman']}, {}]});
  take(g, 'summon', {uid: U(g, 0, 'bell-tolling-revenant', 'hand')});
  pick(g, U(g, 0, 'hollow-footman', 'crypt'));
  assert.deepEqual(zoneIds(g, 0, 'mon').sort(), ['bell-tolling-revenant', 'hollow-footman']);
});

test('Dread Marshal Ashgrave: banish 2 crypt cards to destroy a creature', () => {
  const g = position({players: [{mon: ['dread-marshal-ashgrave'], crypt: ['cairn-wisp', 'hollow-footman', 'pale-reaver']}, {mon: ['pale-reaver']}]});
  take(g, 'activate', {uid: U(g, 0, 'dread-marshal-ashgrave', 'mon')});
  pick(g, U(g, 0, 'cairn-wisp', 'crypt'), U(g, 0, 'hollow-footman', 'crypt'));
  assert.deepEqual(zoneIds(g, 0, 'void').sort(), ['cairn-wisp', 'hollow-footman']);
  assert.deepEqual(zoneIds(g, 1, 'mon'), []);
});

test('Ossuary King: Call from hand by banishing 4, and it grows with the crypt', () => {
  const g = position({players: [{hand: ['ossuary-king'], crypt: ['cairn-wisp', 'cairn-wisp', 'cairn-wisp', 'cairn-wisp', 'hollow-footman', 'pale-reaver']}, {}]});
  assert.ok(can(g, 'activate', {uid: U(g, 0, 'ossuary-king', 'hand'), eff: 'crown'}));
  take(g, 'activate', {uid: U(g, 0, 'ossuary-king', 'hand'), eff: 'crown'});
  pick(g, ...g.find(0, 'crypt', i => i.id === 'cairn-wisp'));
  assert.equal(zoneIds(g, 0, 'void').length, 4);
  assert.equal(g.atk(U(g, 0, 'ossuary-king', 'mon')), 3000, 'two cards left in the crypt: +100');
});

test('Wraithcrown Regent: Deathless Bargain merges it and Calls two creatures from the crypt', () => {
  const g = position({players: [{hand: ['deathless-bargain'], mon: ['gravebound-knight', 'cairn-wisp'], crypt: ['hollow-footman', 'pale-reaver'], vault: ['wraithcrown-regent']}, {}]});
  take(g, 'activate', {uid: U(g, 0, 'deathless-bargain', 'hand')});
  pick(g, U(g, 0, 'hollow-footman', 'crypt'), U(g, 0, 'pale-reaver', 'crypt'));
  assert.deepEqual(zoneIds(g, 0, 'mon').sort(), ['hollow-footman', 'pale-reaver', 'wraithcrown-regent']);
});

test('Dirgemaster Vorn: gains ATK for a banished card, and fetches a creature when it dies', () => {
  const g = position({players: [{mon: ['dirgemaster-vorn'], crypt: ['cairn-wisp', 'hollow-footman']}, {}]});
  const vorn = U(g, 0, 'dirgemaster-vorn', 'mon');
  take(g, 'activate', {uid: vorn, eff: 'march'});
  pick(g, U(g, 0, 'cairn-wisp', 'crypt'));
  assert.equal(g.atk(vorn), 3400);
  g.destroy(vorn);
  settle(g);
  pick(g, U(g, 0, 'hollow-footman', 'crypt'));
  assert.deepEqual(zoneIds(g, 0, 'hand'), ['hollow-footman']);
});

test('Open the Ossuary mills 3 then takes a creature from the crypt', () => {
  const g = position({players: [{hand: ['open-the-ossuary'], deck: ['pale-reaver', 'hollow-footman', 'cairn-wisp', 'cairn-wisp']}, {}]});
  take(g, 'activate', {uid: U(g, 0, 'open-the-ossuary', 'hand')});
  pick(g, U(g, 0, 'hollow-footman', 'deck'));  // asked from the rolled-back state: the card is still in the deck
  assert.deepEqual(zoneIds(g, 0, 'hand'), ['hollow-footman']);
  assert.equal(zoneIds(g, 0, 'crypt').length, 3, 'open-the-ossuary and two of the milled cards');
});

test('Grave Recall banishes one crypt card and Calls a creature; it needs two cards in the crypt', () => {
  let g = position({players: [{hand: ['grave-recall'], crypt: ['hollow-footman']}, {}]});
  assert.ok(!can(g, 'activate', {uid: U(g, 0, 'grave-recall', 'hand')}));
  g = position({players: [{hand: ['grave-recall'], crypt: ['hollow-footman', 'cairn-wisp']}, {}]});
  take(g, 'activate', {uid: U(g, 0, 'grave-recall', 'hand')});
  pick(g, U(g, 0, 'cairn-wisp', 'crypt'));
  assert.deepEqual(zoneIds(g, 0, 'mon'), ['hollow-footman']);
  assert.deepEqual(zoneIds(g, 0, 'void'), ['cairn-wisp']);
});

test('Tithe of Bones: banish 3, destroy a creature', () => {
  const g = position({players: [{hand: ['tithe-of-bones'], crypt: ['cairn-wisp', 'cairn-wisp', 'cairn-wisp']}, {mon: ['pale-reaver']}]});
  take(g, 'activate', {uid: U(g, 0, 'tithe-of-bones', 'hand')});
  assert.deepEqual(zoneIds(g, 1, 'mon'), []);
  assert.equal(zoneIds(g, 0, 'void').length, 3);
});

test('Necropolis of Whispers: +200 ATK and a once-per-turn mill', () => {
  const g = position({players: [{terrain: 'necropolis-of-whispers', mon: ['hollow-footman'], deck: ['cairn-wisp', 'cairn-wisp']}, {}]});
  assert.equal(g.atk(U(g, 0, 'hollow-footman', 'mon')), 1200);
  take(g, 'activate', {uid: U(g, 0, 'necropolis-of-whispers', 'terrain')});
  assert.equal(zoneIds(g, 0, 'crypt').length, 2);
});

test('Mourner\'s Toll negates an attack and mills 2', () => {
  const g = position({phase: 'battle', players: [{mon: ['pale-reaver']}, {sup: ['mourners-toll'], deck: ['cairn-wisp', 'cairn-wisp']}]});
  take(g, 'attack', {uid: U(g, 0, 'pale-reaver', 'mon'), target: null});
  take(g, 'activate', {uid: U(g, 1, 'mourners-toll', 'sup')});
  assert.equal(g.life(1), 8000);
  assert.equal(zoneIds(g, 1, 'crypt').length, 3, 'two milled cards and the ambush itself');
});

test('Unquiet Grave: banish a crypt card, Call a creature in guard position', () => {
  const g = position({phase: 'battle', players: [{mon: ['pale-reaver']}, {sup: ['unquiet-grave'], crypt: ['hollow-footman', 'cairn-wisp']}]});
  take(g, 'attack', {uid: U(g, 0, 'pale-reaver', 'mon'), target: null});
  take(g, 'activate', {uid: U(g, 1, 'unquiet-grave', 'sup')});
  pick(g, U(g, 1, 'cairn-wisp', 'crypt'));
  assert.equal(g.card(U(g, 1, 'hollow-footman', 'mon')).pos, 'def');
});

test('Curse of the Fallen: banish 2 and negate a rite', () => {
  const g = position({players: [{hand: ['open-the-ossuary'], deck: ['cairn-wisp', 'cairn-wisp', 'cairn-wisp']}, {sup: ['curse-of-the-fallen'], crypt: ['cairn-wisp', 'cairn-wisp']}]});
  take(g, 'activate', {uid: U(g, 0, 'open-the-ossuary', 'hand')});
  take(g, 'activate', {uid: U(g, 1, 'curse-of-the-fallen', 'sup')});
  assert.equal(zoneIds(g, 1, 'void').length, 2);
  assert.equal(zoneIds(g, 0, 'crypt').length, 1, 'only the negated rite: nothing was milled');
});

test('Vigil of the Lost: negates the attack, then draws once per turn when your creature is destroyed', () => {
  const g = position({phase: 'battle', players: [{mon: ['pale-reaver']}, {sup: ['vigil-of-the-lost'], mon: ['cairn-wisp', 'hollow-footman'], deck: ['pale-reaver', 'pale-reaver']}]});
  take(g, 'attack', {uid: U(g, 0, 'pale-reaver', 'mon'), target: U(g, 1, 'hollow-footman', 'mon')});
  take(g, 'activate', {uid: U(g, 1, 'vigil-of-the-lost', 'sup')});
  g.destroy(U(g, 1, 'cairn-wisp', 'mon'));
  settle(g);
  g.destroy(U(g, 1, 'hollow-footman', 'mon'));
  settle(g);
  assert.equal(zoneIds(g, 1, 'hand').length, 1);
});

test('combo: Acolyte fills the crypt, Gravebound Knight grows, Hollow Study discards Phantom which returns', () => {
  const g = position({players: [{hand: ['dirge-acolyte', 'hollow-study', 'restless-phantom'], mon: ['gravebound-knight'], deck: ['hollow-footman', 'pale-reaver', 'cairn-wisp', 'cairn-wisp', 'cairn-wisp']}, {}]});
  const knight = U(g, 0, 'gravebound-knight', 'mon');
  take(g, 'summon', {uid: U(g, 0, 'dirge-acolyte', 'hand')});
  assert.equal(g.atk(knight), 1800);
  take(g, 'activate', {uid: U(g, 0, 'hollow-study', 'hand')});
  assert.deepEqual(zoneIds(g, 0, 'mon').sort(), ['dirge-acolyte', 'gravebound-knight', 'restless-phantom']);
  assert.equal(g.atk(knight), 1800, 'the Phantom left the crypt again');
  assert.equal(zoneIds(g, 0, 'hand').length, 2);
});
