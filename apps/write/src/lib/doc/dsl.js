// A small builder for document JSON (the ProseMirror JSON the editor loads), so the demo documents read like the pages
// they make. Inline helpers return text nodes; block helpers return blocks; `doc` assembles the whole document.
import {DEFAULT_DOC_ATTRS} from '../editor/document.js';

/** Inline children: a string is plain text, an object is already a node. */
const inline = children => children.flat().filter(child => child !== '' && child != null).map(child => typeof child === 'string' ? {type: 'text', text: child} : child);

/**
 * Pure function. Adds a mark to every text node of some inline content.
 *
 * @example mark({type: 'bold'}, 'Hi') // [{type: 'text', text: 'Hi', marks: [{type: 'bold'}]}]
 */
const mark = (markSpec, ...children) => inline(children).map(node => node.type === 'text' ? {...node, marks: [...(node.marks ?? []), markSpec]} : node);

/** Bold text. @example b('Total') */
export const b = (...children) => mark({type: 'bold'}, ...children);
/** Italic text. @example i('Moby-Dick') */
export const i = (...children) => mark({type: 'italic'}, ...children);
/** Underlined text. */
export const u = (...children) => mark({type: 'underline'}, ...children);
/** Struck-through text. */
export const s = (...children) => mark({type: 'strike'}, ...children);
/** Inline code. */
export const code = (...children) => mark({type: 'code'}, ...children);
/** Small capitals. */
export const smallcaps = (...children) => mark({type: 'smallCaps'}, ...children);
/** Superscript text. */
export const sup = (...children) => mark({type: 'superscript'}, ...children);
/** Subscript text. */
export const sub = (...children) => mark({type: 'subscript'}, ...children);
/** A hyperlink. @example link('Penguin Suite', 'https://example.org') */
export const link = (href, ...children) => mark({type: 'link', attrs: {href}}, ...children);
/** Text in a colour, a font family (CSS value) or a size (e.g. '14pt'): any of the three. @example style({color: '#b3261e'}, 'Warning') */
export const style = ({color, fontFamily, fontSize}, ...children) =>
  mark({type: 'textStyle', attrs: {color: color ?? null, fontFamily: fontFamily ?? null, fontSize: fontSize ?? null}}, ...children);
/** Highlighted text. @example highlight('#fff176', 'key point') */
export const highlight = (color, ...children) => mark({type: 'highlight', attrs: {color}}, ...children);
/** A hard line break inside a paragraph. */
export const br = () => ({type: 'hardBreak'});

let footnoteCount = 0;
/**
 * Command (counts). A footnote reference whose text sits at the foot of the page that holds it.
 *
 * @example fn('Lamb, 2019, p. 44.') // {type: 'footnote', attrs: {id: 'fn1', text: 'Lamb, 2019, p. 44.'}}
 */
export const fn = text => ({type: 'footnote', attrs: {id: `fn${++footnoteCount}`, text}});

/**
 * Block options common to paragraphs and headings: align ('left'|'center'|'right'|'justify'), indent (inches), first-line
 * indent (inches), line height, space before and after (pt), page break before.
 */
const blockAttrs = ({align, indent, first, line, before, after, pageBreak, pstyle, dropCap} = {}) => ({
  ...(align && {textAlign: align}), ...(indent != null && {marginLeft: indent}), ...(first != null && {textIndent: first}), ...(line != null && {lineHeight: line}),
  ...(before != null && {marginTop: before}), ...(after != null && {marginBottom: after}), ...(pageBreak && {pageBreakBefore: true}),
  ...(pstyle && {pstyle}), ...(dropCap && {dropCap: true}),
});

