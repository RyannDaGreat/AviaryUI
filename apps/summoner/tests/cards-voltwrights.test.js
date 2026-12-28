import {deck} from '../src/cards/voltwrights.js';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {position, U, take, can, pick, zoneIds} from './helpers.js';
import {deckTests} from './cards-a-shared.js';

deckTests(deck);

const settle = g => { g.s.pending = null; g.pump(); };
const stackOf = (id, charges = ['brass-cog', 'brass-cog']) => ({id, charges});

test('Fuse Courier: leaving the field fetches a Voltwrights rite', () => {
  const g = position({players: [{mon: ['fuse-courier'], deck: ['overclock', 'brass-cog']}, {}]});
  g.destroy(U(g, 0, 'fuse-courier', 'mon'));
  settle(g);
  pick(g, U(g, 0, 'overclock', 'deck'));
  assert.deepEqual(zoneIds(g, 0, 'hand'), ['overclock']);
});

test('Relay Apprentice searches a level 2 creature', () => {
  const g = position({players: [{hand: ['relay-apprentice'], deck: ['copper-rodder', 'dynamo-tinker']}, {}]});
  take(g, 'summon', {uid: U(g, 0, 'relay-apprentice', 'hand')});
  pick(g, U(g, 0, 'dynamo-tinker', 'deck'));
  assert.deepEqual(zoneIds(g, 0, 'hand'), ['dynamo-tinker']);
});

test('Dynamo Tinker Calls a level 2 creature from the deck', () => {
  const g = position({players: [{hand: ['dynamo-tinker'], deck: ['copper-rodder', 'brass-cog']}, {}]});
  take(g, 'summon', {uid: U(g, 0, 'dynamo-tinker', 'hand')});
  assert.deepEqual(zoneIds(g, 0, 'mon').sort(), ['brass-cog', 'dynamo-tinker']);
});

test('Pylon Adept loots: draw 1, discard 1', () => {
  const g = position({players: [{hand: ['pylon-adept'], deck: ['brass-cog']}, {}]});
  take(g, 'summon', {uid: U(g, 0, 'pylon-adept', 'hand')});
  assert.deepEqual(zoneIds(g, 0, 'crypt'), ['brass-cog']);
});

test('Static Scholar draws only while a stack creature is on your side', () => {
  let g = position({players: [{mon: ['static-scholar']}, {}]});
  assert.ok(!can(g, 'activate', {uid: U(g, 0, 'static-scholar', 'mon')}));
  g = position({players: [{mon: ['static-scholar', stackOf('arcflash-dynamo')], deck: ['brass-cog']}, {}]});
  take(g, 'activate', {uid: U(g, 0, 'static-scholar', 'mon')});
  assert.equal(zoneIds(g, 0, 'hand').length, 1);
});

test('Arcflash Dynamo: Stack Summon, then detach charges to Call level 3 creatures', () => {
  const g = position({players: [{mon: ['brass-cog', 'dynamo-tinker'], deck: ['copper-rodder', 'copper-rodder'], vault: ['arcflash-dynamo']}, {}]});
  take(g, 'stack', {uid: U(g, 0, 'arcflash-dynamo', 'vault')});
  const dynamo = U(g, 0, 'arcflash-dynamo', 'mon');
  assert.equal(g.card(dynamo).charges.length, 2);
  take(g, 'activate', {uid: dynamo, eff: 'wire'});
  pick(g, U(g, 0, 'copper-rodder', 'deck'));
  assert.equal(g.card(dynamo).charges.length, 1);
  assert.deepEqual(zoneIds(g, 0, 'mon').sort(), ['arcflash-dynamo', 'copper-rodder']);
});

test('Thunderhead Relay: draws on Stack Summon, destroys by detaching', () => {
  const g = position({players: [{mon: ['copper-rodder', 'copper-rodder'], deck: ['brass-cog'], vault: ['thunderhead-relay']}, {mon: ['lightning-rod-sentry']}]});
  take(g, 'stack', {uid: U(g, 0, 'thunderhead-relay', 'vault')});
  assert.equal(zoneIds(g, 0, 'hand').length, 1);
  take(g, 'activate', {uid: U(g, 0, 'thunderhead-relay', 'mon'), eff: 'zap'});
  assert.deepEqual(zoneIds(g, 1, 'mon'), []);
  assert.ok(!can(g, 'activate', {eff: 'zap'}), 'once per turn');
});

