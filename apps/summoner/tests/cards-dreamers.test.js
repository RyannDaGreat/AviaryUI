import '../src/cards/stonewardens.js';
import '../src/cards/dreamers.js';
import './pool.js';  // Grunt, Giant, Mid, Pup, Burner, Draw Two and Mite are only used as sparring partners
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {deck} from '../src/cards/dreamers.js';
import {deckProblems} from './deck-check-b.js';
import {position, U, take, can, pick, endTurn, zoneIds} from './helpers.js';

const life = (g, p) => g.life(p);
const deckSize = (g, p) => g.z(p, 'deck').length;
const FILL = 30;  // cards in each test deck besides the listed ones (see tests/helpers.js)

test('deck export: 40 main cards, ids exist, at most 3 copies', () => {
  assert.deepEqual(deckProblems(deck), []);
});

test('Drowsy Wisp: summon sends the top 3 cards of the opponent\'s deck to the crypt', () => {
  const g = position({players: [{hand: ['drowsy-wisp']}, {}]});
  take(g, 'summon', {uid: U(g, 0, 'drowsy-wisp', 'hand')});
  assert.equal(deckSize(g, 1), FILL - 3);
  assert.equal(g.z(1, 'crypt').length, 3);
});

test('Lullaby Singer mills 3 once per turn', () => {
  const g = position({players: [{mon: ['lullaby-singer']}, {}]});
  take(g, 'activate', {uid: U(g, 0, 'lullaby-singer', 'mon')});
  assert.equal(deckSize(g, 1), FILL - 3);
  assert.ok(!can(g, 'activate', {uid: U(g, 0, 'lullaby-singer', 'mon')}));
});

test('Hourglass Specter and Dream Tide mill 3 each at the end of your turn, before the opponent draws', () => {
  const g = position({players: [{mon: ['hourglass-specter'], sup: [{id: 'dream-tide', face: true}]}, {}]});
  endTurn(g);
  assert.equal(g.z(1, 'crypt').length, 6);
  assert.equal(deckSize(g, 1), FILL - 6 - 1, 'then the opponent draws 1');
});

test('Dream Weaver draws 2 and puts 1 card back on top of the deck', () => {
  const g = position({players: [{hand: ['dream-weaver'], deck: ['moonlit-sleeper', 'midnight-walker', 'dozing-sprite']}, {}]});
  take(g, 'summon', {uid: U(g, 0, 'dream-weaver', 'hand')});
  pick(g, U(g, 0, 'moonlit-sleeper', 'deck'));
  assert.deepEqual(zoneIds(g, 0, 'hand'), ['midnight-walker']);
  assert.equal(g.s.c[g.z(0, 'deck')[0]].id, 'moonlit-sleeper');
});

test('Sandman and Insomnia Spell stop the opponent\'s next draw (and the spell mills 3)', () => {
  let g = position({players: [{hand: ['sandman']}, {}]});
  take(g, 'summon', {uid: U(g, 0, 'sandman', 'hand')});
  endTurn(g);
  assert.equal(g.z(1, 'hand').length, 0, 'no draw this turn');
  g = position({players: [{hand: ['insomnia-spell']}, {}]});
  take(g, 'activate', {uid: U(g, 0, 'insomnia-spell', 'hand')});
  assert.equal(g.z(1, 'crypt').length, 3);
  endTurn(g);
  assert.equal(g.z(1, 'hand').length, 0);
  endTurn(g); endTurn(g);
  assert.equal(g.z(1, 'hand').length, 1, 'the lock lasted one turn only');
});

test('Dream Shield Warden: no battle damage for you while it is in guard position', () => {
  const attackInto = pos => {
    const g = position({phase: 'battle', tp: 1, players: [{mon: [{id: 'dream-shield-warden', pos}, 'moonlit-sleeper']}, {mon: ['giant']}]});
    take(g, 'attack', {uid: U(g, 1, 'giant', 'mon'), target: U(g, 0, 'moonlit-sleeper', 'mon')});
    return g;
  };
  assert.equal(life(attackInto('def'), 0), 8000);
  assert.equal(life(attackInto('atk'), 0), 8000 - 1700);
});

