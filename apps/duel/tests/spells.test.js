import test from 'node:test';
import assert from 'node:assert/strict';
import {scenario, put, cast, passUntil, resolveAll, apply, legalActions, chars, countBf, findBf} from './fixtures.js';

const springs = (s, p, color, n) => Array.from({length: n}, () => put(s, p, 't_sp' + color, 'battlefield'));
const mainOf = (s, p = 0) => passUntil(s, 'main1', {active: p});
const alive = (s, id) => s.objs[id] && s.objs[id].zone === 'battlefield';

test('instant: damage to a player', () => {
  const s = scenario();
  springs(s, 0, 'E', 1);
  const bolt = put(s, 0, 't_bolt');
  mainOf(s);
  cast(s, bolt, ['P1']);
  assert.equal(s.stack.length, 1);
  resolveAll(s);
  assert.equal(s.players[1].life, 17);
  assert.equal(s.objs[bolt].zone, 'graveyard');
});

test('responding: opponent counters a spell and it goes to the graveyard', () => {
  const s = scenario();
  springs(s, 0, 'E', 1);
  springs(s, 1, 'T', 2);
  const bolt = put(s, 0, 't_bolt');
  const negate = put(s, 1, 't_counter');
  mainOf(s);
  cast(s, bolt, ['P1']);
  apply(s, {t: 'pass'}); // opponent gets priority
  assert.equal(s.pending.player, 1);
  cast(s, negate, [bolt]);
  resolveAll(s);
  assert.equal(s.players[1].life, 20);
  assert.equal(s.objs[bolt].zone, 'graveyard');
  assert.equal(s.objs[negate].zone, 'graveyard');
});

test('the last spell cast resolves first (stack order)', () => {
  const s = scenario();
  springs(s, 0, 'E', 2);
  const b1 = put(s, 0, 't_bolt');
  const b2 = put(s, 0, 't_bolt');
  mainOf(s);
  cast(s, b1, ['P1']);
  cast(s, b2, ['P0']);
  assert.deepEqual(s.stack.map((i) => i.oid), [b1, b2]);
  apply(s, {t: 'pass'});
  apply(s, {t: 'pass'});
  assert.equal(s.players[0].life, 17);
  assert.equal(s.players[1].life, 20);
});

test('a ritual cannot be cast with something on the stack or in the opponent turn', () => {
  const s = scenario();
  springs(s, 0, 'T', 6);
  const draw = put(s, 0, 't_draw2');
  const draw2 = put(s, 0, 't_draw2');
  mainOf(s);
  cast(s, draw);
  assert.ok(!legalActions(s).some((a) => a.t === 'cast' && a.oid === draw2));
});

test('fizzle: all targets gone, spell does nothing', () => {
  const s = scenario();
  springs(s, 0, 'E', 2);
  const bear = put(s, 1, 't_bear', 'battlefield');
  const b1 = put(s, 0, 't_bolt');
  const b2 = put(s, 0, 't_bolt');
  mainOf(s);
  cast(s, b1, [bear]);
  cast(s, b2, [bear]);
  resolveAll(s);
  assert.equal(s.objs[b1].zone, 'graveyard');
  assert.ok(s.log.some((l) => l.text.includes('fizzles')));
});

test('X spell: choose X, damage equals X', () => {
  const s = scenario();
  springs(s, 0, 'E', 5);
  const fb = put(s, 0, 't_fireball');
  mainOf(s);
  const xs = legalActions(s).filter((a) => a.t === 'cast' && a.oid === fb && a.targets[0] === 'P1').map((a) => a.x);
  assert.ok(xs.includes(4) && xs.includes(0));
  cast(s, fb, ['P1'], {x: 4});
  resolveAll(s);
  assert.equal(s.players[1].life, 16);
});

test('X spell: a person may choose any X, not only the largest few the AI searches', async () => {
  const {castCandidates} = await import('../src/game/interact.js');
  const s = scenario();
  springs(s, 0, 'E', 15);
  const fb = put(s, 0, 't_fireball');
  mainOf(s);
  const toFace = castCandidates(s, 0, fb).filter((a) => a.targets[0] === 'P1'), xs = new Set(toFace.map((a) => a.x));
  for (let x = 0; x <= 14; x++) assert.ok(xs.has(x), `X = ${x} offered`);
  apply(s, toFace.find((a) => a.x === 1));  // the legality check accepts it too
  resolveAll(s);
  assert.equal(s.players[1].life, 19);
});

