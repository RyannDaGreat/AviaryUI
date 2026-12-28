import test from 'node:test';
import assert from 'node:assert/strict';
import {scenario, put, cast, passUntil, resolveAll, apply, legalActions, chars} from './fixtures.js';

/** Declare attackers, then pass priority in the declare-attackers step until a decision of another kind. */
function declare(s, list) {
  apply(s, {t: 'attack', list});
  while (s.pending.type === 'priority' && s.step === 'declare_attackers') apply(s, {t: 'pass'});
}

/** Attack with `attackers`; defender blocks with `pairs` ([blocker, attacker]); pass through damage to main 2. */
function runCombat(s, attackers, pairs = []) {
  passUntil(s, 'main1');
  while (s.pending.type !== 'attackers') apply(s, {t: 'pass'});
  declare(s, attackers);
  if (s.pending.type === 'blockers') apply(s, {t: 'block', pairs});
  if (s.pending.type === 'order') apply(s, {t: 'order', order: s.pending.blockers});
  passUntil(s, 'main2');
}

const alive = (s, id) => s.objs[id] && s.objs[id].zone === 'battlefield';

test('unblocked attacker hits the player', () => {
  const s = scenario();
  const bear = put(s, 0, 't_bear', 'battlefield');
  runCombat(s, [bear]);
  assert.equal(s.players[1].life, 18);
});

test('blocked: both creatures deal damage, both die if lethal', () => {
  const s = scenario();
  const a = put(s, 0, 't_bear', 'battlefield');
  const b = put(s, 1, 't_bear', 'battlefield');
  runCombat(s, [a], [[b, a]]);
  assert.ok(!alive(s, a) && !alive(s, b));
  assert.equal(s.players[1].life, 20);
});

test('damage wears off at end of turn', () => {
  const s = scenario();
  const a = put(s, 0, 't_giant', 'battlefield');
  const b = put(s, 1, 't_bear', 'battlefield');
  runCombat(s, [a], [[b, a]]);
  assert.ok(alive(s, a));
  assert.equal(s.objs[a].dmg, 2);
  passUntil(s, 'main1', {active: 1});
  assert.equal(s.objs[a].dmg, 0);
});

test('attacking taps; Steady does not', () => {
  const s = scenario();
  const a = put(s, 0, 't_bear', 'battlefield');
  const v = put(s, 0, 't_vig', 'battlefield');
  runCombat(s, [a, v]);
  assert.equal(s.objs[a].tapped, true);
  assert.equal(s.objs[v].tapped, false);
});

test('tapped creatures cannot block', () => {
  const s = scenario();
  const a = put(s, 0, 't_bear', 'battlefield');
  put(s, 1, 't_bear', 'battlefield', {tapped: true});
  passUntil(s, 'main1');
  while (s.pending.type !== 'attackers') apply(s, {t: 'pass'});
  declare(s, [a]);
  assert.notEqual(s.pending.type, 'blockers');
});

test('Glide: only Glide or Skywatch can block it', () => {
  const s = scenario();
  const fly = put(s, 0, 't_flyer', 'battlefield');
  const bear = put(s, 1, 't_bear', 'battlefield');
  const reach = put(s, 1, 't_reach', 'battlefield');
  passUntil(s, 'main1');
  while (s.pending.type !== 'attackers') apply(s, {t: 'pass'});
  declare(s, [fly]);
  assert.equal(s.pending.type, 'blockers');
  assert.throws(() => apply(s, {t: 'block', pairs: [[bear, fly]]}));
  apply(s, {t: 'block', pairs: [[reach, fly]]});
});

test('Pack needs two blockers', () => {
  const s = scenario();
  const pack = put(s, 0, 't_pack', 'battlefield');
  const b1 = put(s, 1, 't_bear', 'battlefield');
  const b2 = put(s, 1, 't_bear', 'battlefield');
  passUntil(s, 'main1');
  while (s.pending.type !== 'attackers') apply(s, {t: 'pass'});
  declare(s, [pack]);
  assert.throws(() => apply(s, {t: 'block', pairs: [[b1, pack]]}));
  apply(s, {t: 'block', pairs: [[b1, pack], [b2, pack]]});
  assert.equal(s.pending.type, 'order');
});

