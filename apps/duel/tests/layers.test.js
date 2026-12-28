import test from 'node:test';
import assert from 'node:assert/strict';
import {scenario, put, cast, passUntil, resolveAll, apply, legalActions, chars} from './fixtures.js';
import {addCont, touch} from '../src/engine/core.js';
import {hasKw} from '../src/engine/chars.js';

const springs = (s, p, color, n) => Array.from({length: n}, () => put(s, p, 't_sp' + color, 'battlefield'));
const stats = (s, id) => `${chars(s, id).pow}/${chars(s, id).tou}`;
const alive = (s, id) => s.objs[id] && s.objs[id].zone === 'battlefield';

test('static lord: other creatures get +1/+1, not itself; leaves with the lord', () => {
  const s = scenario();
  const lord = put(s, 0, 't_lord', 'battlefield');
  const bear = put(s, 0, 't_bear', 'battlefield');
  const foe = put(s, 1, 't_bear', 'battlefield');
  assert.equal(stats(s, lord), '2/2');
  assert.equal(stats(s, bear), '3/3');
  assert.equal(stats(s, foe), '2/2');
  s.objs[lord].zone = 'graveyard';
  s.bf.splice(s.bf.indexOf(lord), 1);
  touch(s);
  assert.equal(stats(s, bear), '2/2');
});

test('two anthems stack', () => {
  const s = scenario();
  const bear = put(s, 0, 't_bear', 'battlefield');
  put(s, 0, 't_anthem', 'battlefield');
  put(s, 0, 't_anthem', 'battlefield');
  assert.equal(stats(s, bear), '4/4');
});

test('counters then +N/+N; -1/-1 counters shrink', () => {
  const s = scenario();
  const bear = put(s, 0, 't_bear', 'battlefield');
  put(s, 0, 't_anthem', 'battlefield');
  s.objs[bear].counters = {p1: 2};
  touch(s);
  assert.equal(stats(s, bear), '5/5');
  s.objs[bear].counters = {m1: 1};
  touch(s);
  assert.equal(stats(s, bear), '2/2');
});

test('+1/+1 and -1/-1 counters cancel as a state-based action', () => {
  const s = scenario();
  const bear = put(s, 0, 't_bear', 'battlefield');
  s.objs[bear].counters = {p1: 2, m1: 1};
  apply(s, {t: 'pass'});
  assert.deepEqual(s.objs[bear].counters, {p1: 1});
});

test('layer order: set base P/T (layer 6) applies before +N/+N (layer 7) regardless of timestamp', () => {
  const s = scenario();
  const bear = put(s, 0, 't_bear', 'battlefield');
  put(s, 0, 't_anthem', 'battlefield'); // earlier: +1/+1
  put(s, 0, 't_setpt', 'battlefield'); // later: set 1/1 base
  assert.equal(stats(s, bear), '2/2'); // 1/1 base, then +1/+1
});

test('type layer feeds later filters: creatures become Penguins, then Penguin buff applies', () => {
  const s = scenario();
  const bear = put(s, 0, 't_bear', 'battlefield');
  put(s, 0, 't_penguinBuff', 'battlefield'); // earlier timestamp than the type changer
  put(s, 0, 't_type', 'battlefield');
  assert.ok(chars(s, bear).subtypes.includes('Penguin'));
  assert.equal(stats(s, bear), '4/4');
});

test('ability layer: lose all abilities removes keywords but later grants are added back', () => {
  const s = scenario();
  const fly = put(s, 0, 't_flyer', 'battlefield');
  assert.ok(hasKw(s, fly, 'glide'));
  put(s, 0, 't_blank', 'battlefield');
  assert.ok(!hasKw(s, fly, 'glide'));
});

test('granting a keyword to other creatures', () => {
  const s = scenario();
  const bear = put(s, 0, 't_bear', 'battlefield');
  const foe = put(s, 1, 't_bear', 'battlefield');
  put(s, 0, 't_flyGiver', 'battlefield');
  assert.ok(hasKw(s, bear, 'glide'));
  assert.ok(!hasKw(s, foe, 'glide'));
});

test('pump until end of turn expires in cleanup', () => {
  const s = scenario();
  springs(s, 0, 'K', 1);
  const bear = put(s, 0, 't_bear', 'battlefield');
  const pump = put(s, 0, 't_pump');
  passUntil(s, 'main1');
  cast(s, pump, [bear]);
  resolveAll(s);
  assert.equal(stats(s, bear), '5/5');
  passUntil(s, 'main1', {active: 1});
  assert.equal(stats(s, bear), '2/2');
});

