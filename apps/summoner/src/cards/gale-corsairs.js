/**
 * Gale-Corsairs (gale; knight and beast sailors). Plan: tempo.
 * Cheap creatures, direct attacks, extra attacks, Calls from the hand, bounce, and chord creatures led by lead sailors. Aims to win by turn 4 or 5.
 */
import {defineCard} from '../engine/registry.js';

const ARCH = 'gale-corsairs';
const isCorsair = info => info.arch === ARCH;
const isCorsairCreature = info => info.type === 'creature' && isCorsair(info);
const self = (g, x) => x.ev.uid === x.uid;
const theirs = (g, x) => x.ev.p !== x.me;
const selfOnly = (g, x, c) => c.uid === x.uid;
const hasRoom = (g, x) => g.freeSlot(x.me, 'mon') !== null;

/** Command. Returns field creatures to their owners' hands; Vault creatures go back to the Vault instead (a Vault creature in the hand could never be summoned). */
function returnToHand(g, uids) {
  for (const uid of uids) {
    if (!g.onField(uid)) continue;
    if (g.def(uid).vault) g.moveCard(uid, 'vault', {reason: 'return'});
    else g.toHand([uid]);
  }
}
/** Query. Main-deck Gale-Corsairs creatures of the given zone with a level of at most `maxLevel`. */
const crewIn = (g, p, zone, maxLevel) => g.find(p, zone, i => isCorsairCreature(i) && !i.d.vault && i.level <= maxLevel);
/** Command (may ask). Calls 1 crew member (level <= maxLevel) from a zone. Returns true when one was Called. */
function callCrew(g, x, zone, maxLevel, title) {
  const options = crewIn(g, x.me, zone, maxLevel);
  if (!options.length || !hasRoom(g, x)) return false;
  const [uid] = g.pick(x.me, options, {title, src: x.uid});
  const called = g.call(uid, {p: x.me});
  if (zone === 'deck') g.shuffle(x.me);
  return called;
}

const creature = (name, level, atk, def, kind, extra) => defineCard({name, type: 'creature', sub: extra.effects ? 'effect' : 'normal', arch: ARCH, element: 'gale', kind, level, atk, def, ...extra});
const rite = (name, sub, text, effects, extra = {}) => defineCard({name, type: 'rite', sub, arch: ARCH, text, effects, ...extra});
const ambush = (name, sub, text, effects, extra = {}) => defineCard({name, type: 'ambush', sub, arch: ARCH, text, effects, ...extra});

// ---------------- creatures ----------------
creature('Corsair Deckhand', 1, 600, 300, 'knight', {text: 'No effect.', flavor: 'Mops the deck, then draws the sword.'});
creature('Cutlass Hand', 3, 1400, 600, 'knight', {text: 'No effect.', flavor: 'Hired for the blade, not the conversation.'});
creature('Sea Hawk Fledgling', 2, 1000, 500, 'beast', {text: 'No effect.', flavor: 'It has not caught anything yet. It has tried.'});

creature('Lookout Pip', 2, 800, 400, 'knight', {
  lead: true, text: 'Lead (can start a Chord Summon). This card can attack directly.',
  flavor: 'Sees the harbor before the harbor sees her.',
  effects: [{kind: 'static', affects: selfOnly, grant: 'direct'}],
});

creature('Bosun Marrow', 3, 1200, 800, 'knight', {
  lead: true, text: 'Lead (can start a Chord Summon). This card can attack twice in each Battle phase.',
  flavor: 'His whistle means two swings, not one.',
  effects: [{kind: 'static', affects: selfOnly, extraAttacks: 1}],
});

creature('Squall Gull', 2, 900, 500, 'beast', {
  text: 'When your opponent summons a creature: you can Call this card from your hand (once per turn).',
  flavor: 'It arrives with the weather.',
  effects: [{kind: 'quick', from: 'hand', on: 'summoned', once: 'turn', cond: (g, x) => theirs(g, x) && hasRoom(g, x), resolve: (g, x) => { g.call(x.uid, {p: x.me}); }}],
});

creature('Leeward Raider', 3, 1300, 700, 'knight', {
  text: 'When your opponent Normal Summons a creature: you can Call this card from your hand (once per turn).',
  flavor: 'Strikes from the side the enemy forgot.',
  effects: [{kind: 'quick', from: 'hand', on: 'summoned', once: 'turn', cond: (g, x) => theirs(g, x) && x.ev.kind === 'normal' && hasRoom(g, x), resolve: (g, x) => { g.call(x.uid, {p: x.me}); }}],
});

creature('Skysail Duelist', 4, 1700, 900, 'knight', {
  text: 'When this card attacks a creature in guard position and its ATK is higher than that creature\'s DEF, the difference is damage to your opponent.',
  flavor: 'Her point goes through the shield and the man behind it.',
  effects: [{kind: 'static', affects: selfOnly, grant: 'pierce'}],
});

