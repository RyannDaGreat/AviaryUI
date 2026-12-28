/**
 * Faction mana symbols and card-type icons. All drawn in a 24x24 box; glyphs use currentColor so CSS can tint them.
 * Faction symbols: Frost = snowflake, Tide = wave drop, Abyss = fanged eye, Ember = flame on a vent, Kelp = frond, colourless (C) = hollow diamond.
 */
import { FACTIONS } from './palette.js'
import { n, lighten, darken } from './kit.js'

const BOX = 24
const CENTER = BOX / 2
const BADGE_RADIUS = 11
const GLYPH_SCALE = 0.6
const SNOWFLAKE_ARMS = 6
const SNOWFLAKE_RADIUS = 9.5
const STROKE = 2

/**
 * Pure function. Path data for a six-armed snowflake centred in the 24 box, each arm with one pair of side twigs.
 *
 * @example snowflakePath().startsWith('M12,12L') // true
 */
function snowflakePath() {
  let d = ''
  for (let i = 0; i < SNOWFLAKE_ARMS; i++) {
    const a = (i / SNOWFLAKE_ARMS) * Math.PI * 2 - Math.PI / 2
    const cos = Math.cos(a)
    const sin = Math.sin(a)
    d += `M${CENTER},${CENTER}L${n(CENTER + cos * SNOWFLAKE_RADIUS)},${n(CENTER + sin * SNOWFLAKE_RADIUS)}`
    const bx = CENTER + cos * SNOWFLAKE_RADIUS * 0.62
    const by = CENTER + sin * SNOWFLAKE_RADIUS * 0.62
    for (const side of [-1, 1]) d += `M${n(bx)},${n(by)}L${n(bx + Math.cos(a + side * 0.9) * 3.4)},${n(by + Math.sin(a + side * 0.9) * 3.4)}`
  }
  return d
}

/**
 * Pure function. Stroked, unfilled path in currentColor.
 *
 * @example stroked('M0,0L5,5') // '<path d="M0,0L5,5" fill="none" stroke="currentColor" .../>'
 */
const stroked = (d) => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${STROKE}" stroke-linecap="round" stroke-linejoin="round"/>`
/**
 * Pure function. Filled path in currentColor (even-odd, so inner sub-paths cut holes).
 *
 * @example filled('M0,0L5,0L5,5Z') // '<path d="M0,0L5,0L5,5Z" fill="currentColor" fill-rule="evenodd"/>'
 */
const filled = (d) => `<path d="${d}" fill="currentColor" fill-rule="evenodd"/>`

/** Glyph markup (24 box, currentColor) per faction letter, plus 'C' for colourless. */
const GLYPHS = {
  F: stroked(snowflakePath()),
  T: stroked('M12,3C12,3 5,11 5,15.5A7,7 0 0 0 19,15.5C19,11 12,3 12,3Z') + stroked('M8.4,15.4q1.8,-2 3.6,0t3.6,0'),
  A: stroked('M2.5,11C6,4.5 18,4.5 21.5,11C18,17.5 6,17.5 2.5,11Z') + filled('M12,6.6C13.4,8.2 13.4,13.8 12,15.4C10.6,13.8 10.6,8.2 12,6.6Z') + filled('M8,16.2L9.4,21.5L11,16.6ZM16,16.2L14.6,21.5L13,16.6Z'),
  E: filled('M12,2C13.2,7 18.5,8.8 18.5,14.5A6.5,6.5 0 0 1 5.5,14.5C5.5,11.5 7.6,9.6 8.6,7.6C9.6,9.4 10.8,9.4 10.8,7.4C10.8,5.4 10.8,4 12,2Z') + stroked('M4.5,21.5H19.5'),
  K: stroked('M12,22C12,15 12,8 12,2') + filled('M12,18C7.5,17.6 5,14.6 5,12.6C9.4,12 12,14.6 12,18ZM12,18C16.5,17.6 19,14.6 19,12.6C14.6,12 12,14.6 12,18ZM12,12C8.4,11.6 6.6,9 6.6,7.2C10.2,6.8 12,9 12,12ZM12,12C15.6,11.6 17.4,9 17.4,7.2C13.8,6.8 12,9 12,12Z'),
  C: stroked('M12,3L21,12L12,21L3,12Z'),
  N: stroked('M12,3L21,12L12,21L3,12Z'),
}

