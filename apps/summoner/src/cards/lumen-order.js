/**
 * Lumen Order (radiant; knight and spirit). Midrange: life gain, protection, gear, big radiant merge bosses.
 * Plan: gain life, keep a durable board, and let the life lead turn into stats.
 */
import {archetype, self, plain} from './lib/kit-b.js';

const ARCH = 'lumen-order';
const {mon, rite, ambush} = archetype(ARCH);
const isLumen = i => i.arch === ARCH;
const lumenCreature = i => i.arch === ARCH && i.type === 'creature';
const mine = (g, x, c) => c.ctrl === x.me && c.type === 'creature' && c.arch === ARCH;
const ahead = (g, x) => g.life(x.me) > g.life(x.opp);
const lifeLead = (g, x) => g.life(x.me) - g.life(x.opp);
const LEAD_STEP = 1000;  // each full 1000 of life lead
const LEAD_ATK = 300;    // gives this much ATK to Solar Champion
const isRiteOfOrder = i => i.arch === ARCH && i.type === 'rite';
const attackedByOpp = (g, x) => x.ev.p !== x.me;

// ---------- creatures ----------
mon('Lumen Page', 2, 900, 1100, 'radiant', 'knight', 'A page who keeps the order\'s lamps lit and the spare sword sharp.');
mon('Lumen Squire', 3, 1500, 1200, 'radiant', 'knight', 'A squire in a polished breastplate. He still carries the lamp.');
mon('Lumen Footman', 4, 1800, 1300, 'radiant', 'knight', 'A footman who has never left a gate undefended.');
mon('Candle Acolyte', 2, 800, 800, 'radiant', 'spirit', 'When this card is summoned: gain 800 life.', {
  effects: [{kind: 'trigger', on: 'summoned', mandatory: true, cond: self, resolve: (g, x) => g.heal(x.me, 800)}],
  flavor: 'One small flame is enough to warm a hall.'});
mon('Lantern Bearer', 3, 1000, 1300, 'radiant', 'spirit', 'When this card is summoned: add 1 Lumen Order rite from your deck to your hand.', {
  effects: [{kind: 'trigger', on: 'summoned', mandatory: true, cond: self, resolve: (g, x) => g.search(x.me, isRiteOfOrder, {src: x.uid, title: 'Choose a Lumen Order rite'})}]});
mon('Lumen Archivist', 3, 1100, 900, 'radiant', 'spirit', 'When this card is summoned: you may return 1 Lumen Order rite from your crypt to your hand.', {
  effects: [{kind: 'trigger', on: 'summoned', cond: self, target: {who: 'me', zones: ['crypt'], filter: isRiteOfOrder, title: 'Choose a rite to return'}, resolve: (g, x) => g.toHand(x.targets)}]});
mon('Sunwell Priest', 4, 1400, 1600, 'radiant', 'spirit', 'Once per turn: gain 600 life.', {
  effects: [{kind: 'ignite', id: 'bless', once: 'turn', resolve: (g, x) => g.heal(x.me, 600)}]});
mon('Lumen Warden', 4, 1600, 1900, 'radiant', 'knight', 'While your life is higher than your opponent\'s, other Lumen Order creatures you control cannot be destroyed by battle.', {
  effects: [{kind: 'static', affects: (g, x, c) => mine(g, x, c) && c.uid !== x.uid, grant: 'safeBattle', active: ahead}]});
mon('Radiant Lancer', 4, 1600, 1100, 'radiant', 'knight', 'While your life is higher than your opponent\'s, this card gains 500 ATK.', {
  effects: [{kind: 'static', affects: (g, x, c) => c.uid === x.uid, atk: 500, active: ahead}]});
mon('Dawnbringer Paladin', 5, 2300, 1800, 'radiant', 'knight', 'When this card destroys a creature by battle: gain 800 life.', {
  effects: [{kind: 'trigger', on: 'destroyed', mandatory: true, cond: (g, x) => x.ev.by === x.uid && x.ev.reason === 'battle', resolve: (g, x) => g.heal(x.me, 800)}]});

