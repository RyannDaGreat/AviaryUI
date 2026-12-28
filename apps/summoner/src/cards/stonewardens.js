/**
 * Stonewardens (stone; golems). Plan: stun.
 * Taunt walls, high DEF, auras that stop the opponent from attacking or summoning, reflected damage, and level-4 stack golems.
 * A slow deck: build the lock, then win with a few big golems.
 */
import {defineCard} from '../engine/registry.js';

const ARCH = 'stonewardens';
const isWarden = info => info.arch === ARCH;
const isGolem = info => info.type === 'creature' && info.kind === 'golem';
const self = (g, x) => x.ev.uid === x.uid;
const theirs = (g, x) => x.ev.p !== x.me;
const selfOnly = (g, x, c) => c.uid === x.uid;
const guarding = (g, x) => g.card(x.uid).pos === 'def';
const golemCount = (g, p) => g.count(p, 'mon', i => i.face && isGolem(i));
const SPECIAL_KINDS = ['call', 'merge', 'invoke', 'stack', 'chord'];

const creature = (name, level, atk, def, extra) => defineCard({name, type: 'creature', sub: extra.effects ? 'effect' : 'normal', arch: ARCH, element: 'stone', kind: 'golem', level, atk, def, ...extra});
const rite = (name, sub, text, effects, extra = {}) => defineCard({name, type: 'rite', sub, arch: ARCH, text, effects, ...extra});
const ambush = (name, sub, text, effects, extra = {}) => defineCard({name, type: 'ambush', sub, arch: ARCH, text, effects, ...extra});

// ---------------- creatures ----------------
creature('Slate Mason', 1, 400, 1100, {text: 'No effect.', flavor: 'Lays one stone and calls it a wall.'});
creature('Gravel Sentry', 2, 700, 1400, {text: 'No effect.', flavor: 'It watches the road without blinking, because it cannot.'});
creature('Basalt Brute', 4, 1600, 1700, {text: 'No effect.', flavor: 'Hit it and your hand hurts for a week.'});

creature('Cairnwatch Golem', 3, 1000, 1800, {
  text: 'While face-up, this card must be attacked first, before your other creatures.',
  flavor: 'Every traveler is stopped here and asked a question.',
  effects: [{kind: 'static', affects: selfOnly, grant: 'taunt'}],
});

creature('Granite Bulwark', 4, 1100, 2200, {
  text: 'While face-up, this card must be attacked first, before your other creatures. While this card is in guard position, it cannot be destroyed by battle.',
  flavor: 'Nobody has ever knocked it down. Several have tried.',
  effects: [{kind: 'static', affects: selfOnly, grant: 'taunt'}, {kind: 'static', affects: selfOnly, grant: 'safeBattle', active: guarding}],
});

creature('Quarry Foreman', 3, 1000, 1200, {
  text: 'When this card is Normal Summoned: add 1 Stonewardens creature of level 4 or lower from your deck to your hand.',
  flavor: 'He points at a cliff and it starts walking.',
  effects: [{kind: 'trigger', on: 'summoned', mandatory: true, cond: (g, x) => self(g, x) && x.ev.kind === 'normal',
    resolve: (g, x) => g.search(x.me, i => isWarden(i) && i.type === 'creature' && !i.d.vault && i.level <= 4, {src: x.uid, title: 'Choose a Stonewardens creature'})}],
});

creature('Keystone Warden', 4, 1500, 1900, {
  text: 'While this card is in guard position, your opponent cannot Special Summon creatures.',
  flavor: 'Pull the keystone and the arch falls. He will not let you reach it.',
  effects: [{kind: 'static', lock: 'noSpecial', who: 'opp', active: guarding}],
});

creature('Rune-Etched Pillar', 4, 1000, 2000, {
  text: 'While you control 3 or more face-up golems, your opponent cannot attack.',
  flavor: 'The carvings say one word, repeated: stay.',
  effects: [{kind: 'static', lock: 'noBattle', who: 'opp', active: (g, x) => golemCount(g, x.me) >= 3}],
});

creature('Obsidian Mirror Golem', 4, 800, 2000, {
  text: 'Whenever you take battle damage, deal 500 damage to your opponent.',
  flavor: 'Whatever hurts its owner gets hurt in turn.',
  effects: [{kind: 'trigger', on: 'damaged', mandatory: true, cond: (g, x) => x.ev.src === 'battle' && x.ev.p === x.me, resolve: (g, x) => g.damage(x.opp, 500)}],
});

