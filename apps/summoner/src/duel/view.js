/**
 * Small helpers the duel view uses to read a game: who can see a card, which cards have actions, labels.
 */

import {CARD} from '../engine/registry.js';

export const PHASES = ['draw', 'upkeep', 'main1', 'battle', 'main2', 'end'];
export const PHASE_LABEL = {draw: 'Draw', upkeep: 'Upkeep', main1: 'Main 1', battle: 'Battle', main2: 'Main 2', end: 'End'};
export const ZONE_LABEL = {hand: 'Hand', deck: 'Deck', crypt: 'Crypt', void: 'Void', vault: 'Vault', mon: 'Creature zone', sup: 'Support zone', terrain: 'Terrain', charge: 'Charge'};

/**
 * Query. A plain picture of the game for the screen: every card with its current numbers, the zones as lists of card numbers, life, chain.
 * The game state is a mutable object that Svelte cannot watch; a fresh snapshot for every change makes the board redraw.
 * @param {import('../engine/game.js').Game} g
 * @returns {{log: object[], turn: number, tp: number, phase: string, names: string[], life: number[], chain: Array<{uid: number, p: number}>, winner: any, reason: string|null,
 *   players: Array<Object<string, Array<number|null>>>, cards: Array<object>}}
 */
export function snapshot(g) {
  const s = g.s;
  const cards = s.c.map(c => {
    const d = CARD(c.id), creature = d.type === 'creature', live = creature && c.zone === 'mon';
    return {uid: c.uid, id: c.id, d, name: d.name, type: d.type, zone: c.zone, owner: c.owner, ctrl: c.ctrl, face: c.face, pos: c.pos,
      atk: live ? g.atk(c.uid) : d.atk ?? null, def: live ? g.dfn(c.uid) : d.def ?? null, level: creature ? (live ? g.level(c.uid) : d.level) : null,
      counters: Object.values(c.counters).reduce((a, b) => a + b, 0), charges: c.charges.length};
  });
  return {turn: s.turn, tp: s.tp, phase: s.phase, names: s.players.map(p => p.name), life: s.players.map(p => p.life), chain: s.chain.map(l => ({uid: l.uid, p: l.p})), winner: s.winner, reason: s.reason, log: [...s.log],
    players: s.players.map(p => ({hand: [...p.z.hand], mon: [...p.z.mon], sup: [...p.z.sup], terrain: p.z.terrain[0], crypt: [...p.z.crypt], void: [...p.z.void], vault: [...p.z.vault], deck: [...p.z.deck]})), cards};
}

/**
 * Pure function. Whether the viewer may see the card's face. Hidden: the opponent's hand, deck and vault, face-down cards on the other side.
 * @param {{zone: string, owner: number, ctrl: number, face: boolean}} card A card of a snapshot.
 * @param {number} viewer Seat looking at the board.
 * @param {boolean} reveal Show everything (spectators of two AIs, or the end of a duel).
 * @returns {boolean}
 * @example canSee({zone: 'hand', owner: 1, ctrl: 1, face: true}, 0, false) // false
 * @example canSee({zone: 'mon', owner: 1, ctrl: 1, face: false}, 0, true) // true
 * @example canSee({zone: 'mon', owner: 0, ctrl: 0, face: false}, 0, false) // true
 */
export function canSee(card, viewer, reveal) {
  if (reveal) return true;
  if (['hand', 'deck', 'vault'].includes(card.zone)) return card.owner === viewer;
  if (['mon', 'sup', 'terrain'].includes(card.zone)) return card.face || card.ctrl === viewer;
  return true;
}

/**
 * Pure function. Groups the menu options that belong to a card.
 * @param {Array<{type: string, uid?: number}>} options
 * @returns {Map<number, number[]>} card uid -> indices into `options`
 * @example groupByCard([{type: 'summon', uid: 4}, {type: 'set', uid: 4}, {type: 'phase', to: 'end'}]) // Map {4 => [0, 1]}
 */
export function groupByCard(options) {
  const map = new Map();
  options.forEach((a, i) => { if (a.uid !== undefined) map.set(a.uid, [...(map.get(a.uid) ?? []), i]); });
  return map;
}

/**
 * Pure function. The index of the first option of this shape, or -1.
 * @example findOption([{type: 'phase', to: 'battle'}, {type: 'phase', to: 'end'}], {type: 'phase', to: 'end'}) // 1
 */