// ---------- merge creatures (Vault) ----------
mon('Solar Champion', 8, 3100, 2700, 'radiant', 'knight',
  'Merge: 2 or 3 Lumen Order knights. This card cannot be destroyed by battle. It gains 300 ATK for every 1000 life you have more than your opponent. When this card is Merge Summoned: gain 1500 life.', {
    sub: 'merge', materials: {count: [2, 3], arch: ARCH, kind: 'knight'},
    effects: [
      {kind: 'static', affects: (g, x, c) => c.uid === x.uid, grant: 'safeBattle'},
      {kind: 'static', affects: (g, x, c) => c.uid === x.uid, atk: (g, x) => LEAD_ATK * Math.max(0, Math.floor(lifeLead(g, x) / LEAD_STEP))},
      {kind: 'trigger', on: 'summoned', mandatory: true, cond: (g, x) => self(g, x) && x.ev.kind === 'merge', resolve: (g, x) => g.heal(x.me, 1500)},
    ]});
mon('Seraph of Mercy', 7, 2700, 2500, 'radiant', 'spirit',
  'Merge: 1 Lumen Order spirit and 1 Lumen Order knight. Once per turn, when your opponent declares an attack: negate that attack and gain 500 life.', {
    sub: 'merge', materials: [{arch: ARCH, kind: 'spirit'}, {arch: ARCH, kind: 'knight'}],
    effects: [{kind: 'quick', id: 'mercy', on: 'attackDeclared', once: 'turn', cond: attackedByOpp, resolve: (g, x) => { g.negateAttack(); g.heal(x.me, 500); }}]});
mon('Dawnfather Archon', 10, 3600, 3200, 'radiant', 'spirit',
  'Merge: Solar Champion and 1 Lumen Order spirit. Your opponent\'s creatures lose 600 ATK. This card cannot be destroyed by effects.', {
    sub: 'merge', materials: [{name: 'Solar Champion'}, {arch: ARCH, kind: 'spirit'}],
    effects: [
      {kind: 'static', affects: (g, x, c) => c.ctrl === x.opp && c.type === 'creature', atk: -600},
      {kind: 'static', affects: (g, x, c) => c.uid === x.uid, grant: 'safeEffect'},
    ]});

// ---------- rites ----------
rite('Morning Prayer', 'normal', 'Gain 1500 life. If your life is then higher than your opponent\'s, draw 1 card.', [
  {kind: 'activate', resolve: (g, x) => { g.heal(x.me, 1500); if (ahead(g, x)) g.draw(x.me, 1); }}]);
rite('Sunbrand Mail', 'gear', 'Attach to a Lumen Order creature you control. It gains 500 ATK. When it destroys a creature by battle: gain 500 life.', [
  {kind: 'activate', target: {who: 'me', zones: ['mon'], face: 'up', filter: lumenCreature, title: 'Choose a Lumen Order creature'}, resolve: (g, x) => g.equip(x.uid, x.targets[0])},
  {kind: 'static', affects: (g, x, c) => c.uid === g.card(x.uid).on, atk: 500},
  {kind: 'trigger', on: 'destroyed', mandatory: true, cond: (g, x) => x.ev.reason === 'battle' && x.ev.by === g.card(x.uid).on, resolve: (g, x) => g.heal(x.me, 500)},
]);
rite('Dawn Plaza', 'terrain', 'Lumen Order creatures you control gain 200 ATK and 200 DEF. At the start of your Main Phase 1: gain 300 life.', [
  {kind: 'activate'},
  {kind: 'static', affects: mine, atk: 200, def: 200},
  {kind: 'trigger', on: 'phaseStart', mandatory: true, cond: (g, x) => x.ev.phase === 'main1' && x.ev.p === x.me, resolve: (g, x) => g.heal(x.me, 300)},
]);
rite('Veil of Dawn', 'aura', 'Lumen Order creatures you control cannot be destroyed by effects.', [
  {kind: 'activate'},
  {kind: 'static', affects: mine, grant: 'safeEffect'},
]);
rite('Radiant Union', 'normal', 'Merge Summon 1 Lumen Order merge creature, using materials from your hand and field.', [
  {kind: 'activate', cond: (g, x) => g.canMerge(x.me, {filter: isLumen}), resolve: (g, x) => { g.mergeSummon(x.me, {filter: isLumen, src: x.uid}); }}]);