creature('Granite Behemoth', 6, 2200, 2800, {
  text: 'When this card is attacked: deal 500 damage to the attacking player.',
  flavor: 'It does not strike back. The mountain does that for it.',
  effects: [{kind: 'trigger', on: 'battled', mandatory: true, cond: (g, x) => x.ev.t === x.uid, resolve: (g, x) => g.damage(x.ev.p, 500)}],
});

creature('Mountainheart Colossus', 8, 3000, 3500, {
  text: 'You can Call this card from your hand by sending 2 golems you control to the crypt (once per turn). Creatures your opponent controls with 2500 or less ATK cannot attack.',
  flavor: 'The valley is its shadow.',
  effects: [
    {kind: 'ignite', id: 'rise', from: 'hand', once: 'turn', cost: {send: {zones: ['mon'], who: 'me', n: 2, filter: isGolem}}, resolve: (g, x) => { g.call(x.uid, {p: x.me}); }},
    {kind: 'static', affects: (g, x, c) => c.type === 'creature' && c.ctrl !== x.me && c.atk <= 2500, grant: 'cantAttack'},
  ],
});

creature('Monolith of the Deep Vein', 4, 2200, 2500, {
  sub: 'stack', mats: 2,
  text: 'Stack materials: 2 level 4 creatures. This card cannot be destroyed by battle. Once per turn, detach 1 charge: target 1 face-up creature your opponent controls; turn it to guard position and it cannot attack this turn.',
  flavor: 'Two walls, one core.',
  effects: [
    {kind: 'static', affects: selfOnly, grant: 'safeBattle'},
    {kind: 'ignite', once: 'turn', cost: {detach: 1}, target: {who: 'opp', zones: ['mon'], face: 'up', title: 'Choose a creature to stun'}, resolve: (g, x) => { g.setPos(x.targets[0], 'def'); g.grant(x.targets[0], 'cantAttack'); }},
  ],
});

creature('Cragtitan Sovereign', 4, 2600, 2400, {
  sub: 'stack', mats: 2,
  text: 'Stack materials: 2 level 4 creatures. When your opponent declares an attack: you can detach 1 charge. Negate the attack.',
  flavor: 'It raises one hand. The attack stops there.',
  effects: [{kind: 'quick', on: 'attackDeclared', cond: theirs, cost: {detach: 1}, resolve: g => g.negateAttack()}],
});

creature('Worldspine Bulwark', 4, 2400, 3000, {
  sub: 'stack', mats: 2,
  text: 'Stack materials: 2 level 4 creatures. While this card has a charge, your opponent cannot activate rites.',
  flavor: 'The mountains are its bones. It has not moved in an age.',
  effects: [{kind: 'static', lock: 'noRite', who: 'opp', active: (g, x) => g.card(x.uid).charges.length > 0}],
});

// ---------------- rites ----------------
rite('Edict of Dust', 'aura', 'Your opponent cannot Special Summon creatures of level 5 or higher.', [
  {kind: 'activate'},
  {kind: 'static', lock: 'noSpecial', who: 'opp', blocks: (g, x, info) => Boolean(info) && info.level >= 5},
], {flavor: 'Read aloud at the gate. The big ones turn back.'});

rite('Petrified Ground', 'aura', 'Creatures your opponent controls lose 300 ATK and cannot change position.', [
  {kind: 'activate'},
  {kind: 'static', affects: (g, x, c) => c.type === 'creature' && c.ctrl !== x.me, atk: -300, grant: 'cantChangePos'},
], {flavor: 'The floor went hard under every foot at once.'});

rite('Quarry Rite', 'normal', 'Discard 1 card: add 1 Stonewardens card from your deck to your hand.', [
  {kind: 'activate', cost: {discard: 1}, resolve: (g, x) => g.search(x.me, i => isWarden(i) && !i.d.vault, {src: x.uid, title: 'Choose a Stonewardens card'})},
], {flavor: 'Cut a block here, carry it there.'});

rite('Rubble Rebuilt', 'normal', 'Target 1 golem in your crypt (not a Vault creature): Call it in guard position.', [
  {kind: 'activate', target: {who: 'me', zones: ['crypt'], filter: i => isGolem(i) && !i.d.vault, title: 'Choose a golem to Call'}, resolve: (g, x) => { g.call(x.targets[0], {p: x.me, pos: 'def'}); }},
], {flavor: 'The pieces knew where they went.'});

