/**
 * The pure parts of the interface: priority stops, match configs, deck tools, symbols, file names and hand-built positions.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import '../src/cards/index.js';
import {ALL_CARDS} from '../src/cards/index.js';
import {autoAction} from '../src/game/auto.js';
import {configFromForm} from '../src/game/config.js';
import {buildPosition, initState} from '../src/game/setups.js';
import {parseSymbols} from '../src/ui/symbols.js';
import {fileSafe} from '../src/ui/files.js';
import {autoBuild} from '../src/decks/autobuild.js';
import {deckProblems, deckStats, countCards, MIN_DECK} from '../src/decks/stats.js';
import {searchWords, passes, searchText, browseOrder} from '../src/decks/filter.js';
import {PREBUILT} from '../src/decks/decks.js';
import {allDecks, deckById} from '../src/decks/library.js';
import {cardDef} from '../src/engine/cards.js';
import {TUTORIAL_POSITION} from '../src/demos/positions.js';

const COLOUR_LETTERS = ['F', 'T', 'A', 'E', 'K'];
const pairs = COLOUR_LETTERS.flatMap((a, i) => COLOUR_LETTERS.slice(i + 1).map((b) => [a, b]));

test('autoBuild fills a legal 40-card deck for every one and two colour choice', () => {
  for (const colors of [...COLOUR_LETTERS.map((c) => [c]), ...pairs]) {
    const deck = autoBuild(ALL_CARDS, {colors});
    assert.equal(deck.length, MIN_DECK, colors.join(''));
    assert.deepEqual(deckProblems(deck), [], colors.join(''));
  }
});

test('every prebuilt deck is legal and has a real description', () => {
  assert.ok(PREBUILT.length >= 12);
  for (const d of PREBUILT) {
    assert.deepEqual(deckProblems(d.cards), [], d.id);
    assert.ok(d.blurb && d.blurb !== 'TODO', d.id + ' needs a blurb');
  }
  assert.ok(deckById(allDecks([]), PREBUILT[0].id));
});

test('deck statistics count springs, the curve and types', () => {
  const stats = deckStats(['spring_F', 'spring_F', 'frost_needle_beak']);
  assert.equal(stats.springs, 2);
  assert.equal(stats.total, 3);
  assert.equal(stats.types.spring, 2);
  assert.equal(countCards(['a', 'a', 'b']).get('a'), 2);
});

test('search words and filters', () => {
  assert.deepEqual(searchWords('  Ember  Cub '), ['ember', 'cub']);
  const def = cardDef('ember_brazen_fox');
  const text = searchText(def);
  assert.ok(passes(def, text, {words: ['fox'], factions: ['E'], type: 'creature', cost: '2', rarity: 'common'}));
  assert.ok(!passes(def, text, {words: ['fox'], factions: ['F'], type: '', cost: '', rarity: ''}));
  assert.ok(!passes(def, text, {words: ['zzz'], factions: [], type: '', cost: '', rarity: ''}));
  assert.ok([cardDef('spring_E'), cardDef('ember_brazen_fox')].sort(browseOrder)[0].id === 'ember_brazen_fox', 'springs sort last');
});

test('symbols are split out of card text', () => {
  const parts = parseSymbols('Pay {1}{F}.');
  assert.deepEqual(parts.map((p) => p.symbol), [false, true, true, false]);
  assert.equal(parts[2].code, 'F');
  assert.ok(parseSymbols('{TAP}: draw')[0].tap);
});

test('file names are made safe', () => {
  assert.equal(fileSafe('My Deck: v2!'), 'my-deck-v2');
  assert.equal(fileSafe('!!!'), 'untitled');
});

test('match configs per mode', () => {
  const deckOf = (id) => ({name: id, cards: [id]});
  const ai = configFromForm({mode: 'ai', decks: ['a', 'b'], levels: ['hard', 'medium'], first: 'you'}, deckOf, 7);
  assert.deepEqual(ai.seats, ['human', 'ai']);
  assert.equal(ai.first, 0);
  assert.equal(ai.reveal, false);
  const spectate = configFromForm({mode: 'spectate', decks: ['a', 'b'], levels: ['easy', 'medium'], first: 'random'}, deckOf, 7);
  assert.deepEqual(spectate.seats, ['ai', 'ai']);
  assert.equal(spectate.reveal, true);
  assert.equal(spectate.first, undefined);
  const hot = configFromForm({mode: 'hotseat', decks: ['a', 'b'], levels: ['hard', 'hard'], first: 'them'}, deckOf, 7);
  assert.deepEqual(hot.seats, ['human', 'human']);
  assert.equal(hot.first, 1);
});

test('hand-built positions start at a decision with both libraries and hands in place', () => {
  const s = buildPosition(TUTORIAL_POSITION);
  assert.equal(s.winner, null);
  assert.equal(s.pending.type, 'priority');
  assert.equal(s.players[0].hand.length, TUTORIAL_POSITION.players[0].hand.length);
  assert.equal(s.players[1].life, TUTORIAL_POSITION.players[1].life);
  assert.throws(() => initState({setup: 'missing', decks: [[], []]}), /Unknown setup/);
});

test('priority stops: smart mode stops in your own main phase and passes through quiet steps', () => {
  const s = buildPosition(TUTORIAL_POSITION);
  assert.equal(autoAction(s, 'smart'), null);
  s.step = 'upkeep';
  assert.deepEqual(autoAction(s, 'smart'), {t: 'pass'});
  assert.deepEqual(autoAction(s, 'all'), {t: 'pass'}, 'with no energy and no spring to play, pass is the only action even in every-step mode');
});
