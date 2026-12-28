/**
 * Read-only views of a game state for drawing: plain objects, no engine internals in the components.
 */
import {chars, defOf} from '../engine/chars.js';
import {cardDef} from '../engine/cards.js';
import {isP, pIdx, isAttacking, isBlocking} from '../engine/query.js';
import {isSick} from '../engine/core.js';
import {keywordLine} from '../engine/text.js';

/** Human names of the turn steps. */
export const STEP_NAMES = {
  mulligan: 'Mulligan', untap: 'Untap', upkeep: 'Upkeep', draw: 'Draw', main1: 'Main 1', combat_begin: 'Combat', declare_attackers: 'Attackers',
  declare_blockers: 'Blockers', first_damage: 'Lance damage', damage: 'Damage', combat_end: 'End of combat', main2: 'Main 2', end: 'End',
};

/** The steps shown on the phase track, in order (the combat steps share one lit cell until the combat is over). */
export const TRACK = [
  {id: 'upkeep', label: 'Upkeep', steps: ['untap', 'upkeep']},
  {id: 'draw', label: 'Draw', steps: ['draw']},
  {id: 'main1', label: 'Main 1', steps: ['main1']},
  {id: 'combat', label: 'Combat', steps: ['combat_begin', 'declare_attackers', 'declare_blockers', 'first_damage', 'damage', 'combat_end']},
  {id: 'main2', label: 'Main 2', steps: ['main2']},
  {id: 'end', label: 'End', steps: ['end']},
];

/**
 * Pure function. Which cell of the phase track a step belongs to.
 *
 * @example trackCell('declare_blockers') // 'combat'
 * @example trackCell('untap') // 'upkeep'
 */
export function trackCell(step) {
  return (TRACK.find((t) => t.steps.includes(step)) || {}).id;
}

/**
 * Query. Name of a card object or player entity.
 *
 * @param {object} state
 * @param {number | string | null} ref - object id, `'P0'`/`'P1'`, or null
 * @returns {string}
 */
export function refName(state, ref) {
  if (ref === null || ref === undefined) return 'nothing';
  if (isP(ref)) return state.players[pIdx(ref)].name;
  const o = state.objs[ref];
  return o ? defOf(o).name : 'a vanished card';
}

/**
 * Query. Everything a card tile needs about one game object.
 *
 * @param {object} state
 * @param {number} oid
 * @returns {{oid: number, def: object, name: string, types: string[], pow?: number, tou?: number, dmg: number, tapped: boolean, sick: boolean,
 *   counters: object, kw: string[], controller: number, owner: number, token: boolean, attacking: boolean, blocking: boolean,
 *   attachedTo: number | null, zone: string, art: object}}
 */
export function objView(state, oid) {
  const o = state.objs[oid];
  const def = defOf(o);
  const onField = o.zone === 'battlefield';
  const c = chars(state, oid);
  return {
    oid, def, name: c.name, types: c.types, pow: c.pow, tou: c.tou, dmg: o.dmg, tapped: o.tapped, sick: onField && isSick(state, oid),
    counters: o.counters, kw: c.kw, controller: onField ? c.controller : o.owner, owner: o.owner, token: !!def.token,
    attacking: onField && isAttacking(state, oid), blocking: onField && isBlocking(state, oid), attachedTo: o.attached === undefined ? null : o.attached,
    zone: o.zone, art: artCard(def), keywords: keywordLine(def), subtypes: c.subtypes,
  };
}

/**
 * Pure function. The card fields the art generator reads, with gold cards drawn in their first colour.
 *
 * @example artCard({id: 'x', faction: 'M', colors: ['T', 'E'], type: 'creature'}).faction // 'T'
 */
export function artCard(def) {
  return {id: def.id, name: def.name, faction: def.faction === 'M' ? def.colors[0] : def.faction, type: def.type, subtypes: def.subtypes, kw: def.kw, rarity: def.rarity};
}

/**
 * Query. A player's permanents split by row: creatures, other permanents (relics, enchantments), springs.
 *
 * @param {object} state
 * @param {number} p
 * @returns {{creatures: number[], others: number[], springs: number[]}}
 */
export function battlefieldRows(state, p) {
  const rows = {creatures: [], others: [], springs: []};
  for (const oid of state.bf) {
    const c = chars(state, oid);
    if (c.controller !== p) continue;
    const row = c.types.includes('creature') ? 'creatures' : c.types.includes('spring') ? 'springs' : 'others';
    rows[row].push(oid);
  }
  return rows;
}

/**
 * Query. The stack, top first, as drawable lines.
 *
 * @param {object} state
 * @returns {{id: number, kind: 'spell' | 'ability', title: string, controller: number, targets: string[], oid?: number, src?: number, text?: string}[]}
 */
export function stackViews(state) {
  return state.stack.slice().reverse().map((item) => {
    const targets = (item.targets || []).filter((t) => t !== null).map((t) => refName(state, t));
    if (item.kind === 'spell') return {id: item.id, kind: 'spell', title: defOf(state.objs[item.oid]).name, controller: item.controller, targets, oid: item.oid};
    return {id: item.id, kind: 'ability', title: item.srcName, controller: item.controller, targets, src: item.src};
  });
}

/**
 * Pure function. Mana in a pool as a short string.
 *
 * @example poolText({F: 2, C: 1}) // '{F}{F}{C}'
 */
export function poolText(pool) {
  return Object.entries(pool).flatMap(([k, n]) => Array(n).fill(`{${k}}`)).join('');
}

/**
 * Query. The cost shown for a card as a token string (`{2}{F}`), using its printed cost.
 *
 * @example costTokens(cardDef('some_id')) // '{2}{F}{F}'
 */
export function costTokens(def) {
  const m = /^(\d*)([A-Z]*)$/.exec(def.cost || '');
  if (!m) return '';
  let out = m[1] && m[1] !== '0' ? `{${m[1]}}` : '';
  for (const ch of m[2]) out += `{${ch}}`;
  return out;
}

export {cardDef};

/**
 * Pure function. A card face description straight from a card definition (deck builder, previews): no game object.
 *
 * @param {object} def - normalized card definition
 * @returns {object} same shape as `objView`, with no `oid`
 *
 * @example defView({id: 'x', name: 'X', type: 'creature', faction: 'F', pow: 2, tou: 3, subtypes: [], kw: [], colors: ['F']}).pow // 2
 */
export function defView(def) {
  return {
    oid: undefined, def, name: def.name, types: [def.type], pow: def.pow, tou: def.tou, dmg: 0, tapped: false, sick: false, counters: {}, kw: def.kw,
    controller: 0, owner: 0, token: !!def.token, attacking: false, blocking: false, attachedTo: null, zone: 'none', art: artCard(def),
    keywords: keywordLine(def), subtypes: def.subtypes,
  };
}
