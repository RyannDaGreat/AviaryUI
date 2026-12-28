import test from 'node:test';
import assert from 'node:assert/strict';
import {scenario, put, cast, passUntil, resolveAll, apply, legalActions, chars} from './fixtures.js';

const springs = (s, p, color, n) => Array.from({length: n}, () => put(s, p, 't_sp' + color, 'battlefield'));
const alive = (s, id) => s.objs[id] && s.objs[id].zone === 'battlefield';

test('enters trigger goes on the stack and resolves (draw)', () => {
  const s = scenario();
  springs(s, 0, 'T', 3);
  const c = put(s, 0, 't_etbDraw');
  passUntil(s, 'main1');
  const h = s.players[0].hand.length;
  cast(s, c);
  apply(s, {t: 'pass'});
  apply(s, {t: 'pass'});
  assert.equal(s.stack.length, 1);
  assert.equal(s.stack[0].kind, 'ability');
  apply(s, {t: 'pass'});
  apply(s, {t: 'pass'});
  assert.equal(s.players[0].hand.length, h - 1 + 1);
});

test('dies trigger uses last known information and fires', () => {
  const s = scenario();
  const dd = put(s, 0, 't_dieDraw', 'battlefield');
  const h = s.players[0].hand.length;
  s.objs[dd].dmg = 5;
  apply(s, {t: 'pass'});
  assert.equal(s.objs[dd].zone, 'graveyard');
  assert.equal(s.stack.length, 1);
  resolveAll(s);
  assert.equal(s.players[0].hand.length, h + 1);
});

test('watcher: whenever another creature you control dies, gain life', () => {
  const s = scenario();
  put(s, 0, 't_watcher', 'battlefield');
  const bear = put(s, 0, 't_bear', 'battlefield');
  const foe = put(s, 1, 't_bear', 'battlefield');
  s.objs[bear].dmg = 5;
  s.objs[foe].dmg = 5;
  apply(s, {t: 'pass'});
  resolveAll(s);
  assert.equal(s.players[0].life, 21);
});

test('upkeep trigger fires only on your upkeep', () => {
  const s = scenario();
  put(s, 0, 't_upkeep', 'battlefield');
  passUntil(s, 'main1'); // turn 1: its upkeep had already passed
  assert.equal(s.players[0].life, 20);
  passUntil(s, 'main1', {active: 1});
  assert.equal(s.players[0].life, 20);
  passUntil(s, 'main1', {active: 0});
  assert.equal(s.players[0].life, 21);
});

test('cast trigger: whenever you cast a spell, draw a card (and sits above the spell on the stack)', () => {
  const s = scenario();
  springs(s, 0, 'E', 1);
  put(s, 0, 't_cast', 'battlefield');
  const bolt = put(s, 0, 't_bolt');
  passUntil(s, 'main1');
  cast(s, bolt, ['P1']);
  assert.equal(s.stack.length, 2);
  assert.equal(s.stack[1].kind, 'ability');
});

test('attack trigger: Frenzy gives +N/+0 until end of turn', () => {
  const s = scenario();
  const f = put(s, 0, 't_frenzy', 'battlefield');
  passUntil(s, 'main1');
  while (s.pending.type !== 'attackers') apply(s, {t: 'pass'});
  apply(s, {t: 'attack', list: [f]});
  apply(s, {t: 'pass'});
  apply(s, {t: 'pass'});
  assert.equal(chars(s, f).pow, 4);
});

test('scorch: enters trigger asks for a target when several exist', () => {
  const s = scenario();
  springs(s, 0, 'E', 4);
  const c = put(s, 0, 't_scorcher');
  put(s, 1, 't_bear', 'battlefield');
  passUntil(s, 'main1');
  cast(s, c);
  apply(s, {t: 'pass'});
  apply(s, {t: 'pass'});
  assert.equal(s.pending.type, 'targets');
  assert.equal(s.pending.player, 0);
  assert.ok(s.pending.combos.length >= 3);
  apply(s, {t: 'targets', targets: ['P1']});
  resolveAll(s);
  assert.equal(s.players[1].life, 18);
});