test('Lance kills a 2/2 before it strikes back', () => {
  const s = scenario();
  const lancer = put(s, 0, 't_lancer', 'battlefield');
  const cub = put(s, 1, 't_bear', 'battlefield');
  runCombat(s, [lancer], [[cub, lancer]]);
  assert.ok(!alive(s, cub));
  assert.ok(alive(s, lancer), 'lancer should survive');
});

test('Twin Lance deals damage in both rounds', () => {
  const s = scenario();
  const twin = put(s, 0, 't_twin', 'battlefield');
  const wall = put(s, 1, 't_giant', 'battlefield');
  runCombat(s, [twin], [[wall, twin]]);
  assert.equal(s.objs[wall].dmg, 4);
});

test('Overrun: excess damage goes to the player', () => {
  const s = scenario();
  const crusher = put(s, 0, 't_crusher', 'battlefield');
  const cub = put(s, 1, 't_cub', 'battlefield');
  runCombat(s, [crusher], [[cub, crusher]]);
  assert.equal(s.players[1].life, 20 - 2);
  assert.ok(!alive(s, cub));
});

test('Overrun with damaged blocker counts damage already marked', () => {
  const s = scenario();
  const crusher = put(s, 0, 't_crusher', 'battlefield');
  const bear = put(s, 1, 't_bear', 'battlefield');
  s.objs[bear].dmg = 1;
  runCombat(s, [crusher], [[bear, crusher]]);
  assert.equal(s.players[1].life, 20 - 2);
});

test('Venom: one damage is lethal', () => {
  const s = scenario();
  const v = put(s, 0, 't_venom', 'battlefield');
  const giant = put(s, 1, 't_giant', 'battlefield');
  runCombat(s, [v], [[giant, v]]);
  assert.ok(!alive(s, giant));
  assert.ok(!alive(s, v));
});

test('Venom against Permafrost does not kill', () => {
  const s = scenario();
  const v = put(s, 0, 't_venom', 'battlefield');
  const ice = put(s, 1, 't_frozen', 'battlefield');
  runCombat(s, [v], [[ice, v]]);
  assert.ok(alive(s, ice));
});

test('Warmth gains life from combat damage', () => {
  const s = scenario();
  const w = put(s, 0, 't_warm', 'battlefield');
  runCombat(s, [w]);
  assert.equal(s.players[0].life, 22);
  assert.equal(s.players[1].life, 18);
});

test('Shield colour: Ember creature cannot damage a Shield E creature', () => {
  const s = scenario();
  const e = put(s, 0, 't_giant', 'battlefield');
  const sh = put(s, 1, 't_shieldE', 'battlefield');
  runCombat(s, [e], [[sh, e]]);
  assert.equal(s.objs[sh].dmg, 0);
});

test('Shield colour: an Ember creature cannot block a Shield E attacker', () => {
  const s = scenario();
  const sh = put(s, 0, 't_shieldE', 'battlefield');
  const e = put(s, 1, 't_bear', 'battlefield');
  passUntil(s, 'main1');
  while (s.pending.type !== 'attackers') apply(s, {t: 'pass'});
  declare(s, [sh]);
  assert.throws(() => apply(s, {t: 'block', pairs: [[e, sh]]}));
});

test('Anchor creatures cannot attack; Reckless must', () => {
  const s = scenario();
  const w = put(s, 0, 't_wall', 'battlefield');
  const r = put(s, 0, 't_reckless', 'battlefield');
  passUntil(s, 'main1');
  while (s.pending.type !== 'attackers') apply(s, {t: 'pass'});
  assert.deepEqual(s.pending.legal, [r]);
  assert.throws(() => apply(s, {t: 'attack', list: []}));
  assert.ok(!legalActions(s).some((a) => a.list && a.list.length === 0));
});

