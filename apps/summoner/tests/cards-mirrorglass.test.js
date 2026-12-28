import '../src/cards/mirrorglass.js';
import './pool.js';  // Grunt, Pup, Burner, Smite, Quick Boost, Draw Two and Mite are only used as sparring partners
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {deck} from '../src/cards/mirrorglass.js';
import {deckProblems} from './deck-check-b.js';
import {position, U, take, can, pick, yes} from './helpers.js';

const life = (g, p) => g.life(p);
const ids = (g, p, zone) => g.list(p, zone).map(u => g.s.c[u].id).sort();
const atk = (g, p, id) => g.atk(U(g, p, id, 'mon'));

test('deck export: 40 main cards, ids exist, at most 3 copies', () => {
  assert.deepEqual(deckProblems(deck), []);
});

test('Lens Grinder searches only a Mirrorglass quick rite', () => {
  const g = position({players: [{hand: ['lens-grinder'], deck: ['archive-retrieval', 'second-sight', 'frozen-atrium']}, {}]});
  take(g, 'summon', {uid: U(g, 0, 'lens-grinder', 'hand')});
  assert.deepEqual(g.s.pending.options, [U(g, 0, 'second-sight', 'deck')]);
  pick(g, U(g, 0, 'second-sight', 'deck'));
  assert.deepEqual(ids(g, 0, 'hand'), ['second-sight']);
});

test('Shard Archivist returns any rite from the crypt (optional)', () => {
  const g = position({players: [{hand: ['shard-archivist'], crypt: ['draw-two', 'grunt']}, {}]});
  take(g, 'summon', {uid: U(g, 0, 'shard-archivist', 'hand')});
  yes(g);
  assert.deepEqual(ids(g, 0, 'hand'), ['draw-two']);
});

test('Prism Scribe draws once per turn when you activate a rite', () => {
  const g = position({players: [{mon: ['prism-scribe'], hand: ['archive-retrieval', 'second-sight'], crypt: ['erase-the-rune'], deck: ['prism-apprentice', 'pane-sentinel', 'frostglass-duelist']}, {}]});
  take(g, 'activate', {uid: U(g, 0, 'archive-retrieval', 'hand')});
  assert.deepEqual(ids(g, 0, 'hand'), ['erase-the-rune', 'prism-apprentice', 'second-sight']);
  take(g, 'activate', {uid: U(g, 0, 'second-sight', 'hand')});
  pick(g, U(g, 0, 'erase-the-rune', 'hand'));
  assert.equal(g.z(0, 'hand').length, 3, 'Second Sight nets +1; the Scribe did not draw a second time');
});

test('crypt scaling: Glimmer Adept, Scryglass Sage and Glasskeeper count rites in the crypt', () => {
  const g = position({players: [{mon: ['glimmer-adept', 'scryglass-sage', 'prism-apprentice'], crypt: ['second-sight', 'glacial-hold', 'grunt']}, {}]});
  assert.equal(atk(g, 0, 'glimmer-adept'), 1000 + 2 * 200 + 2 * 100, 'own bonus plus the Sage');
  assert.equal(atk(g, 0, 'prism-apprentice'), 900 + 2 * 100);
  assert.equal(atk(g, 0, 'scryglass-sage'), 1900);
});

test('Rune Reflector discards a card to negate an opponent\'s rite, once per turn', () => {
  const g = position({tp: 1, players: [{mon: ['rune-reflector'], hand: ['pane-sentinel']}, {hand: ['draw-two'], deck: ['mite', 'mite']}]});
  take(g, 'activate', {uid: U(g, 1, 'draw-two', 'hand')});
  take(g, 'activate', {uid: U(g, 0, 'rune-reflector', 'mon')});
  assert.equal(g.z(1, 'hand').length, 0, 'Draw Two was negated');
  assert.deepEqual(ids(g, 0, 'crypt'), ['pane-sentinel']);
});

test('Rimeveil Enchantress stops the opponent\'s quick rites only', () => {
  const spec = withEnchantress => position({tp: 1, players: [{mon: withEnchantress ? ['rimeveil-enchantress'] : []}, {hand: ['quick-boost', 'draw-two'], mon: ['grunt']}]});
  let g = spec(false);
  assert.ok(can(g, 'activate', {uid: U(g, 1, 'quick-boost', 'hand')}));
  g = spec(true);
  assert.ok(!can(g, 'activate', {uid: U(g, 1, 'quick-boost', 'hand')}));
  assert.ok(can(g, 'activate', {uid: U(g, 1, 'draw-two', 'hand')}));
});

