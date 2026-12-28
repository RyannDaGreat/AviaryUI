import '../src/cards/clockwork.js';
import './pool.js';  // Grunt, Mid, Pup, Smite, Draw Two and Mite are only used as sparring partners
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {deck} from '../src/cards/clockwork.js';
import {deckProblems} from './deck-check-b.js';
import {position, U, take, can, pick, yes} from './helpers.js';

const life = (g, p) => g.life(p);
const ids = (g, p, zone) => g.list(p, zone).map(u => g.s.c[u].id).sort();
const atk = (g, p, id) => g.atk(U(g, p, id, 'mon'));

test('deck export: 40 main cards, ids exist, at most 3 copies', () => {
  assert.deepEqual(deckProblems(deck), []);
});

test('Winding Cog and Tinker Apprentice search the right cards', () => {
  let g = position({players: [{hand: ['winding-cog'], deck: ['spring-soldier', 'assembly-line', 'smite']}, {}]});
  take(g, 'summon', {uid: U(g, 0, 'winding-cog', 'hand')});
  assert.deepEqual(g.s.pending.options, [U(g, 0, 'assembly-line', 'deck')]);
  pick(g, U(g, 0, 'assembly-line', 'deck'));
  g = position({players: [{hand: ['tinker-apprentice'], deck: ['mainspring-smith', 'spring-soldier']}, {}]});
  take(g, 'summon', {uid: U(g, 0, 'tinker-apprentice', 'hand')});
  assert.deepEqual(g.s.pending.options, [U(g, 0, 'spring-soldier', 'deck')], 'level 3 or less only');
});

test('Scrap Collector recovers a machine, never a merge creature', () => {
  const g = position({players: [{hand: ['scrap-collector'], crypt: ['twin-gear-brute', 'iron-pendulum']}, {}]});
  take(g, 'summon', {uid: U(g, 0, 'scrap-collector', 'hand')});
  yes(g);
  assert.deepEqual(ids(g, 0, 'hand'), ['iron-pendulum']);
});

test('Mainspring Smith Calls a level 2 machine from the hand, and its summon trigger fires', () => {
  const g = position({players: [{mon: ['mainspring-smith'], hand: ['winding-cog', 'spring-soldier'], deck: ['assembly-line']}, {}]});
  take(g, 'activate', {uid: U(g, 0, 'mainspring-smith', 'mon')});
  pick(g, U(g, 0, 'assembly-line', 'deck'));
  assert.deepEqual(ids(g, 0, 'mon'), ['mainspring-smith', 'winding-cog']);
  assert.deepEqual(ids(g, 0, 'hand'), ['assembly-line', 'spring-soldier']);
});

test('Assembly Line merges Twin-Gear Brute from two machines; Brute draws', () => {
  const g = position({players: [{hand: ['assembly-line'], mon: ['spring-soldier', 'iron-pendulum'], deck: ['winding-cog'], vault: ['twin-gear-brute']}, {}]});
  take(g, 'activate', {uid: U(g, 0, 'assembly-line', 'hand')});
  pick(g, U(g, 0, 'spring-soldier', 'mon'));
  assert.deepEqual(ids(g, 0, 'mon'), ['twin-gear-brute']);
  assert.deepEqual(ids(g, 0, 'hand'), ['winding-cog']);
  assert.equal(g.card(U(g, 0, 'twin-gear-brute', 'mon')).summonKind, 'merge');
});

test('Flywheel Drone draws when it is used as material', () => {
  const g = position({players: [{hand: ['assembly-line'], mon: ['flywheel-drone', 'iron-pendulum'], deck: ['rivet-hound', 'winding-cog'], vault: ['twin-gear-brute']}, {}]});
  take(g, 'activate', {uid: U(g, 0, 'assembly-line', 'hand')});
  pick(g, U(g, 0, 'flywheel-drone', 'mon'));
  assert.deepEqual(ids(g, 0, 'hand'), ['rivet-hound', 'winding-cog'], 'one card from the Drone and one from the Brute');
});

test('Parts Shelf merges from the hand only and draws; it cannot use the field', () => {
  let g = position({players: [{hand: ['parts-shelf'], mon: ['spring-soldier', 'iron-pendulum'], vault: ['twin-gear-brute']}, {}]});
  assert.ok(!can(g, 'activate', {uid: U(g, 0, 'parts-shelf', 'hand')}));
  g = position({players: [{hand: ['parts-shelf', 'spring-soldier', 'iron-pendulum'], deck: ['rivet-hound', 'winding-cog'], vault: ['twin-gear-brute']}, {}]});
  take(g, 'activate', {uid: U(g, 0, 'parts-shelf', 'hand')});
  pick(g, U(g, 0, 'spring-soldier', 'hand'));
  assert.deepEqual(ids(g, 0, 'mon'), ['twin-gear-brute']);
  assert.deepEqual(ids(g, 0, 'hand'), ['rivet-hound', 'winding-cog'], 'one draw from Parts Shelf and one from the Brute');
});

