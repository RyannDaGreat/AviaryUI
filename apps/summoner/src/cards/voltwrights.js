/**
 * Voltwrights (spark; machine and mage). Plan: combo.
 * Cheap level 2 creatures search and Call each other, then Stack and Chord Summons turn them into a board of Vault creatures.
 * Charges under stack creatures are the fuel: detach them to Call more creatures, draw or destroy.
 */
import {defineCard} from '../engine/registry.js';

const ARCH = 'voltwrights';
const isVolt = info => info.arch === ARCH;
const isVoltCreature = info => info.type === 'creature' && isVolt(info);
const self = (g, x) => x.ev.uid === x.uid;
const theirs = (g, x) => x.ev.p !== x.me;
const selfOnly = (g, x, c) => c.uid === x.uid;
const SUMMON_STACK = 'stack', SUMMON_CHORD = 'chord';

/** Query. Main-deck Voltwrights creatures of a player in a zone that pass `test`. */
const mainVolts = (g, p, zone, test = () => true) => g.find(p, zone, i => isVoltCreature(i) && !i.d.vault && test(i));
/** Query. Whether a player controls a face-up Voltwrights stack creature. */
const hasStack = (g, p) => g.count(p, 'mon', i => i.face && isVolt(i) && i.d.sub === 'stack') > 0;
/** Command (may ask). Calls 1 main-deck Voltwrights creature passing `test` from the deck, then shuffles. Returns true when one was Called. */
function callFromDeck(g, x, test, title) {
  const options = mainVolts(g, x.me, 'deck', test);
  if (!options.length || g.freeSlot(x.me, 'mon') === null) return false;
  const [uid] = g.pick(x.me, options, {title, src: x.uid});
  const called = g.call(uid, {p: x.me});
  g.shuffle(x.me);
  return called;
}
const deckHas = (test) => (g, x) => mainVolts(g, x.me, 'deck', test).length > 0 && g.freeSlot(x.me, 'mon') !== null;

const creature = (name, level, atk, def, kind, extra) => defineCard({name, type: 'creature', sub: extra.effects ? 'effect' : 'normal', arch: ARCH, element: 'spark', kind, level, atk, def, ...extra});
const rite = (name, sub, text, effects, extra = {}) => defineCard({name, type: 'rite', sub, arch: ARCH, text, effects, ...extra});
const ambush = (name, sub, text, effects, extra = {}) => defineCard({name, type: 'ambush', sub, arch: ARCH, text, effects, ...extra});

// ---------------- creatures ----------------
creature('Spark Mote', 1, 600, 400, 'machine', {text: 'No effect.', flavor: 'The smallest part that still hums.'});
creature('Brass Cog', 2, 900, 900, 'machine', {text: 'No effect.', flavor: 'It turns. That is the whole job.'});
creature('Copper Rodder', 3, 1300, 1000, 'machine', {text: 'No effect.', flavor: 'Always the first to be struck, and the last to complain.'});
creature('Lightning Rod Sentry', 4, 1800, 1000, 'machine', {text: 'No effect.', flavor: 'It stands on the highest roof and waits for weather.'});

creature('Fuse Courier', 1, 500, 300, 'machine', {
  text: 'When this card is sent from the field to the crypt: add 1 Voltwrights rite from your deck to your hand.',
  flavor: 'It carries the message by burning up on arrival.',
  effects: [{kind: 'trigger', on: 'toCrypt', from: 'crypt', mandatory: true, cond: (g, x) => self(g, x) && x.ev.from === 'mon',
    resolve: (g, x) => g.search(x.me, i => isVolt(i) && i.type === 'rite', {src: x.uid, title: 'Choose a Voltwrights rite'})}],
});

creature('Relay Apprentice', 2, 800, 600, 'mage', {
  lead: true,
  text: 'Lead (can start a Chord Summon). When this card is Normal Summoned: add 1 level 2 Voltwrights creature from your deck to your hand.',
  flavor: 'She passes every message along, usually before reading it.',
  effects: [{kind: 'trigger', on: 'summoned', mandatory: true, cond: (g, x) => self(g, x) && x.ev.kind === 'normal',
    resolve: (g, x) => g.search(x.me, i => isVoltCreature(i) && !i.d.vault && i.level === 2, {src: x.uid, title: 'Choose a level 2 Voltwrights creature'})}],
});

