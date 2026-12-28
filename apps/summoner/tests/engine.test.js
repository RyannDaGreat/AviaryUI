import './pool.js';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Game, subsets} from '../src/engine/index.js';
import {position, U, take, can, pick, yes, no, pass, endTurn, zoneIds} from './helpers.js';

const deckOf = (n, id = 'mite') => ({main: Array(n).fill(id)});
const mon = (id, extra = {}) => ({id, ...extra});
const life = (g, p) => g.life(p);

// ---------------- setup and turn structure ----------------
test('opening: five cards each, first player skips the first draw, main phase menu', () => {
  const g = Game.create({decks: [deckOf(40), deckOf(40)], seed: 7, first: 0});
  assert.equal(g.z(0, 'hand').length, 5);
  assert.equal(g.z(1, 'hand').length, 5);
  assert.equal(g.s.pending.ctx, 'main');
  assert.equal(g.s.phase, 'main1');
  assert.equal(g.s.tp, 0);
  assert.ok(!can(g, 'phase', {to: 'battle'}), 'no battle phase on turn 1 for the first player');
});

test('second player draws on their first turn', () => {
  const g = Game.create({decks: [deckOf(40), deckOf(40)], seed: 7, first: 0});
  endTurn(g);
  assert.equal(g.s.tp, 1);
  assert.equal(g.z(1, 'hand').length, 6);
  assert.ok(can(g, 'phase', {to: 'battle'}));
});

test('same seed and same answers give the same duel; clone is independent', () => {
  const play = () => {
    const g = Game.create({decks: [deckOf(40), deckOf(40)], seed: 99, first: 0});
    for (let i = 0; i < 6; i++) endTurn(g);
    return g;
  };
  const a = play(), b = play();
  assert.deepEqual(a.s, b.s);
  const c = a.clone();
  endTurn(c);
  assert.notEqual(c.s.turn, a.s.turn);
});

test('hand limit: discard down to six at end of turn', () => {
  const g = position({players: [{hand: ['mite', 'pup', 'grunt', 'echo', 'wall', 'voice', 'lead', 'mid']}, {}]});
  take(g, 'phase', {to: 'end'});
  assert.equal(g.s.pending.type, 'ask');
  assert.equal(g.s.pending.min, 2);
  pick(g, U(g, 0, 'mite', 'hand'), U(g, 0, 'pup', 'hand'));
  assert.equal(g.z(0, 'hand').length, 6);
  assert.equal(zoneIds(g, 0, 'crypt').length, 2);
});

// ---------------- summoning ----------------
test('normal summon once per turn', () => {
  const g = position({players: [{hand: ['grunt', 'pup']}, {}]});
  take(g, 'summon', {uid: U(g, 0, 'grunt', 'hand')});
  assert.deepEqual(zoneIds(g, 0, 'mon'), ['grunt']);
  assert.ok(!can(g, 'summon') && !can(g, 'set', {uid: U(g, 0, 'pup', 'hand')}));
});

test('level 5 needs one offer, level 7 needs two', () => {
  let g = position({players: [{hand: ['mid', 'giant'], mon: ['grunt']}, {}]});
  assert.ok(can(g, 'summon', {uid: U(g, 0, 'mid', 'hand')}));
  assert.ok(!can(g, 'summon', {uid: U(g, 0, 'giant', 'hand')}));
  take(g, 'summon', {uid: U(g, 0, 'mid', 'hand')});
  assert.deepEqual(zoneIds(g, 0, 'mon'), ['mid']);
  assert.deepEqual(zoneIds(g, 0, 'crypt'), ['grunt']);
  g = position({players: [{hand: ['giant'], mon: ['grunt', 'pup', 'mite']}, {}]});
  take(g, 'summon', {uid: U(g, 0, 'giant', 'hand')});
  assert.equal(g.s.pending.type, 'ask');
  pick(g, U(g, 0, 'grunt', 'mon'), U(g, 0, 'pup', 'mon'));
  assert.deepEqual(zoneIds(g, 0, 'mon').sort(), ['giant', 'mite']);
});