test('Foundry Pull pays 1000 life and merges using a machine from the deck', () => {
  const g = position({players: [{hand: ['foundry-pull'], mon: ['spring-soldier'], deck: ['iron-pendulum'], vault: ['twin-gear-brute']}, {}]});
  take(g, 'activate', {uid: U(g, 0, 'foundry-pull', 'hand')});
  pick(g, U(g, 0, 'spring-soldier', 'mon'));
  assert.deepEqual(ids(g, 0, 'mon'), ['twin-gear-brute']);
  assert.equal(life(g, 0), 7000);
  assert.deepEqual(ids(g, 0, 'crypt'), ['foundry-pull', 'iron-pendulum', 'spring-soldier']);
});

test('Brasshaven Walker (2-3 spark creatures) attacks twice per Battle Phase', () => {
  let g = position({players: [{hand: ['assembly-line'], mon: ['spring-soldier', 'winding-cog'], vault: ['brasshaven-walker']}, {}]});
  take(g, 'activate', {uid: U(g, 0, 'assembly-line', 'hand')});
  assert.deepEqual(ids(g, 0, 'mon'), ['brasshaven-walker']);
  g = position({phase: 'battle', players: [{mon: ['brasshaven-walker']}, {}]});
  const walker = U(g, 0, 'brasshaven-walker', 'mon');
  take(g, 'attack', {uid: walker, target: null});
  take(g, 'attack', {uid: walker, target: null});
  assert.equal(life(g, 1), 8000 - 2 * 2700);
});

test('Colossal Clockhorse merges from two named cards and one other machine; it survives battle', () => {
  const g = position({players: [{hand: ['assembly-line'], mon: ['iron-pendulum', 'spring-soldier', 'rivet-hound'], vault: ['colossal-clockhorse']}, {}]});
  take(g, 'activate', {uid: U(g, 0, 'assembly-line', 'hand')});
  assert.deepEqual(ids(g, 0, 'mon'), ['colossal-clockhorse']);
  assert.ok(g.has(U(g, 0, 'colossal-clockhorse', 'mon'), 'safeBattle'));
});

test('Great Mainspring Engine (3-4 machines) puts two of its materials back on the field', () => {
  const g = position({players: [{hand: ['assembly-line'], mon: ['spring-soldier', 'iron-pendulum', 'rivet-hound'], vault: ['great-mainspring-engine']}, {}]});
  take(g, 'activate', {uid: U(g, 0, 'assembly-line', 'hand')});
  pick(g, U(g, 0, 'spring-soldier', 'crypt'), U(g, 0, 'rivet-hound', 'crypt'));
  assert.deepEqual(ids(g, 0, 'mon'), ['great-mainspring-engine', 'rivet-hound', 'spring-soldier']);
});

test('Orrery Sovereign merges from a merge creature on the field, buffs machines and fetches a gear rite', () => {
  const g = position({players: [{hand: ['assembly-line'], mon: ['twin-gear-brute', 'spring-soldier', 'rivet-hound'], deck: ['piston-plate', 'overclock-coil'], vault: ['orrery-sovereign']}, {}]});
  take(g, 'activate', {uid: U(g, 0, 'assembly-line', 'hand')});
  pick(g, U(g, 0, 'spring-soldier', 'mon'));
  pick(g, U(g, 0, 'overclock-coil', 'deck'));
  assert.deepEqual(ids(g, 0, 'hand'), ['overclock-coil']);
  assert.equal(atk(g, 0, 'rivet-hound'), 1200 + 300);
});

test('gear rites: Piston Plate adds stats; Overclock Coil adds a second attack', () => {
  let g = position({players: [{hand: ['piston-plate'], mon: ['spring-soldier']}, {}]});
  take(g, 'activate', {uid: U(g, 0, 'piston-plate', 'hand')});
  assert.equal(atk(g, 0, 'spring-soldier'), 1800);
  assert.equal(g.dfn(U(g, 0, 'spring-soldier', 'mon')), 1500);
  g = position({players: [{hand: ['overclock-coil'], mon: ['spring-soldier']}, {}]});
  take(g, 'activate', {uid: U(g, 0, 'overclock-coil', 'hand')});
  take(g, 'phase', {to: 'battle'});
  const soldier = U(g, 0, 'spring-soldier', 'mon');
  take(g, 'attack', {uid: soldier, target: null});
  take(g, 'attack', {uid: soldier, target: null});
  assert.equal(life(g, 1), 8000 - 2 * 1700);
});

