/**
 * Faction colours for card art. These are art colours (not UI chrome), so they are exempt from the UI token rule.
 * `hue` is the faction's HSL hue in degrees (for UI code that wants to derive tints); `colors` are the art swatches:
 * dark = deepest shadow, mid = body colour, light = highlight / rim light, accent = glowing detail.
 */
export const FACTIONS = {
  F: { name: 'Frost', letter: 'F', hue: 200, colors: { dark: '#17406b', mid: '#5fb0dc', light: '#eaf8ff', accent: '#8ff3ff' } },
  T: { name: 'Tide', letter: 'T', hue: 214, colors: { dark: '#07264a', mid: '#1b78b8', light: '#7fd8e8', accent: '#2fe6c6' } },
  A: { name: 'Abyss', letter: 'A', hue: 275, colors: { dark: '#0c0518', mid: '#4a2a82', light: '#b58af5', accent: '#f04fe0' } },
  E: { name: 'Ember', letter: 'E', hue: 14, colors: { dark: '#2b0a05', mid: '#c93a12', light: '#ffb347', accent: '#ffe27a' } },
  K: { name: 'Kelp', letter: 'K', hue: 120, colors: { dark: '#052a1c', mid: '#2f9140', light: '#bff270', accent: '#e4ff5c' } },
  N: { name: 'Neutral', letter: 'N', hue: 40, colors: { dark: '#24262b', mid: '#7c7a72', light: '#ddd3b8', accent: '#e2b44c' } },
}

/**
 * Pure function. Palette for a faction letter; unknown or missing codes give the neutral palette.
 *
 * @param {string} code - 'F' | 'T' | 'A' | 'E' | 'K' | 'N'
 * @returns {{name:string, letter:string, hue:number, colors:{dark:string, mid:string, light:string, accent:string}}}
 *
 * @example factionPalette('E').colors.mid // '#c93a12'
 * @example factionPalette('?').name // 'Neutral'
 */
export function factionPalette(code) {
  return FACTIONS[code] || FACTIONS.N
}
