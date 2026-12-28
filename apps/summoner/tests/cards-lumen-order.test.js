import '../src/cards/lumen-order.js';
import './pool.js';  // Giant, Pup, Grunt, Smite are only used as sparring partners
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {deck} from '../src/cards/lumen-order.js';
import {deckProblems} from './deck-check-b.js';
import {position, U, take, pick, yes, zoneIds, endTurn} from './helpers.js';

const life = (g, p) => g.life(p);
const atk = (g, p, id) => g.atk(U(g, p, id, 'mon'));

test('deck export: 40 main cards, ids exist, at most 3 copies', () => {
  assert.deepEqual(deckProblems(deck), []);
});

test('Candle Acolyte: summon gains 800 life', () => {
  const g = position({players: [{hand: ['candle-acolyte']}, {}]});
  take(g, 'summon', {uid: U(g, 0, 'candle-acolyte', 'hand')});
  assert.equal(life(g, 0), 8800);
});

test('Lantern Bearer searches a Lumen Order rite, not other cards', () => {
  const g = position({players: [{hand: ['lantern-bearer'], deck: ['lumen-page', 'morning-prayer', 'smite']}, {}]});
  take(g, 'summon', {uid: U(g, 0, 'lantern-bearer', 'hand')});
  assert.deepEqual(g.s.pending.options, [U(g, 0, 'morning-prayer', 'deck')]);
  pick(g, U(g, 0, 'morning-prayer', 'deck'));
  assert.deepEqual(zoneIds(g, 0, 'hand'), ['morning-prayer']);
});

test('Lumen Archivist returns a rite from the crypt (optional)', () => {
  const g = position({players: [{hand: ['lumen-archivist'], crypt: ['morning-prayer']}, {}]});
  take(g, 'summon', {uid: U(g, 0, 'lumen-archivist', 'hand')});
  yes(g);
  assert.deepEqual(zoneIds(g, 0, 'hand'), ['morning-prayer']);
});

test('Lumen Warden protects other knights in battle only while you are ahead on life', () => {
  const attackInto = lifeSpec => {
    const g = position({phase: 'battle', tp: 1, life: lifeSpec, players: [{mon: ['lumen-warden', 'lumen-footman']}, {mon: ['giant']}]});
    take(g, 'attack', {uid: U(g, 1, 'giant', 'mon'), target: U(g, 0, 'lumen-footman', 'mon')});
    return g;
  };
  let g = attackInto([9000, 8000]);
  assert.deepEqual(zoneIds(g, 0, 'mon').sort(), ['lumen-footman', 'lumen-warden']);
  assert.equal(life(g, 0), 9000 - 1200, 'damage still goes through');
  g = attackInto([8000, 8000]);
  assert.deepEqual(zoneIds(g, 0, 'mon'), ['lumen-warden']);
});

test('Radiant Lancer gains 500 ATK only while ahead', () => {
  let g = position({life: [8500, 8000], players: [{mon: ['radiant-lancer']}, {}]});
  assert.equal(atk(g, 0, 'radiant-lancer'), 2100);
  g = position({players: [{mon: ['radiant-lancer']}, {}]});
  assert.equal(atk(g, 0, 'radiant-lancer'), 1600);
});

test('Dawnbringer Paladin: destroying a creature in battle gains 800 life', () => {
  const g = position({phase: 'battle', players: [{mon: ['dawnbringer-paladin']}, {mon: ['pup']}]});
  take(g, 'attack', {uid: U(g, 0, 'dawnbringer-paladin', 'mon'), target: U(g, 1, 'pup', 'mon')});
  assert.equal(life(g, 0), 8800);
  assert.equal(life(g, 1), 8000 - 1500);
});

