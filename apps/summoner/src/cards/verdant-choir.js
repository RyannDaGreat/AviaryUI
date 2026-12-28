/**
 * Verdant Choir (bloom; plants and sprites). Plan: swarm.
 * Many level 1 to 3 plants Call each other from the deck and hand; plants grow stronger with every other plant; protection keeps the swarm alive.
 * A few big plants come out by offers or by Call.
 */
import {defineCard} from '../engine/registry.js';

const ARCH = 'verdant-choir';
const isChoir = info => info.arch === ARCH;
const isChoirCreature = info => info.type === 'creature' && isChoir(info);
const isPlant = info => info.type === 'creature' && info.kind === 'plant';
const self = (g, x) => x.ev.uid === x.uid;
const theirs = (g, x) => x.ev.p !== x.me;
const selfOnly = (g, x, c) => c.uid === x.uid;
const myPlant = (g, x, c) => c.ctrl === x.me && isPlant(c);
const SOLO_PLANT_BONUS = 200, TITAN_PLANT_BONUS = 300, TITAN_CALL_PLANTS = 4;

/** Query. Face-up plants a player controls. */
const plantCount = (g, p) => g.count(p, 'mon', i => i.face && isPlant(i));
/** Query. Face-up plants a player controls, not counting card `uid`. */
const otherPlants = (g, p, uid) => g.count(p, 'mon', i => i.face && isPlant(i) && i.uid !== uid);
/** Query. Main-deck Verdant Choir plants of a player in the given zones with a level of at most `maxLevel`. */
const smallPlants = (g, p, zones, maxLevel) => g.find(p, zones, i => isChoirCreature(i) && isPlant(i) && !i.d.vault && i.level <= maxLevel);
const hasRoom = (g, p) => g.freeSlot(p, 'mon') !== null;
/** Command (may ask). Calls up to n small Verdant Choir plants from the given zones (hand and/or deck). Returns how many were Called. */
function callPlants(g, x, zones, maxLevel, n, title) {
  const options = smallPlants(g, x.me, zones, maxLevel), room = g.freeSlots(x.me, 'mon').length;
  if (!options.length || !room) return 0;
  const chosen = g.pick(x.me, options, {min: 1, max: Math.min(n, options.length, room), title, src: x.uid});
  const called = chosen.filter(uid => g.call(uid, {p: x.me})).length;
  if (zones.includes('deck')) g.shuffle(x.me);
  return called;
}
const canCall = (zones, maxLevel) => (g, x) => smallPlants(g, x.me, zones, maxLevel).length > 0 && hasRoom(g, x.me);

const creature = (name, level, atk, def, kind, extra) => defineCard({name, type: 'creature', sub: extra.effects ? 'effect' : 'normal', arch: ARCH, element: 'bloom', kind, level, atk, def, ...extra});
const rite = (name, sub, text, effects, extra = {}) => defineCard({name, type: 'rite', sub, arch: ARCH, text, effects, ...extra});
const ambush = (name, sub, text, effects, extra = {}) => defineCard({name, type: 'ambush', sub, arch: ARCH, text, effects, ...extra});

// ---------------- creatures ----------------
creature('Sproutling', 1, 600, 500, 'plant', {text: 'No effect.', flavor: 'It was a seed this morning.'});
creature('Mossling', 2, 1000, 700, 'plant', {text: 'No effect.', flavor: 'Soft, green and not in a hurry.'});
creature('Thornbud', 3, 1400, 800, 'plant', {text: 'No effect.', flavor: 'It opens only to people it dislikes.'});

creature('Seedkeeper Sprite', 2, 700, 600, 'sprite', {
  text: 'When this card is Normal Summoned: Call 1 level 2 or lower Verdant Choir plant from your deck.',
  flavor: 'She carries seeds in her sleeves and never runs out.',
  effects: [{kind: 'trigger', on: 'summoned', mandatory: true, cond: (g, x) => self(g, x) && x.ev.kind === 'normal' && canCall(['deck'], 2)(g, x),
    resolve: (g, x) => { callPlants(g, x, ['deck'], 2, 1, 'Choose a plant to Call'); }}],
});