creature('Tempest Hand', 4, 1600, 1000, 'knight', {
  text: 'When this card is Normal Summoned: return 1 creature your opponent controls to the hand (a Vault creature goes back to the Vault).',
  flavor: 'One gust and the harbor is empty.',
  effects: [{kind: 'trigger', on: 'summoned', mandatory: true, cond: (g, x) => self(g, x) && x.ev.kind === 'normal', target: {who: 'opp', zones: ['mon'], title: 'Return a creature to the hand'},
    resolve: (g, x) => returnToHand(g, x.targets)}],
});

creature('Quartermaster Dunn', 4, 1500, 1100, 'knight', {
  text: 'When this card is Normal Summoned: Call 1 Gale-Corsairs creature of level 3 or lower from your hand.',
  flavor: 'He counts the crew twice and finds one more.',
  effects: [{kind: 'trigger', on: 'summoned', mandatory: true, cond: (g, x) => self(g, x) && x.ev.kind === 'normal' && crewIn(g, x.me, 'hand', 3).length > 0 && hasRoom(g, x),
    resolve: (g, x) => { callCrew(g, x, 'hand', 3, 'Choose a crew member to Call'); }}],
});

creature('Admiral Vael Stormbreak', 7, 3000, 2000, 'knight', {
  text: 'You can Call this card from your hand by sending 2 Gale-Corsairs creatures you control to the crypt (once per turn). This card has pierce. While you control another lead creature, this card can attack twice in each Battle phase.',
  flavor: 'Her flag has not come down in forty years.',
  effects: [
    {kind: 'ignite', id: 'raise', from: 'hand', once: 'turn', cost: {send: {zones: ['mon'], who: 'me', n: 2, filter: isCorsairCreature}}, resolve: (g, x) => { g.call(x.uid, {p: x.me}); }},
    {kind: 'static', affects: selfOnly, grant: 'pierce'},
    {kind: 'static', affects: selfOnly, extraAttacks: 1, active: (g, x) => g.count(x.me, 'mon', i => i.lead && i.face && i.uid !== x.uid) > 0},
  ],
});

creature('Cannonade Reaver', 4, 2300, 1100, 'knight', {
  sub: 'chord', chord: {others: isCorsairCreature, min: 1, max: 3},
  text: 'Chord materials: 1 lead creature + 1 to 3 other Gale-Corsairs creatures; levels add up to 4. This card can attack directly.',
  flavor: 'Three cannons, one captain, no time to aim.',
  effects: [{kind: 'static', affects: selfOnly, grant: 'direct'}],
});

creature('Windqueen Sable', 6, 2900, 1800, 'knight', {
  sub: 'chord', chord: {others: isCorsairCreature, min: 1, max: 3},
  text: 'Chord materials: 1 lead creature + 1 to 3 other Gale-Corsairs creatures; levels add up to 6. When this card is Chord Summoned: return 1 creature your opponent controls to the hand (a Vault creature goes back to the Vault). This card can attack twice in each Battle phase.',
  flavor: 'She rides the gale like a horse she has broken.',
  effects: [
    {kind: 'trigger', on: 'summoned', mandatory: true, cond: (g, x) => self(g, x) && x.ev.kind === 'chord', target: {who: 'opp', zones: ['mon'], title: 'Return a creature to the hand'}, resolve: (g, x) => returnToHand(g, x.targets)},
    {kind: 'static', affects: selfOnly, extraAttacks: 1},
  ],
});

creature('Stormwake Galleon', 8, 3300, 2100, 'beast', {
  sub: 'chord', chord: {lead: info => info.level >= 3, others: isCorsairCreature, min: 1, max: 3},
  text: 'Chord materials: 1 lead creature of level 3 or higher + 1 to 3 other Gale-Corsairs creatures; levels add up to 8. This card can attack directly.',
  flavor: 'The sea parts for it, then closes over what was behind.',
  effects: [{kind: 'static', affects: selfOnly, grant: 'direct'}],
});

// ---------------- rites ----------------
rite('Twin Cutlasses', 'gear', 'Equip to 1 face-up creature you control. It can attack twice in each Battle phase.', [
  {kind: 'activate', target: {who: 'me', zones: ['mon'], face: 'up', title: 'Choose a creature to equip'}, resolve: (g, x) => g.equip(x.uid, x.targets[0])},
  {kind: 'static', affects: (g, x, c) => c.uid === g.card(x.uid).on, extraAttacks: 1},
], {flavor: 'One for the front, one for the back.'});

rite('Squall Line', 'terrain', 'Gale-Corsairs creatures gain 300 ATK.', [
  {kind: 'activate'},
  {kind: 'static', affects: (g, x, c) => c.type === 'creature' && isCorsair(c), atk: 300},
], {flavor: 'A black wall on the horizon, and the fleet sails into it.'});

