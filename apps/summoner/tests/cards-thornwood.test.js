import '../src/cards/thornwood.js';
import './pool.js';  // Grunt, Giant, Pup, Draw Two and Mite are only used as sparring partners
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {deck} from '../src/cards/thornwood.js';
import {deckProblems} from './deck-check-b.js';
import {position, U, take, can, pick} from './helpers.js';

const life = (g, p) => g.life(p);
const ids = (g, p, zone) => g.list(p, zone).map(u => g.s.c[u].id).sort();
const atk = (g, p, id) => g.atk(U(g, p, id, 'mon'));

test('deck export: 40 main cards, ids exist, at most 3 copies', () => {
  assert.deepEqual(deckProblems(deck), []);
});

test('Seedkeeper finds a Thornwood rite; Thornpelt Wolf finds a beast of level 3 or lower', () => {
  let g = position({players: [{hand: ['seedkeeper'], deck: ['briar-boar', 'thorn-collar']}, {}]});
  take(g, 'summon', {uid: U(g, 0, 'seedkeeper', 'hand')});
  assert.deepEqual(g.s.pending.options, [U(g, 0, 'thorn-collar', 'deck')]);
  pick(g, U(g, 0, 'thorn-collar', 'deck'));
  g = position({players: [{hand: ['thornpelt-wolf'], deck: ['briar-boar', 'thorn-cub']}, {}]});
  take(g, 'summon', {uid: U(g, 0, 'thornpelt-wolf', 'hand')});
  assert.deepEqual(g.s.pending.options, [U(g, 0, 'thorn-cub', 'deck')]);
});

test('Briar Boar has pierce; Thicket Stalker attacks directly past a blocker', () => {
  let g = position({phase: 'battle', players: [{mon: ['briar-boar']}, {mon: [{id: 'pup', pos: 'def'}]}]});
  take(g, 'attack', {uid: U(g, 0, 'briar-boar', 'mon'), target: U(g, 1, 'pup', 'mon')});
  assert.equal(life(g, 1), 8000 - 1100);
  g = position({phase: 'battle', players: [{mon: ['thicket-stalker', 'briar-boar']}, {mon: ['grunt']}]});
  assert.ok(can(g, 'attack', {uid: U(g, 0, 'thicket-stalker', 'mon'), target: null}));
  assert.ok(!can(g, 'attack', {uid: U(g, 0, 'briar-boar', 'mon'), target: null}));
});

test('Hunt Leader: after it destroys a creature, Call a big beast from the hand', () => {
  const g = position({phase: 'battle', players: [{mon: ['hunt-leader'], hand: ['thornmaw-behemoth']}, {mon: ['pup']}]});
  take(g, 'attack', {uid: U(g, 0, 'hunt-leader', 'mon'), target: U(g, 1, 'pup', 'mon')});
  assert.deepEqual(ids(g, 0, 'mon'), ['hunt-leader', 'thornmaw-behemoth']);
});

test('Fang Sprout (+300) and Root-Claw Bear (+500) keep their ATK after a win', () => {
  const g = position({phase: 'battle', players: [{mon: ['fang-sprout', 'root-claw-bear']}, {mon: ['pup', 'mite']}]});
  take(g, 'attack', {uid: U(g, 0, 'fang-sprout', 'mon'), target: U(g, 1, 'pup', 'mon')});
  take(g, 'attack', {uid: U(g, 0, 'root-claw-bear', 'mon'), target: U(g, 1, 'mite', 'mon')});
  assert.equal(atk(g, 0, 'fang-sprout'), 1600);
  assert.equal(atk(g, 0, 'root-claw-bear'), 2700);
});

test('Thornmaw Behemoth: pierce plus 800 damage when it destroys a creature', () => {
  const g = position({phase: 'battle', players: [{mon: ['thornmaw-behemoth']}, {mon: [{id: 'pup', pos: 'def'}]}]});
  take(g, 'attack', {uid: U(g, 0, 'thornmaw-behemoth', 'mon'), target: U(g, 1, 'pup', 'mon')});
  assert.equal(life(g, 1), 8000 - 2400 - 800);
});