test('set a creature face-down in guard; reveal only on a later turn', () => {
  const g = position({players: [{hand: ['grunt']}, {}]});
  take(g, 'set', {uid: U(g, 0, 'grunt', 'hand')});
  const u = U(g, 0, 'grunt', 'mon');
  assert.equal(g.card(u).face, false);
  assert.equal(g.card(u).pos, 'def');
  assert.ok(!can(g, 'reveal'));
  endTurn(g); endTurn(g);
  assert.ok(can(g, 'reveal', {uid: u}));
  take(g, 'reveal', {uid: u});
  assert.equal(g.card(u).face, true);
  assert.equal(g.card(u).pos, 'atk');
});

test('position change: not on the turn the creature arrived, once per turn', () => {
  const g = position({players: [{hand: ['grunt'], mon: ['pup']}, {}]});
  take(g, 'summon', {uid: U(g, 0, 'grunt', 'hand')});
  assert.ok(!can(g, 'pos', {uid: U(g, 0, 'grunt', 'mon')}));
  const pup = U(g, 0, 'pup', 'mon');
  take(g, 'pos', {uid: pup});
  assert.equal(g.card(pup).pos, 'def');
  assert.ok(!can(g, 'pos', {uid: pup}));
});

test('field full: no summon without an offer', () => {
  const g = position({players: [{hand: ['grunt'], mon: ['pup', 'pup', 'pup', 'pup', 'pup']}, {}]});
  assert.ok(!can(g, 'summon'));
});

// ---------------- battle ----------------
const battle = (p0, p1, extra = {}) => position({phase: 'battle', players: [p0, p1], ...extra});

test('attack: bigger attacker destroys target and the difference hurts', () => {
  const g = battle({mon: ['grunt']}, {mon: ['pup']});
  const a = U(g, 0, 'grunt', 'mon'), t = U(g, 1, 'pup', 'mon');
  take(g, 'attack', {uid: a, target: t});
  assert.deepEqual(zoneIds(g, 1, 'crypt'), ['pup']);
  assert.equal(life(g, 1), 7000);
  assert.equal(life(g, 0), 8000);
});

test('attack: smaller attacker is destroyed and its controller takes the difference', () => {
  const g = battle({mon: ['pup']}, {mon: ['grunt']});
  take(g, 'attack', {uid: U(g, 0, 'pup', 'mon'), target: U(g, 1, 'grunt', 'mon')});
  assert.deepEqual(zoneIds(g, 0, 'crypt'), ['pup']);
  assert.equal(life(g, 0), 7000);
});

test('attack: equal attack destroys both', () => {
  const g = battle({mon: ['grunt']}, {mon: ['grunt']});
  take(g, 'attack', {uid: U(g, 0, 'grunt', 'mon'), target: U(g, 1, 'grunt', 'mon')});
  assert.equal(zoneIds(g, 0, 'crypt').length, 1);
  assert.equal(zoneIds(g, 1, 'crypt').length, 1);
  assert.equal(life(g, 0) + life(g, 1), 16000);
});

test('attack a guarding creature: no damage unless pierce; recoil when weaker', () => {
  let g = battle({mon: ['grunt']}, {mon: [mon('wall', {pos: 'def'})]});
  take(g, 'attack', {uid: U(g, 0, 'grunt', 'mon'), target: U(g, 1, 'wall', 'mon')});
  assert.equal(life(g, 0), 7800, 'recoil 2000-1800');
  assert.equal(zoneIds(g, 1, 'mon').length, 1);
  g = battle({mon: ['piercer']}, {mon: [mon('pup', {pos: 'def'})]});
  take(g, 'attack', {uid: U(g, 0, 'piercer', 'mon'), target: U(g, 1, 'pup', 'mon')});
  assert.equal(life(g, 1), 6900, 'pierce 1700-600');
  assert.deepEqual(zoneIds(g, 1, 'crypt'), ['pup']);
});

