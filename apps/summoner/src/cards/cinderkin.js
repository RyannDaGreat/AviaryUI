/**
 * Cinderkin (ember; sprite and beast). Plan: burn.
 * Effect damage on summon, on destruction and per ember counter. The duel is won by damage more than by battle.
 */
import {defineCard} from '../engine/registry.js';

const ARCH = 'cinderkin';
const isCinder = info => info.arch === ARCH;
const isCinderCreature = info => info.type === 'creature' && isCinder(info);
const self = (g, x) => x.ev.uid === x.uid;
const theirs = (g, x) => x.ev.p !== x.me;

/** Query. Face-up Cinderkin creatures a player controls. */
const cinderCount = (g, p) => g.count(p, 'mon', i => i.face && isCinder(i));
/** Query. Face-up cards of player p that can hold ember counters. */
const emberHolders = (g, p) => [...g.mons(p), ...g.sups(p), ...g.list(p, 'terrain')].filter(uid => g.card(uid).face);
/** Query. Total ember counters on a player's cards. */
const emberTotal = (g, p) => emberHolders(g, p).reduce((total, uid) => total + g.counters(uid, 'ember'), 0);
/** Command. Removes every ember counter from a player's cards. Returns how many were removed. */
const clearEmbers = (g, p) => emberHolders(g, p).reduce((total, uid) => total + g.removeCounter(uid, 'ember', g.counters(uid, 'ember')), 0);

const creature = (name, level, atk, def, kind, extra) => defineCard({name, type: 'creature', sub: extra.effects ? 'effect' : 'normal', arch: ARCH, element: 'ember', kind, level, atk, def, ...extra});
const rite = (name, sub, text, effects, extra = {}) => defineCard({name, type: 'rite', sub, arch: ARCH, text, effects, ...extra});
const ambush = (name, sub, text, effects, extra = {}) => defineCard({name, type: 'ambush', sub, arch: ARCH, text, effects, ...extra});

// ---------------- creatures ----------------
creature('Ashmote', 1, 800, 300, 'sprite', {text: 'No effect.', flavor: 'A spark that learned to float.'});
creature('Soot Cub', 2, 1100, 700, 'beast', {text: 'No effect.', flavor: 'Black paws, warm belly, no manners.'});
creature('Kindle Fox', 3, 1500, 800, 'beast', {text: 'No effect.', flavor: 'Its tail leaves scorch marks on the snow.'});

creature('Emberwick Imp', 2, 800, 500, 'sprite', {
  text: 'When this card is Normal Summoned: deal 600 damage to your opponent.',
  flavor: 'It lights itself first, to save time.',
  effects: [{kind: 'trigger', on: 'summoned', mandatory: true, cond: (g, x) => self(g, x) && x.ev.kind === 'normal', resolve: (g, x) => g.damage(x.opp, 600)}],
});

creature('Flarepup', 3, 1100, 900, 'beast', {
  text: 'When this card is sent from the field to the crypt: deal 700 damage to your opponent.',
  flavor: 'It goes out like a firework.',
  effects: [{kind: 'trigger', on: 'toCrypt', from: 'crypt', mandatory: true, cond: (g, x) => self(g, x) && x.ev.from === 'mon', resolve: (g, x) => g.damage(x.opp, 700)}],
});

creature('Coalheart Salamander', 4, 1700, 1200, 'beast', {
  text: 'Once per turn: put 1 ember counter on this card. Remove all ember counters from this card: deal 400 damage to your opponent for each counter removed.',
  flavor: 'The longer it sleeps on the coals, the hotter it gets.',
  effects: [
    {kind: 'ignite', id: 'stoke', once: 'turn', resolve: (g, x) => g.addCounter(x.uid, 'ember', 1)},
    {kind: 'ignite', id: 'blaze', cond: (g, x) => g.counters(x.uid, 'ember') >= 1,
      resolve: (g, x) => g.damage(x.opp, 400 * g.removeCounter(x.uid, 'ember', g.counters(x.uid, 'ember')))},
  ],
});

creature('Pyre Warden', 4, 1600, 1100, 'sprite', {
  text: 'Whenever your opponent takes effect damage, put 1 ember counter on this card. Once per turn: remove 2 ember counters from this card, then deal 500 damage to your opponent.',
  flavor: 'He feeds on every cry of pain.',
  effects: [
    {kind: 'trigger', id: 'feed', on: 'damaged', mandatory: true, cond: (g, x) => x.ev.src === 'effect' && x.ev.p === x.opp, resolve: (g, x) => g.addCounter(x.uid, 'ember', 1)},
    {kind: 'ignite', id: 'burst', once: 'turn', cond: (g, x) => g.counters(x.uid, 'ember') >= 2, resolve: (g, x) => { g.removeCounter(x.uid, 'ember', 2); g.damage(x.opp, 500); }},
  ],
});