creature('Choirmaster Wren', 3, 1000, 900, 'sprite', {
  lead: true,
  text: 'Lead (can start a Chord Summon). Plants you control gain 200 ATK.',
  flavor: 'She sets the pitch and the whole meadow follows.',
  effects: [{kind: 'static', affects: (g, x, c) => myPlant(g, x, c), atk: SOLO_PLANT_BONUS}],
});

creature('Bloomtender', 2, 800, 800, 'plant', {
  text: 'When this card is sent from the field to the crypt: Call 1 level 1 Verdant Choir plant from your deck.',
  flavor: 'When it wilts, it leaves a seed behind.',
  effects: [{kind: 'trigger', on: 'toCrypt', from: 'crypt', mandatory: true, cond: (g, x) => self(g, x) && x.ev.from === 'mon' && canCall(['deck'], 1)(g, x),
    resolve: (g, x) => { callPlants(g, x, ['deck'], 1, 1, 'Choose a plant to Call'); }}],
});

creature('Grove Guardian', 3, 1000, 1500, 'plant', {
  text: 'Your other Verdant Choir creatures cannot be destroyed by effects.',
  flavor: 'Roots go deeper than any spell can reach.',
  effects: [{kind: 'static', affects: (g, x, c) => c.type === 'creature' && c.ctrl === x.me && isChoir(c) && c.uid !== x.uid, grant: 'safeEffect'}],
});

creature('Thorn Warden', 4, 1400, 1800, 'plant', {
  text: 'Once per turn, when another Verdant Choir creature you control would be destroyed by battle, you can destroy this card instead.',
  flavor: 'It stands in front of the flowerbed, thorns out.',
  effects: [{kind: 'replace', for: 'destroy', once: 'turn',
    cond: (g, x) => x.ev.reason === 'battle' && x.ev.uid !== x.uid && x.ev.victim.type === 'creature' && x.ev.victim.ctrl === x.me && isChoir(x.ev.victim),
    resolve: (g, x) => { g.destroy(x.uid, {by: x.uid}); }}],
});

creature('Chorus Fern', 3, 1000, 1000, 'plant', {
  text: 'This card gains 200 ATK for each other face-up plant you control.',
  flavor: 'Alone it hums. In a crowd it sings.',
  effects: [{kind: 'static', affects: selfOnly, atk: (g, x) => SOLO_PLANT_BONUS * otherPlants(g, x.me, x.uid)}],
});

creature('Oakmother Brambleheart', 5, 2100, 1800, 'plant', {
  text: 'When this card is Normal Summoned: Call up to 2 level 2 or lower Verdant Choir plants from your deck.',
  flavor: 'Every acorn in the forest answers to her.',
  effects: [{kind: 'trigger', on: 'summoned', mandatory: true, cond: (g, x) => self(g, x) && x.ev.kind === 'normal' && canCall(['deck'], 2)(g, x),
    resolve: (g, x) => { callPlants(g, x, ['deck'], 2, 2, 'Choose up to 2 plants to Call'); }}],
});

creature('Heartwood Titan', 7, 2800, 2400, 'plant', {
  text: 'You can Call this card from your hand if you control 4 or more plants (once per turn). This card gains 300 ATK for each other face-up plant you control.',
  flavor: 'The whole grove leans on it, and it holds.',
  effects: [
    {kind: 'ignite', id: 'rise', from: 'hand', once: 'turn', cond: (g, x) => plantCount(g, x.me) >= TITAN_CALL_PLANTS && hasRoom(g, x.me), resolve: (g, x) => { g.call(x.uid, {p: x.me}); }},
    {kind: 'static', affects: selfOnly, atk: (g, x) => TITAN_PLANT_BONUS * otherPlants(g, x.me, x.uid)},
  ],
});