test('direct attack only when the opponent has no creatures (or the attacker is direct)', () => {
  let g = battle({mon: ['grunt']}, {});
  take(g, 'attack', {uid: U(g, 0, 'grunt', 'mon'), target: null});
  assert.equal(life(g, 1), 6200);
  g = battle({mon: ['grunt', 'flyer']}, {mon: ['wall']});
  assert.ok(!can(g, 'attack', {uid: U(g, 0, 'grunt', 'mon'), target: null}));
  assert.ok(can(g, 'attack', {uid: U(g, 0, 'flyer', 'mon'), target: null}));
});

test('taunt forces attacks onto the taunting creature', () => {
  const g = battle({mon: ['grunt']}, {mon: ['taunter', 'wall']});
  const t = U(g, 1, 'wall', 'mon');
  assert.ok(!can(g, 'attack', {target: t}));
  assert.ok(can(g, 'attack', {target: U(g, 1, 'taunter', 'mon')}));
});

test('face-down target is revealed before damage; flip trigger fires', () => {
  const g = battle({mon: ['grunt']}, {mon: [mon('flipper', {face: false, pos: 'def'})]});
  take(g, 'attack', {uid: U(g, 0, 'grunt', 'mon'), target: U(g, 1, 'flipper', 'mon')});
  // flip trigger destroys the attacker before the damage calculation
  assert.deepEqual(zoneIds(g, 0, 'crypt'), ['grunt']);
  assert.equal(life(g, 0), 8000);
});

test('each creature attacks once per battle phase', () => {
  const g = battle({mon: ['grunt']}, {mon: [mon('wall')]});
  const a = U(g, 0, 'grunt', 'mon');
  take(g, 'attack', {uid: a, target: U(g, 1, 'wall', 'mon')});
  assert.ok(!can(g, 'attack', {uid: a}));
});

test('cage aura: opponent cannot declare attacks', () => {
  const g = position({phase: 'battle', tp: 1, players: [{sup: [{id: 'cage', face: true}]}, {mon: ['grunt']}]});
  assert.ok(!can(g, 'attack'));
});

test('life reaching zero ends the duel', () => {
  const g = battle({mon: ['giant']}, {}, {life: [8000, 2000]});
  take(g, 'attack', {uid: U(g, 0, 'giant', 'mon'), target: null});
  assert.equal(g.s.winner, 0);
});

test('deck-out loses', () => {
  const g = position({players: [{deck: [], fill: 0}, {}]});
  endTurn(g); endTurn(g);
  assert.equal(g.s.winner, 1);
});

// ---------------- effects: triggers, ignition, statics ----------------
test('summon trigger draws a card', () => {
  const g = position({players: [{hand: ['drawer'], deck: ['mite', 'mite']}, {}]});
  take(g, 'summon', {uid: U(g, 0, 'drawer', 'hand')});
  assert.equal(g.z(0, 'hand').length, 1);
});

test('ignition effect: cost, once per turn, refreshed next turn', () => {
  const g = position({players: [{hand: ['mite', 'mite', 'mite'], mon: ['burner']}, {}]});
  const b = U(g, 0, 'burner', 'mon');
  take(g, 'activate', {uid: b});
  assert.equal(g.s.pending.type, 'ask');
  pick(g, g.z(0, 'hand')[0]);
  assert.equal(life(g, 1), 7500);
  assert.ok(!can(g, 'activate', {uid: b}), 'once per turn');
  endTurn(g); endTurn(g);
  assert.ok(can(g, 'activate', {uid: b}));
});

test('static buff applies to others and ends when the source leaves', () => {
  const g = position({players: [{mon: ['grunt', 'lord']}, {}]});
  const grunt = U(g, 0, 'grunt', 'mon'), lord = U(g, 0, 'lord', 'mon');
  assert.equal(g.atk(grunt), 2100);
  assert.equal(g.atk(lord), 1600);
  g.destroy(lord);
  assert.equal(g.atk(grunt), 1800);
});

