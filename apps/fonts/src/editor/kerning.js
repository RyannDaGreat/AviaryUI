/**
 * Kerning of a parsed opentype.js font as a plain pair list, and kerning keys.
 * opentype.js reads kerning from GPOS (`kern` feature, pair adjustment lookups) or the legacy `kern` table. Class based
 * GPOS kerning is expanded into explicit pairs, so the editor can show and edit every pair and the exporter can write them all.
 */

/** Pure function. Key of a kerning pair in the project: left and right glyph names. @example kernKey("A", "V") // "A|V" */
export const kernKey = (left, right) => `${left}|${right}`;

/** Pure function. Inverse of `kernKey`. @example splitKernKey("A|V") // ["A", "V"] */
export const splitKernKey = key => key.split("|");

/**
 * Query. Every non-zero kerning pair of a parsed font, as `{ "<left name>|<right name>": value }` (font units).
 * GPOS pair positioning is read through the font's own `getKerningValue`, so the first matching lookup wins exactly as
 * when the font is used; for class based subtables the right glyph is every glyph that has a character (a glyph without
 * one can only be reached through a substitution) so very large fonts stay quick.
 *
 * @param {object} font - opentype.js Font
 * @param {string[]} names - Glyph names by glyph index (the editor's unique names)
 * @returns {Object<string, number>}
 */
export function extractKerning(font, names) {
  const pairs = {};
  /** Command. Records a pair under its glyph names (mutates `pairs`); zero values are not stored. */
  const put = (left, right, value) => { if (value) pairs[kernKey(names[left], names[right])] = value; };
  const lookups = font.position?.defaultKerningTables;
  if (lookups?.length) {
    const position = font.position;
    const typable = [];
    for (let i = 0; i < font.glyphs.length; i++) if (font.glyphs.get(i).unicodes?.length) typable.push(i);
    const lefts = new Map();  // left glyph index -> Set of right glyph indices (null = every typable glyph)
    for (const lookup of lookups) for (const subtable of lookup.subtables) {
      for (const left of position.expandCoverage(subtable.coverage)) {
        if (subtable.posFormat === 2) lefts.set(left, null);
        else if (lefts.get(left) !== null) {
          const set = lefts.get(left) ?? new Set();
          const pairSet = subtable.pairSets[position.getCoverageIndex(subtable.coverage, left)];
          for (const pair of pairSet) set.add(pair.secondGlyph);
          lefts.set(left, set);
        }
      }
    }
    for (const [left, rights] of lefts) for (const right of rights ?? typable) put(left, right, position.getKerningValue(lookups, left, right));
  } else {
    for (const [key, value] of Object.entries(font.kerningPairs ?? {})) { const [left, right] = key.split(",").map(Number); put(left, right, value); }
  }
  return pairs;
}