test('Winterlight Oracle: banish 2 rites from the crypt for 1000 damage', () => {
  const g = position({players: [{mon: ['winterlight-oracle'], crypt: ['second-sight', 'glacial-hold']}, {}]});
  take(g, 'activate', {uid: U(g, 0, 'winterlight-oracle', 'mon')});
  assert.equal(life(g, 1), 7000);
  assert.equal(g.z(0, 'void').length, 2);
});

test('Glacial Hold (quick): freezes an enemy creature in response to a summon', () => {
  const g = position({tp: 1, players: [{hand: ['glacial-hold']}, {hand: ['pup'], mon: ['grunt']}]});
  take(g, 'summon', {uid: U(g, 1, 'pup', 'hand')});
  take(g, 'activate', {uid: U(g, 0, 'glacial-hold', 'hand')});
  pick(g, U(g, 1, 'grunt', 'mon'));
  assert.ok(g.has(U(g, 1, 'grunt', 'mon'), 'cantAttack'));
  assert.equal(atk(g, 1, 'grunt'), 1300);
});

test('Second Sight draws 2 and discards 1; Archive Retrieval takes back 2 rites', () => {
  let g = position({players: [{hand: ['second-sight'], deck: ['prism-apprentice', 'pane-sentinel', 'frostglass-duelist']}, {}]});
  take(g, 'activate', {uid: U(g, 0, 'second-sight', 'hand')});
  pick(g, U(g, 0, 'prism-apprentice', 'deck'));
  assert.deepEqual(ids(g, 0, 'hand'), ['pane-sentinel']);
  g = position({players: [{hand: ['archive-retrieval'], crypt: ['second-sight', 'glacial-hold']}, {}]});
  take(g, 'activate', {uid: U(g, 0, 'archive-retrieval', 'hand')});
  pick(g, U(g, 0, 'second-sight', 'crypt'), U(g, 0, 'glacial-hold', 'crypt'));
  assert.deepEqual(ids(g, 0, 'hand'), ['glacial-hold', 'second-sight']);
});

test('Erase the Rune (quick) negates a rite from the hand on response', () => {
  const g = position({tp: 1, players: [{hand: ['erase-the-rune']}, {hand: ['draw-two'], deck: ['mite', 'mite']}]});
  take(g, 'activate', {uid: U(g, 1, 'draw-two', 'hand')});
  take(g, 'activate', {uid: U(g, 0, 'erase-the-rune', 'hand')});
  assert.equal(g.z(1, 'hand').length, 0);
  assert.deepEqual(ids(g, 0, 'crypt'), ['erase-the-rune']);
});

test('Archmage of Twin Reflections negates a rite with its counter effect', () => {
  const g = position({tp: 1, players: [{mon: ['archmage-of-twin-reflections'], hand: ['pane-sentinel']}, {hand: ['draw-two'], deck: ['mite', 'mite']}]});
  take(g, 'activate', {uid: U(g, 1, 'draw-two', 'hand')});
  take(g, 'activate', {uid: U(g, 0, 'archmage-of-twin-reflections', 'mon')});
  assert.equal(g.z(1, 'hand').length, 0);
});

test('Prismatic Convergence merges the Sovereign; it takes 2 rites back and grows from the crypt', () => {
  const g = position({players: [{hand: ['prismatic-convergence'], mon: ['prism-apprentice', 'prism-scribe'], crypt: ['second-sight', 'glacial-hold'], vault: ['glasskeeper-sovereign']}, {}]});
  take(g, 'activate', {uid: U(g, 0, 'prismatic-convergence', 'hand')});
  yes(g);
  pick(g, U(g, 0, 'second-sight', 'crypt'), U(g, 0, 'glacial-hold', 'crypt'));
  assert.deepEqual(ids(g, 0, 'mon'), ['glasskeeper-sovereign']);
  assert.equal(atk(g, 0, 'glasskeeper-sovereign'), 3000 + 200, 'only Prismatic Convergence is left in the crypt');
  assert.deepEqual(ids(g, 0, 'hand'), ['glacial-hold', 'second-sight']);
});

test('Frozen Atrium: mages +300 ATK and a quick rite burns for 300', () => {
  const g = position({players: [{terrain: 'frozen-atrium', mon: ['pane-sentinel'], hand: ['second-sight'], deck: ['prism-apprentice', 'frostglass-duelist']}, {}]});
  assert.equal(atk(g, 0, 'pane-sentinel'), 1800);
  take(g, 'activate', {uid: U(g, 0, 'second-sight', 'hand')});
  pick(g, U(g, 0, 'prism-apprentice', 'deck'));
  assert.equal(life(g, 1), 7700);
});

