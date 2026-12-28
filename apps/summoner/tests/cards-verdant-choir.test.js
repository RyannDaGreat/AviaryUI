import {deck} from '../src/cards/verdant-choir.js';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {position, U, take, can, pick, yes, zoneIds} from './helpers.js';
import {deckTests} from './cards-a-shared.js';

deckTests(deck);

const settle = g => { g.s.pending = null; g.pump(); };
/** The uids of every copy of a card in a zone (U gives only the first). */
const all = (g, p, id, zone) => g.find(p, zone, i => i.id === id);

test('Seedkeeper Sprite Calls a small plant from the deck', () => {
  const g = position({players: [{hand: ['seedkeeper-sprite'], deck: ['thornbud', 'mossling']}, {}]});
  take(g, 'summon', {uid: U(g, 0, 'seedkeeper-sprite', 'hand')});
  pick(g, U(g, 0, 'mossling', 'deck'));
  assert.deepEqual(zoneIds(g, 0, 'mon').sort(), ['mossling', 'seedkeeper-sprite']);
});

test('Choirmaster Wren: plants gain 200 ATK, sprites do not', () => {
  const g = position({players: [{mon: ['choirmaster-wren', 'mossling', 'seedkeeper-sprite']}, {}]});
  assert.equal(g.atk(U(g, 0, 'mossling', 'mon')), 1200);
  assert.equal(g.atk(U(g, 0, 'seedkeeper-sprite', 'mon')), 700);
  assert.equal(g.atk(U(g, 0, 'choirmaster-wren', 'mon')), 1000);
});

test('Bloomtender leaves a level 1 plant behind', () => {
  const g = position({players: [{mon: ['bloomtender'], deck: ['thornbud', 'sproutling']}, {}]});
  g.destroy(U(g, 0, 'bloomtender', 'mon'));
  settle(g);
  pick(g, U(g, 0, 'sproutling', 'deck'));
  assert.deepEqual(zoneIds(g, 0, 'mon'), ['sproutling']);
});

test('Grove Guardian protects other Verdant Choir creatures from effects, not itself', () => {
  const g = position({players: [{mon: ['grove-guardian', 'mossling']}, {}]});
  assert.deepEqual(g.destroy(U(g, 0, 'mossling', 'mon')), []);
  assert.deepEqual(g.destroy(U(g, 0, 'grove-guardian', 'mon')).length, 1);
});

test('Thorn Warden takes the destruction of a neighbour in battle', () => {
  const g = position({phase: 'battle', tp: 1, players: [{mon: ['thorn-warden', 'mossling']}, {mon: ['thornbud']}]});
  take(g, 'attack', {uid: U(g, 1, 'thornbud', 'mon'), target: U(g, 0, 'mossling', 'mon')});
  yes(g);
  assert.deepEqual(zoneIds(g, 0, 'mon'), ['mossling']);
  assert.deepEqual(zoneIds(g, 0, 'crypt'), ['thorn-warden']);
  assert.equal(g.life(0), 8000 - 400, 'battle damage still happens');
});

test('Chorus Fern gains 200 ATK for each other plant', () => {
  const g = position({players: [{mon: ['chorus-fern', 'mossling', 'sproutling', 'seedkeeper-sprite']}, {}]});
  assert.equal(g.atk(U(g, 0, 'chorus-fern', 'mon')), 1400);
});

test('Oakmother Brambleheart Calls two small plants', () => {
  const g = position({players: [{hand: ['oakmother-brambleheart'], mon: ['thornbud'], deck: ['mossling', 'mossling']}, {}]});
  take(g, 'summon', {uid: U(g, 0, 'oakmother-brambleheart', 'hand')});
  pick(g, ...all(g, 0, 'mossling', 'deck'));
  assert.deepEqual(zoneIds(g, 0, 'mon').sort(), ['mossling', 'mossling', 'oakmother-brambleheart']);
});

test('Heartwood Titan: Call with four plants, +300 ATK for each other plant', () => {
  const g = position({players: [{hand: ['heartwood-titan'], mon: ['sproutling', 'sproutling', 'mossling']}, {}]});
  assert.ok(!can(g, 'activate', {uid: U(g, 0, 'heartwood-titan', 'hand')}), 'only three plants');
  const g2 = position({players: [{hand: ['heartwood-titan'], mon: ['sproutling', 'sproutling', 'mossling', 'mossling']}, {}]});
  take(g2, 'activate', {uid: U(g2, 0, 'heartwood-titan', 'hand')});
  assert.equal(g2.atk(U(g2, 0, 'heartwood-titan', 'mon')), 2800 + 4 * 300);
});