test('Sunbrand Mail: +500 ATK and 500 life when its creature wins a battle', () => {
  const g = position({players: [{hand: ['sunbrand-mail'], mon: ['lumen-footman']}, {mon: ['pup']}]});
  take(g, 'activate', {uid: U(g, 0, 'sunbrand-mail', 'hand')});
  assert.equal(atk(g, 0, 'lumen-footman'), 2300);
  take(g, 'phase', {to: 'battle'});
  take(g, 'attack', {uid: U(g, 0, 'lumen-footman', 'mon'), target: U(g, 1, 'pup', 'mon')});
  assert.equal(life(g, 0), 8500);
});

test('Veil of Dawn: Lumen Order creatures survive destroy effects', () => {
  const g = position({players: [{sup: [{id: 'veil-of-dawn', face: true}], mon: ['lumen-footman', 'grunt']}, {}]});
  assert.deepEqual(g.destroy(U(g, 0, 'lumen-footman', 'mon')), []);
  assert.equal(g.destroy(U(g, 0, 'grunt', 'mon')).length, 1);
});

test('Dawn Plaza: stat bonus and 300 life at the start of your Main Phase 1', () => {
  const g = position({players: [{terrain: 'dawn-plaza', mon: ['lumen-page']}, {}]});
  assert.equal(atk(g, 0, 'lumen-page'), 1100);
  assert.equal(g.dfn(U(g, 0, 'lumen-page', 'mon')), 1300);
  endTurn(g); endTurn(g);
  assert.equal(life(g, 0), 8300);
});

test('Radiant Union merges Solar Champion from two knights: heals 1500, ATK grows with the lead', () => {
  const g = position({players: [{hand: ['radiant-union'], mon: ['lumen-squire', 'lumen-footman'], vault: ['solar-champion']}, {}]});
  take(g, 'activate', {uid: U(g, 0, 'radiant-union', 'hand')});
  assert.deepEqual(zoneIds(g, 0, 'mon'), ['solar-champion']);
  assert.equal(life(g, 0), 9500);
  assert.equal(atk(g, 0, 'solar-champion'), 3400);
  assert.ok(g.has(U(g, 0, 'solar-champion', 'mon'), 'safeBattle'));
});

test('Radiant Union merges Dawnfather Archon from Solar Champion and a spirit; enemy ATK drops', () => {
  const g = position({players: [{hand: ['radiant-union', 'candle-acolyte'], mon: ['solar-champion'], vault: ['dawnfather-archon']}, {mon: ['grunt']}]});
  take(g, 'activate', {uid: U(g, 0, 'radiant-union', 'hand')});
  assert.deepEqual(zoneIds(g, 0, 'mon'), ['dawnfather-archon']);
  assert.equal(atk(g, 1, 'grunt'), 1200);
});

test('Seraph of Mercy negates one attack per turn and gains 500 life', () => {
  const g = position({phase: 'battle', tp: 1, players: [{mon: ['seraph-of-mercy']}, {mon: ['grunt', 'pup']}]});
  take(g, 'attack', {uid: U(g, 1, 'grunt', 'mon'), target: U(g, 0, 'seraph-of-mercy', 'mon')});
  take(g, 'activate', {uid: U(g, 0, 'seraph-of-mercy', 'mon')});
  assert.equal(life(g, 0), 8500);
  take(g, 'attack', {uid: U(g, 1, 'pup', 'mon'), target: U(g, 0, 'seraph-of-mercy', 'mon')});
  assert.equal(g.s.pending.ctx, 'battle', 'once per turn: no second window');
});

test('Warding Seal negates an effect that targets your creature', () => {
  const g = position({tp: 1, players: [{mon: ['lumen-page'], sup: [{id: 'warding-seal', face: false}]}, {hand: ['smite']}]});
  take(g, 'activate', {uid: U(g, 1, 'smite', 'hand')});
  take(g, 'activate', {uid: U(g, 0, 'warding-seal', 'sup')});
  assert.deepEqual(zoneIds(g, 0, 'mon'), ['lumen-page']);
  assert.deepEqual(zoneIds(g, 0, 'crypt'), ['warding-seal']);
});

