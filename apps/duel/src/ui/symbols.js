/**
 * Splits card text into plain text and mana symbols.
 */

const COLOUR_NAMES = {F: 'Frost', T: 'Tide', A: 'Abyss', E: 'Ember', K: 'Kelp', C: 'colourless'};

/**
 * Pure function. Splits `{...}` tokens out of a text.
 *
 * @param {string} text
 * @returns {{symbol: boolean, text: string, code?: string, generic?: boolean, tap?: boolean, label?: string}[]}
 *
 * @example parseSymbols('Pay {1}{F}.') // [{symbol: false, text: 'Pay '}, {symbol: true, text: '1', generic: true, label: '1 generic mana'}, {symbol: true, text: 'F', code: 'F', label: 'Frost mana'}, {symbol: false, text: '.'}]
 * @example parseSymbols('plain') // [{symbol: false, text: 'plain'}]
 */
export function parseSymbols(text) {
  const out = [];
  let last = 0;
  for (const m of text.matchAll(/\{([A-Z0-9]+)\}/g)) {
    if (m.index > last) out.push({symbol: false, text: text.slice(last, m.index)});
    const t = m[1];
    if (COLOUR_NAMES[t]) out.push({symbol: true, text: t, code: t, label: `${COLOUR_NAMES[t]} mana`});
    else if (t === 'TAP') out.push({symbol: true, text: 'tap', tap: true, label: 'tap'});
    else if (t === 'X') out.push({symbol: true, text: 'X', generic: true, label: 'X mana'});
    else out.push({symbol: true, text: t, generic: true, label: `${t} generic mana`});
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({symbol: false, text: text.slice(last)});
  return out;
}
