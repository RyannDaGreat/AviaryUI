import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DECKS} from '../src/cards/index.js';
import {hasCard} from '../src/engine/index.js';
import {LIMITS, copiesAllowed} from '../src/data/limits.js';
import {problems, deckToFile, deckFromFile} from '../src/lib/deck-rules.js';

test('every limited card exists and the limit is 0, 1 or 2', () => {
  for (const [id, n] of Object.entries(LIMITS)) {
    assert.ok(hasCard(id), `unknown card ${id}`);
    assert.ok([0, 1, 2].includes(n), `${id}: limit ${n}`);
    assert.equal(copiesAllowed(id), n);
  }
});

test('every prebuilt deck obeys the limit list and the deck rules', () => {
  for (const deck of DECKS) assert.deepEqual(problems(deck, LIMITS), [], deck.id);
});

test('a deck over the limit is reported, and a deck file survives a round trip', () => {
  const deck = {...DECKS[0], main: {...DECKS[0].main, 'avalanche-writ': 2}};
  assert.ok(problems(deck, LIMITS).some(p => p.includes('Avalanche Writ')), 'two writs are over the limit');
  const back = deckFromFile(JSON.parse(JSON.stringify(deckToFile(DECKS[0]))), DECKS.map(d => d.id));
  assert.deepEqual(back.main, DECKS[0].main);
  assert.throws(() => deckFromFile({format: 'something-else'}), /not a saved/);
});