creature('Tinderbox Pixie', 2, 700, 600, 'sprite', {
  text: 'When this card is Normal Summoned: add 1 Cinderkin rite from your deck to your hand.',
  flavor: 'She keeps a match in every pocket.',
  effects: [{kind: 'trigger', on: 'summoned', mandatory: true, cond: (g, x) => self(g, x) && x.ev.kind === 'normal',
    resolve: (g, x) => g.search(x.me, i => isCinder(i) && i.type === 'rite', {src: x.uid, title: 'Choose a Cinderkin rite'})}],
});

creature('Hearthfire Matron', 5, 2000, 1400, 'sprite', {
  text: 'When this card is summoned: deal 300 damage to your opponent for each face-up Cinderkin creature you control.',
  flavor: 'Every child at her table is a small fire.',
  effects: [{kind: 'trigger', on: 'summoned', mandatory: true, cond: self, resolve: (g, x) => g.damage(x.opp, 300 * cinderCount(g, x.me))}],
});

creature('Blazemane Lion', 6, 2400, 1600, 'beast', {
  text: 'When this card destroys an opponent\'s creature by battle: deal 600 damage to your opponent.',
  flavor: 'Its mane is the last thing you see.',
  effects: [{kind: 'trigger', on: 'destroyed', mandatory: true, cond: (g, x) => x.ev.reason === 'battle' && x.ev.by === x.uid && x.ev.p !== x.me, resolve: (g, x) => g.damage(x.opp, 600)}],
});

creature('Infernal Cairn Titan', 8, 3000, 2200, 'beast', {
  text: 'You can Call this card from your hand by sending 2 face-up Cinderkin creatures you control to the crypt (once per turn). Once per turn: remove all ember counters from your cards, then deal 400 damage to your opponent for each counter removed.',
  flavor: 'A hill of burning stones that walks.',
  effects: [
    {kind: 'ignite', id: 'rise', from: 'hand', once: 'turn', cost: {send: {zones: ['mon'], who: 'me', n: 2, filter: i => i.face && isCinder(i)}}, resolve: (g, x) => { g.call(x.uid, {p: x.me}); }},
    {kind: 'ignite', id: 'inferno', once: 'turn', cond: (g, x) => emberTotal(g, x.me) >= 1, resolve: (g, x) => g.damage(x.opp, 400 * clearEmbers(g, x.me))},
  ],
});

creature('Kilnbound Hellhound', 6, 2800, 1800, 'beast', {
  sub: 'merge', materials: [{kind: 'beast', filter: isCinderCreature}, {kind: 'beast', filter: isCinderCreature}],
  text: 'Merge materials: 2 Cinderkin beast creatures. When this card is Merge Summoned: deal 1000 damage to your opponent.',
  flavor: 'Two hunting dogs thrown into one furnace.',
  effects: [{kind: 'trigger', on: 'summoned', mandatory: true, cond: (g, x) => self(g, x) && x.ev.kind === 'merge', resolve: (g, x) => g.damage(x.opp, 1000)}],
});

creature('Ashenheart Pyrelord', 7, 3000, 2400, 'sprite', {
  sub: 'merge', materials: [{kind: 'sprite', filter: isCinderCreature}, {kind: 'beast', filter: isCinderCreature}],
  text: 'Merge materials: 1 Cinderkin sprite + 1 Cinderkin beast. Once per turn, discard 1 card: destroy 1 creature your opponent controls. If it was destroyed, deal damage to your opponent equal to half its ATK.',
  flavor: 'He does not burn things. He reminds them they were fuel.',
  effects: [{kind: 'ignite', once: 'turn', cost: {discard: 1}, target: {who: 'opp', zones: ['mon'], title: 'Choose a creature to burn'},
    resolve: (g, x) => { const [t] = x.targets, half = g.atk(t) / 2; if (g.destroy(t, {by: x.uid}).length) g.damage(x.opp, half); }}],
});

// ---------------- rites ----------------
rite('Cinderfall', 'normal', 'Deal 600 damage to your opponent for each face-up Cinderkin creature you control.', [
  {kind: 'activate', cond: (g, x) => cinderCount(g, x.me) >= 1, resolve: (g, x) => g.damage(x.opp, 600 * cinderCount(g, x.me))},
], {flavor: 'Ash falls on every roof at once.'});

rite('Stoke the Embers', 'normal', 'Put 2 ember counters on 1 face-up Cinderkin creature you control.', [
  {kind: 'activate', target: {who: 'me', zones: ['mon'], face: 'up', filter: isCinder, title: 'Choose a Cinderkin creature'}, resolve: (g, x) => g.addCounter(x.targets[0], 'ember', 2)},
], {flavor: 'A little breath and the coals wake up.'});

const isCinderMerge = i => isCinder(i) && i.d.sub === 'merge';
rite('Emberforge Rite', 'normal', 'Merge Summon 1 Cinderkin merge creature from your Vault. Send its materials from your field or hand to the crypt.', [
  {kind: 'activate', cond: (g, x) => g.canMerge(x.me, {filter: isCinderMerge}), resolve: (g, x) => { g.mergeSummon(x.me, {src: x.uid, filter: isCinderMerge}); }},
], {flavor: 'The forge takes two and gives back one.'});