test('Ancient Oakhide and Deep Thicket buff beasts (Thicket buffs any beast you control)', () => {
  const g = position({players: [{mon: ['ancient-oakhide', 'briar-boar', 'grunt'], terrain: 'deep-thicket'}, {mon: ['pup']}]});
  assert.equal(atk(g, 0, 'briar-boar'), 1700 + 200 + 300);
  assert.equal(atk(g, 0, 'grunt'), 1800 + 300, 'Oakhide only buffs Thornwood beasts');
  assert.equal(atk(g, 1, 'pup'), 800, 'opponent creatures are not buffed');
});

test('gear: Thorn Collar gives pierce, Claw Wraps burns on a win, Vine Leash gives a direct attack', () => {
  let g = position({players: [{hand: ['thorn-collar'], mon: ['rockhide-ram']}, {}]});
  take(g, 'activate', {uid: U(g, 0, 'thorn-collar', 'hand')});
  assert.ok(g.has(U(g, 0, 'rockhide-ram', 'mon'), 'pierce'));
  assert.equal(atk(g, 0, 'rockhide-ram'), 2200);
  g = position({players: [{hand: ['claw-wraps'], mon: ['rockhide-ram']}, {mon: ['pup']}]});
  take(g, 'activate', {uid: U(g, 0, 'claw-wraps', 'hand')});
  take(g, 'phase', {to: 'battle'});
  take(g, 'attack', {uid: U(g, 0, 'rockhide-ram', 'mon'), target: U(g, 1, 'pup', 'mon')});
  assert.equal(life(g, 1), 8000 - (2100 - 800) - 500);
  g = position({players: [{hand: ['vine-leash'], mon: ['rockhide-ram']}, {mon: ['grunt']}]});
  take(g, 'activate', {uid: U(g, 0, 'vine-leash', 'hand')});
  take(g, 'phase', {to: 'battle'});
  assert.ok(can(g, 'attack', {uid: U(g, 0, 'rockhide-ram', 'mon'), target: null}));
});

test('Wild Pursuit (quick) gives 800 ATK until the end of the turn', () => {
  const g = position({players: [{hand: ['wild-pursuit'], mon: ['briar-boar']}, {}]});
  take(g, 'activate', {uid: U(g, 0, 'wild-pursuit', 'hand')});
  assert.equal(atk(g, 0, 'briar-boar'), 2500);
});

test('Stampede Call Calls a beast of level 4 or lower from the deck, not a bigger one', () => {
  const g = position({players: [{hand: ['stampede-call'], deck: ['thornmaw-behemoth', 'briar-boar']}, {}]});
  take(g, 'activate', {uid: U(g, 0, 'stampede-call', 'hand')});
  assert.deepEqual(ids(g, 0, 'mon'), ['briar-boar']);
});

test('Alpha of the Briar: stack two level 4 beasts; detach to shrink an enemy', () => {
  const g = position({players: [{mon: ['briar-boar', 'rockhide-ram'], vault: ['alpha-of-the-briar']}, {mon: ['grunt']}]});
  take(g, 'stack', {uid: U(g, 0, 'alpha-of-the-briar', 'vault')});
  const alpha = U(g, 0, 'alpha-of-the-briar', 'mon');
  assert.ok(g.has(alpha, 'pierce'));
  take(g, 'activate', {uid: alpha});
  assert.equal(atk(g, 1, 'grunt'), 300);
  assert.equal(g.card(alpha).charges.length, 1);
});

test('Grovewarden Elder: chord Summon from Hunt Leader and Fang Sprout destroys a creature', () => {
  const g = position({players: [{mon: ['hunt-leader', 'fang-sprout'], vault: ['grovewarden-elder']}, {mon: ['grunt']}]});
  take(g, 'chord', {uid: U(g, 0, 'grovewarden-elder', 'vault')});
  pick(g, U(g, 0, 'fang-sprout', 'mon'));
  assert.deepEqual(ids(g, 0, 'mon'), ['grovewarden-elder']);
  assert.deepEqual(ids(g, 1, 'crypt'), ['grunt']);
});

