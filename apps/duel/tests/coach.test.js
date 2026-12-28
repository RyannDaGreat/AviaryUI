/**
 * The tutorial coach: steps tick off from the actions a player takes, and stay done when the cards later die.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {apply, legalActions} from '../src/engine/rules.js';
import {defOf} from '../src/engine/chars.js';
import {initState} from '../src/game/setups.js';
import '../src/demos/positions.js';
import {coachProgress, TUTORIAL} from '../src/demos/coach.js';

const start = () => initState({setup: 'tutorial', decks: [[], []]});

/** Command. Takes the first legal action that matches, and records it in `actions`. */
function take(s, actions, match) {
  const action = legalActions(s).find((a) => match(a, s));
  assert.ok(action, 'no such action');
  apply(s, action, {trusted: true});
  actions.push(action);
}

test('the tutorial starts at step 1 and follows play, cast and resolve', () => {
  const s = start();
  const actions = [];
  assert.equal(coachProgress(TUTORIAL, s, actions).done, 0);
  take(s, actions, (a) => a.t === 'play');
  assert.equal(coachProgress(TUTORIAL, s, actions).done, 1);
  take(s, actions, (a, st) => a.t === 'cast' && defOf(st.objs[a.oid]).id === 'ember_spark_imp');
  assert.equal(coachProgress(TUTORIAL, s, actions).done, 2);
  while (s.stack.length) take(s, actions, (a) => a.t === 'pass');
  assert.equal(coachProgress(TUTORIAL, s, actions).done, 3);
});

test('a finished step stays finished when the creature dies', () => {
  const s = start();
  const actions = [];
  take(s, actions, (a) => a.t === 'play');
  take(s, actions, (a, st) => a.t === 'cast' && defOf(st.objs[a.oid]).id === 'ember_spark_imp');
  while (s.stack.length) take(s, actions, (a) => a.t === 'pass');
  const imp = s.bf.find((id) => defOf(s.objs[id]).id === 'ember_spark_imp');
  s.objs[imp].zone = 'graveyard';
  s.bf = s.bf.filter((id) => id !== imp);
  assert.equal(coachProgress(TUTORIAL, s, actions).done, 3);
});