test('Shield of Hours and Sunlit Rampart negate attacks; Rampart stays and adds DEF', () => {
  let g = position({phase: 'battle', tp: 1, players: [{mon: ['lumen-page'], sup: [{id: 'shield-of-hours', face: false}]}, {mon: ['giant']}]});
  take(g, 'attack', {uid: U(g, 1, 'giant', 'mon'), target: U(g, 0, 'lumen-page', 'mon')});
  take(g, 'activate', {uid: U(g, 0, 'shield-of-hours', 'sup')});
  assert.equal(life(g, 0), 8800);
  g = position({phase: 'battle', tp: 1, players: [{mon: ['lumen-page'], sup: [{id: 'sunlit-rampart', face: false}]}, {mon: ['giant']}]});
  take(g, 'attack', {uid: U(g, 1, 'giant', 'mon'), target: U(g, 0, 'lumen-page', 'mon')});
  take(g, 'activate', {uid: U(g, 0, 'sunlit-rampart', 'sup')});
  assert.equal(life(g, 0), 8000);
  assert.equal(g.dfn(U(g, 0, 'lumen-page', 'mon')), 1400);
  assert.deepEqual(zoneIds(g, 0, 'sup'), ['sunlit-rampart']);
});

test('Trial by Light destroys a weaker attacker', () => {
  const g = position({phase: 'battle', tp: 1, players: [{mon: ['lumen-footman'], sup: [{id: 'trial-by-light', face: false}]}, {mon: ['pup']}]});
  take(g, 'attack', {uid: U(g, 1, 'pup', 'mon'), target: U(g, 0, 'lumen-footman', 'mon')});
  take(g, 'activate', {uid: U(g, 0, 'trial-by-light', 'sup')});
  assert.deepEqual(zoneIds(g, 1, 'crypt'), ['pup']);
});

test('Light Returns: Call a creature from the crypt when the opponent ends their Battle Phase', () => {
  const g = position({phase: 'battle', tp: 1, players: [{crypt: ['lumen-squire'], sup: [{id: 'light-returns', face: false}]}, {}]});
  take(g, 'phase', {to: 'main2'});
  take(g, 'activate', {uid: U(g, 0, 'light-returns', 'sup')});
  assert.deepEqual(zoneIds(g, 0, 'mon'), ['lumen-squire']);
  assert.equal(life(g, 0), 8500);
});

test('Sudden Blessing (quick) saves a creature from battle destruction', () => {
  const g = position({phase: 'battle', tp: 1, players: [{hand: ['sudden-blessing'], mon: ['lumen-page']}, {mon: ['giant']}]});
  take(g, 'attack', {uid: U(g, 1, 'giant', 'mon'), target: U(g, 0, 'lumen-page', 'mon')});
  take(g, 'activate', {uid: U(g, 0, 'sudden-blessing', 'hand')});
  assert.deepEqual(zoneIds(g, 0, 'mon'), ['lumen-page']);
  assert.equal(life(g, 0), 8000 + 500 - 2100);
});

test('full combo: Bearer finds Union, Union merges Squire and Footman into Solar Champion, which attacks for lethal pressure', () => {
  const g = position({players: [{hand: ['lantern-bearer', 'lumen-squire'], mon: ['lumen-footman'], deck: ['radiant-union'], vault: ['solar-champion']}, {}]});
  take(g, 'summon', {uid: U(g, 0, 'lantern-bearer', 'hand')});
  pick(g, U(g, 0, 'radiant-union', 'deck'));
  take(g, 'activate', {uid: U(g, 0, 'radiant-union', 'hand')});
  assert.equal(atk(g, 0, 'solar-champion'), 3400);
  take(g, 'phase', {to: 'battle'});
  take(g, 'attack', {uid: U(g, 0, 'solar-champion', 'mon'), target: null});
  assert.equal(life(g, 1), 8000 - 3400);
});