rite('Overboard', 'quick', 'Return 1 creature your opponent controls to the hand (a Vault creature goes back to the Vault).', [
  {kind: 'activate', target: {who: 'opp', zones: ['mon'], title: 'Return a creature to the hand'}, resolve: (g, x) => returnToHand(g, x.targets)},
], {flavor: 'Swim home.'});

rite('Fair Winds', 'normal', 'Draw 2 cards, then discard 1 card.', [
  {kind: 'activate', resolve: (g, x) => {
    g.draw(x.me, 2);
    g.discard(g.pick(x.me, [...g.z(x.me, 'hand')], {min: 1, title: 'Discard 1 card', src: x.uid}));
  }},
], {flavor: 'The map said wait. The wind said go.'});

rite('Muster on Deck', 'normal', 'Call 1 Gale-Corsairs creature of level 3 or lower from your deck.', [
  {kind: 'activate', cond: (g, x) => crewIn(g, x.me, 'deck', 3).length > 0 && hasRoom(g, x), resolve: (g, x) => { callCrew(g, x, 'deck', 3, 'Choose a crew member to Call'); }},
], {flavor: 'All hands, and I mean all of them.'});

rite('Fog Cover', 'quick', 'Target 1 face-up creature you control: it can attack directly this turn.', [
  {kind: 'activate', target: {who: 'me', zones: ['mon'], face: 'up', title: 'Choose a creature'}, resolve: (g, x) => g.grant(x.targets[0], 'direct')},
], {flavor: 'Nobody guards a coast they cannot see.'});

// ---------------- ambushes ----------------
ambush('Cannon Volley', 'normal', 'When your opponent summons a creature: return it to the hand (a Vault creature goes back to the Vault). Its summon effects do not happen.', [
  {kind: 'activate', on: 'summoned', cond: theirs, resolve: (g, x) => { g.cancelEvents('summoned', x.ev.uid); g.cancelEvents('flipped', x.ev.uid); returnToHand(g, [x.ev.uid]); }},
], {flavor: 'Welcome aboard. Now leave.'});

ambush('Sidestep', 'normal', 'When an opponent\'s creature declares an attack: negate the attack, then draw 1 card.', [
  {kind: 'activate', on: 'attackDeclared', cond: theirs, resolve: (g, x) => { g.negateAttack(); g.draw(x.me, 1); }},
], {flavor: 'The blade met only the wind.'});

ambush('Ambush Fleet', 'normal', 'When your opponent summons a creature: Call 1 Gale-Corsairs creature of level 4 or lower from your hand.', [
  {kind: 'activate', on: 'summoned', cond: (g, x) => theirs(g, x) && crewIn(g, x.me, 'hand', 4).length > 0 && hasRoom(g, x), resolve: (g, x) => { callCrew(g, x, 'hand', 4, 'Choose a crew member to Call'); }},
], {flavor: 'Sails on every side, and all of them ours.'});

ambush('Cut the Lines', 'counter', 'When your opponent activates a rite or ambush: negate that activation and destroy the card.', [
  {kind: 'activate', on: 'chainLink', cond: (g, x) => theirs(g, x) && x.ev.type !== 'creature', resolve: (g, x) => g.negateLink(x.ev.link, {destroy: true})},
], {flavor: 'One clean cut and the sail drops.'});

// ---------------- prebuilt deck ----------------
export const deck = {
  id: ARCH, name: 'Gale-Corsairs', plan: 'tempo',
  blurb: 'A fast crew of cheap sailors. They attack directly, strike twice, jump in from the hand and aim to finish by turn five.',
  main: {
    'corsair-deckhand': 2, 'cutlass-hand': 2, 'sea-hawk-fledgling': 2, 'lookout-pip': 3, 'bosun-marrow': 3, 'squall-gull': 3, 'leeward-raider': 2, 'skysail-duelist': 2,
    'tempest-hand': 2, 'quartermaster-dunn': 2, 'admiral-vael-stormbreak': 1,
    'twin-cutlasses': 2, 'squall-line': 1, 'overboard': 2, 'fair-winds': 2, 'muster-on-deck': 2, 'fog-cover': 1,
    'cannon-volley': 2, 'sidestep': 1, 'ambush-fleet': 2, 'cut-the-lines': 1,
  },
  vault: {'cannonade-reaver': 1, 'windqueen-sable': 1, 'stormwake-galleon': 1},
  howToPlay: 'Turn 1: summon Lookout Pip or Bosun Marrow, they are your leads. Turn 2: add more sailors and attack directly with Pip. Use leads plus cheap crew to Chord Summon Cannonade Reaver or Windqueen Sable, then keep hitting. Hold Squall Gull and Leeward Raider in hand so they jump in when the opponent summons.',
};
