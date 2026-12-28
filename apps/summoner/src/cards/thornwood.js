/**
 * Thornwood (bloom and stone; beast). Midrange aggro: beasts with pierce or direct attacks, thorn gear,
 * ATK that grows when a beast wins a fight, and a cheap Call of a big beast after a destroy.
 * Vault: one stack creature (level 4) and one chord creature.
 */
import {archetype, self, callUp, canCall} from './lib/kit-b.js';

const ARCH = 'thornwood';
const {mon, rite, ambush} = archetype(ARCH);
const isBeast = i => i.arch === ARCH && i.type === 'creature' && i.kind === 'beast';
const isBig = i => isBeast(i) && i.level >= 5;
const isSmallBeast = i => isBeast(i) && i.level <= 3;
const isMidBeast = i => isBeast(i) && i.level <= 4;
const isThornRite = i => i.arch === ARCH && i.type === 'rite';
const SPIKE_LIMIT = 2000;  // Spiked Hollow only kills attackers up to this ATK
const JAW_LEVEL = 4;       // Steel Jaw Trap only kills summons up to this level
const byOpp = (g, x) => x.ev.p !== x.me;
const mineBeast = (g, x, c) => c.ctrl === x.me && c.type === 'creature' && c.kind === 'beast';
const winsBattle = (g, x) => x.ev.by === x.uid && x.ev.reason === 'battle';
const equipped = (g, x, c) => c.uid === g.card(x.uid).on;
const forSelf = (g, x, c) => c.uid === x.uid;
const gearTarget = () => ({who: 'me', zones: ['mon'], face: 'up', filter: isBeast, title: 'Choose a Thornwood beast'});
const equip = (g, x) => g.equip(x.uid, x.targets[0]);
/** Trigger effect: the card (or the creature it is attached to) destroys a creature in battle. */
const onWin = (who, o) => ({kind: 'trigger', on: 'destroyed', mandatory: true, cond: (g, x) => x.ev.reason === 'battle' && x.ev.by === who(g, x), ...o});
const battlers = (g, x) => [x.ev.a, x.ev.t].filter(uid => uid !== null && g.card(uid).ctrl === x.me && isBeast(g.info(uid)));

// ---------- creatures ----------
mon('Moss Pup', 1, 600, 400, 'bloom', 'beast', 'It sleeps in the moss and wakes up hungry.');
mon('Thorn Cub', 2, 900, 600, 'bloom', 'beast', 'Its first teeth are already sharp enough to scare a knight.');
mon('Rockhide Ram', 4, 1700, 1300, 'stone', 'beast', 'Its skull has broken three gates and one cliff.', {lead: true});
mon('Seedkeeper', 2, 800, 700, 'bloom', 'beast', 'When this card is Normal Summoned: add 1 Thornwood rite from your deck to your hand.', {
  effects: [{kind: 'trigger', on: 'summoned', mandatory: true, cond: (g, x) => self(g, x) && x.ev.kind === 'normal', resolve: (g, x) => g.search(x.me, isThornRite, {src: x.uid, title: 'Choose a Thornwood rite'})}]});
mon('Thornpelt Wolf', 3, 1200, 900, 'stone', 'beast', 'When this card is Normal Summoned: add 1 Thornwood beast of level 3 or lower from your deck to your hand.', {
  effects: [{kind: 'trigger', on: 'summoned', mandatory: true, cond: (g, x) => self(g, x) && x.ev.kind === 'normal', resolve: (g, x) => g.search(x.me, isSmallBeast, {src: x.uid, title: 'Choose a beast'})}]});
mon('Briar Boar', 4, 1700, 1100, 'bloom', 'beast', 'This card has pierce.', {
  effects: [{kind: 'static', affects: forSelf, grant: 'pierce'}]});
mon('Thicket Stalker', 4, 1400, 1000, 'bloom', 'beast', 'This card can attack directly.', {
  effects: [{kind: 'static', affects: forSelf, grant: 'direct'}]});