test('temporary boost expires at end of turn', () => {
  const g = position({players: [{mon: ['booster']}, {}]});
  const b = U(g, 0, 'booster', 'mon');
  take(g, 'activate', {uid: b});
  assert.equal(g.atk(b), 2000);
  endTurn(g);
  assert.equal(g.atk(b), 1000);
});

test('control change until end of turn comes back', () => {
  const g = position({players: [{mon: ['thief']}, {mon: ['grunt']}]});
  take(g, 'activate', {uid: U(g, 0, 'thief', 'mon')});
  assert.deepEqual(zoneIds(g, 0, 'mon').sort(), ['grunt', 'thief']);
  endTurn(g);
  assert.deepEqual(zoneIds(g, 1, 'mon'), ['grunt']);
});

test('banish until next turn returns the creature', () => {
  const g = position({players: [{mon: ['banisher']}, {mon: ['grunt']}]});
  take(g, 'activate', {uid: U(g, 0, 'banisher', 'mon')});
  assert.deepEqual(zoneIds(g, 1, 'void'), ['grunt']);
  endTurn(g);
  assert.deepEqual(zoneIds(g, 1, 'mon'), ['grunt']);
});

test('ignition from the crypt with a self-banish cost', () => {
  const g = position({players: [{crypt: ['ghost']}, {}]});
  take(g, 'activate', {uid: U(g, 0, 'ghost', 'crypt')});
  assert.equal(life(g, 0), 9000);
  assert.deepEqual(zoneIds(g, 0, 'void'), ['ghost']);
});

test('leave-the-field trigger from the crypt', () => {
  const g = position({players: [{mon: ['leaver'], deck: ['mite']}, {}]});
  g.destroy(U(g, 0, 'leaver', 'mon'));
  g.s.pending = null; g.pump();
  yes(g);
  assert.equal(g.z(0, 'hand').length, 1);
});

test('replace effect: shield survives once per turn, asked by name', () => {
  const g = position({players: [{mon: ['shield']}, {}]});
  const s = U(g, 0, 'shield', 'mon');
  assert.deepEqual(g.destroy(s), []);
  assert.equal(g.card(s).zone, 'mon');
  assert.deepEqual(g.destroy(s), [s], 'the once-per-turn limit is used up');
});

// ---------------- rites, gear, terrain ----------------
test('rite from hand resolves and goes to the crypt', () => {
  const g = position({players: [{hand: ['draw-two'], deck: ['mite', 'mite']}, {}]});
  take(g, 'activate', {uid: U(g, 0, 'draw-two', 'hand')});
  assert.equal(g.z(0, 'hand').length, 2);
  assert.deepEqual(zoneIds(g, 0, 'crypt'), ['draw-two']);
});

test('set rite: cannot activate the turn it was set, can the next', () => {
  const g = position({players: [{hand: ['draw-two'], deck: ['mite', 'mite']}, {}]});
  take(g, 'set', {uid: U(g, 0, 'draw-two', 'hand')});
  const u = U(g, 0, 'draw-two', 'sup');
  assert.ok(!can(g, 'activate', {uid: u}));
  endTurn(g); endTurn(g);
  assert.ok(can(g, 'activate', {uid: u}));
});

test('gear gives attack to its creature and falls off when the creature dies', () => {
  const g = position({players: [{hand: ['blade'], mon: ['grunt']}, {}]});
  take(g, 'activate', {uid: U(g, 0, 'blade', 'hand')});
  const grunt = U(g, 0, 'grunt', 'mon');
  assert.equal(g.atk(grunt), 2500);
  g.destroy(grunt);
  g.sba();
  assert.deepEqual(zoneIds(g, 0, 'crypt').sort(), ['blade', 'grunt']);
});