test('X creature enters with X counters via xCounters', async () => {
  const {registerCards, hasCard} = await import('../src/engine/cards.js');
  if (!hasCard('t_xc')) registerCards([{id: 't_xc', name: 'X Counter Bear', type: 'creature', cost: 'XK', pow: 0, tou: 0, faction: 'K', enters: {xCounters: 'p1'}}]);
  const s = scenario();
  springs(s, 0, 'K', 4);
  const c = put(s, 0, 't_xc');
  mainOf(s);
  cast(s, c, [], {x: 3});
  resolveAll(s);
  assert.equal(chars(s, c).pow, 3);
  assert.equal(chars(s, c).tou, 3);
});

test('kicker adds cost and changes the effect', () => {
  const s = scenario();
  springs(s, 0, 'E', 4);
  const kb = put(s, 0, 't_kicker');
  mainOf(s);
  cast(s, kb, ['P1'], {kicked: true});
  resolveAll(s);
  assert.equal(s.players[1].life, 15);
  const s2 = scenario();
  springs(s2, 0, 'E', 2);
  const k2 = put(s2, 0, 't_kicker');
  mainOf(s2);
  assert.ok(!legalActions(s2).some((a) => a.t === 'cast' && a.kicked));
  cast(s2, k2, ['P1']);
  resolveAll(s2);
  assert.equal(s2.players[1].life, 18);
});

test('flashback: cast from graveyard once, then exiled', () => {
  const s = scenario();
  springs(s, 0, 'E', 8);
  const fb = put(s, 0, 't_flash');
  mainOf(s);
  cast(s, fb, ['P1']);
  resolveAll(s);
  assert.equal(s.objs[fb].zone, 'graveyard');
  cast(s, fb, ['P1'], {flashback: true});
  resolveAll(s);
  assert.equal(s.objs[fb].zone, 'exile');
  assert.equal(s.players[1].life, 16);
});

test('modal spell: chosen mode decides targets and effect', () => {
  const s = scenario();
  springs(s, 0, 'E', 2);
  const m = put(s, 0, 't_modal');
  mainOf(s);
  const acts = legalActions(s).filter((a) => a.t === 'cast' && a.oid === m);
  assert.ok(acts.some((a) => a.mode === 1 && a.targets.length === 0));
  assert.ok(acts.some((a) => a.mode === 0 && a.targets[0] === 'P1'));
  cast(s, m, [], {mode: 1});
  resolveAll(s);
  assert.equal(s.players[0].life, 24);
});

test('extra cost: sacrifice a creature to cast', () => {
  const s = scenario();
  springs(s, 0, 'A', 1);
  const mine = put(s, 0, 't_bear', 'battlefield');
  const theirs = put(s, 1, 't_giant', 'battlefield');
  const pact = put(s, 0, 't_sacCost');
  mainOf(s);
  const acts = legalActions(s).filter((a) => a.t === 'cast' && a.oid === pact);
  assert.equal(acts.length, 1);
  assert.deepEqual(acts[0].sac, [mine]);
  apply(s, acts[0]);
  assert.ok(!alive(s, mine));
  resolveAll(s);
  assert.ok(!alive(s, theirs));
});

test('modes and extra costs: cannot cast without a creature to sacrifice', () => {
  const s = scenario();
  springs(s, 0, 'A', 1);
  put(s, 1, 't_giant', 'battlefield');
  const pact = put(s, 0, 't_sacCost');
  mainOf(s);
  assert.ok(!legalActions(s).some((a) => a.t === 'cast' && a.oid === pact));
});

test('counterUnless: opponent may pay', () => {
  const s = scenario();
  springs(s, 0, 'E', 3);
  springs(s, 1, 'T', 1);
  const bolt = put(s, 0, 't_bolt');
  const cu = put(s, 1, 't_cu');
  mainOf(s);
  cast(s, bolt, ['P1']);
  apply(s, {t: 'pass'});
  cast(s, cu, [bolt]);
  apply(s, {t: 'pass'});
  apply(s, {t: 'pass'});
  assert.equal(s.pending.type, 'choose');
  assert.equal(s.pending.kind, 'yesno');
  assert.equal(s.pending.player, 0);
  apply(s, {t: 'choose', picks: [true]});
  resolveAll(s);
  assert.equal(s.players[1].life, 17);
  assert.equal(s.objs[bolt].zone, 'graveyard');
});

test('counterUnless: opponent that cannot pay is countered', () => {
  const s = scenario();
  springs(s, 1, 'T', 1);
  const bolt = put(s, 0, 't_pump');
  const cu = put(s, 1, 't_cu');
  const bear = put(s, 0, 't_bear', 'battlefield');
  springs(s, 0, 'K', 1);
  mainOf(s);
  cast(s, bolt, [bear]);
  apply(s, {t: 'pass'});
  cast(s, cu, [bolt]);
  resolveAll(s);
  assert.equal(chars(s, bear).pow, 2);
});