export function findOption(options, shape) {
  return options.findIndex(a => Object.entries(shape).every(([k, v]) => a[k] === v));
}

/**
 * Pure function. The word for a menu action on the buttons and in lists.
 * @example actionVerb({type: 'phase', to: 'battle'}) // 'Battle phase'
 * @example actionVerb({type: 'summon', uid: 3}) // 'Summon'
 */
export function actionVerb(a) {
  switch (a.type) {
    case 'summon': return 'Summon';
    case 'set': return 'Set';
    case 'reveal': return 'Reveal';
    case 'pos': return 'Turn';
    case 'stack': return 'Stack Summon';
    case 'chord': return 'Chord Summon';
    case 'activate': return 'Activate';
    case 'attack': return 'Attack';
    case 'phase': return a.to === 'end' ? 'End turn' : `${PHASE_LABEL[a.to] ?? a.to} phase`;
    case 'pass': return 'Pass';
    default: return a.type;
  }
}

/**
 * Pure function. The sentence for the status line: whose decision it is and about what.
 * @example statusText({type: 'menu', ctx: 'respond', p: 1}, ['Ann', 'Bo']) // 'Bo may respond'
 */
export function statusText(pending, names) {
  if (!pending) return 'Duel over';
  const who = names[pending.p];
  if (pending.type === 'menu') return pending.ctx === 'respond' ? `${who} may respond` : pending.ctx === 'battle' ? `${who}: battle` : `${who}: main phase`;
  return `${who}: ${pending.title ?? 'choose'}`;
}

/**
 * Pure function. Name a number for display with thousands separators, so 8000 reads 8,000.
 * @example thousands(8000) // '8,000'
 */
export const thousands = n => n.toLocaleString('en-US');

/**
 * Query. Whether the chosen cards are a legal answer to a pick question (count and level-sum rule).
 * @param {import('../engine/game.js').Game} g
 * @param {{min: number, max: number, sumLevel?: {target: number, atLeast?: boolean}|null}} pending
 * @param {number[]} chosen
 * @returns {boolean}
 * @example pickValid(g, {min: 1, max: 2, sumLevel: null}, [4]) // true
 * @example pickValid(g, {min: 1, max: 1, sumLevel: {target: 6, atLeast: true}}, [uidOfLevel4]) // false
 */
export function pickValid(g, pending, chosen) {
  if (chosen.length < pending.min || chosen.length > pending.max) return false;
  if (!pending.sumLevel) return true;
  const total = chosen.reduce((t, u) => t + g.level(u), 0);
  return pending.sumLevel.atLeast ? total >= pending.sumLevel.target : total === pending.sumLevel.target;
}

/**
 * Pure function. Adds the card to the chosen list, or removes it if it is there. Past the maximum, the oldest pick leaves.
 * @example toggled([3], 5, 2) // [3, 5]
 * @example toggled([3, 5], 3, 2) // [5]
 * @example toggled([3, 5], 7, 2) // [5, 7]
 */
export function toggled(chosen, uid, max) {
  if (chosen.includes(uid)) return chosen.filter(u => u !== uid);
  return [...chosen, uid].slice(-max);
}

/**
 * Pure function. Whether the duel's control cluster (the dock) fits in the empty space to the left of the board, so it can float
 * there without covering a card. The board is as wide as the smaller of the stage width and what the stage height allows.
 * @param {{stageW: number, stageH: number, cols: number, rows: number, ratio: number, dockW: number, margin: number}} m All in px except the board numbers:
 *   `cols` and `rows` are the board's size in cells, `ratio` a card's height over its width.
 * @returns {boolean}
 * @example dockFits({stageW: 1900, stageH: 1000, cols: 7.4, rows: 6.3, ratio: 1.4, dockW: 275, margin: 12}) // true (the board is 840 wide, 530 px of space each side)
 * @example dockFits({stageW: 926, stageH: 690, cols: 7.4, rows: 6.3, ratio: 1.4, dockW: 275, margin: 12}) // false (579 wide board, 173 px of space each side)
 */
export function dockFits({stageW, stageH, cols, rows, ratio, dockW, margin}) {
  const boardW = Math.min(stageW, stageH * cols / (rows * ratio));
  return (stageW - boardW) / 2 >= dockW + 2 * margin;
}