/** Type icon path data (24 box, filled with evenodd so holes cut out): penguin, drop, bolt, scroll, sparkle, gem. */
const TYPE_ICONS = {
  creature: 'M12,2C9.5,2 8.2,3.8 8.2,6C8.2,7.2 8.6,8 9,8.6C6.8,10.5 5.6,13.4 6,17C6.3,19.6 8,21.4 10,21.8L10,22H14L14,21.8C16,21.4 17.7,19.6 18,17C18.4,13.4 17.2,10.5 15,8.6C15.4,8 15.8,7.2 15.8,6C15.8,3.8 14.5,2 12,2ZM12,10.5C10.2,10.5 9.2,12.6 9.2,15.2C9.2,17.6 10.4,19.4 12,19.4C13.6,19.4 14.8,17.6 14.8,15.2C14.8,12.6 13.8,10.5 12,10.5ZM10.6,4.4A0.9,0.9 0 1 0 10.61,4.4ZM15.6,5.2L20,6.4L15.6,7.6ZM6.4,11.5L2.6,16.4L5.8,17ZM17.6,11.5L21.4,16.4L18.2,17Z',
  spring: 'M12,2C12,2 5,10 5,15A7,7 0 0 0 19,15C19,10 12,2 12,2ZM8.6,15.2A3.4,3.4 0 0 0 12,18.6L12,17A1.8,1.8 0 0 1 10.2,15.2Z',
  instant: 'M13.5,2L5,13.2H11L9.6,22L19,10H13Z',
  ritual: 'M3,5C7,4 10,5 12,7C14,5 17,4 21,5V19C17,18 14,19 12,21C10,19 7,18 3,19ZM11.3,9.5V17.6C9.8,16.7 7.4,16.2 4.8,16.4V7.2C7.4,7 9.8,7.6 11.3,9.5Z',
  enchantment: 'M12,2L14.6,9.4L22,12L14.6,14.6L12,22L9.4,14.6L2,12L9.4,9.4Z',
  relic: 'M7,3H17L22,9L12,22L2,9ZM7.6,9L12,17.6L16.4,9Z',
}

/**
 * Pure function. Path data of a card type's icon in a 24x24 box (fill with currentColor, fill-rule evenodd).
 *
 * @param {string} type - creature | spring | instant | ritual | enchantment | relic
 * @returns {string} path data; creature icon for unknown types
 *
 * @example typeIconPath('instant') // 'M13.5,2L5,13.2H11L9.6,22L19,10H13Z'
 */
export function typeIconPath(type) {
  return TYPE_ICONS[type] || TYPE_ICONS.creature
}

/**
 * Pure function. Small monochrome type icon as an <svg> string using currentColor.
 *
 * @param {string} type
 * @param {number} size - pixel size (default 16)
 * @returns {string} svg markup
 *
 * @example typeIcon('relic', 20) // '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M7,3H17..." fill-rule="evenodd"/></svg>'
 */
export function typeIcon(type, size = 16) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${BOX} ${BOX}" width="${size}" height="${size}" fill="currentColor" aria-hidden="true"><path d="${typeIconPath(type)}" fill-rule="evenodd"/></svg>`
}

/**
 * Pure function. Glyph markup (currentColor, 24 box) of a faction symbol, for embedding in other art.
 *
 * @example symbolGlyph('F') // '<path d="M12,12L..." fill="none" stroke="currentColor" .../>'
 */
export function symbolGlyph(code) {
  return GLYPHS[code] || GLYPHS.C
}

/**
 * Pure function. Round mana-symbol badge for a faction: faction-coloured disc, rim, highlight and the glyph.
 * 'C' gives the colourless symbol: a grey disc with a hollow diamond. The UI draws numbered generic mana itself.
 *
 * @param {string} code - F | T | A | E | K | C (N is treated as C)
 * @param {number} size - pixel size (default 20)
 * @returns {string} svg markup
 *
 * @example symbolSvg('E', 24).startsWith('<svg') // true
 * @example symbolSvg('C', 16).includes('M12,3L21,12L12,21L3,12Z') // true
 */
export function symbolSvg(code, size = 20) {
  const f = FACTIONS[code]
  const c = f ? f.colors : { dark: '#3a3d44', mid: '#7a7e88', light: '#e8e8ee' }
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${BOX} ${BOX}" width="${size}" height="${size}" role="img" aria-label="${f ? f.name : 'Colourless'}">` +
    `<circle cx="${CENTER}" cy="${CENTER}" r="${BADGE_RADIUS}" fill="${c.mid}" stroke="${c.dark}" stroke-width="1.4"/>` +
    `<path d="M3.6,10.5A9,9 0 0 1 20.4,10.5C16,7.2 8,7.2 3.6,10.5Z" fill="#ffffff" opacity=".28"/>` +
    `<circle cx="${CENTER}" cy="${CENTER}" r="${BADGE_RADIUS - 1.4}" fill="none" stroke="${lighten(c.light, 0.3)}" stroke-width=".8" opacity=".7"/>` +
    `<g color="${darken(c.dark, 0.2)}" transform="translate(${n(CENTER * (1 - GLYPH_SCALE) + 0.4)} ${n(CENTER * (1 - GLYPH_SCALE) + 0.9)}) scale(${GLYPH_SCALE})" opacity=".55">${symbolGlyph(code)}</g>` +
    `<g color="${lighten(c.light, 0.55)}" transform="translate(${n(CENTER * (1 - GLYPH_SCALE))} ${n(CENTER * (1 - GLYPH_SCALE))}) scale(${GLYPH_SCALE})">${symbolGlyph(code)}</g>` +
    `</svg>`
  )
}