test('Storm Capacitor: attach a creature as a charge, then 3400 damage directly', () => {
  const g = position({players: [{hand: ['spark-mote'], mon: ['lightning-rod-sentry', 'lightning-rod-sentry'], vault: ['storm-capacitor']}, {mon: ['lightning-rod-sentry']}]});
  take(g, 'stack', {uid: U(g, 0, 'storm-capacitor', 'vault')});
  pick(g, U(g, 0, 'spark-mote', 'hand'));
  const cap = U(g, 0, 'storm-capacitor', 'mon');
  assert.equal(g.card(cap).charges.length, 3);
  take(g, 'activate', {uid: cap, eff: 'overdrive'});
  take(g, 'phase', {to: 'battle'});
  take(g, 'attack', {uid: cap, target: null});
  assert.equal(g.life(1), 8000 - 3400);
});

test('Cascade Lord Vey: lead plus a level 3 creature, then Calls from the deck', () => {
  const g = position({players: [{mon: ['relay-apprentice', 'copper-rodder'], deck: ['brass-cog'], vault: ['cascade-lord-vey']}, {}]});
  take(g, 'chord', {uid: U(g, 0, 'cascade-lord-vey', 'vault')});
  pick(g, U(g, 0, 'copper-rodder', 'mon'));
  pick(g, U(g, 0, 'brass-cog', 'deck'));
  assert.deepEqual(zoneIds(g, 0, 'mon').sort(), ['brass-cog', 'cascade-lord-vey']);
});

test('Overload Titan and Dynamo Hall: destroy a creature, draw a card, 3300 ATK', () => {
  const g = position({players: [{terrain: 'dynamo-hall', mon: ['pylon-adept', 'lightning-rod-sentry'], deck: ['brass-cog'], vault: ['overload-titan']}, {mon: ['lightning-rod-sentry']}]});
  take(g, 'chord', {uid: U(g, 0, 'overload-titan', 'vault')});
  pick(g, U(g, 0, 'lightning-rod-sentry', 'mon'));
  assert.deepEqual(zoneIds(g, 1, 'mon'), []);
  assert.equal(zoneIds(g, 0, 'hand').length, 1);
  assert.equal(g.atk(U(g, 0, 'overload-titan', 'mon')), 3300);
});

test('Overclock draws 2 and shuts off Normal Summons', () => {
  const g = position({players: [{hand: ['overclock', 'spark-mote'], deck: ['brass-cog', 'brass-cog']}, {}]});
  take(g, 'activate', {uid: U(g, 0, 'overclock', 'hand')});
  assert.equal(zoneIds(g, 0, 'hand').length, 3);
  assert.ok(!can(g, 'summon'));
});

test('Blueprint Request, Rewire and Plug In', () => {
  let g = position({players: [{hand: ['blueprint-request'], deck: ['lightning-rod-sentry', 'copper-rodder']}, {}]});
  take(g, 'activate', {uid: U(g, 0, 'blueprint-request', 'hand')});
  pick(g, U(g, 0, 'copper-rodder', 'deck'));
  assert.deepEqual(zoneIds(g, 0, 'hand'), ['copper-rodder']);
  g = position({players: [{hand: ['rewire'], crypt: ['brass-cog']}, {}]});
  take(g, 'activate', {uid: U(g, 0, 'rewire', 'hand')});
  assert.deepEqual(zoneIds(g, 0, 'mon'), ['brass-cog']);
  g = position({players: [{hand: ['plug-in', 'spark-mote', 'brass-cog'], mon: [stackOf('arcflash-dynamo')]}, {}]});
  take(g, 'activate', {uid: U(g, 0, 'plug-in', 'hand')});
  pick(g, U(g, 0, 'spark-mote', 'hand'), U(g, 0, 'brass-cog', 'hand'));
  assert.equal(g.card(U(g, 0, 'arcflash-dynamo', 'mon')).charges.length, 4);
});

