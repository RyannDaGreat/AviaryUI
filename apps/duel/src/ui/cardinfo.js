/**
 * Short texts about a card for the interface.
 */

const TYPE_NAMES = {creature: 'Creature', spring: 'Spring', instant: 'Instant', ritual: 'Ritual', enchantment: 'Enchantment', relic: 'Relic'};

/**
 * Pure function. The type line of a card: type, then subtypes after a dash.
 *
 * @param {{type: string, subtypes?: string[], basic?: boolean, token?: boolean}} def
 * @returns {string}
 *
 * @example typeLine({type: 'creature', subtypes: ['Penguin', 'Knight']}) // 'Creature - Penguin Knight'
 * @example typeLine({type: 'spring', basic: true}) // 'Basic Spring'
 * @example typeLine({type: 'creature', subtypes: ['Chick'], token: true}) // 'Token Creature - Chick'
 */
export function typeLine(def) {
  const base = (def.basic ? 'Basic ' : def.token ? 'Token ' : '') + TYPE_NAMES[def.type];
  return def.subtypes && def.subtypes.length ? `${base} - ${def.subtypes.join(' ')}` : base;
}

/**
 * Pure function. Capitalised rarity word.
 *
 * @example rarityName('rare') // 'Rare'
 */
export function rarityName(rarity) {
  return rarity.charAt(0).toUpperCase() + rarity.slice(1);
}

/**
 * Pure function. English list: "a, b and c".
 *
 * @example listWords(['a', 'b', 'c']) // 'a, b and c'
 * @example listWords(['a']) // 'a'
 */
export function listWords(items) {
  return items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;
}