/** A paragraph. @example p('Dear Ms. Okafor,') */
export const p = (...children) => ({type: 'paragraph', content: inline(children)});
/** A paragraph with options (see blockAttrs). @example pa({align: 'center', after: 0}, 'Page 1') */
export const pa = (options, ...children) => ({type: 'paragraph', attrs: blockAttrs(options), content: inline(children)});
/** A heading of level 1 to 4. */
export const h = (level, ...children) => ({type: 'heading', attrs: {level}, content: inline(children)});
/** Options on a heading. @example ha(1, {pageBreak: true}, 'Chapter Two') */
export const ha = (level, options, ...children) => ({type: 'heading', attrs: {level, ...blockAttrs(options)}, content: inline(children)});
/** The document title (a paragraph in the Title style). */
export const title = (...children) => pa({pstyle: 'title'}, ...children);
/** A subtitle. */
export const subtitle = (...children) => pa({pstyle: 'subtitle'}, ...children);
/** A figure caption. */
export const caption = (...children) => pa({pstyle: 'caption'}, ...children);
/** Small print. */
export const small = (...children) => pa({pstyle: 'small'}, ...children);
/** A block quotation of one or more paragraphs. @example quote(p('To be, or not to be.')) */
export const quote = (...blocks) => ({type: 'blockquote', content: blocks.map(block => typeof block === 'string' ? p(block) : block)});
/** A code block. */
export const codeBlock = text => ({type: 'codeBlock', content: [{type: 'text', text}]});
/** A horizontal rule. */
export const rule = () => ({type: 'horizontalRule'});
/** A hard page break. */
export const pageBreak = () => ({type: 'pageBreak'});
/** A table of contents built from the headings down to `depth`. */
export const toc = (title = 'Contents', depth = 2) => ({type: 'tableOfContents', attrs: {title, depth}});

/** Pure function. A list item holding one block (a string becomes a paragraph). @example item('Milk') // {type: 'listItem', content: [paragraph]} */
const item = block => ({type: 'listItem', content: [typeof block === 'string' ? p(block) : block]});
/** A bulleted list; each entry is a string, a paragraph, or an array [paragraph, nested list]. */
export const ul = (...entries) => ({type: 'bulletList', content: entries.map(entry => Array.isArray(entry) ? {type: 'listItem', content: entry.map(x => typeof x === 'string' ? p(x) : x)} : item(entry))});
/** A numbered list. */
export const ol = (...entries) => ({...ul(...entries), type: 'orderedList', attrs: {start: 1, type: null}});
/** A checklist of [done, text] pairs. */
export const tasks = (...entries) => ({type: 'taskList', content: entries.map(([checked, text]) => ({type: 'taskItem', attrs: {checked}, content: [p(text)]}))});

/**
 * Pure function. A table from rows of cells (a string, inline content array or a block). The first row is a header row
 * when `header` is true. Options: tstyle ('grid'|'plain'|'striped'|'accent'), align (per column: 'left'|'right'|'center').
 *
 * @example table([['Item', 'Cost'], ['Paper', '$4']], {header: true, align: [null, 'right']})
 */
export function table(rows, {header = true, tstyle = 'grid', align = []} = {}) {
  /** Pure function. One table cell for a value (string, inline pieces, or nothing) at a row and column. */
  const cell = (value, row, column) => {
    const content = typeof value === 'string' ? [{type: 'text', text: value}] : Array.isArray(value) ? inline(value) : [];
    const paragraph = {type: 'paragraph', ...(align[column] && {attrs: {textAlign: align[column]}}), content};
    return {type: header && row === 0 ? 'tableHeader' : 'tableCell', attrs: {colspan: 1, rowspan: 1}, content: [paragraph]};
  };
  return {type: 'table', attrs: {tstyle}, content: rows.map((cells, row) => ({type: 'tableRow', content: cells.map((value, column) => cell(value, row, column))}))};
}

/**
 * Pure function. A picture from SVG markup (a figure drawn in code), stored as a data URI so the document is one file.
 *
 * Args:
 *   svg (string): complete <svg ...> markup with a viewBox
 *   options: {width: px on the page (default 480), wrap: 'block'|'inline'|'left'|'right', align: 'left'|'center'|'right', alt}
 *
 * @example picture('<svg viewBox="0 0 10 10"/>', {alt: 'Empty', width: 200}).attrs.src.startsWith('data:image/svg+xml')
 */
export const picture = (svg, {width = 480, wrap = 'block', align = 'center', alt = ''} = {}) =>
  ({type: 'paragraph', content: [{type: 'image', attrs: {src: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`, alt, title: null, width, wrap, align}}]});

/**
 * Pure function. A whole document: settings (title, author, page, header, footer, styleSet, differentFirst) and blocks.
 *
 * @example doc({title: 'Notes', styleSet: 'modern'}, h(1, 'Notes'), p('First line.'))
 */
export function doc(settings, ...blocks) {
  return {type: 'doc', attrs: {...DEFAULT_DOC_ATTRS, ...settings}, content: blocks};
}