mon('Hunt Leader', 4, 1600, 1200, 'stone', 'beast', 'Lead creature. When this card destroys a creature by battle: Call 1 Thornwood beast of level 5 or higher from your hand.', {
  lead: true,
  effects: [onWin((g, x) => x.uid, {cond: (g, x) => winsBattle(g, x) && canCall(g, x, 'hand', isBig), resolve: (g, x) => callUp(g, x, 'hand', isBig)})]});
mon('Fang Sprout', 3, 1300, 900, 'bloom', 'beast', 'When this card destroys a creature by battle: it gains 300 ATK.', {
  effects: [onWin((g, x) => x.uid, {resolve: (g, x) => g.boost(x.uid, {atk: 300}, 'forever')})]});
mon('Root-Claw Bear', 5, 2200, 1600, 'stone', 'beast', 'When this card destroys a creature by battle: it gains 500 ATK.', {
  effects: [onWin((g, x) => x.uid, {resolve: (g, x) => g.boost(x.uid, {atk: 500}, 'forever')})]});
mon('Ancient Oakhide', 6, 2200, 2000, 'bloom', 'beast', 'Your other Thornwood beasts gain 200 ATK.', {
  effects: [{kind: 'static', affects: (g, x, c) => mineBeast(g, x, c) && c.arch === ARCH && c.uid !== x.uid, atk: 200}]});
mon('Thornmaw Behemoth', 7, 3000, 2200, 'bloom', 'beast', 'This card has pierce. When this card destroys a creature by battle: your opponent takes 800 damage.', {
  effects: [
    {kind: 'static', affects: forSelf, grant: 'pierce'},
    onWin((g, x) => x.uid, {resolve: (g, x) => g.damage(x.opp, 800)}),
  ]});

// ---------- vault: one stack creature and one chord creature ----------
mon('Alpha of the Briar', 4, 2300, 1600, 'stone', 'beast', 'Stack: 2 level 4 Thornwood beasts. This card has pierce. Quick, detach 1 charge: choose a face-up creature your opponent controls. It loses 1500 ATK until the end of the turn.', {
  sub: 'stack', mats: 2, stackFilter: isBeast,
  effects: [
    {kind: 'static', affects: forSelf, grant: 'pierce'},
    {kind: 'quick', id: 'rend', cost: {detach: 1}, target: {who: 'opp', zones: ['mon'], face: 'up', title: 'Choose a creature'}, resolve: (g, x) => g.boost(x.targets[0], {atk: -1500}, 'end')},
  ]});
mon('Grovewarden Elder', 7, 3200, 2400, 'bloom', 'beast', 'Chord: a Thornwood lead creature and 1 to 3 other Thornwood beasts whose levels add up to 7. This card has pierce. When this card is Chord Summoned: destroy 1 creature your opponent controls.', {
  sub: 'chord', chord: {lead: i => i.arch === ARCH, others: isBeast, min: 1, max: 3},
  effects: [
    {kind: 'static', affects: forSelf, grant: 'pierce'},
    {kind: 'trigger', on: 'summoned', mandatory: true, cond: (g, x) => self(g, x) && x.ev.kind === 'chord', target: {who: 'opp', zones: ['mon'], title: 'Choose a creature to destroy'}, resolve: (g, x) => g.destroy(x.targets, {by: x.uid})},
  ]});

// ---------- rites ----------
rite('Thorn Collar', 'gear', 'Attach to a Thornwood beast you control. It gains 500 ATK and has pierce.', [
  {kind: 'activate', target: gearTarget(), resolve: equip},
  {kind: 'static', affects: equipped, atk: 500, grant: 'pierce'},
]);
rite('Claw Wraps', 'gear', 'Attach to a Thornwood beast you control. It gains 400 ATK. When it destroys a creature by battle: your opponent takes 500 damage.', [
  {kind: 'activate', target: gearTarget(), resolve: equip},
  {kind: 'static', affects: equipped, atk: 400},
  onWin((g, x) => g.card(x.uid).on, {resolve: (g, x) => g.damage(x.opp, 500)}),
]);
rite('Vine Leash', 'gear', 'Attach to a Thornwood beast you control. It gains 300 ATK and can attack directly.', [
  {kind: 'activate', target: gearTarget(), resolve: equip},
  {kind: 'static', affects: equipped, atk: 300, grant: 'direct'},
]);
rite('Wild Pursuit', 'quick', 'Choose a Thornwood beast you control. It gains 800 ATK until the end of this turn.', [
  {kind: 'activate', target: gearTarget(), resolve: (g, x) => g.boost(x.targets[0], {atk: 800}, 'end')}]);