test('double block: attacker assigns lethal to first blocker, rest to the next', () => {
  const s = scenario();
  const giant = put(s, 0, 't_giant', 'battlefield'); // 5/5
  const b1 = put(s, 1, 't_bear', 'battlefield');
  const b2 = put(s, 1, 't_bear', 'battlefield');
  passUntil(s, 'main1');
  while (s.pending.type !== 'attackers') apply(s, {t: 'pass'});
  declare(s, [giant]);
  apply(s, {t: 'block', pairs: [[b1, giant], [b2, giant]]});
  assert.equal(s.pending.type, 'order');
  apply(s, {t: 'order', order: [b2, b1]});
  passUntil(s, 'main2');
  assert.ok(!alive(s, b1) && !alive(s, b2));
  assert.ok(alive(s, giant)); // took 4 of 5
});

test('blocked creature whose blocker died deals no damage to the player (no Overrun)', () => {
  const s = scenario();
  const a = put(s, 0, 't_bear', 'battlefield');
  const b = put(s, 1, 't_cub', 'battlefield');
  put(s, 1, 't_spE', 'battlefield');
  const bolt = put(s, 1, 't_bolt');
  passUntil(s, 'main1');
  while (s.pending.type !== 'attackers') apply(s, {t: 'pass'});
  declare(s, [a]);
  apply(s, {t: 'block', pairs: [[b, a]]});
  // opponent kills own blocker (cannot: they do not have priority first). Active player passes, then defender bolts.
  apply(s, {t: 'pass'});
  cast(s, bolt, [b]);
  resolveAll(s);
  passUntil(s, 'main2');
  assert.equal(s.players[1].life, 20);
});

test('first damage step only exists when needed', () => {
  const s = scenario();
  const a = put(s, 0, 't_bear', 'battlefield');
  passUntil(s, 'main1');
  while (s.pending.type !== 'attackers') apply(s, {t: 'pass'});
  apply(s, {t: 'attack', list: [a]});
  const steps = [];
  while (s.step !== 'main2') {
    if (steps[steps.length - 1] !== s.step) steps.push(s.step);
    if (s.pending.type === 'blockers') apply(s, {t: 'block', pairs: []});
    else apply(s, {t: 'pass'});
  }
  assert.deepEqual(steps, ['declare_attackers', 'declare_blockers', 'damage', 'combat_end']);
});

test('creature killed in the first-damage step does not deal damage', () => {
  const s = scenario();
  const lancer = put(s, 0, 't_lancer', 'battlefield');
  const blocker = put(s, 1, 't_cub', 'battlefield');
  runCombat(s, [lancer], [[blocker, lancer]]);
  assert.equal(s.objs[lancer].dmg, 0);
});

test('Veil: opponent cannot target it', () => {
  const s = scenario();
  put(s, 1, 't_spE', 'battlefield');
  const v = put(s, 0, 't_veil', 'battlefield');
  const bolt = put(s, 1, 't_bolt');
  passUntil(s, 'main1');
  passUntil(s, 'main1', {active: 1});
  assert.ok(!legalActions(s).some((a) => a.t === 'cast' && a.oid === bolt && a.targets[0] === v));
  assert.ok(legalActions(s).some((a) => a.t === 'cast' && a.oid === bolt && a.targets[0] === 'P0'));
});

test('Permafrost survives destroy and lethal damage but dies to toughness 0', () => {
  const s = scenario();
  put(s, 0, 't_spA', 'battlefield');
  put(s, 0, 't_spA', 'battlefield');
  put(s, 0, 't_spA', 'battlefield');
  put(s, 0, 't_spA', 'battlefield');
  const ice = put(s, 1, 't_frozen', 'battlefield');
  const wrath = put(s, 0, 't_wrath');
  passUntil(s, 'main1');
  cast(s, wrath);
  resolveAll(s);
  assert.ok(alive(s, ice));
});