test('Spiked Hollow kills a weak attacker and ignores a strong one', () => {
  let g = position({phase: 'battle', tp: 1, players: [{sup: [{id: 'spiked-hollow', face: false}]}, {mon: ['grunt']}]});
  take(g, 'attack', {uid: U(g, 1, 'grunt', 'mon'), target: null});
  take(g, 'activate', {uid: U(g, 0, 'spiked-hollow', 'sup')});
  assert.deepEqual(ids(g, 1, 'crypt'), ['grunt']);
  assert.equal(life(g, 0), 8000);
  g = position({phase: 'battle', tp: 1, players: [{sup: [{id: 'spiked-hollow', face: false}]}, {mon: ['giant']}]});
  take(g, 'attack', {uid: U(g, 1, 'giant', 'mon'), target: null});
  assert.equal(life(g, 0), 5000, 'no window opened for a 3000 ATK attacker');
});

test('Steel Jaw Trap destroys a level 4 summon; Briar Reprisal negates a rite and burns', () => {
  let g = position({tp: 1, players: [{sup: [{id: 'steel-jaw-trap', face: false}]}, {hand: ['grunt']}]});
  take(g, 'summon', {uid: U(g, 1, 'grunt', 'hand')});
  take(g, 'activate', {uid: U(g, 0, 'steel-jaw-trap', 'sup')});
  assert.deepEqual(ids(g, 1, 'mon'), []);
  g = position({tp: 1, players: [{sup: [{id: 'briar-reprisal', face: false}]}, {hand: ['draw-two'], deck: ['mite', 'mite']}]});
  take(g, 'activate', {uid: U(g, 1, 'draw-two', 'hand')});
  take(g, 'activate', {uid: U(g, 0, 'briar-reprisal', 'sup')});
  assert.equal(g.z(1, 'hand').length, 0);
  assert.equal(life(g, 1), 7200);
});

test('Rake and Gore: a defending beast gains 600 ATK and pierce in the damage step', () => {
  const g = position({phase: 'battle', tp: 1, players: [{mon: ['fang-sprout'], sup: [{id: 'rake-and-gore', face: false}]}, {mon: ['grunt']}]});
  take(g, 'attack', {uid: U(g, 1, 'grunt', 'mon'), target: U(g, 0, 'fang-sprout', 'mon')});
  take(g, 'activate', {uid: U(g, 0, 'rake-and-gore', 'sup')});
  assert.deepEqual(ids(g, 1, 'crypt'), ['grunt']);
  assert.deepEqual(ids(g, 0, 'mon'), ['fang-sprout']);
});

test('full combo: Stampede Call, Thorn Collar, Hunt Leader wins and Calls Behemoth, Boar and Behemoth swing directly', () => {
  const g = position({players: [{hand: ['stampede-call', 'thorn-collar', 'thornmaw-behemoth'], mon: ['hunt-leader'], deck: ['briar-boar']}, {mon: ['pup']}]});
  take(g, 'activate', {uid: U(g, 0, 'stampede-call', 'hand')});
  take(g, 'activate', {uid: U(g, 0, 'thorn-collar', 'hand')});
  pick(g, U(g, 0, 'hunt-leader', 'mon'));
  take(g, 'phase', {to: 'battle'});
  take(g, 'attack', {uid: U(g, 0, 'hunt-leader', 'mon'), target: U(g, 1, 'pup', 'mon')});
  assert.deepEqual(ids(g, 0, 'mon'), ['briar-boar', 'hunt-leader', 'thornmaw-behemoth']);
  assert.equal(life(g, 1), 8000 - 1300);
  take(g, 'attack', {uid: U(g, 0, 'briar-boar', 'mon'), target: null});
  take(g, 'attack', {uid: U(g, 0, 'thornmaw-behemoth', 'mon'), target: null});
  assert.equal(life(g, 1), 8000 - 1300 - 1700 - 3000);
});