rite('Bedrock Plain', 'terrain', 'Golems you control gain 400 DEF. Creatures your opponent controls lose 200 ATK.', [
  {kind: 'activate'},
  {kind: 'static', affects: (g, x, c) => c.type === 'creature' && c.ctrl === x.me && isGolem(c), def: 400},
  {kind: 'static', affects: (g, x, c) => c.type === 'creature' && c.ctrl !== x.me, atk: -200},
], {flavor: 'Flat, gray, and nowhere to run.'});

rite('Avalanche Call', 'normal', 'Destroy all creatures on the field that are not golems.', [
  {kind: 'activate', resolve: (g, x) => g.destroy(g.findAny('mon', i => i.kind !== 'golem', x.me), {by: x.uid})},
], {flavor: 'Everything not made of stone is in the way.'});

// ---------------- ambushes ----------------
ambush('Cold Slate', 'normal', 'When an opponent\'s creature declares an attack: negate the attack, then turn all creatures your opponent controls to guard position.', [
  {kind: 'activate', on: 'attackDeclared', cond: theirs, resolve: (g, x) => { g.negateAttack(); for (const uid of g.find(x.opp, 'mon', i => i.face)) g.setPos(uid, 'def'); }},
], {flavor: 'Their charge hit a cliff face and froze there.'});

ambush('Sealed Passage', 'normal', 'When your opponent Special Summons a creature: negate the summon and destroy that creature.', [
  {kind: 'activate', on: 'summoned', cond: (g, x) => theirs(g, x) && SPECIAL_KINDS.includes(x.ev.kind), resolve: (g, x) => g.negateSummon(x.ev, {by: x.uid})},
], {flavor: 'The tunnel was open a moment ago.'});

ambush('Gravewall Seal', 'lingering', 'When an opponent\'s creature declares an attack: negate the attack. While this card is face-up, creatures your opponent controls with 1500 or less ATK cannot attack.', [
  {kind: 'activate', on: 'attackDeclared', cond: theirs, resolve: g => g.negateAttack()},
  {kind: 'static', affects: (g, x, c) => c.type === 'creature' && c.ctrl !== x.me && c.atk <= 1500, grant: 'cantAttack'},
], {flavor: 'A slab with a name carved on it. The name is theirs.'});

ambush('Silence of Rock', 'counter', 'When your opponent activates a creature effect: negate that activation and destroy that creature.', [
  {kind: 'activate', on: 'chainLink', cond: (g, x) => theirs(g, x) && x.ev.type === 'creature', resolve: (g, x) => g.negateLink(x.ev.link, {destroy: true})},
], {flavor: 'No echo, no answer.'});

// ---------------- prebuilt deck ----------------
export const deck = {
  id: ARCH, name: 'Stonewardens', plan: 'stun',
  blurb: 'Heavy golems that block, reflect and lock. The opponent cannot attack, cannot summon, and slowly runs out of ways to hurt you.',
  main: {
    'slate-mason': 2, 'gravel-sentry': 2, 'basalt-brute': 2, 'cairnwatch-golem': 3, 'granite-bulwark': 2, 'quarry-foreman': 3, 'keystone-warden': 2,
    'rune-etched-pillar': 2, 'obsidian-mirror-golem': 2, 'granite-behemoth': 1, 'mountainheart-colossus': 1,
    'edict-of-dust': 2, 'petrified-ground': 2, 'quarry-rite': 1, 'rubble-rebuilt': 2, 'bedrock-plain': 2, 'avalanche-call': 1,
    'cold-slate': 2, 'sealed-passage': 2, 'gravewall-seal': 2, 'silence-of-rock': 2,
  },
  vault: {'monolith-of-the-deep-vein': 1, 'cragtitan-sovereign': 1, 'worldspine-bulwark': 1},
  howToPlay: 'Turn 1: summon Quarry Foreman and fetch a level 4 golem. Put two level 4 golems on the field and Stack Summon Monolith of the Deep Vein or Worldspine Bulwark. Keep golems in guard position behind taunt walls, three or more shut off their attacks with Rune-Etched Pillar, and win slowly with Behemoth, Colossus and the stack golems.',
};
