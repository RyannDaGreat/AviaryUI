import '../src/cards/marrow-swarm.js';
import './pool.js';  // Grunt, Giant, Mid, Pup, Draw Two and Mite are only used as sparring partners
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {deck} from '../src/cards/marrow-swarm.js';
import {deckProblems} from './deck-check-b.js';
import {position, U, take, pick, yes} from './helpers.js';

const life = (g, p) => g.life(p);
const ids = (g, p, zone) => g.list(p, zone).map(u => g.s.c[u].id).sort();
const atk = (g, p, id) => g.atk(U(g, p, id, 'mon'));
/** Lets queued events fire after a direct engine call. */
const settle = g => { g.s.pending = null; g.pump(); };

test('deck export: 40 main cards, ids exist, at most 3 copies', () => {
  assert.deepEqual(deckProblems(deck), []);
});

test('Marrow Gnat: Normal Summon Calls a small swarm creature from the deck', () => {
  const g = position({players: [{hand: ['marrow-gnat'], deck: ['ossuary-rat', 'charnel-brood']}, {}]});
  take(g, 'summon', {uid: U(g, 0, 'marrow-gnat', 'hand')});
  assert.deepEqual(ids(g, 0, 'mon'), ['marrow-gnat', 'ossuary-rat']);
});

test('Pallbearer Rat: when offered it Calls a small swarm creature from the deck', () => {
  const g = position({players: [{hand: ['marrow-matron'], mon: ['pallbearer-rat'], deck: ['marrow-gnat']}, {}]});
  take(g, 'summon', {uid: U(g, 0, 'marrow-matron', 'hand')});
  assert.deepEqual(ids(g, 0, 'mon'), ['marrow-gnat', 'marrow-matron']);
  assert.deepEqual(ids(g, 0, 'crypt'), ['pallbearer-rat']);
});

test('Tithe Collector draws when a creature is offered; Matron then Calls from the crypt', () => {
  const g = position({players: [{hand: ['marrow-matron'], mon: ['tithe-collector', 'ossuary-rat'], deck: ['gravecrawler']}, {}]});
  take(g, 'summon', {uid: U(g, 0, 'marrow-matron', 'hand')});
  pick(g, U(g, 0, 'ossuary-rat', 'mon'));
  yes(g);  // Marrow Matron: Call the offered rat back from the crypt
  assert.deepEqual(ids(g, 0, 'hand'), ['gravecrawler']);
  assert.deepEqual(ids(g, 0, 'mon'), ['marrow-matron', 'ossuary-rat', 'tithe-collector']);
});

test('growing ATK: Horde Marcher counts the field, Charnel Brood and Boneyard Tyrant count the crypt', () => {
  const g = position({players: [{mon: ['horde-marcher', 'ossuary-rat', 'marrow-gnat', 'charnel-brood', 'boneyard-tyrant'], crypt: ['gravecrawler', 'ossuary-rat']}, {}]});
  assert.equal(atk(g, 0, 'horde-marcher'), 1300 + 4 * 200);
  assert.equal(atk(g, 0, 'charnel-brood'), 1000 + 2 * 200);
  assert.equal(atk(g, 0, 'boneyard-tyrant'), 2200 + 2 * 200);
});

test('Marrow Matron Calls up to 2 small swarm creatures from the crypt', () => {
  const g = position({players: [{hand: ['marrow-matron'], mon: ['gravecrawler'], crypt: ['ossuary-rat', 'marrow-gnat']}, {}]});
  take(g, 'summon', {uid: U(g, 0, 'marrow-matron', 'hand')});
  yes(g);
  pick(g, U(g, 0, 'ossuary-rat', 'crypt'), U(g, 0, 'marrow-gnat', 'crypt'));
  assert.deepEqual(ids(g, 0, 'mon'), ['marrow-gnat', 'marrow-matron', 'ossuary-rat']);
});