rite('Scorched Pact', 'normal', 'Pay 1000 life: draw 2 cards.', [
  {kind: 'activate', cost: {life: 1000}, resolve: (g, x) => g.draw(x.me, 2)},
], {flavor: 'Heat has a price. Pay it early.'});

rite('Smolder Vent', 'aura', 'At the end of your turn, deal 400 damage to your opponent.', [
  {kind: 'activate'},
  {kind: 'trigger', on: 'turnEnd', mandatory: true, cond: (g, x) => x.ev.p === x.me, resolve: (g, x) => g.damage(x.opp, 400)},
], {flavor: 'A crack in the floor that never closes.'});

rite('Phoenix Ash', 'normal', 'Target 1 Cinderkin creature in your crypt (not a Vault creature): Call it. If you did, deal 500 damage to your opponent.', [
  {kind: 'activate', target: {who: 'me', zones: ['crypt'], filter: i => isCinderCreature(i) && !i.d.vault, title: 'Choose a Cinderkin creature to Call'},
    resolve: (g, x) => { if (g.call(x.targets[0], {p: x.me})) g.damage(x.opp, 500); }},
], {flavor: 'Every fire has one more spark in it.'});

// ---------------- ambushes ----------------
ambush('Scorch Retort', 'normal', 'When an opponent\'s creature declares an attack: deal damage to your opponent equal to half that creature\'s ATK.', [
  {kind: 'activate', on: 'attackDeclared', cond: theirs, resolve: (g, x) => g.damage(x.opp, g.atk(x.ev.uid) / 2)},
], {flavor: 'Hit it and it hits back warm.'});

ambush('Smoldering Tripwire', 'lingering', 'When an opponent\'s creature declares an attack: deal 500 damage to your opponent. While this card is face-up: whenever a creature your opponent owns is destroyed, deal 300 damage to your opponent.', [
  {kind: 'activate', on: 'attackDeclared', cond: theirs, resolve: (g, x) => g.damage(x.opp, 500)},
  {kind: 'trigger', on: 'destroyed', mandatory: true, cond: (g, x) => x.ev.p !== x.me, resolve: (g, x) => g.damage(x.opp, 300)},
], {flavor: 'The wire is thin. The fuse is not.'});

ambush('Ashfall Hex', 'counter', 'When your opponent activates a rite: negate that activation and deal 500 damage to your opponent.', [
  {kind: 'activate', on: 'chainLink', cond: (g, x) => theirs(g, x) && x.ev.type === 'rite', resolve: (g, x) => { g.negateLink(x.ev.link); g.damage(x.opp, 500); }},
], {flavor: 'The page curls and goes black.'});

ambush('Kindling Trap', 'normal', 'When your opponent summons a creature: deal 200 damage to your opponent for each level of that creature.', [
  {kind: 'activate', on: 'summoned', cond: theirs, resolve: (g, x) => g.damage(x.opp, 200 * g.level(x.ev.uid))},
], {flavor: 'The bigger they come, the better they burn.'});

ambush('Smoke Screen', 'normal', 'When an opponent\'s creature declares an attack: negate the attack. Put 1 ember counter on each face-up Cinderkin creature you control.', [
  {kind: 'activate', on: 'attackDeclared', cond: theirs, resolve: (g, x) => {
    g.negateAttack();
    for (const uid of g.find(x.me, 'mon', i => i.face && isCinder(i))) g.addCounter(uid, 'ember', 1);
  }},
], {flavor: 'They cannot hit what they cannot see.'});

// ---------------- prebuilt deck ----------------
export const deck = {
  id: ARCH, name: 'Cinderkin', plan: 'burn',
  blurb: 'Small fire creatures that burn the opponent on summon, on death and from counters. The life total drops even when the board is stuck.',
  main: {
    'ashmote': 2, 'soot-cub': 2, 'kindle-fox': 1, 'emberwick-imp': 3, 'flarepup': 3, 'coalheart-salamander': 3, 'pyre-warden': 2, 'tinderbox-pixie': 3,
    'hearthfire-matron': 1, 'blazemane-lion': 1, 'infernal-cairn-titan': 1,
    'cinderfall': 3, 'stoke-the-embers': 2, 'emberforge-rite': 2, 'scorched-pact': 1, 'smolder-vent': 2, 'phoenix-ash': 2,
    'scorch-retort': 2, 'smoldering-tripwire': 1, 'ashfall-hex': 1, 'kindling-trap': 1, 'smoke-screen': 1,
  },
  vault: {'kilnbound-hellhound': 1, 'ashenheart-pyrelord': 1},
  howToPlay: 'Turn 1: summon Emberwick Imp (600 damage) or Tinderbox Pixie to fetch a rite. Fill the board with cheap Cinderkin, then Cinderfall for 600 per creature and Smolder Vent for steady damage. Keep Coalheart Salamander charging counters and cash them in, or call Infernal Cairn Titan to burn every counter at once.',
};