creature('Dynamo Tinker', 2, 900, 700, 'machine', {
  text: 'When this card is Normal Summoned: Call 1 level 2 Voltwrights creature from your deck.',
  flavor: 'Wind the crank twice and a second one comes out.',
  effects: [{kind: 'trigger', on: 'summoned', mandatory: true, cond: (g, x) => self(g, x) && x.ev.kind === 'normal' && deckHas(i => i.level === 2)(g, x),
    resolve: (g, x) => { callFromDeck(g, x, i => i.level === 2, 'Choose a level 2 creature to Call'); }}],
});

creature('Pylon Adept', 3, 1200, 900, 'mage', {
  lead: true,
  text: 'Lead (can start a Chord Summon). When this card is Normal Summoned: draw 1 card, then discard 1 card.',
  flavor: 'She reads the current like a map.',
  effects: [{kind: 'trigger', on: 'summoned', mandatory: true, cond: (g, x) => self(g, x) && x.ev.kind === 'normal',
    resolve: (g, x) => { g.draw(x.me, 1); g.discard(g.pick(x.me, [...g.z(x.me, 'hand')], {min: 1, title: 'Discard 1 card', src: x.uid})); }}],
});

creature('Static Scholar', 4, 1600, 1200, 'mage', {
  text: 'Once per turn, if you control a Voltwrights stack creature: draw 1 card.',
  flavor: 'Every spark she studies sends something back.',
  effects: [{kind: 'ignite', once: 'turn', cond: (g, x) => hasStack(g, x.me), resolve: (g, x) => g.draw(x.me, 1)}],
});

creature('Arcflash Dynamo', 2, 1700, 1000, 'machine', {
  sub: 'stack', mats: 2,
  text: 'Stack materials: 2 level 2 creatures. Detach 1 charge: Call 1 level 3 Voltwrights creature from your deck.',
  flavor: 'Two small engines, one big noise.',
  effects: [{kind: 'ignite', id: 'wire', cond: deckHas(i => i.level === 3), cost: {detach: 1}, resolve: (g, x) => { callFromDeck(g, x, i => i.level === 3, 'Choose a level 3 creature to Call'); }}],
});

creature('Thunderhead Relay', 3, 2100, 1600, 'mage', {
  sub: 'stack', mats: 2,
  text: 'Stack materials: 2 level 3 creatures. When this card is Stack Summoned: draw 1 card. Once per turn, detach 1 charge: destroy 1 creature your opponent controls.',
  flavor: 'A cloud with a grudge.',
  effects: [
    {kind: 'trigger', on: 'summoned', mandatory: true, cond: (g, x) => self(g, x) && x.ev.kind === SUMMON_STACK, resolve: (g, x) => g.draw(x.me, 1)},
    {kind: 'ignite', id: 'zap', once: 'turn', cost: {detach: 1}, target: {who: 'opp', zones: ['mon'], title: 'Choose a creature to destroy'}, resolve: (g, x) => g.destroy(x.targets, {by: x.uid})},
  ],
});

creature('Storm Capacitor', 4, 2400, 2000, 'machine', {
  sub: 'stack', mats: 2,
  text: 'Stack materials: 2 level 4 creatures. When this card is Stack Summoned: you can attach 1 Voltwrights creature from your hand to it as a charge. Once per turn, detach 1 charge: this card gains 1000 ATK and can attack directly until the end of this turn.',
  flavor: 'It stores the whole storm and spends it in one blow.',
  effects: [
    {kind: 'trigger', id: 'fill', on: 'summoned', mandatory: true, cond: (g, x) => self(g, x) && x.ev.kind === SUMMON_STACK && mainVolts(g, x.me, 'hand').length > 0,
      resolve: (g, x) => { for (const uid of g.pick(x.me, mainVolts(g, x.me, 'hand'), {min: 0, max: 1, title: 'Attach a creature as a charge', src: x.uid})) g.addCharge(x.uid, uid); }},
    {kind: 'ignite', id: 'overdrive', once: 'turn', cost: {detach: 1}, resolve: (g, x) => { g.boost(x.uid, {atk: 1000}, 'end'); g.grant(x.uid, 'direct'); }},
  ],
});