creature('Bramblewall Treant', 2, 1800, 1400, 'plant', {
  sub: 'stack', mats: 2,
  text: 'Stack materials: 2 level 2 creatures. Your other plants cannot be chosen as targets by your opponent\'s effects. Once per turn, detach 1 charge: Call 1 level 3 or lower Verdant Choir plant from your deck.',
  flavor: 'Two saplings grew into one fence.',
  effects: [
    {kind: 'static', affects: (g, x, c) => myPlant(g, x, c) && c.uid !== x.uid, grant: 'cantBeTargeted'},
    {kind: 'ignite', id: 'sow', once: 'turn', cost: {detach: 1}, cond: canCall(['deck'], 3), resolve: (g, x) => { callPlants(g, x, ['deck'], 3, 1, 'Choose a plant to Call'); }},
  ],
});

creature('Songbloom Matriarch', 6, 2700, 2000, 'plant', {
  sub: 'chord', chord: {others: isChoirCreature, min: 1, max: 3},
  text: 'Chord materials: 1 lead creature + 1 to 3 other Verdant Choir creatures; levels add up to 6. This card gains 200 ATK for each other face-up plant you control. It cannot be destroyed by effects.',
  flavor: 'When she sings, every bud on the hill opens.',
  effects: [
    {kind: 'static', affects: selfOnly, atk: (g, x) => SOLO_PLANT_BONUS * otherPlants(g, x.me, x.uid)},
    {kind: 'static', affects: selfOnly, grant: 'safeEffect'},
  ],
});

// ---------------- rites ----------------
rite('Spring Rain', 'normal', 'Call up to 2 level 2 or lower Verdant Choir plants from your hand and/or deck.', [
  {kind: 'activate', cond: canCall(['hand', 'deck'], 2), resolve: (g, x) => { callPlants(g, x, ['hand', 'deck'], 2, 2, 'Choose up to 2 plants to Call'); }},
], {flavor: 'By morning the whole field was green.'});

rite('Harvest Time', 'normal', 'Draw 1 card for every 2 plants you control.', [
  {kind: 'activate', cond: (g, x) => plantCount(g, x.me) >= 2, resolve: (g, x) => g.draw(x.me, Math.floor(plantCount(g, x.me) / 2))},
], {flavor: 'Plenty of hands. Plenty to carry.'});

rite('Thorn Hedge', 'aura', 'Plants you control gain 300 DEF and cannot be chosen as targets by your opponent\'s effects.', [
  {kind: 'activate'},
  {kind: 'static', affects: myPlant, def: 300, grant: 'cantBeTargeted'},
], {flavor: 'Nothing gets through without leaving a little blood behind.'});

rite('Overgrowth', 'terrain', 'Plants you control gain 200 ATK and 200 DEF.', [
  {kind: 'activate'},
  {kind: 'static', affects: myPlant, atk: SOLO_PLANT_BONUS, def: SOLO_PLANT_BONUS},
], {flavor: 'Leave it a week and the road is gone.'});

rite('Regrowth', 'normal', 'Target 1 to 3 Verdant Choir creatures in your crypt (not Vault creatures): shuffle them into your deck, then draw 1 card.', [
  {kind: 'activate', target: {who: 'me', zones: ['crypt'], min: 1, max: 3, filter: i => isChoirCreature(i) && !i.d.vault, title: 'Choose creatures to shuffle into the deck'},
    resolve: (g, x) => { g.toDeck(x.targets, {shuffle: true}); g.draw(x.me, 1); }},
], {flavor: 'What fell last autumn comes up this spring.'});

rite('Entangling Vines', 'quick', 'Target 1 face-up creature your opponent controls: it loses 500 ATK and cannot attack until the end of this turn.', [
  {kind: 'activate', target: {who: 'opp', zones: ['mon'], face: 'up', title: 'Choose a creature to entangle'}, resolve: (g, x) => { g.boost(x.targets[0], {atk: -500}, 'end'); g.grant(x.targets[0], 'cantAttack'); }},
], {flavor: 'The vines were slow, and they had all night.'});