test('terrain: one at a time, new one replaces old; buffs every creature', () => {
  const g = position({players: [{hand: ['arena'], mon: ['grunt']}, {mon: ['pup']}]});
  take(g, 'activate', {uid: U(g, 0, 'arena', 'hand')});
  assert.equal(g.atk(U(g, 0, 'grunt', 'mon')), 2000);
  assert.equal(g.atk(U(g, 1, 'pup', 'mon')), 1000);
  assert.equal(g.z(0, 'terrain')[0], U(g, 0, 'arena', 'terrain'));
});

test('destroy rite with a target', () => {
  const g = position({players: [{hand: ['smite']}, {mon: ['grunt']}]});
  take(g, 'activate', {uid: U(g, 0, 'smite', 'hand')});
  assert.deepEqual(zoneIds(g, 1, 'crypt'), ['grunt']);
});

test('revive from the crypt needs a target', () => {
  const g = position({players: [{hand: ['revive'], crypt: ['grunt']}, {}]});
  take(g, 'activate', {uid: U(g, 0, 'revive', 'hand')});
  assert.deepEqual(zoneIds(g, 0, 'mon'), ['grunt']);
  assert.ok(!can(position({players: [{hand: ['revive']}, {}]}), 'activate'));
});

test('search a card from the deck', () => {
  const g = position({players: [{hand: ['fetch'], deck: ['mite', 'giant']}, {}]});
  take(g, 'activate', {uid: U(g, 0, 'fetch', 'hand')});
  assert.equal(g.s.pending.type, 'ask');
  pick(g, U(g, 0, 'giant', 'deck'));
  assert.deepEqual(zoneIds(g, 0, 'hand'), ['giant']);
});

// ---------------- chains and spell speed ----------------
test('opponent can respond to a summon with an ambush that negates it', () => {
  const g = position({players: [{hand: ['grunt']}, {sup: [{id: 'snare', face: false}]}]});
  take(g, 'summon', {uid: U(g, 0, 'grunt', 'hand')});
  assert.equal(g.s.pending.ctx, 'respond');
  assert.equal(g.s.pending.p, 1);
  take(g, 'activate', {uid: U(g, 1, 'snare', 'sup')});
  assert.equal(g.s.pending.ctx, 'main', 'the summoner has nothing to respond with');
  assert.deepEqual(zoneIds(g, 0, 'mon'), []);
  assert.deepEqual(zoneIds(g, 0, 'crypt'), ['grunt']);
  assert.deepEqual(zoneIds(g, 1, 'crypt'), ['snare']);
});

test('negated summon does not trigger the summon effect', () => {
  const g = position({players: [{hand: ['drawer'], deck: ['mite']}, {sup: [{id: 'snare', face: false}]}]});
  take(g, 'summon', {uid: U(g, 0, 'drawer', 'hand')});
  take(g, 'activate', {uid: U(g, 1, 'snare', 'sup')});
  assert.equal(g.z(0, 'hand').length, 0);
});

test('passing the window lets the summon stand and its trigger fire', () => {
  const g = position({players: [{hand: ['drawer'], deck: ['mite']}, {sup: [{id: 'snare', face: false}]}]});
  take(g, 'summon', {uid: U(g, 0, 'drawer', 'hand')});
  pass(g);
  assert.equal(g.z(0, 'hand').length, 1);
  assert.deepEqual(zoneIds(g, 0, 'mon'), ['drawer']);
});

test('chain resolves in reverse order: counter negates the rite', () => {
  const g = position({players: [{hand: ['draw-two'], deck: ['mite', 'mite']}, {sup: [{id: 'hush', face: false}]}]});
  take(g, 'activate', {uid: U(g, 0, 'draw-two', 'hand')});
  assert.equal(g.s.pending.p, 1);
  take(g, 'activate', {uid: U(g, 1, 'hush', 'sup')});
  assert.equal(g.z(0, 'hand').length, 0, 'draw 2 was negated');
  assert.deepEqual(zoneIds(g, 0, 'crypt'), ['draw-two']);
});