test('Voltage Spike needs a stack creature', () => {
  let g = position({players: [{hand: ['voltage-spike']}, {mon: ['lightning-rod-sentry']}]});
  assert.ok(!can(g, 'activate', {uid: U(g, 0, 'voltage-spike', 'hand')}));
  g = position({players: [{hand: ['voltage-spike'], mon: [stackOf('arcflash-dynamo')]}, {mon: ['lightning-rod-sentry']}]});
  take(g, 'activate', {uid: U(g, 0, 'voltage-spike', 'hand')});
  assert.deepEqual(zoneIds(g, 1, 'mon'), []);
});

test('Surge Protector negates; Emergency Reboot Calls a creature from the crypt in guard position', () => {
  let g = position({phase: 'battle', players: [{mon: ['lightning-rod-sentry']}, {sup: ['surge-protector']}]});
  take(g, 'attack', {uid: U(g, 0, 'lightning-rod-sentry', 'mon'), target: null});
  take(g, 'activate', {uid: U(g, 1, 'surge-protector', 'sup')});
  assert.equal(g.life(1), 8000);
  g = position({phase: 'battle', players: [{mon: ['lightning-rod-sentry']}, {sup: ['emergency-reboot'], crypt: ['brass-cog']}]});
  take(g, 'attack', {uid: U(g, 0, 'lightning-rod-sentry', 'mon'), target: null});
  take(g, 'activate', {uid: U(g, 1, 'emergency-reboot', 'sup')});
  assert.equal(g.card(U(g, 1, 'brass-cog', 'mon')).pos, 'def');
});

test('Tesla Net protects stack creatures from effects once face-up', () => {
  const g = position({phase: 'battle', players: [{mon: ['lightning-rod-sentry']}, {sup: ['tesla-net'], mon: [stackOf('arcflash-dynamo')]}]});
  take(g, 'attack', {uid: U(g, 0, 'lightning-rod-sentry', 'mon'), target: U(g, 1, 'arcflash-dynamo', 'mon')});
  take(g, 'activate', {uid: U(g, 1, 'tesla-net', 'sup')});
  const dynamo = U(g, 1, 'arcflash-dynamo', 'mon');
  assert.ok(g.has(dynamo, 'safeEffect'));
  assert.deepEqual(g.destroy(dynamo), []);
});

test('Blackout negates a rite', () => {
  const g = position({players: [{hand: ['blueprint-request'], deck: ['copper-rodder']}, {sup: ['blackout']}]});
  take(g, 'activate', {uid: U(g, 0, 'blueprint-request', 'hand')});
  take(g, 'activate', {uid: U(g, 1, 'blackout', 'sup')});
  assert.deepEqual(zoneIds(g, 0, 'hand'), []);
});

test('combo: Tinker, Dynamo, two Rodders, Thunderhead Relay, draw and destroy, all from one Normal Summon', () => {
  const g = position({players: [{hand: ['dynamo-tinker'], deck: ['relay-apprentice', 'copper-rodder', 'copper-rodder', 'brass-cog'], vault: ['arcflash-dynamo', 'thunderhead-relay']}, {mon: ['lightning-rod-sentry']}]});
  take(g, 'summon', {uid: U(g, 0, 'dynamo-tinker', 'hand')});
  pick(g, U(g, 0, 'relay-apprentice', 'deck'));
  assert.deepEqual(zoneIds(g, 0, 'mon').sort(), ['dynamo-tinker', 'relay-apprentice']);
  take(g, 'stack', {uid: U(g, 0, 'arcflash-dynamo', 'vault')});
  const dynamo = U(g, 0, 'arcflash-dynamo', 'mon');
  take(g, 'activate', {uid: dynamo, eff: 'wire'});
  pick(g, U(g, 0, 'copper-rodder', 'deck'));
  take(g, 'activate', {uid: dynamo, eff: 'wire'});
  assert.deepEqual(zoneIds(g, 0, 'mon').sort(), ['arcflash-dynamo', 'copper-rodder', 'copper-rodder'], 'the second Rodder was the only choice');
  take(g, 'stack', {uid: U(g, 0, 'thunderhead-relay', 'vault')});
  take(g, 'activate', {uid: U(g, 0, 'thunderhead-relay', 'mon'), eff: 'zap'});
  assert.deepEqual(zoneIds(g, 0, 'mon').sort(), ['arcflash-dynamo', 'thunderhead-relay']);
  assert.deepEqual(zoneIds(g, 1, 'mon'), []);
  assert.equal(zoneIds(g, 0, 'hand').length, 1, 'Thunderhead drew a card');
});