// ---------------- ambushes ----------------
ambush('Thornwall', 'normal', 'When an opponent\'s creature declares an attack: negate the attack. Then Call 1 level 3 or lower Verdant Choir plant from your deck.', [
  {kind: 'activate', on: 'attackDeclared', cond: theirs, resolve: (g, x) => { g.negateAttack(); callPlants(g, x, ['deck'], 3, 1, 'Choose a plant to Call'); }},
], {flavor: 'The hedge grew in the time it took to swing.'});

ambush('Venus Trap', 'normal', 'When an opponent\'s creature declares an attack, if its ATK is at most 500 times the number of plants you control: destroy it.', [
  {kind: 'activate', on: 'attackDeclared', cond: (g, x) => theirs(g, x) && g.atk(x.ev.uid) <= 500 * plantCount(g, x.me), resolve: (g, x) => g.destroy(x.ev.uid, {by: x.uid})},
], {flavor: 'It smells like dinner. The smell is the trap.'});

ambush('Bloom Veil', 'counter', 'When your opponent activates a rite or ambush: negate that activation.', [
  {kind: 'activate', on: 'chainLink', cond: (g, x) => theirs(g, x) && x.ev.type !== 'creature', resolve: (g, x) => g.negateLink(x.ev.link)},
], {flavor: 'Pollen in the eyes, and the page goes blank.'});

ambush('Mossy Bulwark', 'lingering', 'When an opponent\'s creature declares an attack: negate the attack. While this card is face-up, plants you control gain 300 DEF.', [
  {kind: 'activate', on: 'attackDeclared', cond: theirs, resolve: g => g.negateAttack()},
  {kind: 'static', affects: myPlant, def: 300},
], {flavor: 'Moss grows on the shield side of every stone.'});

ambush('Hidden Garden', 'normal', 'When your opponent summons a creature: Call 1 level 3 or lower Verdant Choir plant from your deck.', [
  {kind: 'activate', on: 'summoned', cond: (g, x) => theirs(g, x) && canCall(['deck'], 3)(g, x), resolve: (g, x) => { callPlants(g, x, ['deck'], 3, 1, 'Choose a plant to Call'); }},
], {flavor: 'Nobody notices a garden until it has grown around them.'});

// ---------------- prebuilt deck ----------------
export const deck = {
  id: ARCH, name: 'Verdant Choir', plan: 'swarm',
  blurb: 'A crowd of small plants that Call each other. The more plants on the field, the harder each one hits.',
  main: {
    'sproutling': 3, 'mossling': 3, 'thornbud': 2, 'seedkeeper-sprite': 3, 'choirmaster-wren': 3, 'bloomtender': 3, 'grove-guardian': 2, 'thorn-warden': 1, 'chorus-fern': 2,
    'oakmother-brambleheart': 1, 'heartwood-titan': 1,
    'spring-rain': 3, 'harvest-time': 2, 'thorn-hedge': 1, 'overgrowth': 2, 'regrowth': 1, 'entangling-vines': 1,
    'thornwall': 2, 'venus-trap': 1, 'bloom-veil': 1, 'mossy-bulwark': 1, 'hidden-garden': 1,
  },
  vault: {'bramblewall-treant': 2, 'songbloom-matriarch': 1},
  howToPlay: 'Turn 1: summon Seedkeeper Sprite to Call a plant, then play Spring Rain to fill the field. Overgrowth, Choirmaster Wren and Chorus Fern make every plant bigger, and Harvest Time draws for the crowd. Stack two level 2 creatures into Bramblewall Treant, Call Heartwood Titan with four plants out, and keep Grove Guardian and Thorn Warden next to the swarm.',
};