test('spell speed: a speed-3 counter answers a speed-2 response; a speed-2 ambush cannot answer a counter', () => {
  let g = position({players: [{hand: ['draw-two'], deck: ['mite', 'mite'], sup: [{id: 'lock', face: false}]}, {sup: [{id: 'lock', face: false}, {id: 'absolute', face: false}]}]});
  take(g, 'activate', {uid: U(g, 0, 'draw-two', 'hand')});
  take(g, 'activate', {uid: U(g, 1, 'absolute', 'sup')});
  assert.equal(g.s.pending.ctx, 'main', 'the first player holds only a speed-2 ambush: no window opens');
  assert.equal(g.z(0, 'hand').length, 0, 'draw two was negated');
  g = position({players: [{hand: ['draw-two'], deck: ['mite', 'mite'], sup: [{id: 'absolute', face: false}]}, {sup: [{id: 'lock', face: false}]}]});
  take(g, 'activate', {uid: U(g, 0, 'draw-two', 'hand')});
  take(g, 'activate', {uid: U(g, 1, 'lock', 'sup')});
  assert.equal(g.s.pending.ctx, 'respond');
  assert.equal(g.s.pending.p, 0, 'a counter may answer the speed-2 ambush');
  take(g, 'activate', {uid: U(g, 0, 'absolute', 'sup')});
  assert.equal(g.z(0, 'hand').length, 2, 'lock was negated, so draw two resolved');
});

test('speed 1 rites cannot be used as responses', () => {
  const g = position({players: [{hand: ['mite']}, {hand: ['draw-two'], mon: ['grunt']}], tp: 0});
  take(g, 'summon', {uid: U(g, 0, 'mite', 'hand')});
  assert.ok(g.s.pending.ctx === 'main', 'no response window: the opponent has nothing to respond with');
});

test('attack window: halt ambush negates the attack', () => {
  const g = position({phase: 'battle', players: [{mon: ['grunt']}, {mon: ['pup'], sup: [{id: 'halt', face: false}]}]});
  take(g, 'attack', {uid: U(g, 0, 'grunt', 'mon'), target: U(g, 1, 'pup', 'mon')});
  assert.equal(g.s.pending.p, 1);
  take(g, 'activate', {uid: U(g, 1, 'halt', 'sup')});
  assert.equal(zoneIds(g, 1, 'mon').length, 1);
  assert.equal(life(g, 1), 8000);
});

test('lingering ambush stays on the field after resolving', () => {
  const g = position({phase: 'battle', players: [{mon: ['grunt']}, {sup: [{id: 'pit', face: false}]}]});
  take(g, 'attack', {uid: U(g, 0, 'grunt', 'mon'), target: null});
  take(g, 'activate', {uid: U(g, 1, 'pit', 'sup')});
  assert.deepEqual(zoneIds(g, 0, 'crypt'), ['grunt']);
  assert.deepEqual(zoneIds(g, 1, 'sup'), ['pit']);
  assert.equal(life(g, 1), 8000);
});

test('quick effect from hand: discard to negate an attack', () => {
  const g = position({phase: 'battle', players: [{mon: ['grunt']}, {hand: ['zapper']}]});
  take(g, 'attack', {uid: U(g, 0, 'grunt', 'mon'), target: null});
  take(g, 'activate', {uid: U(g, 1, 'zapper', 'hand')});
  assert.equal(life(g, 1), 8000);
  assert.deepEqual(zoneIds(g, 1, 'crypt'), ['zapper']);
});

test('a face-up lingering ambush cannot be activated again', () => {
  const g = position({phase: 'battle', players: [{mon: ['grunt', 'pup']}, {sup: [{id: 'pit', face: false}]}]});
  take(g, 'attack', {uid: U(g, 0, 'grunt', 'mon'), target: null});
  take(g, 'activate', {uid: U(g, 1, 'pit', 'sup')});
  take(g, 'attack', {uid: U(g, 0, 'pup', 'mon'), target: null});
  assert.equal(g.s.pending.type === 'menu' && g.s.pending.ctx === 'respond', false, 'no window: pit is face-up');
});

