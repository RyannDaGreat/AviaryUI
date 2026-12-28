// Document design: bundled fonts, style sets (a whole document's look) and the paragraph styles a user picks from.

/** Bundled document fonts (main.js imports their files). `css` is the font-family value written into the document. */
export const FONTS = [
  {label: 'Source Serif', css: "'Source Serif 4 Variable', serif", kind: 'serif'},
  {label: 'EB Garamond', css: "'EB Garamond Variable', serif", kind: 'serif'},
  {label: 'Lora', css: "'Lora Variable', serif", kind: 'serif'},
  {label: 'Merriweather', css: "'Merriweather Variable', serif", kind: 'serif'},
  {label: 'Crimson Pro', css: "'Crimson Pro Variable', serif", kind: 'serif'},
  {label: 'Libre Baskerville', css: "'Libre Baskerville', serif", kind: 'serif'},
  {label: 'Playfair Display', css: "'Playfair Display Variable', serif", kind: 'display'},
  {label: 'Inter', css: "'Inter Variable', sans-serif", kind: 'sans'},
  {label: 'Open Sans', css: "'Open Sans Variable', sans-serif", kind: 'sans'},
  {label: 'Work Sans', css: "'Work Sans Variable', sans-serif", kind: 'sans'},
  {label: 'Libre Franklin', css: "'Libre Franklin Variable', sans-serif", kind: 'sans'},
  {label: 'Courier Prime', css: "'Courier Prime', monospace", kind: 'mono'},
  {label: 'JetBrains Mono', css: "'JetBrains Mono Variable', monospace", kind: 'mono'},
  {label: 'System serif', css: 'serif', kind: 'generic'},
  {label: 'System sans', css: 'sans-serif', kind: 'generic'},
];

/** Font sizes offered in the size menu, in points (any other size can be typed). */
export const FONT_SIZES = [8, 9, 10, 10.5, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36, 48, 60, 72];

/** Line spacing choices: multiples of the font's line. */
export const LINE_SPACINGS = [1, 1.15, 1.5, 2, 2.5, 3];

/**
 * Style sets. Each is a whole document design: faces, sizes, spacing and ink. Values become CSS custom properties on the
 * page (styleSetVars), which docstyles.css reads; paragraphs and text can still override them one by one.
 */
export const STYLE_SETS = [
  {id: 'classic', label: 'Classic', body: FONTS[0].css, heading: FONTS[0].css, size: 11, line: 1.45, after: 8, indent: 0, ink: '#1f2328', headingInk: '#1e3a5f', accent: '#2f5fb8', headingWeight: 650, headingCase: 'none', headingTracking: '0'},
  {id: 'modern', label: 'Modern', body: FONTS[7].css, heading: FONTS[7].css, size: 10.5, line: 1.5, after: 8, indent: 0, ink: '#1c1f24', headingInk: '#14181f', accent: '#3a63d8', headingWeight: 700, headingCase: 'none', headingTracking: '-0.01em'},
  {id: 'elegant', label: 'Elegant', body: FONTS[1].css, heading: FONTS[6].css, size: 12.5, line: 1.4, after: 6, indent: 0, ink: '#2a2420', headingInk: '#4a2c1d', accent: '#8a4b2a', headingWeight: 500, headingCase: 'none', headingTracking: '0'},
  {id: 'report', label: 'Report', body: FONTS[3].css, heading: FONTS[10].css, size: 10, line: 1.6, after: 8, indent: 0, ink: '#20242a', headingInk: '#0f4c5c', accent: '#0f7c8c', headingWeight: 700, headingCase: 'none', headingTracking: '0'},
  {id: 'manuscript', label: 'Manuscript', body: FONTS[11].css, heading: FONTS[11].css, size: 12, line: 2, after: 0, indent: 0.5, ink: '#111111', headingInk: '#111111', accent: '#111111', headingWeight: 700, headingCase: 'none', headingTracking: '0'},
  {id: 'book', label: 'Book', body: FONTS[4].css, heading: FONTS[4].css, size: 12, line: 1.42, after: 0, indent: 0.3, ink: '#201c18', headingInk: '#201c18', accent: '#6b4e2e', headingWeight: 500, headingCase: 'uppercase', headingTracking: '0.12em'},
  {id: 'crisp', label: 'Crisp', body: FONTS[9].css, heading: FONTS[9].css, size: 10.5, line: 1.45, after: 6, indent: 0, ink: '#1d232b', headingInk: '#1d232b', accent: '#0d7a5f', headingWeight: 650, headingCase: 'none', headingTracking: '0'},
];

