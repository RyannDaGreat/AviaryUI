import test from 'node:test';
import assert from 'node:assert/strict';
import {nextQuestion, narrow, distinct, answerLabel} from '../src/game/narrow.js';

const cands = [
  {t: 'cast', oid: 1, x: 1, targets: [10, 'P1']},
  {t: 'cast', oid: 1, x: 1, targets: [11, 'P1']},
  {t: 'cast', oid: 1, x: 2, targets: [10, 'P1']},
  {t: 'cast', oid: 1, x: 2, targets: [11, 'P1']},
];

test('distinct keeps first occurrence order', () => {
  assert.deepEqual(distinct([3, 1, 3, 2, 1]), [3, 1, 2]);
});

test('questions come in order: X first, then target slots', () => {
  let q = nextQuestion(cands);
  assert.equal(q.field, 'x');
  assert.deepEqual(q.values, [1, 2]);
  let rest = narrow(cands, q, 2);
  q = nextQuestion(rest);
  assert.equal(q.field, 'targets');
  assert.equal(q.index, 0);
  assert.deepEqual(q.values, [10, 11]);
  rest = narrow(rest, q, 11);
  assert.equal(rest.length, 1);
  assert.equal(nextQuestion(rest), null);
});

test('a slot with one answer is skipped', () => {
  const q = nextQuestion([{targets: [3, 'P0']}, {targets: [3, 'P1']}]);
  assert.equal(q.index, 1);
});

test('optional targets can be null', () => {
  const q = nextQuestion([{targets: [null]}, {targets: [5]}]);
  assert.deepEqual(q.values, [null, 5]);
  assert.deepEqual(narrow([{targets: [null]}, {targets: [5]}], q, null), [{targets: [null]}]);
});

test('set fields (sacrifice choices) are questions after targets', () => {
  const q = nextQuestion([{sac: [4]}, {sac: [5]}, {sac: []}]);
  assert.equal(q.kind, 'set');
  assert.equal(narrow([{sac: [4]}, {sac: [5]}], q, [5]).length, 1);
});

test('labels', () => {
  assert.equal(answerLabel(2, {field: 'x'}, String), 'X = 2');
  assert.equal(answerLabel(0, {field: 'mode'}, String), 'Mode 1');
});