rite('Sudden Blessing', 'quick', 'Choose a Lumen Order creature you control. Until the end of this turn it cannot be destroyed by battle. Gain 500 life.', [
  {kind: 'activate', target: {who: 'me', zones: ['mon'], face: 'up', filter: lumenCreature, title: 'Choose a Lumen Order creature'},
    resolve: (g, x) => { g.grant(x.targets[0], 'safeBattle', 'end'); g.heal(x.me, 500); }}]);

// ---------- ambushes ----------
ambush('Shield of Hours', 'normal', 'When your opponent declares an attack: negate that attack and gain 800 life.', [
  {kind: 'activate', on: 'attackDeclared', cond: attackedByOpp, resolve: (g, x) => { g.negateAttack(); g.heal(x.me, 800); }}]);
ambush('Trial by Light', 'normal', 'When your opponent declares an attack: if you control a face-up creature with more ATK than the attacking creature, destroy the attacking creature.', [
  {kind: 'activate', on: 'attackDeclared', cond: (g, x) => attackedByOpp(g, x) && g.upMons(x.me).some(u => g.atk(u) > g.atk(x.ev.uid)), resolve: (g, x) => g.destroy(x.ev.uid, {by: x.uid})}]);
ambush('Warding Seal', 'counter', 'When your opponent activates an effect that targets a creature you control: negate that activation.', [
  {kind: 'activate', on: 'chainLink', cond: (g, x) => x.ev.p !== x.me && g.s.chain[x.ev.link].targets.some(([uid]) => g.card(uid).zone === 'mon' && g.card(uid).ctrl === x.me),
    resolve: (g, x) => g.negateLink(x.ev.link)}]);
ambush('Light Returns', 'normal', 'When your opponent ends their Battle Phase: Call 1 Lumen Order creature (level 4 or less, not a merge creature) from your crypt, then gain 500 life.', [
  {kind: 'activate', on: 'phaseEnd', cond: (g, x) => x.ev.phase === 'battle' && x.ev.p !== x.me,
    target: {who: 'me', zones: ['crypt'], filter: i => isLumen(i) && plain(i) && i.level <= 4, title: 'Choose a creature to Call'},
    resolve: (g, x) => { g.call(x.targets[0], {p: x.me, by: x.uid}); g.heal(x.me, 500); }}]);
ambush('Sunlit Rampart', 'lingering', 'When your opponent declares an attack: negate that attack. While this card is face-up, Lumen Order creatures you control gain 300 DEF.', [
  {kind: 'activate', on: 'attackDeclared', cond: attackedByOpp, resolve: g => g.negateAttack()},
  {kind: 'static', affects: mine, def: 300},
]);

export const deck = {
  id: ARCH, name: 'Lumen Order', plan: 'midrange',
  blurb: 'Gain life, protect your board and win with big radiant bosses that grow when you are ahead.',
  main: {
    'lumen-page': 1, 'lumen-squire': 1, 'lumen-footman': 2, 'candle-acolyte': 3, 'lantern-bearer': 3, 'lumen-archivist': 2, 'sunwell-priest': 2,
    'lumen-warden': 3, 'radiant-lancer': 2, 'dawnbringer-paladin': 2,
    'morning-prayer': 3, 'sunbrand-mail': 2, 'dawn-plaza': 1, 'veil-of-dawn': 2, 'radiant-union': 3, 'sudden-blessing': 2,
    'shield-of-hours': 2, 'trial-by-light': 1, 'warding-seal': 1, 'light-returns': 1, 'sunlit-rampart': 1,
  },
  vault: {'solar-champion': 2, 'seraph-of-mercy': 2, 'dawnfather-archon': 1},
  howToPlay: 'Turns 1 and 2: summon Candle Acolyte, Lantern Bearer and Sunwell Priest to gain life and find rites, then set Shield of Hours. Keep your life above your opponent\'s so Lumen Warden and Radiant Lancer switch on. Use Radiant Union to merge two or three knights into Solar Champion and win by attacking while ahead.',
};