creature('Cascade Lord Vey', 5, 2600, 1800, 'mage', {
  sub: 'chord', chord: {others: isVoltCreature, min: 1, max: 3},
  text: 'Chord materials: 1 lead creature + 1 to 3 other Voltwrights creatures; levels add up to 5. When this card is Chord Summoned: Call 1 Voltwrights creature of level 3 or lower from your deck.',
  flavor: 'Each step down the line adds a little more.',
  effects: [{kind: 'trigger', on: 'summoned', mandatory: true, cond: (g, x) => self(g, x) && x.ev.kind === SUMMON_CHORD && deckHas(i => i.level <= 3)(g, x),
    resolve: (g, x) => { callFromDeck(g, x, i => i.level <= 3, 'Choose a creature to Call'); }}],
});

creature('Overload Titan', 7, 3000, 2200, 'machine', {
  sub: 'chord', chord: {others: isVoltCreature, min: 1, max: 3},
  text: 'Chord materials: 1 lead creature + 1 to 3 other Voltwrights creatures; levels add up to 7. When this card is Chord Summoned: destroy 1 creature your opponent controls.',
  flavor: 'Every wire in the city ran into it, and it asked for more.',
  effects: [{kind: 'trigger', on: 'summoned', mandatory: true, cond: (g, x) => self(g, x) && x.ev.kind === SUMMON_CHORD, target: {who: 'opp', zones: ['mon'], title: 'Choose a creature to destroy'},
    resolve: (g, x) => g.destroy(x.targets, {by: x.uid})}],
});

// ---------------- rites ----------------
rite('Overclock', 'normal', 'Draw 2 cards. You cannot Normal Summon or Set creatures for the rest of this turn.', [
  {kind: 'activate', resolve: (g, x) => { g.draw(x.me, 2); g.lock(x.me, 'noNormal'); }},
], {flavor: 'Run it hot. Pay for it later.'});

rite('Blueprint Request', 'normal', 'Add 1 Voltwrights creature of level 3 or lower from your deck to your hand.', [
  {kind: 'activate', resolve: (g, x) => g.search(x.me, i => isVoltCreature(i) && !i.d.vault && i.level <= 3, {src: x.uid, title: 'Choose a Voltwrights creature'})},
], {flavor: 'Stamped, signed and already late.'});

rite('Rewire', 'normal', 'Target 1 Voltwrights creature in your crypt (not a Vault creature): Call it.', [
  {kind: 'activate', target: {who: 'me', zones: ['crypt'], filter: i => isVoltCreature(i) && !i.d.vault, title: 'Choose a creature to Call'}, resolve: (g, x) => { g.call(x.targets[0], {p: x.me}); }},
], {flavor: 'Burnt out is not the same as broken.'});

rite('Voltage Spike', 'quick', 'If you control a face-up Voltwrights stack creature: destroy 1 creature your opponent controls.', [
  {kind: 'activate', cond: (g, x) => hasStack(g, x.me), target: {who: 'opp', zones: ['mon'], title: 'Choose a creature to destroy'}, resolve: (g, x) => g.destroy(x.targets, {by: x.uid})},
], {flavor: 'One bad second on the line.'});

rite('Dynamo Hall', 'terrain', 'Voltwrights creatures you control gain 300 ATK. Whenever you Chord Summon a creature, draw 1 card.', [
  {kind: 'activate'},
  {kind: 'static', affects: (g, x, c) => c.type === 'creature' && c.ctrl === x.me && isVolt(c), atk: 300},
  {kind: 'trigger', on: 'summoned', mandatory: true, cond: (g, x) => x.ev.p === x.me && x.ev.kind === SUMMON_CHORD, resolve: (g, x) => g.draw(x.me, 1)},
], {flavor: 'The floor hums. The walls hum. Please do not touch anything.'});