test('Insomnia Colossus: enemy creatures of level 4 or lower cannot attack', () => {
  const g = position({phase: 'battle', tp: 1, players: [{mon: ['insomnia-colossus']}, {mon: ['grunt', 'mid']}]});
  assert.ok(!can(g, 'attack', {uid: U(g, 1, 'grunt', 'mon')}));
  assert.ok(can(g, 'attack', {uid: U(g, 1, 'mid', 'mon')}));
});

test('Nightmare Reaper grows with their crypt and can be Called from the hand at 15 cards', () => {
  const crypt = n => Array(n).fill('mite');
  let g = position({players: [{hand: ['nightmare-reaper']}, {crypt: crypt(14)}]});
  assert.ok(!can(g, 'activate', {uid: U(g, 0, 'nightmare-reaper', 'hand')}));
  g = position({players: [{hand: ['nightmare-reaper']}, {crypt: crypt(15)}]});
  take(g, 'activate', {uid: U(g, 0, 'nightmare-reaper', 'hand')});
  assert.equal(g.atk(U(g, 0, 'nightmare-reaper', 'mon')), 2000 + 500);
});

test('Nightmare Reaper cannot be Called while Edict of Dust bars level 5 and up (the AI once looped on this offer)', () => {
  const crypt = Array(15).fill('mite');
  const g = position({players: [{hand: ['nightmare-reaper']}, {crypt, sup: [{id: 'edict-of-dust', face: true}]}]});
  assert.ok(!can(g, 'activate', {uid: U(g, 0, 'nightmare-reaper', 'hand')}));
});

test('Dreamweave merges Sovereign of the Long Night: 8 cards on the merge, 4 more each turn', () => {
  const g = position({players: [{hand: ['dreamweave'], mon: ['drowsy-wisp', 'lullaby-singer'], vault: ['sovereign-of-the-long-night']}, {}]});
  take(g, 'activate', {uid: U(g, 0, 'dreamweave', 'hand')});
  assert.equal(g.z(1, 'crypt').length, 8);
  take(g, 'activate', {uid: U(g, 0, 'sovereign-of-the-long-night', 'mon')});
  assert.equal(g.z(1, 'crypt').length, 12);
});

test('Pale Moon Oracle: the opponent cannot attack next turn', () => {
  const g = position({players: [{hand: ['dreamweave'], mon: ['lullaby-singer', 'moonlit-sleeper'], vault: ['pale-moon-oracle']}, {mon: ['grunt']}]});
  take(g, 'activate', {uid: U(g, 0, 'dreamweave', 'hand')});
  endTurn(g);
  take(g, 'phase', {to: 'battle'});
  assert.ok(!can(g, 'attack'));
});

test('Drift Off mills 5; Heavy Eyelids stops one attacker; Pillow of Mercy prevents battle damage', () => {
  let g = position({players: [{hand: ['drift-off']}, {}]});
  take(g, 'activate', {uid: U(g, 0, 'drift-off', 'hand')});
  assert.equal(g.z(1, 'crypt').length, 5);
  g = position({tp: 1, players: [{hand: ['heavy-eyelids']}, {hand: ['pup'], mon: ['grunt']}]});
  take(g, 'summon', {uid: U(g, 1, 'pup', 'hand')});
  take(g, 'activate', {uid: U(g, 0, 'heavy-eyelids', 'hand')});
  pick(g, U(g, 1, 'grunt', 'mon'));
  take(g, 'phase', {to: 'battle'});
  assert.ok(!can(g, 'attack', {uid: U(g, 1, 'grunt', 'mon')}));
  g = position({phase: 'battle', tp: 1, players: [{hand: ['pillow-of-mercy'], mon: ['pup']}, {mon: ['giant']}]});
  take(g, 'attack', {uid: U(g, 1, 'giant', 'mon'), target: U(g, 0, 'pup', 'mon')});
  take(g, 'activate', {uid: U(g, 0, 'pillow-of-mercy', 'hand')});
  assert.equal(life(g, 0), 8000);
});