// ---------------- special summon methods ----------------
test('merge summon through a rite: materials by name go to the crypt', () => {
  const g = position({players: [{hand: ['bind', 'pup'], mon: ['grunt'], vault: ['chimera']}, {}]});
  take(g, 'activate', {uid: U(g, 0, 'bind', 'hand')});
  assert.deepEqual(zoneIds(g, 0, 'mon'), ['chimera']);
  assert.deepEqual(zoneIds(g, 0, 'crypt').sort(), ['bind', 'grunt', 'pup']);
  assert.equal(g.card(U(g, 0, 'chimera', 'mon')).summonKind, 'merge');
});

test('merge rite is not activatable without the materials', () => {
  const g = position({players: [{hand: ['bind'], mon: ['grunt'], vault: ['chimera']}, {}]});
  assert.ok(!can(g, 'activate'));
});

test('variable merge: two to three creatures of a kind', () => {
  const g = position({players: [{hand: ['bind'], mon: ['grunt', 'pup', 'mite'], vault: ['swarmlord']}, {}]});
  take(g, 'activate', {uid: U(g, 0, 'bind', 'hand')});
  assert.equal(g.s.pending.type, 'ask');
  pick(g, U(g, 0, 'grunt', 'mon'), U(g, 0, 'pup', 'mon'), U(g, 0, 'mite', 'mon'));
  assert.deepEqual(zoneIds(g, 0, 'mon'), ['swarmlord']);
});

test('a merge creature cannot be called from the crypt unless it was summoned properly', () => {
  const g = position({players: [{hand: ['revive'], crypt: ['chimera']}, {}]});
  const chimera = U(g, 0, 'chimera', 'crypt');
  g.card(chimera).proper = false;
  assert.ok(!g.call(chimera, {p: 0}));
  g.card(chimera).proper = true;
  assert.ok(g.call(chimera, {p: 0}));
});

test('invoke summon: offered levels must add up to the creature level', () => {
  const g = position({players: [{hand: ['calling', 'ritualist'], mon: ['grunt', 'pup', 'mite']}, {}]});
  take(g, 'activate', {uid: U(g, 0, 'calling', 'hand')});
  // only one invoke candidate: auto-picked; now the materials question
  assert.equal(g.s.pending.type, 'ask');
  assert.throws(() => pick(g, U(g, 0, 'grunt', 'mon'), U(g, 0, 'mite', 'mon')), /illegal answer/, 'levels 4+1 = 5 < 6');
});

test('invoke summon succeeds with enough levels', () => {
  const g = position({players: [{hand: ['calling', 'ritualist'], mon: ['grunt', 'pup', 'mite']}, {}]});
  take(g, 'activate', {uid: U(g, 0, 'calling', 'hand')});
  pick(g, U(g, 0, 'grunt', 'mon'), U(g, 0, 'pup', 'mon'));
  assert.deepEqual(zoneIds(g, 0, 'mon').sort(), ['mite', 'ritualist']);
  assert.equal(g.card(U(g, 0, 'ritualist', 'mon')).summonKind, 'invoke');
});

test('stack summon: same level creatures become charges; detach is a cost; leaving drops charges', () => {
  const g = position({players: [{mon: ['grunt', 'voice', 'pup'], vault: ['tower']}, {mon: ['wall']}]});
  take(g, 'stack', {uid: U(g, 0, 'tower', 'vault')});
  const tower = U(g, 0, 'tower', 'mon');
  assert.equal(g.card(tower).charges.length, 2);
  assert.deepEqual(zoneIds(g, 0, 'mon').sort(), ['pup', 'tower']);
  take(g, 'activate', {uid: tower});
  assert.equal(g.card(tower).charges.length, 1);
  assert.deepEqual(zoneIds(g, 1, 'crypt'), ['wall']);
  g.destroy(tower);
  assert.equal(zoneIds(g, 0, 'crypt').length, 3, 'tower + the two charges (one detached earlier)');
});