/**
 * Pure function. CSS custom properties for a style set, as an inline style string for the page stack.
 *
 * @example styleSetVars(STYLE_SETS[0]).startsWith("--d-body: 'Source Serif 4 Variable', serif;") // true
 * @example styleSetVars(STYLE_SETS[4]).includes('--d-indent: 0.5in;') // true
 */
export function styleSetVars(set) {
  return [`--d-body: ${set.body}`, `--d-heading: ${set.heading}`, `--d-size: ${set.size}pt`, `--d-line: ${set.line}`, `--d-after: ${set.after}pt`,
    `--d-indent: ${set.indent}in`, `--d-ink: ${set.ink}`, `--d-heading-ink: ${set.headingInk}`, `--d-accent: ${set.accent}`,
    `--d-heading-weight: ${set.headingWeight}`, `--d-heading-case: ${set.headingCase}`, `--d-heading-tracking: ${set.headingTracking}`].join('; ') + ';';
}

/**
 * Pure function. The style set with this id, falling back to Classic for an unknown id (a file from a newer version).
 *
 * @example styleSet('modern').label // 'Modern'
 * @example styleSet('nope').id // 'classic'
 */
export function styleSet(id) {
  return STYLE_SETS.find(set => set.id === id) ?? STYLE_SETS[0];
}

/**
 * Paragraph styles in the Styles menu. `node` and `attrs` say how each is stored: headings are heading nodes (the outline
 * and the table of contents read them), the rest are paragraph attributes or block nodes.
 */
export const PARAGRAPH_STYLES = [
  {id: 'normal', label: 'Normal', node: 'paragraph', attrs: {pstyle: null}, shortcut: 'Ctrl+Alt+0'},
  {id: 'title', label: 'Title', node: 'paragraph', attrs: {pstyle: 'title'}},
  {id: 'subtitle', label: 'Subtitle', node: 'paragraph', attrs: {pstyle: 'subtitle'}},
  {id: 'h1', label: 'Heading 1', node: 'heading', attrs: {level: 1}, shortcut: 'Ctrl+Alt+1'},
  {id: 'h2', label: 'Heading 2', node: 'heading', attrs: {level: 2}, shortcut: 'Ctrl+Alt+2'},
  {id: 'h3', label: 'Heading 3', node: 'heading', attrs: {level: 3}, shortcut: 'Ctrl+Alt+3'},
  {id: 'h4', label: 'Heading 4', node: 'heading', attrs: {level: 4}, shortcut: 'Ctrl+Alt+4'},
  {id: 'quote', label: 'Quote', node: 'blockquote', attrs: {}},
  {id: 'code', label: 'Code', node: 'codeBlock', attrs: {}},
  {id: 'caption', label: 'Caption', node: 'paragraph', attrs: {pstyle: 'caption'}},
  {id: 'small', label: 'Small print', node: 'paragraph', attrs: {pstyle: 'small'}},
];

/**
 * Pure function. Id of the paragraph style for a block node and whether it sits in a blockquote.
 *
 * @example paragraphStyleId({type: {name: 'heading'}, attrs: {level: 2}}, false) // 'h2'
 * @example paragraphStyleId({type: {name: 'paragraph'}, attrs: {pstyle: 'title'}}, false) // 'title'
 * @example paragraphStyleId({type: {name: 'paragraph'}, attrs: {pstyle: null}}, true) // 'quote'
 */
export function paragraphStyleId(node, inQuote) {
  if (node.type.name === 'heading') return `h${node.attrs.level}`;
  if (node.type.name === 'codeBlock') return 'code';
  if (inQuote) return 'quote';
  return node.attrs.pstyle ?? 'normal';
}
