import test from 'node:test';
import assert from 'node:assert/strict';
import {scenario, put, cast, passUntil, resolveAll, apply, legalActions, chars, findBf, countBf} from './fixtures.js';
import {startGame} from '../src/engine/game.js';
import {parseCost, planPayment, maxX} from '../src/engine/mana.js';
import {clone} from '../src/engine/util.js';

const springs = (s, p, color, n) => Array.from({length: n}, () => put(s, p, 't_sp' + color, 'battlefield'));

test('mulligan: keep, mulligan with bottom, then game starts', () => {
  const deck = Array(40).fill('t_spE');
  const s = startGame({decks: [deck, deck], seed: 5, first: 0});
  assert.equal(s.pending.type, 'mulligan');
  assert.equal(s.pending.player, 0);
  apply(s, {t: 'mulligan'});
  assert.equal(s.pending.type, 'mulligan');
  apply(s, {t: 'keep'});
  assert.equal(s.pending.type, 'bottom');
  assert.equal(s.pending.n, 1);
  assert.throws(() => apply(s, {t: 'bottom', cards: []}));
  const lib = s.players[0].library.length;
  apply(s, {t: 'bottom', cards: [s.players[0].hand[0]]});
  assert.equal(s.players[0].hand.length, 6);
  assert.equal(s.players[0].library.length, lib + 1);
  assert.equal(s.pending.type, 'mulligan');
  assert.equal(s.pending.player, 1);
  apply(s, {t: 'keep'});
  assert.equal(s.step, 'upkeep');
  assert.equal(s.pending.type, 'priority');
});

test('first player skips the first draw, second player draws', () => {
  const s = scenario();
  const h0 = s.players[0].hand.length;
  passUntil(s, 'main1');
  assert.equal(s.players[0].hand.length, h0);
  passUntil(s, 'main1', {active: 1});
  assert.equal(s.active, 1);
  assert.equal(s.players[1].hand.length, 1);
});

test('turn steps go in order and give priority', () => {
  const s = scenario();
  const seen = [];
  while (s.turn === 1) {
    if (s.pending.type === 'priority' && seen[seen.length - 1] !== s.step) seen.push(s.step);
    if (s.pending.type === 'attackers') apply(s, {t: 'attack', list: []});
    else apply(s, {t: 'pass'});
  }
  assert.deepEqual(seen, ['upkeep', 'draw', 'main1', 'combat_begin', 'main2', 'end']);
});

test('one spring per turn, only in your own main phase with an empty stack', () => {
  const s = scenario();
  const a = put(s, 0, 't_spE');
  const b = put(s, 0, 't_spE');
  assert.ok(!legalActions(s).some((x) => x.t === 'play'));
  passUntil(s, 'main1');
  assert.ok(legalActions(s).some((x) => x.t === 'play' && x.oid === a));
  apply(s, {t: 'play', oid: a});
  assert.equal(s.objs[a].zone, 'battlefield');
  assert.ok(!legalActions(s).some((x) => x.t === 'play'));
  assert.throws(() => apply(s, {t: 'play', oid: b}));
});

test('spring that enters tapped', () => {
  const s = scenario();
  const a = put(s, 0, 't_spTapped');
  passUntil(s, 'main1');
  apply(s, {t: 'play', oid: a});
  assert.equal(s.objs[a].tapped, true);
});

test('casting needs the right coloured energy', () => {
  const s = scenario();
  springs(s, 0, 'E', 2);
  const lancer = put(s, 0, 't_lancer');
  passUntil(s, 'main1');
  assert.ok(!legalActions(s).some((x) => x.t === 'cast' && x.oid === lancer));
  const s2 = scenario();
  springs(s2, 0, 'F', 1);
  springs(s2, 0, 'E', 1);
  const l2 = put(s2, 0, 't_lancer');
  passUntil(s2, 'main1');
  assert.ok(legalActions(s2).some((x) => x.t === 'cast' && x.oid === l2));
});

test('payment keeps flexible sources for later (planPayment)', () => {
  const sources = [{oid: 1, colors: ['F']}, {oid: 2, colors: ['F', 'T']}, {oid: 3, colors: ['E']}];
  const plan = planPayment(parseCost('1F'), sources, {});
  const tapped = plan.taps.map((t) => t.oid).sort();
  assert.deepEqual(tapped, [1, 3]);
  assert.equal(planPayment(parseCost('FF'), [{oid: 1, colors: ['F', 'T']}, {oid: 2, colors: ['T']}], {}), null);
  assert.equal(maxX(parseCost('XE'), [{oid: 1, colors: ['E']}, {oid: 2, colors: ['E']}, {oid: 3, colors: ['K']}], {}), 2);
});

