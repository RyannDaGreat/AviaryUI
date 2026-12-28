import {deck} from '../src/cards/stonewardens.js';
import '../src/cards/tidecallers.js';  // a non-golem creature for the Avalanche Call test
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {position, U, take, can, pick, zoneIds, endTurn} from './helpers.js';
import {deckTests} from './cards-a-shared.js';

deckTests(deck);

test('Cairnwatch Golem: taunt forces attacks onto it', () => {
  const g = position({phase: 'battle', players: [{mon: ['basalt-brute']}, {mon: ['cairnwatch-golem', 'slate-mason']}]});
  assert.ok(!can(g, 'attack', {target: U(g, 1, 'slate-mason', 'mon')}));
  assert.ok(can(g, 'attack', {target: U(g, 1, 'cairnwatch-golem', 'mon')}));
});

test('Granite Bulwark cannot be destroyed by battle in guard position only', () => {
  let g = position({phase: 'battle', players: [{mon: ['mountainheart-colossus']}, {mon: [{id: 'granite-bulwark', pos: 'def'}]}]});
  take(g, 'attack', {uid: U(g, 0, 'mountainheart-colossus', 'mon'), target: U(g, 1, 'granite-bulwark', 'mon')});
  assert.deepEqual(zoneIds(g, 1, 'mon'), ['granite-bulwark']);
  g = position({phase: 'battle', players: [{mon: ['mountainheart-colossus']}, {mon: ['granite-bulwark']}]});
  take(g, 'attack', {uid: U(g, 0, 'mountainheart-colossus', 'mon'), target: U(g, 1, 'granite-bulwark', 'mon')});
  assert.deepEqual(zoneIds(g, 1, 'mon'), []);
});

test('Quarry Foreman searches a golem of level 4 or lower', () => {
  const g = position({players: [{hand: ['quarry-foreman'], deck: ['granite-behemoth', 'basalt-brute']}, {}]});
  take(g, 'summon', {uid: U(g, 0, 'quarry-foreman', 'hand')});
  pick(g, U(g, 0, 'basalt-brute', 'deck'));
  assert.deepEqual(zoneIds(g, 0, 'hand'), ['basalt-brute']);
});

test('Keystone Warden stops Special Summons only while in guard position', () => {
  const g = position({players: [{crypt: ['basalt-brute', 'slate-mason']}, {mon: [{id: 'keystone-warden', pos: 'def'}]}]});
  assert.ok(!g.call(U(g, 0, 'basalt-brute', 'crypt'), {p: 0}));
  g.setPos(U(g, 1, 'keystone-warden', 'mon'), 'atk');
  assert.ok(g.call(U(g, 0, 'basalt-brute', 'crypt'), {p: 0}));
});

test('Rune-Etched Pillar: three golems shut off the opponent\'s attacks', () => {
  let g = position({phase: 'battle', tp: 0, players: [{mon: ['basalt-brute']}, {mon: ['rune-etched-pillar', 'slate-mason', 'gravel-sentry']}]});
  assert.ok(!can(g, 'attack'));
  g = position({phase: 'battle', players: [{mon: ['basalt-brute']}, {mon: ['rune-etched-pillar', 'slate-mason']}]});
  assert.ok(can(g, 'attack'));
});

test('Obsidian Mirror Golem answers battle damage with 500 damage', () => {
  const g = position({phase: 'battle', players: [{mon: ['basalt-brute']}, {mon: ['obsidian-mirror-golem', 'slate-mason']}]});
  take(g, 'attack', {uid: U(g, 0, 'basalt-brute', 'mon'), target: U(g, 1, 'slate-mason', 'mon')});
  assert.equal(g.life(1), 8000 - 1200);
  assert.equal(g.life(0), 8000 - 500, 'the attacker\'s controller takes 500 back');
});

test('Granite Behemoth hurts whoever attacks it', () => {
  const g = position({phase: 'battle', players: [{mon: ['basalt-brute']}, {mon: ['granite-behemoth']}]});
  take(g, 'attack', {uid: U(g, 0, 'basalt-brute', 'mon'), target: U(g, 1, 'granite-behemoth', 'mon')});
  assert.equal(g.life(0), 8000 - 600 - 500);
});

test('Mountainheart Colossus: Call from hand, then weak creatures cannot attack', () => {
  const g = position({players: [{hand: ['mountainheart-colossus'], mon: ['slate-mason', 'gravel-sentry']}, {mon: ['basalt-brute']}]});
  take(g, 'activate', {uid: U(g, 0, 'mountainheart-colossus', 'hand'), eff: 'rise'});
  assert.deepEqual(zoneIds(g, 0, 'mon'), ['mountainheart-colossus']);
  assert.ok(g.has(U(g, 1, 'basalt-brute', 'mon'), 'cantAttack'));
});