test('Bramblewall Treant: stack, protect other plants from targeting, Call a plant by detaching', () => {
  const g = position({players: [{mon: ['mossling', 'bloomtender', 'sproutling'], deck: ['thornbud'], vault: ['bramblewall-treant']}, {}]});
  take(g, 'stack', {uid: U(g, 0, 'bramblewall-treant', 'vault')});
  const treant = U(g, 0, 'bramblewall-treant', 'mon');
  assert.equal(g.card(treant).charges.length, 2);
  assert.ok(g.has(U(g, 0, 'sproutling', 'mon'), 'cantBeTargeted'));
  assert.ok(!g.has(treant, 'cantBeTargeted'));
  take(g, 'activate', {uid: treant, eff: 'sow'});
  pick(g, U(g, 0, 'thornbud', 'deck'));
  assert.equal(g.card(treant).charges.length, 1);
  assert.ok(zoneIds(g, 0, 'mon').includes('thornbud'));
});

test('Songbloom Matriarch: chord from Wren and a level 3 plant, grows with plants, resists effects', () => {
  const g = position({players: [{mon: ['choirmaster-wren', 'thornbud', 'mossling'], vault: ['songbloom-matriarch']}, {}]});
  take(g, 'chord', {uid: U(g, 0, 'songbloom-matriarch', 'vault')});
  pick(g, U(g, 0, 'thornbud', 'mon'));
  const matriarch = U(g, 0, 'songbloom-matriarch', 'mon');
  assert.equal(g.atk(matriarch), 2900);
  assert.deepEqual(g.destroy(matriarch), []);
});

test('Spring Rain Calls two small plants from the hand and deck', () => {
  const g = position({players: [{hand: ['spring-rain', 'mossling'], deck: ['sproutling']}, {}]});
  take(g, 'activate', {uid: U(g, 0, 'spring-rain', 'hand')});
  pick(g, U(g, 0, 'mossling', 'hand'), g.find(0, 'deck', i => i.id === 'sproutling')[0]);
  assert.deepEqual(zoneIds(g, 0, 'mon').sort(), ['mossling', 'sproutling']);
});

test('Harvest Time draws 1 per 2 plants', () => {
  const g = position({players: [{hand: ['harvest-time'], mon: ['mossling', 'mossling', 'sproutling', 'sproutling', 'sproutling']}, {}]});
  take(g, 'activate', {uid: U(g, 0, 'harvest-time', 'hand')});
  assert.equal(zoneIds(g, 0, 'hand').length, 2);
});

test('Thorn Hedge and Overgrowth change DEF and ATK of plants only', () => {
  const g = position({players: [{sup: [{id: 'thorn-hedge', face: true}], terrain: 'overgrowth', mon: ['mossling', 'seedkeeper-sprite']}, {mon: ['mossling']}]});
  const m = U(g, 0, 'mossling', 'mon');
  assert.equal(g.atk(m), 1200);
  assert.equal(g.dfn(m), 1200);
  assert.equal(g.atk(U(g, 0, 'seedkeeper-sprite', 'mon')), 700);
  assert.equal(g.atk(U(g, 1, 'mossling', 'mon')), 1000);
  assert.ok(g.has(m, 'cantBeTargeted'));
});

test('Regrowth shuffles up to 3 creatures into the deck and draws', () => {
  const g = position({players: [{hand: ['regrowth'], crypt: ['mossling', 'sproutling']}, {}]});
  take(g, 'activate', {uid: U(g, 0, 'regrowth', 'hand')});
  pick(g, U(g, 0, 'mossling', 'crypt'), U(g, 0, 'sproutling', 'crypt'));
  assert.equal(zoneIds(g, 0, 'crypt').length, 1, 'only Regrowth itself');
  assert.equal(zoneIds(g, 0, 'hand').length, 1);
});

test('Entangling Vines lowers ATK and stops an attack', () => {
  const g = position({players: [{hand: ['entangling-vines']}, {mon: ['thornbud']}]});
  take(g, 'activate', {uid: U(g, 0, 'entangling-vines', 'hand')});
  const t = U(g, 1, 'thornbud', 'mon');
  assert.equal(g.atk(t), 900);
  assert.ok(g.has(t, 'cantAttack'));
});