test('creature is summoning sick until your next turn; Rush ignores it', () => {
  const s = scenario();
  springs(s, 0, 'E', 4);
  const bear = put(s, 0, 't_bear');
  const hasty = put(s, 0, 't_hasty');
  passUntil(s, 'main1');
  cast(s, bear);
  resolveAll(s);
  cast(s, hasty);
  resolveAll(s);
  while (s.pending.type !== 'attackers') apply(s, {t: 'pass'});
  assert.deepEqual(s.pending.legal, [hasty]);
});

test('creatures from last turn can attack', () => {
  const s = scenario();
  const bear = put(s, 0, 't_bear', 'battlefield');
  passUntil(s, 'main1');
  while (s.pending.type !== 'attackers') apply(s, {t: 'pass'});
  assert.deepEqual(s.pending.legal, [bear]);
});

test('hand size: discard down to seven in cleanup', () => {
  const s = scenario();
  for (let i = 0; i < 9; i++) put(s, 0, 't_bear');
  passUntil(s, 'end');
  apply(s, {t: 'pass'});
  apply(s, {t: 'pass'});
  assert.equal(s.pending.type, 'handsize');
  assert.equal(s.pending.n, 2);
  const picks = s.players[0].hand.slice(0, 2);
  apply(s, {t: 'choose', picks});
  assert.equal(s.players[0].hand.length, 7);
  assert.equal(s.players[0].graveyard.length, 2);
  assert.equal(s.turn, 2);
});

test('drawing from an empty library loses the game', () => {
  const s = scenario();
  s.players[1].library.length = 0;
  passUntil(s, 'main1', {active: 1});
  assert.equal(s.winner, 0);
});

test('zero life loses; both at zero is a draw', () => {
  const s = scenario();
  s.players[1].life = 0;
  apply(s, {t: 'pass'});
  assert.equal(s.winner, 0);
  const s2 = scenario();
  s2.players[0].life = 0;
  s2.players[1].life = -3;
  apply(s2, {t: 'pass'});
  assert.equal(s2.winner, 'draw');
});

test('mana pool empties between steps (mana op)', () => {
  const s = scenario();
  s.players[0].pool = {E: 3};
  passUntil(s, 'main1');
  assert.deepEqual(s.players[0].pool, {});
});

test('cost reduction never removes coloured energy and not below zero', () => {
  const s = scenario();
  springs(s, 0, 'E', 1);
  put(s, 0, 't_costcut', 'battlefield');
  const bear = put(s, 0, 't_bear'); // 1E, reduce 1 generic -> E
  passUntil(s, 'main1');
  cast(s, bear);
  assert.equal(s.stack.length, 1);
});

test('cost increase from opponent permanent', () => {
  const s = scenario();
  springs(s, 0, 'E', 1);
  put(s, 1, 't_tax', 'battlefield');
  const cub = put(s, 0, 't_cub'); // E +1 = 1E, only one spring
  passUntil(s, 'main1');
  assert.ok(!legalActions(s).some((x) => x.t === 'cast' && x.oid === cub));
});

test('replay: same seed and actions give the same game', () => {
  const deck = [...Array(17).fill('t_spE'), ...Array(23).fill('t_bear')];
  const a = startGame({decks: [deck, deck], seed: 99, logOn: false});
  const actions = [];
  let guard = 0;
  while (a.winner === null && guard++ < 400) {
    const acts = legalActions(a);
    const pick = acts[(guard * 7) % acts.length];
    actions.push(pick);
    apply(a, pick, {trusted: true});
  }
  const b = startGame({decks: [deck, deck], seed: 99, logOn: false});
  for (const x of actions) apply(b, x, {trusted: true});
  assert.deepEqual(clone(a), clone(b));
});

test('snapshot clone is independent of the original', () => {
  const s = scenario();
  const snap = clone(s);
  put(s, 0, 't_bear', 'battlefield');
  assert.equal(snap.bf.length + 1, s.bf.length);
  passUntil(snap, 'main1');
  assert.equal(s.step, 'upkeep');
});

test('state survives a JSON round trip and play continues', () => {
  const s = scenario();
  springs(s, 0, 'E', 3);
  const bear = put(s, 0, 't_bear');
  passUntil(s, 'main1');
  const copy = clone(JSON.parse(JSON.stringify(s)));
  cast(copy, bear);
  resolveAll(copy);
  assert.equal(countBf(copy, 0, 't_bear'), 1);
});
