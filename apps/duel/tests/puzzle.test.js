/**
 * The "win this turn" puzzle: the intended line wins against every way the Rival can block, and the position is not a win by
 * simply attacking. (`node tools/solve.mjs puzzle` searches the whole tree; it is slow, so the test plays the known line.)
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {apply, legalActions} from '../src/engine/rules.js';
import {clone} from '../src/engine/util.js';
import {defOf} from '../src/engine/chars.js';
import {initState} from '../src/game/setups.js';
import '../src/demos/positions.js';
import {allBlocks} from '../tools/solve.mjs';
import {coachProgress, PUZZLE} from '../src/demos/coach.js';

const start = () => initState({setup: 'puzzle', decks: [[], []]});
const cardOf = (s, oid) => defOf(s.objs[oid]).id;
const find = (s, a, card) => a.t === 'cast' || a.t === 'act' ? cardOf(s, a.oid) === card : false;

/** Command. Applies the first legal action that matches; throws when none does. */
function take(s, match) {
  const action = legalActions(s).find((a) => match(a, s));
  assert.ok(action, 'no such action');
  apply(s, action, {trusted: true});
}

/** Command. Makes the next decision the dull way: the first legal action for an ordering, a pass for anything else. */
function dull(s) {
  apply(s, s.pending.type === 'order' ? legalActions(s)[0] : {t: 'pass'}, {trusted: true});
}

/** Command. Passes until a decision of the wanted type, resolving everything on the way. */
function passUntil(s, type) {
  while (s.winner === null && !(s.pending.player === 0 && s.pending.type === type && s.stack.length === 0)) apply(s, {t: 'pass'}, {trusted: true});
}

/** Command. Flick to the face, pump the fox, and go to the attack declaration. Returns the state when the Rival must block. */
function untilBlocks() {
  const s = start();
  take(s, (a) => find(s, a, 'ember_flick_of_flame') && a.targets[0] === 'P1');
  while (s.stack.length) apply(s, {t: 'pass'}, {trusted: true});
  take(s, (a) => find(s, a, 'ember_matchstick_fox'));
  while (s.stack.length) apply(s, {t: 'pass'}, {trusted: true});
  passUntil(s, 'attackers');
  take(s, (a) => a.t === 'attack' && a.list.length === 3);
  while (s.pending.type !== 'blockers') apply(s, {t: 'pass'}, {trusted: true});
  return s;
}

test('the intended line wins against every block', () => {
  const s = untilBlocks();
  assert.equal(s.pending.type, 'blockers');
  const options = allBlocks(s);
  assert.ok(options.length > 10, 'the Rival has many ways to block');
  for (const block of options) {
    const t = clone(s);
    apply(t, block, {trusted: true});
    while (t.winner === null && !(t.step === 'main2' && t.pending.type === 'priority' && t.pending.player === 0)) dull(t);
    if (t.winner === null) {  // unless the combat damage already won
      take(t, (a) => find(t, a, 'ember_lava_surge') && a.targets[0] === 'P1');
      while (t.stack.length) apply(t, {t: 'pass'}, {trusted: true});
    }
    assert.equal(t.winner, 0, JSON.stringify(block));
    assert.equal(coachProgress(PUZZLE, t, []).status, 'solved');
  }
});

test('attacking and passing does not win', () => {
  const s = start();
  passUntil(s, 'attackers');
  take(s, (a) => a.t === 'attack' && a.list.length === 3);
  while (s.pending.type !== 'blockers') apply(s, {t: 'pass'}, {trusted: true});
  apply(s, allBlocks(s).find((b) => b.pairs.length === 2), {trusted: true});
  while (s.winner === null && s.turn === 6) dull(s);
  assert.notEqual(s.winner, 0);
});

test('a turn that ends without a win counts as failed', () => {
  const s = start();
  s.turn = 7;
  assert.equal(coachProgress(PUZZLE, s, []).status, 'failed');
});