test('Shatterlight negates and destroys the activating rite', () => {
  const g = position({tp: 1, players: [{mon: ['prism-apprentice'], sup: [{id: 'shatterlight', face: false}], crypt: ['second-sight']}, {hand: ['smite']}]});
  take(g, 'activate', {uid: U(g, 1, 'smite', 'hand')});
  take(g, 'activate', {uid: U(g, 0, 'shatterlight', 'sup')});
  assert.deepEqual(ids(g, 0, 'mon'), ['prism-apprentice']);
  assert.deepEqual(ids(g, 1, 'crypt'), ['smite']);
  assert.equal(g.z(0, 'void').length, 1);
});

test('Cold Reading negates a rite and draws', () => {
  const g = position({tp: 1, players: [{sup: [{id: 'cold-reading', face: false}], deck: ['pane-sentinel']}, {hand: ['draw-two'], deck: ['mite', 'mite']}]});
  take(g, 'activate', {uid: U(g, 1, 'draw-two', 'hand')});
  take(g, 'activate', {uid: U(g, 0, 'cold-reading', 'sup')});
  assert.equal(g.z(1, 'hand').length, 0);
  assert.deepEqual(ids(g, 0, 'hand'), ['pane-sentinel']);
});

test('Icefall Shroud negates an attack and draws with 3 rites in the crypt', () => {
  const g = position({phase: 'battle', tp: 1, players: [{sup: [{id: 'icefall-shroud', face: false}], crypt: ['second-sight', 'glacial-hold', 'archive-retrieval'], deck: ['pane-sentinel']}, {mon: ['grunt']}]});
  take(g, 'attack', {uid: U(g, 1, 'grunt', 'mon'), target: null});
  take(g, 'activate', {uid: U(g, 0, 'icefall-shroud', 'sup')});
  assert.equal(life(g, 0), 8000);
  assert.deepEqual(ids(g, 0, 'hand'), ['pane-sentinel']);
});

test('Stillwater Pane negates a summon and then weakens enemy creatures', () => {
  const g = position({tp: 1, players: [{sup: [{id: 'stillwater-pane', face: false}]}, {hand: ['grunt'], mon: ['pup']}]});
  take(g, 'summon', {uid: U(g, 1, 'grunt', 'hand')});
  take(g, 'activate', {uid: U(g, 0, 'stillwater-pane', 'sup')});
  assert.deepEqual(ids(g, 1, 'mon'), ['pup']);
  assert.equal(atk(g, 1, 'pup'), 500);
  assert.deepEqual(ids(g, 0, 'sup'), ['stillwater-pane']);
});

test('Crystal Veto negates a creature effect and destroys that creature', () => {
  const g = position({tp: 1, players: [{sup: [{id: 'crystal-veto', face: false}]}, {mon: ['burner'], hand: ['mite']}]});
  take(g, 'activate', {uid: U(g, 1, 'burner', 'mon')});
  take(g, 'activate', {uid: U(g, 0, 'crystal-veto', 'sup')});
  assert.equal(life(g, 0), 8000);
  assert.deepEqual(ids(g, 1, 'crypt'), ['burner', 'mite']);
});

test('full combo: retrieve rites, draw off them, merge the Archmage and swing', () => {
  const g = position({players: [{
    hand: ['prismatic-convergence', 'second-sight', 'archive-retrieval'], crypt: ['erase-the-rune', 'glacial-hold'],
    mon: ['prism-scribe', 'pane-sentinel', 'prism-apprentice'], vault: ['archmage-of-twin-reflections'], deck: ['frostglass-duelist', 'lens-grinder', 'shard-archivist']}, {}]});
  take(g, 'activate', {uid: U(g, 0, 'archive-retrieval', 'hand')});
  pick(g, U(g, 0, 'erase-the-rune', 'crypt'), U(g, 0, 'glacial-hold', 'crypt'));
  assert.ok(ids(g, 0, 'hand').includes('frostglass-duelist'), 'the Scribe drew');
  take(g, 'activate', {uid: U(g, 0, 'second-sight', 'hand')});
  pick(g, U(g, 0, 'frostglass-duelist', 'hand'));
  take(g, 'activate', {uid: U(g, 0, 'prismatic-convergence', 'hand')});
  pick(g, U(g, 0, 'pane-sentinel', 'mon'));
  pick(g, U(g, 0, 'prism-apprentice', 'mon'));
  assert.deepEqual(ids(g, 0, 'mon'), ['archmage-of-twin-reflections', 'prism-scribe']);
  take(g, 'phase', {to: 'battle'});
  take(g, 'attack', {uid: U(g, 0, 'archmage-of-twin-reflections', 'mon'), target: null});
  assert.equal(life(g, 1), 8000 - 2800);
});
