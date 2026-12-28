/** A small card pool that exercises every engine mechanism. Test only; the shipped pool is in src/cards/. */
import {defineCard} from '../src/engine/registry.js';

const mon = (name, level, atk, def, extra = {}) => defineCard({name, type: 'creature', sub: 'normal', arch: 'test', element: 'frost', kind: 'beast', level, atk, def, text: 'Test creature.', ...extra});
const self = (g, x) => x.ev.uid === x.uid;

// plain creatures
mon('Grunt', 4, 1800, 1000);
mon('Pup', 2, 800, 600);
mon('Mid', 5, 2400, 1200);
mon('Giant', 7, 3000, 2500);
mon('Mite', 1, 300, 300);
mon('Wall', 4, 500, 2000);
mon('Lead', 3, 1000, 500, {lead: true});
mon('Voice', 4, 1200, 800);
mon('Echo', 3, 900, 700);

// creatures with effects
mon('Drawer', 3, 1000, 500, {sub: 'effect', effects: [{kind: 'trigger', on: 'summoned', cond: self, mandatory: true, resolve: (g, x) => g.draw(x.me, 1)}]});
mon('Flipper', 3, 1000, 1000, {sub: 'effect', effects: [{kind: 'trigger', on: 'flipped', mandatory: true, cond: self, target: {who: 'opp', zones: ['mon']}, resolve: (g, x) => g.destroy(x.targets, {by: x.uid})}]});
mon('Burner', 4, 1500, 1000, {sub: 'effect', effects: [{kind: 'ignite', once: 'turn', cost: {discard: 1}, resolve: (g, x) => g.damage(x.opp, 500)}]});
mon('Lord', 4, 1600, 1200, {sub: 'effect', effects: [{kind: 'static', affects: (g, x, c) => c.ctrl === x.me && c.uid !== x.uid && c.type === 'creature', atk: 300}]});
mon('Piercer', 4, 1700, 1000, {sub: 'effect', effects: [{kind: 'static', affects: (g, x, c) => c.uid === x.uid, grant: 'pierce'}]});
mon('Taunter', 4, 1000, 1000, {sub: 'effect', effects: [{kind: 'static', affects: (g, x, c) => c.uid === x.uid, grant: 'taunt'}]});
mon('Flyer', 4, 1500, 1000, {sub: 'effect', effects: [{kind: 'static', affects: (g, x, c) => c.uid === x.uid, grant: 'direct'}]});
mon('Shield', 4, 1000, 1000, {sub: 'effect', effects: [{kind: 'replace', for: 'destroy', cond: (g, x) => x.ev.uid === x.uid, optional: false, once: 'turn', resolve: () => {}}]});
mon('Zapper', 3, 500, 500, {sub: 'effect', effects: [{kind: 'quick', from: 'hand', on: 'attackDeclared', cond: (g, x) => x.ev.p !== x.me, cost: {self: 'crypt'}, resolve: g => g.negateAttack()}]});
mon('Ghost', 3, 700, 700, {sub: 'effect', effects: [{kind: 'ignite', from: 'crypt', once: 'turn', cost: {self: 'void'}, resolve: (g, x) => g.heal(x.me, 1000)}]});
mon('Leaver', 3, 900, 900, {sub: 'effect', effects: [{kind: 'trigger', on: 'toCrypt', from: 'crypt', cond: (g, x) => x.ev.uid === x.uid && x.ev.from === 'mon', resolve: (g, x) => g.draw(x.me, 1)}]});
mon('Thief', 4, 1200, 1000, {sub: 'effect', effects: [{kind: 'ignite', once: 'turn', target: {who: 'opp', zones: ['mon'], face: 'up'}, resolve: (g, x) => g.takeControl(x.targets[0], x.me, 'end')}]});
mon('Booster', 4, 1000, 1000, {sub: 'effect', effects: [{kind: 'ignite', once: 'turn', resolve: (g, x) => g.boost(x.uid, {atk: 1000}, 'end')}]});
mon('Banisher', 4, 1000, 1000, {sub: 'effect', effects: [{kind: 'ignite', once: 'turn', target: {who: 'opp', zones: ['mon']}, resolve: (g, x) => g.banish(x.targets, {until: 'nextTurn'})}]});