test('Stack: Monolith stuns a creature by detaching a charge', () => {
  const g = position({players: [{mon: ['basalt-brute', 'granite-bulwark'], vault: ['monolith-of-the-deep-vein']}, {mon: ['basalt-brute']}]});
  take(g, 'stack', {uid: U(g, 0, 'monolith-of-the-deep-vein', 'vault')});
  const monolith = U(g, 0, 'monolith-of-the-deep-vein', 'mon');
  assert.equal(g.card(monolith).charges.length, 2);
  take(g, 'activate', {uid: monolith});
  const target = U(g, 1, 'basalt-brute', 'mon');
  assert.equal(g.card(target).pos, 'def');
  assert.ok(g.has(target, 'cantAttack'));
  assert.equal(g.card(monolith).charges.length, 1);
});

test('Worldspine Bulwark blocks enemy rites only while it holds a charge', () => {
  const g = position({players: [{mon: [{id: 'worldspine-bulwark', charges: ['slate-mason', 'slate-mason']}]}, {}]});
  assert.ok(g.locked(1, 'noRite'));
  g.detach(U(g, 0, 'worldspine-bulwark', 'mon'), 2);
  assert.ok(!g.locked(1, 'noRite'));
});

test('Cragtitan Sovereign: detach a charge to negate an attack', () => {
  const g = position({phase: 'battle', players: [{mon: ['basalt-brute']}, {mon: [{id: 'cragtitan-sovereign', charges: ['slate-mason', 'slate-mason']}]}]});
  take(g, 'attack', {uid: U(g, 0, 'basalt-brute', 'mon'), target: U(g, 1, 'cragtitan-sovereign', 'mon')});
  take(g, 'activate', {uid: U(g, 1, 'cragtitan-sovereign', 'mon')});
  assert.equal(g.card(U(g, 1, 'cragtitan-sovereign', 'mon')).charges.length, 1);
  assert.equal(g.life(0), 8000);
  assert.equal(g.life(1), 8000);
});

test('Edict of Dust blocks level 5+ Special Summons only', () => {
  const g = position({players: [{sup: [{id: 'edict-of-dust', face: true}]}, {crypt: ['granite-behemoth', 'basalt-brute']}]});
  assert.ok(!g.call(U(g, 1, 'granite-behemoth', 'crypt'), {p: 1}));
  assert.ok(g.call(U(g, 1, 'basalt-brute', 'crypt'), {p: 1}));
});

test('Petrified Ground: -300 ATK and no position change for the opponent', () => {
  const g = position({players: [{sup: [{id: 'petrified-ground', face: true}]}, {mon: ['basalt-brute']}]});
  const b = U(g, 1, 'basalt-brute', 'mon');
  assert.equal(g.atk(b), 1300);
  assert.ok(g.has(b, 'cantChangePos'));
});

test('Bedrock Plain: golems gain DEF, opponents lose ATK', () => {
  const g = position({players: [{terrain: 'bedrock-plain', mon: ['basalt-brute']}, {mon: ['basalt-brute']}]});
  assert.equal(g.dfn(U(g, 0, 'basalt-brute', 'mon')), 2100);
  assert.equal(g.atk(U(g, 1, 'basalt-brute', 'mon')), 1400);
});

test('Rubble Rebuilt Calls a golem from the crypt in guard position', () => {
  const g = position({players: [{hand: ['rubble-rebuilt'], crypt: ['basalt-brute']}, {}]});
  take(g, 'activate', {uid: U(g, 0, 'rubble-rebuilt', 'hand')});
  assert.equal(g.card(U(g, 0, 'basalt-brute', 'mon')).pos, 'def');
});

test('Quarry Rite: discard 1, add any Stonewardens card', () => {
  const g = position({players: [{hand: ['quarry-rite', 'slate-mason'], deck: ['cold-slate']}, {}]});
  take(g, 'activate', {uid: U(g, 0, 'quarry-rite', 'hand')});
  pick(g, U(g, 0, 'cold-slate', 'deck'));
  assert.deepEqual(zoneIds(g, 0, 'hand'), ['cold-slate']);
});