test('Salvage Run returns machines to the hand but not merge creatures', () => {
  const g = position({players: [{hand: ['salvage-run'], crypt: ['spring-soldier', 'twin-gear-brute']}, {}]});
  take(g, 'activate', {uid: U(g, 0, 'salvage-run', 'hand')});
  assert.deepEqual(ids(g, 0, 'hand'), ['spring-soldier']);
});

test('Gearwright Sentry cannot be destroyed by effects', () => {
  const g = position({players: [{mon: ['gearwright-sentry']}, {}]});
  assert.deepEqual(g.destroy(U(g, 0, 'gearwright-sentry', 'mon')), []);
});

test('ambushes: Steam Vent, Short Circuit, Gear Jam and Spring Trap', () => {
  let g = position({phase: 'battle', tp: 1, players: [{sup: [{id: 'steam-vent', face: false}]}, {mon: ['grunt']}]});
  take(g, 'attack', {uid: U(g, 1, 'grunt', 'mon'), target: null});
  take(g, 'activate', {uid: U(g, 0, 'steam-vent', 'sup')});
  assert.equal(life(g, 0), 8000);
  g = position({phase: 'battle', tp: 1, players: [{mon: ['spring-soldier'], sup: [{id: 'short-circuit', face: false}]}, {mon: ['grunt']}]});
  take(g, 'attack', {uid: U(g, 1, 'grunt', 'mon'), target: U(g, 0, 'spring-soldier', 'mon')});
  take(g, 'activate', {uid: U(g, 0, 'short-circuit', 'sup')});
  assert.equal(g.dfn(U(g, 0, 'spring-soldier', 'mon')), 1100);
  assert.equal(ids(g, 0, 'mon').length, 1);
  g = position({tp: 1, players: [{hand: ['winding-cog'], sup: [{id: 'gear-jam', face: false}]}, {hand: ['draw-two'], deck: ['mite', 'mite']}]});
  take(g, 'activate', {uid: U(g, 1, 'draw-two', 'hand')});
  take(g, 'activate', {uid: U(g, 0, 'gear-jam', 'sup')});
  assert.equal(g.z(1, 'hand').length, 0);
  assert.deepEqual(ids(g, 0, 'crypt'), ['gear-jam', 'winding-cog']);
  g = position({tp: 1, players: [{sup: [{id: 'spring-trap', face: false}]}, {hand: ['grunt']}]});
  take(g, 'summon', {uid: U(g, 1, 'grunt', 'hand')});
  take(g, 'activate', {uid: U(g, 0, 'spring-trap', 'sup')});
  assert.deepEqual(ids(g, 1, 'mon'), []);
});

test('Spring Trap ignores a level 5 summon', () => {
  const g = position({tp: 1, players: [{sup: [{id: 'spring-trap', face: false}]}, {hand: ['mid'], mon: ['pup']}]});
  take(g, 'summon', {uid: U(g, 1, 'mid', 'hand')});
  assert.equal(g.s.pending.ctx, 'main', 'no response window opened');
});

test('full combo: Cog finds Assembly Line, Line merges Brute from Cog and a hand machine, Brute draws and attacks', () => {
  const g = position({players: [{hand: ['winding-cog', 'spring-soldier'], deck: ['assembly-line', 'rivet-hound'], vault: ['twin-gear-brute']}, {}]});
  take(g, 'summon', {uid: U(g, 0, 'winding-cog', 'hand')});
  pick(g, U(g, 0, 'assembly-line', 'deck'));
  take(g, 'activate', {uid: U(g, 0, 'assembly-line', 'hand')});
  pick(g, U(g, 0, 'winding-cog', 'mon'));
  assert.deepEqual(ids(g, 0, 'mon'), ['twin-gear-brute']);
  assert.equal(g.z(0, 'hand').length, 1, 'the Brute drew a card (the search shuffled the deck)');
  take(g, 'phase', {to: 'battle'});
  take(g, 'attack', {uid: U(g, 0, 'twin-gear-brute', 'mon'), target: null});
  assert.equal(life(g, 1), 8000 - 2400);
});