test('Cold Quilt negates an attack and ends the opponent\'s attacking for the turn', () => {
  const g = position({phase: 'battle', tp: 1, players: [{sup: [{id: 'cold-quilt', face: false}]}, {mon: ['grunt', 'pup']}]});
  take(g, 'attack', {uid: U(g, 1, 'grunt', 'mon'), target: null});
  take(g, 'activate', {uid: U(g, 0, 'cold-quilt', 'sup')});
  assert.equal(life(g, 0), 8000);
  assert.ok(!can(g, 'attack'));
});

test('Drowse Dart: the summoned creature can never attack while it stays', () => {
  const g = position({tp: 1, players: [{sup: [{id: 'drowse-dart', face: false}]}, {hand: ['grunt']}]});
  take(g, 'summon', {uid: U(g, 1, 'grunt', 'hand')});
  take(g, 'activate', {uid: U(g, 0, 'drowse-dart', 'sup')});
  endTurn(g); endTurn(g);
  assert.ok(g.has(U(g, 1, 'grunt', 'mon'), 'cantAttack'));
});

test('Dream Eater Maw and Deep Sleep negate and mill; Mist Veil blocks effect damage', () => {
  let g = position({tp: 1, players: [{sup: [{id: 'dream-eater-maw', face: false}]}, {hand: ['draw-two'], deck: ['mite', 'mite']}]});
  take(g, 'activate', {uid: U(g, 1, 'draw-two', 'hand')});
  take(g, 'activate', {uid: U(g, 0, 'dream-eater-maw', 'sup')});
  assert.equal(g.z(1, 'hand').length, 0);
  assert.equal(g.z(1, 'crypt').length, 1 + 3);
  g = position({tp: 1, players: [{sup: [{id: 'deep-sleep', face: false}]}, {mon: ['burner'], hand: ['mite']}]});
  take(g, 'activate', {uid: U(g, 1, 'burner', 'mon')});
  take(g, 'activate', {uid: U(g, 0, 'deep-sleep', 'sup')});
  assert.equal(life(g, 0), 8000);
  assert.equal(g.z(1, 'crypt').length, 1 + 4);
  g = position({phase: 'battle', tp: 1, players: [{sup: [{id: 'mist-veil', face: false}]}, {mon: ['grunt']}]});
  take(g, 'attack', {uid: U(g, 1, 'grunt', 'mon'), target: null});
  take(g, 'activate', {uid: U(g, 0, 'mist-veil', 'sup')});
  assert.equal(g.damage(0, 500), 0);
});

test('full combo: Wisp, Singer, merged Sovereign and Specter empty a 17-card deck, and the draw step loses', () => {
  const g = position({players: [{hand: ['drowsy-wisp', 'dreamweave'], mon: ['lullaby-singer', 'hourglass-specter'], vault: ['sovereign-of-the-long-night']}, {fill: 17}]});
  take(g, 'summon', {uid: U(g, 0, 'drowsy-wisp', 'hand')});
  take(g, 'activate', {uid: U(g, 0, 'lullaby-singer', 'mon')});
  take(g, 'activate', {uid: U(g, 0, 'dreamweave', 'hand')});
  pick(g, U(g, 0, 'drowsy-wisp', 'mon'), U(g, 0, 'lullaby-singer', 'mon'));
  take(g, 'activate', {uid: U(g, 0, 'sovereign-of-the-long-night', 'mon')});
  assert.equal(deckSize(g, 1), 0);
  endTurn(g);
  assert.equal(g.s.winner, 0);
  assert.match(g.s.reason, /empty deck/);
});