test('Avalanche Call destroys non-golems on both sides and spares golems', () => {
  const g = position({players: [{hand: ['avalanche-call'], mon: ['slate-mason', 'rimewater-fry']}, {mon: ['slate-mason', 'tidal-tortoise']}]});
  take(g, 'activate', {uid: U(g, 0, 'avalanche-call', 'hand')});
  assert.deepEqual(zoneIds(g, 0, 'mon'), ['slate-mason']);
  assert.deepEqual(zoneIds(g, 1, 'mon'), ['slate-mason']);
});

test('Cold Slate negates the attack and turns every attacker to guard', () => {
  const g = position({phase: 'battle', players: [{mon: ['basalt-brute', 'slate-mason']}, {sup: ['cold-slate']}]});
  take(g, 'attack', {uid: U(g, 0, 'basalt-brute', 'mon'), target: null});
  take(g, 'activate', {uid: U(g, 1, 'cold-slate', 'sup')});
  assert.equal(g.life(1), 8000);
  assert.equal(g.card(U(g, 0, 'slate-mason', 'mon')).pos, 'def');
});

test('Sealed Passage answers a Stack Summon but not a Normal Summon', () => {
  let g = position({players: [{hand: ['basalt-brute']}, {sup: ['sealed-passage']}]});
  take(g, 'summon', {uid: U(g, 0, 'basalt-brute', 'hand')});
  assert.equal(g.s.pending.ctx, 'main', 'no window for the Normal Summon');
  g = position({players: [{mon: ['basalt-brute', 'granite-bulwark'], vault: ['monolith-of-the-deep-vein']}, {sup: ['sealed-passage']}]});
  take(g, 'stack', {uid: U(g, 0, 'monolith-of-the-deep-vein', 'vault')});
  take(g, 'activate', {uid: U(g, 1, 'sealed-passage', 'sup')});
  assert.deepEqual(zoneIds(g, 0, 'mon'), []);
  assert.equal(zoneIds(g, 0, 'crypt').length, 3, 'the stack creature and both charges');
});

test('Gravewall Seal negates an attack, then keeps weak creatures from attacking', () => {
  const g = position({phase: 'battle', players: [{mon: ['basalt-brute', 'slate-mason']}, {sup: ['gravewall-seal']}]});
  take(g, 'attack', {uid: U(g, 0, 'basalt-brute', 'mon'), target: null});
  take(g, 'activate', {uid: U(g, 1, 'gravewall-seal', 'sup')});
  assert.equal(g.life(1), 8000);
  assert.ok(g.has(U(g, 0, 'slate-mason', 'mon'), 'cantAttack'));
  assert.equal(g.has(U(g, 0, 'basalt-brute', 'mon'), 'cantAttack'), false, 'ATK 1600 is above the limit of 1500');
});

test('Silence of Rock negates a creature effect and destroys the creature', () => {
  const g = position({players: [{mon: [{id: 'monolith-of-the-deep-vein', charges: ['basalt-brute', 'basalt-brute']}]}, {mon: ['slate-mason'], sup: ['silence-of-rock']}]});
  take(g, 'activate', {uid: U(g, 0, 'monolith-of-the-deep-vein', 'mon')});
  take(g, 'activate', {uid: U(g, 1, 'silence-of-rock', 'sup')});
  assert.deepEqual(zoneIds(g, 0, 'mon'), []);
  assert.equal(g.card(U(g, 1, 'slate-mason', 'mon')).pos, 'atk', 'the stun never resolved');
});

test('combo: Foreman fetches a golem, two level 4 golems stack into Worldspine Bulwark, enemy rites are locked', () => {
  const g = position({players: [{hand: ['quarry-foreman'], mon: ['basalt-brute', 'granite-bulwark'], deck: ['keystone-warden'], vault: ['worldspine-bulwark']}, {hand: ['petrified-ground']}]});
  take(g, 'summon', {uid: U(g, 0, 'quarry-foreman', 'hand')});
  pick(g, U(g, 0, 'keystone-warden', 'deck'));
  take(g, 'stack', {uid: U(g, 0, 'worldspine-bulwark', 'vault')});
  assert.deepEqual(zoneIds(g, 0, 'mon').sort(), ['quarry-foreman', 'worldspine-bulwark']);
  assert.deepEqual(zoneIds(g, 0, 'hand'), ['keystone-warden']);
  endTurn(g);
  assert.equal(g.s.tp, 1);
  assert.ok(!can(g, 'activate', {uid: U(g, 1, 'petrified-ground', 'hand')}), 'their rite is locked out');
  assert.ok(can(g, 'set', {uid: U(g, 1, 'petrified-ground', 'hand')}), 'they can still set it');
});
