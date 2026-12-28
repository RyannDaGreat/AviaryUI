/**
 * Energy (the game's mana): colours, cost strings, and payment planning.
 *
 * A cost string is digits (generic energy) followed by letters: F T A E K are the five colours, C is colourless
 * energy that only a colourless source can pay, X is a variable amount. "2FF" = two generic + two Frost.
 */
import {deepFreeze} from './util.js';

export const COLORS = ['F', 'T', 'A', 'E', 'K'];
export const ENERGY = [...COLORS, 'C'];
export const COLOR_NAMES = {F: 'Frost', T: 'Tide', A: 'Abyss', E: 'Ember', K: 'Kelp', C: 'Colourless', N: 'Neutral'};

/**
 * Pure function. Parses a cost string into `{generic, pips, x, cmc}`; `pips` counts F/T/A/E/K/C letters.
 *
 * @param {string} s - cost string, may be empty
 * @returns {{generic: number, pips: Object<string, number>, x: number, cmc: number}} frozen
 * @example parseCost('2FF') // {generic: 2, pips: {F: 2}, x: 0, cmc: 4}
 * @example parseCost('XE') // {generic: 0, pips: {E: 1}, x: 1, cmc: 1}
 */
export function parseCost(s = '') {
  const out = {generic: 0, pips: {}, x: 0, cmc: 0};
  const m = /^(\d*)([FTAEKCX]*)$/.exec(s);
  if (!m) throw new Error('Bad cost string: ' + JSON.stringify(s));
  out.generic = m[1] ? parseInt(m[1], 10) : 0;
  for (const ch of m[2]) {
    if (ch === 'X') out.x++;
    else out.pips[ch] = (out.pips[ch] || 0) + 1;
  }
  out.cmc = out.generic + Object.values(out.pips).reduce((a, b) => a + b, 0);
  return deepFreeze(out);
}

/**
 * Pure function. Colour letters used by a cost, in F T A E K order.
 *
 * @example costColors(parseCost('1TE')) // ['T', 'E']
 */
export function costColors(cost) {
  return COLORS.filter((c) => cost.pips[c]);
}

/**
 * Pure function. Applies an X value, a flat reduction and a flat increase to a parsed cost. The reduction takes
 * generic energy only and never goes below zero.
 *
 * @example applyCostMods(parseCost('3FF'), {x: 0, reduce: 2, add: 0}) // generic 1, two F
 */
export function applyCostMods(cost, {x = 0, reduce = 0, add = 0} = {}) {
  const generic = Math.max(0, cost.generic + x * cost.x + add - reduce);
  const pips = cost.pips;
  return {generic, pips, x: 0, cmc: generic + Object.values(pips).reduce((a, b) => a + b, 0)};
}

/**
 * Pure function. Cost as a short display string: "2FF", "X E".
 *
 * @example costString(parseCost('2FF')) // '2FF'
 */
export function costString(cost) {
  let s = cost.generic ? String(cost.generic) : '';
  s += 'X'.repeat(cost.x);
  for (const c of ENERGY) if (cost.pips[c]) s += c.repeat(cost.pips[c]);
  return s || '0';
}

/**
 * Pure function. Expands energy sources into one slot per energy they can make (a source that makes 2 energy
 * has two slots with the same oid and a single colour).
 *
 * @param {{oid: number, colors: string[], amount?: number}[]} sources
 * @returns {{oid: number, colors: string[]}[]}
 */
function slotsOf(sources) {
  const slots = [];
  for (const s of sources) {
    const n = s.amount || 1;
    if (n > 1 && s.colors.length !== 1) throw new Error('A source that makes more than one energy needs a single colour');
    for (let i = 0; i < n; i++) slots.push({oid: s.oid, colors: s.colors});
  }
  return slots.sort((a, b) => a.colors.length - b.colors.length);
}

/**
 * Pure function. Chooses how to pay `cost` from an energy pool and a list of sources. Coloured parts are matched
 * to sources by augmenting paths (so a two-colour source is never wasted on generic energy when avoidable), then
 * generic energy uses the least flexible sources first.
 *
 * @param {{generic: number, pips: Object<string, number>}} cost - already includes X and modifiers
 * @param {{oid: number, colors: string[], amount?: number}[]} sources
 * @param {Object<string, number>} pool - floating energy
 * @returns {null | {taps: {oid: number, color: string}[], pool: Object<string, number>}} null if unpayable
 * @example planPayment(parseCost('1F'), [{oid: 1, colors: ['F']}, {oid: 2, colors: ['T']}], {})
 *   // {taps: [{oid: 1, color: 'F'}, {oid: 2, color: 'T'}], pool: {}}
 */
export function planPayment(cost, sources, pool = {}) {
  const need = {...cost.pips};
  let generic = cost.generic;
  const used = {};
  for (const c of ENERGY) {
    const take = Math.min(pool[c] || 0, need[c] || 0);
    if (take) {
      used[c] = take;
      need[c] -= take;
    }
  }
  for (const c of ENERGY) {
    if (!generic) break;
    const take = Math.min((pool[c] || 0) - (used[c] || 0), generic);
    if (take > 0) {
      used[c] = (used[c] || 0) + take;
      generic -= take;
    }
  }
  const slots = slotsOf(sources);
  const pips = [];
  for (const c of ENERGY) for (let i = 0; i < (need[c] || 0); i++) pips.push(c);
  if (pips.length + generic > slots.length) return null;
  const slotFor = new Array(slots.length).fill(-1); // slot -> pip index
  const tryPip = (p, seen) => {
    for (let s = 0; s < slots.length; s++) {
      if (seen[s] || !slots[s].colors.includes(pips[p])) continue;
      seen[s] = true;
      if (slotFor[s] < 0 || tryPip(slotFor[s], seen)) {
        slotFor[s] = p;
        return true;
      }
    }
    return false;
  };
  for (let p = 0; p < pips.length; p++) if (!tryPip(p, new Array(slots.length).fill(false))) return null;
  const taps = [];
  let genericLeft = generic;
  for (let s = 0; s < slots.length; s++) {
    if (slotFor[s] >= 0) taps.push({oid: slots[s].oid, color: pips[slotFor[s]]});
    else if (genericLeft > 0) {
      taps.push({oid: slots[s].oid, color: slots[s].colors[0]});
      genericLeft--;
    }
  }
  if (genericLeft > 0) return null;
  return {taps, pool: used};
}

/**
 * Pure function. Largest X that can be paid for a cost with X in it (or -1 when even X = 0 is unpayable).
 *
 * @example maxX(parseCost('XE'), [{oid: 1, colors: ['E']}, {oid: 2, colors: ['E']}, {oid: 3, colors: ['K']}], {}) // 2
 */
export function maxX(cost, sources, pool = {}) {
  if (!planPayment(cost, sources, pool)) return -1;
  const total = slotsOf(sources).length + ENERGY.reduce((a, c) => a + (pool[c] || 0), 0);
  return Math.floor((total - cost.cmc) / Math.max(1, cost.x));
}