rite('Stampede Call', 'normal', 'Call 1 Thornwood beast of level 4 or lower from your deck.', [
  {kind: 'activate', cond: (g, x) => canCall(g, x, 'deck', isMidBeast), resolve: (g, x) => callUp(g, x, 'deck', isMidBeast)}]);
rite('Deep Thicket', 'terrain', 'Beast creatures you control gain 300 ATK.', [
  {kind: 'activate'},
  {kind: 'static', affects: mineBeast, atk: 300},
]);

// ---------- ambushes ----------
ambush('Spiked Hollow', 'normal', `When your opponent declares an attack with a creature that has ${SPIKE_LIMIT} ATK or less: destroy the attacking creature.`, [
  {kind: 'activate', on: 'attackDeclared', cond: (g, x) => byOpp(g, x) && g.atk(x.ev.uid) <= SPIKE_LIMIT, resolve: (g, x) => g.destroy(x.ev.uid, {by: x.uid})}]);
ambush('Steel Jaw Trap', 'normal', `When your opponent summons a creature of level ${JAW_LEVEL} or lower: destroy it.`, [
  {kind: 'activate', on: 'summoned', cond: (g, x) => byOpp(g, x) && g.level(x.ev.uid) <= JAW_LEVEL, resolve: (g, x) => g.destroy(x.ev.uid, {by: x.uid})}]);
ambush('Rake and Gore', 'normal', 'During the damage step, if a Thornwood beast you control is in the battle: it gains 600 ATK and pierce until the end of the turn.', [
  {kind: 'activate', on: 'damageStep', cond: (g, x) => battlers(g, x).length > 0, resolve: (g, x) => battlers(g, x).forEach(uid => { g.boost(uid, {atk: 600}, 'end'); g.grant(uid, 'pierce', 'end'); })}]);
ambush('Briar Reprisal', 'counter', 'When your opponent activates a rite: negate that activation, then your opponent takes 800 damage.', [
  {kind: 'activate', on: 'chainLink', cond: (g, x) => byOpp(g, x) && x.ev.type === 'rite', resolve: (g, x) => { g.negateLink(x.ev.link); g.damage(x.opp, 800); }}]);

export const deck = {
  id: ARCH, name: 'Thornwood', plan: 'midrange',
  blurb: 'Fast beasts with pierce and direct attacks, thorn gear, and a free big beast every time Hunt Leader wins a fight.',
  main: {
    'moss-pup': 1, 'thorn-cub': 1, 'rockhide-ram': 2, 'seedkeeper': 2, 'thornpelt-wolf': 2, 'briar-boar': 3, 'thicket-stalker': 3, 'hunt-leader': 3, 'fang-sprout': 3,
    'root-claw-bear': 2, 'ancient-oakhide': 1, 'thornmaw-behemoth': 2,
    'thorn-collar': 3, 'claw-wraps': 2, 'vine-leash': 1, 'wild-pursuit': 2, 'stampede-call': 2, 'deep-thicket': 1,
    'spiked-hollow': 1, 'steel-jaw-trap': 1, 'rake-and-gore': 1, 'briar-reprisal': 1,
  },
  vault: {'alpha-of-the-briar': 2, 'grovewarden-elder': 1},
  howToPlay: 'Turn 1: summon Seedkeeper or Thornpelt Wolf to find gear and beasts. Turn 2: put Thorn Collar on Briar Boar or Hunt Leader and attack; when Hunt Leader wins a fight, Call Thornmaw Behemoth from your hand for free. Thicket Stalker and Vine Leash go straight past blockers. Stack two level 4 beasts into Alpha of the Briar to shrink a blocker.',
};