test('Thornwall negates an attack and Calls a plant from the deck', () => {
  const g = position({phase: 'battle', tp: 1, players: [{sup: ['thornwall'], mon: ['sproutling'], deck: ['mossling']}, {mon: ['thornbud']}]});
  take(g, 'attack', {uid: U(g, 1, 'thornbud', 'mon'), target: U(g, 0, 'sproutling', 'mon')});
  take(g, 'activate', {uid: U(g, 0, 'thornwall', 'sup')});
  pick(g, U(g, 0, 'mossling', 'deck'));
  assert.equal(g.life(0), 8000);
  assert.deepEqual(zoneIds(g, 0, 'mon').sort(), ['mossling', 'sproutling']);
});

test('Venus Trap destroys weak attackers only', () => {
  let g = position({phase: 'battle', tp: 1, players: [{sup: ['venus-trap'], mon: ['mossling', 'sproutling']}, {mon: ['mossling']}]});
  take(g, 'attack', {uid: U(g, 1, 'mossling', 'mon'), target: U(g, 0, 'sproutling', 'mon')});
  take(g, 'activate', {uid: U(g, 0, 'venus-trap', 'sup')});
  assert.deepEqual(zoneIds(g, 1, 'mon'), [], '1000 ATK is within 500 x 2 plants');
  g = position({phase: 'battle', tp: 1, players: [{sup: ['venus-trap'], mon: ['mossling', 'sproutling']}, {mon: ['thornbud']}]});
  take(g, 'attack', {uid: U(g, 1, 'thornbud', 'mon'), target: U(g, 0, 'sproutling', 'mon')});
  assert.notEqual(g.s.pending.ctx, 'respond', '1400 ATK is too much for two plants');
});

test('Bloom Veil negates a rite; Hidden Garden Calls on a summon; Mossy Bulwark adds DEF', () => {
  let g = position({players: [{hand: ['harvest-time'], mon: ['mossling', 'mossling']}, {sup: ['bloom-veil']}]});
  take(g, 'activate', {uid: U(g, 0, 'harvest-time', 'hand')});
  take(g, 'activate', {uid: U(g, 1, 'bloom-veil', 'sup')});
  assert.equal(zoneIds(g, 0, 'hand').length, 0);
  g = position({players: [{hand: ['thornbud']}, {sup: ['hidden-garden'], deck: ['mossling']}]});
  take(g, 'summon', {uid: U(g, 0, 'thornbud', 'hand')});
  take(g, 'activate', {uid: U(g, 1, 'hidden-garden', 'sup')});
  pick(g, U(g, 1, 'mossling', 'deck'));
  assert.deepEqual(zoneIds(g, 1, 'mon'), ['mossling']);
  g = position({phase: 'battle', players: [{mon: ['thornbud']}, {sup: ['mossy-bulwark'], mon: ['mossling']}]});
  take(g, 'attack', {uid: U(g, 0, 'thornbud', 'mon'), target: U(g, 1, 'mossling', 'mon')});
  take(g, 'activate', {uid: U(g, 1, 'mossy-bulwark', 'sup')});
  assert.equal(g.dfn(U(g, 1, 'mossling', 'mon')), 1000);
});

test('combo: Seedkeeper, Spring Rain, Overgrowth, Stack into Treant, sow a Thornbud', () => {
  const g = position({players: [{hand: ['seedkeeper-sprite', 'spring-rain', 'overgrowth'], deck: ['mossling', 'mossling', 'thornbud', 'sproutling'], vault: ['bramblewall-treant']}, {}]});
  take(g, 'summon', {uid: U(g, 0, 'seedkeeper-sprite', 'hand')});
  pick(g, all(g, 0, 'mossling', 'deck')[0]);
  take(g, 'activate', {uid: U(g, 0, 'spring-rain', 'hand')});
  pick(g, all(g, 0, 'mossling', 'deck')[0], all(g, 0, 'sproutling', 'deck')[0]);
  take(g, 'activate', {uid: U(g, 0, 'overgrowth', 'hand')});
  take(g, 'stack', {uid: U(g, 0, 'bramblewall-treant', 'vault')});
  pick(g, U(g, 0, 'seedkeeper-sprite', 'mon'), all(g, 0, 'mossling', 'mon')[0]);
  const treant = U(g, 0, 'bramblewall-treant', 'mon');
  take(g, 'activate', {uid: treant, eff: 'sow'});
  pick(g, U(g, 0, 'thornbud', 'deck'));
  assert.deepEqual(zoneIds(g, 0, 'mon').sort(), ['bramblewall-treant', 'mossling', 'sproutling', 'thornbud']);
  assert.equal(g.atk(U(g, 0, 'thornbud', 'mon')), 1600);
  assert.equal(g.atk(treant), 2000);
});
