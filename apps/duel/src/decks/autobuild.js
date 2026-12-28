import {MAX_COPIES} from './stats.js';

/**
 * Automatic deck building: picks a curve-aware set of cards in chosen colours. Used by the deck builder's "Fill" command
 * and as a fallback starter deck.
 */

/** Target number of non-spring cards at each cost (index = cost, last index = that cost and above). */
export const CURVE_TARGET = [1, 3, 6, 5, 4, 3, 2];
/** Share of the deck that is springs, as a number of 40. */
export const DEFAULT_SPRINGS = 17;
const COMMON_COPIES = 3;
const RARE_COPIES = 2;

/**
 * Pure function. A rough strength score for picking cards: stats per cost for creatures, a flat value for spells.
 *
 * @param {object} def - card definition
 * @returns {number}
 *
 * @example cardScore({type: 'creature', pow: 3, tou: 3, cmc: 3, kw: [], abilities: []}) // 6 / 4 + 0
 */
export function cardScore(def) {
  const rarityBonus = {common: 0, uncommon: 0.2, rare: 0.5, mythic: 0.8}[def.rarity] || 0;
  const abilityBonus = 0.25 * (def.kw.length + def.abilities.length);
  if (def.type === 'creature') return (def.pow + def.tou) / (def.cmc + 1) + abilityBonus + rarityBonus;
  return 1.1 + abilityBonus + rarityBonus;
}

/**
 * Pure function. Whether a card can be played with only the chosen colours.
 *
 * @example fitsColours({colors: ['F']}, ['F', 'T']) // true
 * @example fitsColours({colors: ['F', 'A']}, ['F', 'T']) // false
 */
export function fitsColours(def, colours) {
  return def.colors.every((c) => colours.includes(c));
}

/**
 * Pure function. Builds a 40-card deck: springs split by the colour weight of the chosen spells, and the best cards
 * for each point of the cost curve.
 *
 * @param {object[]} pool - card definitions (non-springs and basic springs)
 * @param {{colors: string[], size?: number, springs?: number}} options
 * @returns {string[]} card ids, with repeats
 *
 * @example autoBuild(pool, {colors: ['F', 'T']}).length // 40
 */
export function autoBuild(pool, {colors, size = 40, springs = DEFAULT_SPRINGS}) {
  const spells = pool.filter((d) => d.type !== 'spring' && d.colors.length > 0 && fitsColours(d, colors) && !d.token);
  const picked = [];
  const count = (id) => picked.filter((x) => x === id).length;
  const bucket = (d) => Math.min(d.cmc, CURVE_TARGET.length - 1);
  const need = size - springs;
  const ranked = spells.slice().sort((a, b) => cardScore(b) - cardScore(a));
  for (let round = 0; round < MAX_COPIES && picked.length < need; round++) {
    for (const d of ranked) {
      if (picked.length >= need) break;
      const cap = d.rarity === 'common' ? COMMON_COPIES : d.rarity === 'mythic' || d.rarity === 'rare' ? RARE_COPIES : COMMON_COPIES;
      const have = count(d.id);
      if (have > round || have >= Math.min(cap, MAX_COPIES)) continue;
      const inBucket = picked.filter((id) => bucket(pool.find((x) => x.id === id)) === bucket(d)).length;
      if (inBucket >= CURVE_TARGET[bucket(d)] * (1 + round / 2)) continue;
      picked.push(d.id);
    }
  }
  const weight = Object.fromEntries(colors.map((c) => [c, 0]));
  for (const id of picked) for (const c of pool.find((x) => x.id === id).colors) if (c in weight) weight[c]++;
  const total = Object.values(weight).reduce((a, b) => a + b, 0) || 1;
  const out = picked.slice();
  let given = 0;
  colors.forEach((c, i) => {
    const n = i === colors.length - 1 ? springs - given : Math.round((springs * weight[c]) / total);
    given += n;
    for (let k = 0; k < n; k++) out.push('spring_' + c);
  });
  return out;
}