rite('Plug In', 'normal', 'Target 1 face-up Voltwrights stack creature you control: attach up to 2 Voltwrights creatures from your hand to it as charges.', [
  {kind: 'activate', cond: (g, x) => mainVolts(g, x.me, 'hand').length > 0, target: {who: 'me', zones: ['mon'], face: 'up', filter: i => isVolt(i) && i.d.sub === 'stack', title: 'Choose a stack creature'},
    resolve: (g, x) => { for (const uid of g.pick(x.me, mainVolts(g, x.me, 'hand'), {min: 1, max: 2, title: 'Attach up to 2 creatures', src: x.uid})) g.addCharge(x.targets[0], uid); }},
], {flavor: 'Spare parts have never been so welcome.'});

// ---------------- ambushes ----------------
ambush('Surge Protector', 'normal', 'When an opponent\'s creature declares an attack: negate the attack.', [
  {kind: 'activate', on: 'attackDeclared', cond: theirs, resolve: g => g.negateAttack()},
], {flavor: 'The breaker trips before the blow lands.'});

ambush('Emergency Reboot', 'normal', 'When an opponent\'s creature declares an attack: Call 1 Voltwrights creature of level 4 or lower from your crypt in guard position (target it when you activate).', [
  {kind: 'activate', on: 'attackDeclared', cond: theirs, target: {who: 'me', zones: ['crypt'], filter: i => isVoltCreature(i) && !i.d.vault && i.level <= 4, title: 'Choose a creature to Call'},
    resolve: (g, x) => { g.call(x.targets[0], {p: x.me, pos: 'def'}); }},
], {flavor: 'Rebooting. Please hold the line.'});

ambush('Tesla Net', 'lingering', 'When an opponent\'s creature declares an attack: negate the attack. While this card is face-up, your Voltwrights stack creatures cannot be destroyed by effects.', [
  {kind: 'activate', on: 'attackDeclared', cond: theirs, resolve: g => g.negateAttack()},
  {kind: 'static', affects: (g, x, c) => c.type === 'creature' && c.ctrl === x.me && isVolt(c) && c.d.sub === 'stack', grant: 'safeEffect'},
], {flavor: 'A cage of light around the good parts.'});

ambush('Blackout', 'counter', 'When your opponent activates a rite or a creature effect: negate that activation.', [
  {kind: 'activate', on: 'chainLink', cond: (g, x) => theirs(g, x) && x.ev.type !== 'ambush', resolve: (g, x) => g.negateLink(x.ev.link)},
], {flavor: 'All the lights go out at once.'});

// ---------------- prebuilt deck ----------------
export const deck = {
  id: ARCH, name: 'Voltwrights', plan: 'combo',
  blurb: 'Small machines find and Call each other, then stack and chord into big Vault creatures. Charges are the fuel.',
  main: {
    'spark-mote': 2, 'brass-cog': 3, 'copper-rodder': 3, 'lightning-rod-sentry': 2, 'fuse-courier': 2, 'relay-apprentice': 3, 'dynamo-tinker': 3, 'pylon-adept': 2, 'static-scholar': 2,
    'overclock': 2, 'blueprint-request': 2, 'rewire': 1, 'voltage-spike': 2, 'dynamo-hall': 1, 'plug-in': 2,
    'surge-protector': 2, 'emergency-reboot': 2, 'tesla-net': 2, 'blackout': 2,
  },
  vault: {'arcflash-dynamo': 2, 'thunderhead-relay': 2, 'storm-capacitor': 1, 'cascade-lord-vey': 1, 'overload-titan': 1},
  howToPlay: 'Turn 1: summon Dynamo Tinker to Call a second level 2 creature, then Stack Summon Arcflash Dynamo. Detach its charges to Call two level 3 creatures and Stack Summon Thunderhead Relay for a card and a destroy. Plug In refills charges, and lead creatures (Relay Apprentice, Pylon Adept) let you Chord Summon Cascade Lord Vey or Overload Titan.',
};