// method creatures
mon('Chimera', 6, 2800, 2000, {sub: 'merge', materials: [{name: 'Grunt'}, {name: 'Pup'}]});
mon('Swarmlord', 6, 2500, 1500, {sub: 'merge', materials: {count: [2, 3], filter: i => i.kind === 'beast'}});
mon('Ritualist', 6, 2600, 1800, {sub: 'invoke'});
mon('Tower', 4, 2400, 2000, {sub: 'stack', mats: 2, effects: [{kind: 'ignite', once: 'turn', cost: {detach: 1}, target: {who: 'opp', zones: ['mon']}, resolve: (g, x) => g.destroy(x.targets, {by: x.uid})}]});
mon('Chordal', 7, 2500, 2000, {sub: 'chord', chord: {min: 1, max: 2}});

// rites
const rite = (name, sub, effects) => defineCard({name, type: 'rite', sub, arch: 'test', text: 'Test rite.', effects});
rite('Draw Two', 'normal', [{kind: 'activate', resolve: (g, x) => g.draw(x.me, 2)}]);
rite('Quick Boost', 'quick', [{kind: 'activate', target: {who: 'me', zones: ['mon'], face: 'up'}, resolve: (g, x) => g.boost(x.targets[0], {atk: 1000})}]);
rite('Blade', 'gear', [{kind: 'activate', target: {who: 'me', zones: ['mon'], face: 'up'}, resolve: (g, x) => g.equip(x.uid, x.targets[0])},
  {kind: 'static', affects: (g, x, c) => c.uid === g.card(x.uid).on, atk: 700}]);
rite('Arena', 'terrain', [{kind: 'activate'}, {kind: 'static', affects: (g, x, c) => c.type === 'creature', atk: 200}]);
rite('Bind', 'normal', [{kind: 'activate', cond: (g, x) => g.canMerge(x.me), resolve: (g, x) => { g.mergeSummon(x.me, {src: x.uid}); }}]);
rite('Calling', 'normal', [{kind: 'activate', cond: (g, x) => g.invokeOptions(x.me).length > 0, resolve: (g, x) => { g.invokeSummon(x.me, {src: x.uid}); }}]);
rite('Smite', 'normal', [{kind: 'activate', target: {who: 'opp', zones: ['mon']}, resolve: (g, x) => g.destroy(x.targets, {by: x.uid})}]);
rite('Cage', 'aura', [{kind: 'activate'}, {kind: 'static', lock: 'noBattle', who: 'opp'}]);
rite('Revive', 'normal', [{kind: 'activate', target: {who: 'me', zones: ['crypt'], filter: i => i.type === 'creature'}, resolve: (g, x) => g.call(x.targets[0], {p: x.me})}]);
rite('Fetch', 'normal', [{kind: 'activate', resolve: (g, x) => g.search(x.me, i => i.name === 'Giant', {src: x.uid})}]);

// ambushes
const ambush = (name, sub, effects) => defineCard({name, type: 'ambush', sub, arch: 'test', text: 'Test ambush.', effects});
ambush('Halt', 'normal', [{kind: 'activate', on: 'attackDeclared', cond: (g, x) => x.ev.p !== x.me, resolve: g => g.negateAttack()}]);
ambush('Snare', 'normal', [{kind: 'activate', on: 'summoned', cond: (g, x) => x.ev.p !== x.me, resolve: (g, x) => g.negateSummon(x.ev, {by: x.uid})}]);
ambush('Hush', 'counter', [{kind: 'activate', on: 'chainLink', cond: (g, x) => x.ev.p !== x.me && x.ev.type === 'rite', resolve: (g, x) => g.negateLink(x.ev.link)}]);
ambush('Pit', 'lingering', [{kind: 'activate', on: 'attackDeclared', cond: (g, x) => x.ev.p !== x.me, resolve: (g, x) => g.destroy(x.ev.uid, {by: x.uid})}]);
ambush('Mirror', 'normal', [{kind: 'activate', on: 'attackDeclared', cond: (g, x) => x.ev.p !== x.me, resolve: (g, x) => g.damage(x.opp, 500)}]);
ambush('Absolute', 'counter', [{kind: 'activate', on: 'chainLink', cond: (g, x) => x.ev.p !== x.me, resolve: (g, x) => g.negateLink(x.ev.link)}]);
ambush('Lock', 'normal', [{kind: 'activate', on: 'chainLink', cond: (g, x) => x.ev.p !== x.me, resolve: (g, x) => g.negateLink(x.ev.link)}]);

export const FILLER = 'Mite';