test('may: choose yes or no', () => {
  const s = scenario();
  springs(s, 0, 'T', 2);
  const may = put(s, 0, 't_may');
  mainOf(s);
  const h = s.players[0].hand.length;
  cast(s, may);
  apply(s, {t: 'pass'});
  apply(s, {t: 'pass'});
  assert.equal(s.pending.kind, 'yesno');
  apply(s, {t: 'choose', picks: [true]});
  assert.equal(s.players[0].hand.length, h);
});

test('edict: opponent chooses which creature to sacrifice', () => {
  const s = scenario();
  springs(s, 0, 'A', 3);
  const a = put(s, 1, 't_bear', 'battlefield');
  const b = put(s, 1, 't_giant', 'battlefield');
  const e = put(s, 0, 't_edict');
  mainOf(s);
  cast(s, e);
  apply(s, {t: 'pass'});
  apply(s, {t: 'pass'});
  assert.equal(s.pending.type, 'choose');
  assert.equal(s.pending.player, 1);
  apply(s, {t: 'choose', picks: [a]});
  assert.ok(!alive(s, a) && alive(s, b));
});

test('discard: chosen by the discarding player', () => {
  const s = scenario();
  springs(s, 0, 'A', 2);
  const rot = put(s, 0, 't_discard');
  const x = put(s, 1, 't_bear');
  const y = put(s, 1, 't_cub');
  mainOf(s);
  cast(s, rot);
  apply(s, {t: 'pass'});
  apply(s, {t: 'pass'});
  assert.equal(s.pending.player, 1);
  apply(s, {t: 'choose', picks: [y]});
  assert.equal(s.objs[y].zone, 'graveyard');
  assert.equal(s.objs[x].zone, 'hand');
});

test('tokens: created, and vanish when they die', () => {
  const s = scenario();
  springs(s, 0, 'F', 3);
  const ch = put(s, 0, 't_tokens');
  mainOf(s);
  cast(s, ch);
  resolveAll(s);
  const toks = s.bf.filter((id) => s.objs[id].tdef);
  assert.equal(toks.length, 3);
  assert.equal(chars(s, toks[0]).subtypes[0], 'Penguin');
  s.objs[toks[0]].dmg = 5;
  apply(s, {t: 'pass'});
  assert.equal(s.objs[toks[0]], undefined);
  assert.ok(!s.players[0].graveyard.includes(toks[0]));
});

test('steal creature until end of turn: untaps, has Rush, returns', () => {
  const s = scenario();
  springs(s, 0, 'T', 4);
  const target = put(s, 1, 't_giant', 'battlefield', {tapped: true});
  const steal = put(s, 0, 't_steal');
  mainOf(s);
  cast(s, steal, [target]);
  resolveAll(s);
  assert.equal(chars(s, target).controller, 0);
  assert.equal(s.objs[target].tapped, false);
  while (s.pending.type !== 'attackers') apply(s, {t: 'pass'});
  assert.ok(s.pending.legal.includes(target));
  apply(s, {t: 'attack', list: [target]});
  passUntil(s, 'main2');
  assert.equal(s.players[1].life, 15);
  passUntil(s, 'main1', {active: 1});
  assert.equal(chars(s, target).controller, 1);
});

test('reanimate from graveyard', () => {
  const s = scenario();
  springs(s, 0, 'A', 3);
  const dead = put(s, 0, 't_giant', 'graveyard');
  const r = put(s, 0, 't_reanimate');
  mainOf(s);
  cast(s, r, [dead]);
  resolveAll(s);
  assert.ok(alive(s, dead));
});

test('bounce returns a permanent to its owner hand', () => {
  const s = scenario();
  springs(s, 0, 'T', 2);
  const b = put(s, 1, 't_giant', 'battlefield');
  const bounce = put(s, 0, 't_bounce');
  mainOf(s);
  cast(s, bounce, [b]);
  resolveAll(s);
  assert.equal(s.objs[b].zone, 'hand');
  assert.equal(s.objs[b].owner, 1);
});

test('fight: both deal damage equal to power', () => {
  const s = scenario();
  springs(s, 0, 'K', 2);
  const a = put(s, 0, 't_giant', 'battlefield');
  const b = put(s, 1, 't_bear', 'battlefield');
  const f = put(s, 0, 't_fight');
  mainOf(s);
  cast(s, f, [a, b]);
  resolveAll(s);
  assert.ok(!alive(s, b));
  assert.equal(s.objs[a].dmg, 2);
});

test('sweeper: damage to all creatures', () => {
  const s = scenario();
  springs(s, 0, 'E', 3);
  const a = put(s, 0, 't_bear', 'battlefield');
  const b = put(s, 1, 't_giant', 'battlefield');
  const sw = put(s, 0, 't_sweep');
  mainOf(s);
  cast(s, sw);
  resolveAll(s);
  assert.ok(!alive(s, a));
  assert.ok(alive(s, b));
});