test('Ossuary Colossus: Call from the hand by banishing 3 swarm creatures; it destroys a creature', () => {
  const g = position({players: [{hand: ['ossuary-colossus'], crypt: ['ossuary-rat', 'marrow-gnat', 'gravecrawler']}, {mon: ['grunt']}]});
  take(g, 'activate', {uid: U(g, 0, 'ossuary-colossus', 'hand'), eff: 'rise'});
  assert.deepEqual(ids(g, 0, 'mon'), ['ossuary-colossus']);
  assert.equal(g.z(0, 'void').length, 3);
  assert.deepEqual(ids(g, 1, 'crypt'), ['grunt']);
});

test('Heap of the Fallen: stack two level 3 swarm creatures, detach to Call one back', () => {
  const g = position({players: [{mon: ['pallbearer-rat', 'gravecrawler'], vault: ['heap-of-the-fallen']}, {}]});
  take(g, 'stack', {uid: U(g, 0, 'heap-of-the-fallen', 'vault')});
  const heap = U(g, 0, 'heap-of-the-fallen', 'mon');
  assert.equal(g.card(heap).charges.length, 2);
  take(g, 'activate', {uid: heap});
  assert.equal(g.card(heap).charges.length, 1);
  assert.equal(g.list(0, 'mon').length, 2, 'the detached creature came back onto the field');
});

test('Skull Choir Mound: detach a charge to destroy an enemy creature, once per turn', () => {
  const g = position({players: [{mon: ['pallbearer-rat', 'gravecrawler'], vault: ['skull-choir-mound']}, {mon: ['grunt', 'pup']}]});
  take(g, 'stack', {uid: U(g, 0, 'skull-choir-mound', 'vault')});
  const mound = U(g, 0, 'skull-choir-mound', 'mon');
  take(g, 'activate', {uid: mound});
  pick(g, U(g, 1, 'grunt', 'mon'));
  assert.deepEqual(ids(g, 1, 'crypt'), ['grunt']);
  assert.ok(!g.s.pending.options.some(o => o.type === 'activate' && o.uid === mound), 'once per turn');
});

test('Bone Whistle Calls up to 2 small swarm creatures from the deck', () => {
  const g = position({players: [{hand: ['bone-whistle'], deck: ['ossuary-rat', 'marrow-gnat', 'marrow-gleaner', 'charnel-brood']}, {}]});
  take(g, 'activate', {uid: U(g, 0, 'bone-whistle', 'hand')});
  pick(g, U(g, 0, 'ossuary-rat', 'deck'), U(g, 0, 'marrow-gleaner', 'deck'));
  assert.deepEqual(ids(g, 0, 'mon'), ['marrow-gleaner', 'ossuary-rat']);
});

test('Grave Harvest returns swarm creatures but not Vault creatures; Cull the Weak sends one to draw 2', () => {
  let g = position({players: [{hand: ['grave-harvest'], crypt: ['ossuary-rat', 'heap-of-the-fallen']}, {}]});
  take(g, 'activate', {uid: U(g, 0, 'grave-harvest', 'hand')});
  assert.deepEqual(ids(g, 0, 'hand'), ['ossuary-rat']);
  g = position({players: [{hand: ['cull-the-weak'], mon: ['ossuary-rat'], deck: ['gravecrawler', 'marrow-gnat']}, {}]});
  take(g, 'activate', {uid: U(g, 0, 'cull-the-weak', 'hand')});
  assert.deepEqual(ids(g, 0, 'hand'), ['gravecrawler', 'marrow-gnat']);
  assert.deepEqual(ids(g, 0, 'crypt'), ['cull-the-weak', 'ossuary-rat']);
});

test('Dirge of the Many (+200) and Frenzy of Bones (+500 until end of turn)', () => {
  const g = position({players: [{hand: ['frenzy-of-bones'], mon: ['gravecrawler'], sup: [{id: 'dirge-of-the-many', face: true}]}, {}]});
  assert.equal(atk(g, 0, 'gravecrawler'), 1500);
  take(g, 'activate', {uid: U(g, 0, 'frenzy-of-bones', 'hand')});
  assert.equal(atk(g, 0, 'gravecrawler'), 2000);
});