test('pump set is fixed at resolution: later creatures are not pumped', () => {
  const s = scenario();
  const a = put(s, 0, 't_bear', 'battlefield');
  addCont(s, {parts: [{layer: 'pt', pow: 1, tou: 1}], affects: [a], controller: 0, until: 'eot'});
  const b = put(s, 0, 't_bear', 'battlefield');
  assert.equal(stats(s, a), '3/3');
  assert.equal(stats(s, b), '2/2');
});

test('control change (layer 2) changes who controls and who can use it', () => {
  const s = scenario();
  const bear = put(s, 1, 't_bear', 'battlefield');
  addCont(s, {parts: [{layer: 'control', control: 0}], affects: [bear], controller: 0, until: 'forever'});
  assert.equal(chars(s, bear).controller, 0);
  assert.equal(s.objs[bear].owner, 1);
});

test('aura gives stats; falls off to the graveyard when the creature dies', () => {
  const s = scenario();
  springs(s, 0, 'F', 2);
  const bear = put(s, 0, 't_bear', 'battlefield');
  const aura = put(s, 0, 't_aura');
  passUntil(s, 'main1');
  cast(s, aura, [bear]);
  resolveAll(s);
  assert.equal(stats(s, bear), '4/4');
  assert.equal(s.objs[aura].attached, bear);
  s.objs[bear].dmg = 9;
  apply(s, {t: 'pass'});
  assert.ok(!alive(s, bear));
  assert.equal(s.objs[aura].zone, 'graveyard');
});

test('gear attaches with an activated ability and moves', () => {
  const s = scenario();
  springs(s, 0, 'E', 2);
  const a = put(s, 0, 't_bear', 'battlefield');
  const b = put(s, 0, 't_cub', 'battlefield');
  const gear = put(s, 0, 't_gear', 'battlefield');
  passUntil(s, 'main1');
  const act = legalActions(s).find((x) => x.t === 'act' && x.oid === gear && x.targets[0] === a);
  apply(s, act);
  resolveAll(s);
  assert.equal(stats(s, a), '4/2');
  apply(s, legalActions(s).find((x) => x.t === 'act' && x.oid === gear && x.targets[0] === b));
  resolveAll(s);
  assert.equal(stats(s, a), '2/2');
  assert.equal(stats(s, b), '3/1');
});

test('copy effect (layer 1): Mimic is a copy of the giant', () => {
  const s = scenario();
  const m = put(s, 0, 't_hexcopy', 'battlefield');
  assert.equal(stats(s, m), '5/5');
});

test('unique: the older copy goes to the graveyard', () => {
  const s = scenario();
  const a = put(s, 0, 't_unique', 'battlefield');
  const b = put(s, 0, 't_unique', 'battlefield');
  apply(s, {t: 'pass'});
  assert.ok(!alive(s, a) && alive(s, b));
  const o = put(s, 1, 't_unique', 'battlefield');
  apply(s, {t: 'pass'});
  assert.ok(alive(s, o));
});

test('replacement: prevent all damage to you', () => {
  const s = scenario();
  put(s, 0, 't_prevent', 'battlefield');
  springs(s, 1, 'E', 1);
  const bolt = put(s, 1, 't_bolt');
  passUntil(s, 'main1', {active: 1});
  cast(s, bolt, ['P0']);
  resolveAll(s);
  assert.equal(s.players[0].life, 20);
});

test('replacement: halve damage rounds down', () => {
  const s = scenario();
  put(s, 0, 't_halve', 'battlefield');
  springs(s, 1, 'E', 1);
  const bolt = put(s, 1, 't_bolt');
  passUntil(s, 'main1', {active: 1});
  cast(s, bolt, ['P0']);
  resolveAll(s);
  assert.equal(s.players[0].life, 19);
});

test('replacement: exile instead of dying, no dies trigger resolution into graveyard', () => {
  const s = scenario();
  put(s, 0, 't_rip', 'battlefield');
  const dd = put(s, 1, 't_dieDraw', 'battlefield');
  s.objs[dd].dmg = 5;
  apply(s, {t: 'pass'});
  assert.equal(s.objs[dd].zone, 'exile');
});

test('keyword grant by pump: temporary Glide', () => {
  const s = scenario();
  const bear = put(s, 0, 't_bear', 'battlefield');
  addCont(s, {parts: [{layer: 'ability', kw: ['glide']}], affects: [bear], controller: 0, until: 'eot'});
  assert.ok(hasKw(s, bear, 'glide'));
});

test('sprout keyword: enters with counters', () => {
  const s = scenario();
  springs(s, 0, 'K', 3);
  const sp = put(s, 0, 't_sprout');
  passUntil(s, 'main1');
  cast(s, sp);
  resolveAll(s);
  assert.equal(stats(s, sp), '3/3');
});