test('conditional effect (if/else) reads the board when resolving', () => {
  const s = scenario();
  springs(s, 0, 'E', 2);
  put(s, 0, 't_bear', 'battlefield');
  put(s, 0, 't_bear', 'battlefield');
  const c = put(s, 0, 't_ifx');
  mainOf(s);
  cast(s, c);
  resolveAll(s);
  assert.equal(s.players[1].life, 16);
});

test('scry then draw: choose cards for the bottom', () => {
  const s = scenario();
  springs(s, 0, 'T', 1);
  const sc = put(s, 0, 't_scry');
  mainOf(s);
  const top = s.players[0].library.slice(-2);
  cast(s, sc);
  apply(s, {t: 'pass'});
  apply(s, {t: 'pass'});
  assert.equal(s.pending.type, 'choose');
  assert.equal(s.pending.kind, 'cards');
  apply(s, {t: 'choose', picks: [top[1]]});
  resolveAll(s);
  assert.equal(s.players[0].library[0], top[1]);
});

test('tutor and dig', () => {
  const s = scenario();
  springs(s, 0, 'T', 2);
  const g = put(s, 0, 't_giant', 'library');
  const tutor = put(s, 0, 't_tutor');
  mainOf(s);
  cast(s, tutor);
  resolveAll(s);
  assert.equal(s.objs[g].zone, 'hand'); // the only legal choice is made for you
});

test('extra turn: the same player goes again', () => {
  const s = scenario();
  springs(s, 0, 'T', 6);
  const e = put(s, 0, 't_extra');
  mainOf(s);
  cast(s, e);
  resolveAll(s);
  while (s.turn < 2) {
    if (s.pending.type === 'handsize') apply(s, {t: 'choose', picks: s.players[0].hand.slice(0, s.pending.n)});
    else if (s.pending.type === 'attackers') apply(s, {t: 'attack', list: []});
    else apply(s, {t: 'pass'});
  }
  assert.equal(s.turn, 2);
  assert.equal(s.active, 0);
});

test('delayed effect at end step', () => {
  const s = scenario();
  springs(s, 0, 'A', 2);
  const t = put(s, 1, 't_giant', 'battlefield');
  const later = put(s, 0, 't_delayed');
  mainOf(s);
  cast(s, later, [t]);
  resolveAll(s);
  assert.ok(alive(s, t));
  passUntil(s, 'end');
  apply(s, {t: 'pass'});
  apply(s, {t: 'pass'});
  assert.ok(!alive(s, t));
});

test('freeze: stays tapped through its controller next untap', () => {
  const s = scenario();
  springs(s, 0, 'F', 2);
  const t = put(s, 1, 't_bear', 'battlefield');
  const fr = put(s, 0, 't_freeze');
  mainOf(s);
  cast(s, fr, [t]);
  resolveAll(s);
  assert.equal(s.objs[t].tapped, true);
  passUntil(s, 'main1', {active: 1});
  assert.equal(s.objs[t].tapped, true);
  passUntil(s, 'main1', {active: 0});
  passUntil(s, 'main1', {active: 1});
  assert.equal(s.objs[t].tapped, false);
});

test('snap creature can be cast at instant speed', () => {
  const s = scenario();
  springs(s, 1, 'E', 3);
  const sn = put(s, 1, 't_snap');
  mainOf(s);
  assert.ok(legalActions(s).length >= 1);
  apply(s, {t: 'pass'});
  assert.ok(legalActions(s).some((a) => a.t === 'cast' && a.oid === sn));
});

test('restrict: opponent cannot cast creature spells', () => {
  const s = scenario();
  springs(s, 1, 'E', 3);
  put(s, 0, 't_noCreature', 'battlefield');
  const bear = put(s, 1, 't_bear');
  const bolt = put(s, 1, 't_bolt');
  mainOf(s, 1);
  assert.ok(!legalActions(s).some((a) => a.t === 'cast' && a.oid === bear));
  assert.ok(legalActions(s).some((a) => a.t === 'cast' && a.oid === bolt));
});

test('restrict: opponent cannot play springs', () => {
  const s = scenario();
  put(s, 0, 't_noSpring', 'battlefield');
  const sp = put(s, 1, 't_spE');
  mainOf(s, 1);
  assert.ok(!legalActions(s).some((a) => a.t === 'play'));
  assert.ok(sp);
});

test('illegal action is rejected and the decision stays pending', () => {
  const s = scenario();
  const bear = put(s, 0, 't_bear');
  mainOf(s);
  assert.throws(() => apply(s, {t: 'cast', oid: bear, targets: []}));
  assert.equal(s.pending.type, 'priority');
});