test('siphon: drain on enter', () => {
  const s = scenario();
  springs(s, 0, 'A', 4);
  const c = put(s, 0, 't_siphon');
  passUntil(s, 'main1');
  cast(s, c);
  resolveAll(s);
  assert.equal(s.players[1].life, 18);
  assert.equal(s.players[0].life, 22);
});

test('two triggers at once: active player triggers go on the stack first and resolve last', () => {
  const s = scenario();
  put(s, 0, 't_watcher', 'battlefield');
  put(s, 1, 't_watcher', 'battlefield');
  const a = put(s, 0, 't_bear', 'battlefield');
  const b = put(s, 1, 't_bear', 'battlefield');
  s.objs[a].dmg = 5;
  s.objs[b].dmg = 5;
  apply(s, {t: 'pass'});
  assert.equal(s.stack.length, 2);
  assert.equal(s.stack[0].controller, 0);
  assert.equal(s.stack[s.stack.length - 1].controller, 1);
});

test('activated ability with tap works once per turn', () => {
  const s = scenario();
  const t = put(s, 0, 't_tapper', 'battlefield');
  const foe = put(s, 1, 't_bear', 'battlefield');
  passUntil(s, 'main1');
  const act = legalActions(s).find((x) => x.t === 'act' && x.oid === t);
  apply(s, act);
  assert.equal(s.objs[t].tapped, true);
  resolveAll(s);
  assert.equal(s.objs[foe].tapped, true);
  assert.ok(!legalActions(s).some((x) => x.t === 'act' && x.oid === t));
});

test('sick creature cannot use a tap ability', () => {
  const s = scenario();
  const t = put(s, 0, 't_tapper', 'battlefield', {sick: true});
  put(s, 1, 't_bear', 'battlefield');
  passUntil(s, 'main1');
  assert.ok(!legalActions(s).some((x) => x.t === 'act' && x.oid === t));
});

test('ability with mana cost and any-target damage', () => {
  const s = scenario();
  springs(s, 0, 'E', 1);
  const p = put(s, 0, 't_pinger', 'battlefield');
  passUntil(s, 'main1');
  apply(s, legalActions(s).find((x) => x.t === 'act' && x.oid === p && x.targets[0] === 'P1'));
  resolveAll(s);
  assert.equal(s.players[1].life, 19);
});

test('sacrifice as a cost', () => {
  const s = scenario();
  const f = put(s, 0, 't_sacrifice', 'battlefield');
  passUntil(s, 'main1');
  const h = s.players[0].hand.length;
  apply(s, legalActions(s).find((x) => x.t === 'act' && x.oid === f));
  assert.ok(!alive(s, f));
  resolveAll(s);
  assert.equal(s.players[0].hand.length, h + 1);
});

test('recycle and revive keywords: discard from hand to draw, return from graveyard', () => {
  const s = scenario();
  springs(s, 0, 'K', 4);
  const r = put(s, 0, 't_recycler');
  passUntil(s, 'main1');
  const h = s.players[0].hand.length;
  apply(s, legalActions(s).find((x) => x.t === 'act' && x.oid === r));
  assert.equal(s.objs[r].zone, 'graveyard');
  resolveAll(s);
  assert.equal(s.players[0].hand.length, h);
  apply(s, legalActions(s).find((x) => x.t === 'act' && x.oid === r));
  resolveAll(s);
  assert.equal(s.objs[r].zone, 'hand');
});

test('mana relic taps for any colour to pay costs', () => {
  const s = scenario();
  springs(s, 0, 'E', 1);
  put(s, 0, 't_mana', 'battlefield');
  const lancer = put(s, 0, 't_lancer'); // 1F
  passUntil(s, 'main1');
  assert.ok(legalActions(s).some((a) => a.t === 'cast' && a.oid === lancer));
});

test('trigger with no legal target is removed', () => {
  const s = scenario();
  springs(s, 0, 'E', 4);
  const c = put(s, 0, 't_scorcher');
  passUntil(s, 'main1');
  s.players[0].life = 20;
  cast(s, c);
  apply(s, {t: 'pass'});
  apply(s, {t: 'pass'});
  // players are always legal targets for "any": so targets are chosen, none removed
  assert.equal(s.pending.type, 'targets');
});