test('Ossuary Floor: each swarm creature leaving the field costs the opponent 200 life', () => {
  const g = position({players: [{terrain: 'ossuary-floor', mon: ['ossuary-rat', 'marrow-gnat']}, {}]});
  g.destroy([U(g, 0, 'ossuary-rat', 'mon'), U(g, 0, 'marrow-gnat', 'mon')]);
  settle(g);
  assert.equal(life(g, 1), 7600);
});

test('Ribcage Trap negates an attack and Calls a small creature', () => {
  const g = position({phase: 'battle', tp: 1, players: [{sup: [{id: 'ribcage-trap', face: false}], deck: ['ossuary-rat']}, {mon: ['grunt']}]});
  take(g, 'attack', {uid: U(g, 1, 'grunt', 'mon'), target: null});
  take(g, 'activate', {uid: U(g, 0, 'ribcage-trap', 'sup')});
  assert.equal(life(g, 0), 8000);
  assert.deepEqual(ids(g, 0, 'mon'), ['ossuary-rat']);
});

test('Tomb Hook negates a level 5+ summon; Last Rattle negates a rite by sending a swarm creature', () => {
  let g = position({tp: 1, players: [{sup: [{id: 'tomb-hook', face: false}]}, {hand: ['mid'], mon: ['pup']}]});
  take(g, 'summon', {uid: U(g, 1, 'mid', 'hand')});
  take(g, 'activate', {uid: U(g, 0, 'tomb-hook', 'sup')});
  assert.deepEqual(ids(g, 1, 'mon'), [], 'Mid was destroyed by the negated summon');
  g = position({tp: 1, players: [{mon: ['ossuary-rat'], sup: [{id: 'last-rattle', face: false}]}, {hand: ['draw-two'], deck: ['mite', 'mite']}]});
  take(g, 'activate', {uid: U(g, 1, 'draw-two', 'hand')});
  take(g, 'activate', {uid: U(g, 0, 'last-rattle', 'sup')});
  assert.equal(g.z(1, 'hand').length, 0);
  assert.deepEqual(ids(g, 0, 'crypt'), ['last-rattle', 'ossuary-rat']);
});

test('Pack Ambush: a swarm creature gains 1000 ATK in the damage step and wins', () => {
  const g = position({phase: 'battle', tp: 1, players: [{mon: ['gravecrawler'], sup: [{id: 'pack-ambush', face: false}]}, {mon: ['grunt']}]});
  take(g, 'attack', {uid: U(g, 1, 'grunt', 'mon'), target: U(g, 0, 'gravecrawler', 'mon')});
  take(g, 'activate', {uid: U(g, 0, 'pack-ambush', 'sup')});
  assert.deepEqual(ids(g, 1, 'crypt'), ['grunt']);
  assert.deepEqual(ids(g, 0, 'mon'), ['gravecrawler']);
  assert.equal(life(g, 1), 8000 - 500);
});

test('full combo: offer Pallbearer for Matron, refill from deck and crypt, chord into Bonechoir Marshal, swing for lethal', () => {
  const g = position({players: [{hand: ['marrow-matron'], mon: ['gravecrawler', 'pallbearer-rat'], crypt: ['ossuary-rat', 'marrow-gnat'], deck: ['ossuary-rat'], vault: ['bonechoir-marshal']}, {}]});
  take(g, 'summon', {uid: U(g, 0, 'marrow-matron', 'hand')});
  pick(g, U(g, 0, 'pallbearer-rat', 'mon'));
  yes(g);
  pick(g, U(g, 0, 'ossuary-rat', 'crypt'), U(g, 0, 'marrow-gnat', 'crypt'));
  assert.equal(g.list(0, 'mon').length, 5);
  take(g, 'chord', {uid: U(g, 0, 'bonechoir-marshal', 'vault')});
  pick(g, U(g, 0, 'marrow-matron', 'mon'));
  pick(g, U(g, 0, 'gravecrawler', 'crypt'));  // Marshal Calls one creature back (one free slot)
  assert.ok(ids(g, 0, 'mon').includes('bonechoir-marshal'));
  take(g, 'phase', {to: 'battle'});
  for (const uid of g.list(0, 'mon')) take(g, 'attack', {uid, target: null});
  assert.equal(g.s.winner, 0, `life left: ${life(g, 1)}`);
});