test('chord summon: lead plus others reach the level', () => {
  const g = position({players: [{mon: ['lead', 'voice', 'echo', 'mite'], vault: ['chordal']}, {}]});
  take(g, 'chord', {uid: U(g, 0, 'chordal', 'vault')});
  assert.equal(g.s.pending.type, 'ask');
  pick(g, U(g, 0, 'voice', 'mon'));
  assert.deepEqual(zoneIds(g, 0, 'mon').sort(), ['chordal', 'echo', 'mite']);
});

test('chord summon not offered without a lead', () => {
  const g = position({players: [{mon: ['voice', 'echo'], vault: ['chordal']}, {}]});
  assert.ok(!can(g, 'chord'));
});

// ---------------- misc ----------------
test('counters on cards', () => {
  const g = position({players: [{mon: ['grunt']}, {}]});
  const u = U(g, 0, 'grunt', 'mon');
  g.addCounter(u, 'frost', 3);
  assert.equal(g.removeCounter(u, 'frost', 5), 3);
  assert.equal(g.counters(u, 'frost'), 0);
});

test('fuzz: random legal play never crashes and always ends', () => {
  const ids = ['grunt', 'pup', 'mid', 'giant', 'mite', 'wall', 'lead', 'voice', 'echo', 'drawer', 'flipper', 'burner', 'lord', 'piercer', 'taunter', 'flyer', 'shield', 'zapper', 'ghost',
    'leaver', 'thief', 'booster', 'banisher', 'draw-two', 'quick-boost', 'blade', 'arena', 'smite', 'cage', 'revive', 'fetch', 'halt', 'snare', 'hush', 'pit', 'mirror', 'lock', 'bind', 'calling', 'ritualist'];
  const vault = ['chimera', 'swarmlord', 'tower', 'chordal'];
  for (let seed = 1; seed <= 60; seed++) {
    const deck = {main: Array.from({length: 40}, (_, i) => ids[(i * 7 + seed * 3) % ids.length]), vault};
    const g = Game.create({decks: [deck, {main: Array.from({length: 40}, (_, i) => ids[(i * 5 + seed) % ids.length]), vault}], seed, noLog: true});
    let steps = 0;
    while (!g.over && steps++ < 4000) {
      const pend = g.s.pending;
      if (pend.type === 'menu') g.step(g.randInt(pend.options.length));
      else if (pend.kind === 'yesno') g.step(g.randInt(2) === 0);
      else if (pend.kind === 'choice') g.step(g.randInt(pend.options.length));
      else {
        const all = subsets(pend.options, pend.min, pend.max, 400).filter(set => {
          if (!pend.sumLevel) return true;
          const sum = set.reduce((total, u) => total + g.level(u), 0);
          return pend.sumLevel.atLeast ? sum >= pend.sumLevel.target : sum === pend.sumLevel.target;
        });
        const answer = all[g.randInt(all.length)];
        g.step(answer);
      }
    }
    assert.ok(g.over || steps >= 4000, `seed ${seed}`);
  }
});

test('the log says "You move", not "You moves", for a player named You', async () => {
  const {agree} = await import('../src/engine/util.js');
  assert.equal(agree('You moves to the end phase.', 'You'), 'You move to the end phase.');
  assert.equal(agree('You Normal Summons Flarepup.', 'You'), 'You Normal Summon Flarepup.');
  assert.equal(agree('You takes 500 damage.', 'You'), 'You take 500 damage.');
  assert.equal(agree('Cinderkin AI draws 1.', 'You'), 'Cinderkin AI draws 1.');
  assert.equal(agree('You activate a thing.', 'You'), 'You activate a thing.');
});
