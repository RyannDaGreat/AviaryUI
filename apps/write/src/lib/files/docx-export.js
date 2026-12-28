// Export to Word (.docx) with the docx library: the editor's document JSON becomes paragraphs, tables, pictures,
// footnotes, comments, tracked changes, headers and footers, page size and margins. Fonts map to ones Word has.
import {
  Document, Packer, Paragraph, TextRun, ImageRun, Table, TableRow, TableCell, ExternalHyperlink, FootnoteReferenceRun, Header, Footer, PageNumber,
  PageBreak, AlignmentType, HeadingLevel, TabStopType, LeaderType, WidthType, BorderStyle, ShadingType, LevelFormat, Tab, CommentRangeStart, CommentRangeEnd,
  CommentReference, InsertedTextRun, DeletedTextRun, PageOrientation, VerticalAlign, TextWrappingType, TextWrappingSide, HorizontalPositionRelativeFrom,
  HorizontalPositionAlign, VerticalPositionRelativeFrom, LineRuleType,
} from 'docx';
import {FONTS, styleSet} from '../doc/styles.js';
import {PX_PER_INCH, fillFields} from '../doc/page.js';

const TWIPS_PER_INCH = 1440;
const TWIPS_PER_PT = 20;
const HALF_POINTS_PER_PT = 2;
const SINGLE_LINE_TWIPS = 240;  // a line spacing of 240 is "single" for the AUTO rule; others are multiples of it
const HEADING_SCALE = {1: 2, 2: 1.5, 3: 1.22, 4: 1};  // multiples of body size, as in app.css
const HEADING_SPACE = {1: [1.4, 0.6], 2: [1.2, 0.5], 3: [1, 0.4], 4: [0.9, 0.3]};  // [before, after] in body-size multiples
const LIST_LEVELS = 9;  // Word's own limit of list nesting
const LIST_INDENT_TWIPS = 720;  // half an inch per level
const HANGING_TWIPS = 360;
const QUOTE_INDENT_TWIPS = 576;
const RULE_COLOUR = 'C9CED6';
const CODE_FILL = 'F5F6F8';
const IMAGE_SCALE = 2;  // vector figures are rasterised at twice their page size, so they stay sharp when printed
const TASK_DONE = '\u2611 ', TASK_OPEN = '\u2610 ';

/** Word fonts standing in for the bundled web fonts. */
const WORD_FONT = {'EB Garamond': 'Garamond', 'Courier Prime': 'Courier New', 'JetBrains Mono': 'Consolas'};
const WORD_FONT_BY_KIND = {serif: 'Georgia', display: 'Georgia', sans: 'Arial', mono: 'Courier New', generic: 'Times New Roman'};

/**
 * Pure function. The Word font for a CSS font-family value (a bundled font maps to a similar one Word has).
 *
 * @example wordFont("'Inter Variable', sans-serif") // 'Arial'
 * @example wordFont("'EB Garamond Variable', serif") // 'Garamond'
 * @example wordFont(null) // null
 */
export function wordFont(css) {
  if (!css) return null;
  const font = FONTS.find(entry => entry.css === css);
  return font ? WORD_FONT[font.label] ?? WORD_FONT_BY_KIND[font.kind] : css.split(',')[0].replace(/["']/g, '').trim();
}

/** Pure function. A CSS colour (#rrggbb) as the six hex digits docx wants. @example hex('#1E3A5F') // '1E3A5F' */
const hex = colour => colour?.replace('#', '').toUpperCase().slice(0, 6);

/**
 * Pure function. docx font size (half points) from a CSS size such as '14pt' or '16px'; null when absent.
 *
 * @example halfPoints('14pt') // 28
 * @example halfPoints('16px') // 24
 */
export function halfPoints(size) {
  const match = /^([\d.]+)(pt|px)$/.exec(size ?? '');
  return match ? Math.round(Number(match[1]) * (match[2] === 'px' ? 72 / PX_PER_INCH : 1) * HALF_POINTS_PER_PT) : null;
}

/**
 * Pure function. Splits a header/footer template into text and page-field pieces.
 *
 * @example templateParts('Page {page} of {pages}') // ['Page ', {field: 'page'}, ' of ', {field: 'pages'}]
 */
export function templateParts(template) {
  return (template ?? '').split(/(\{page\}|\{pages\})/).filter(Boolean).map(piece => piece === '{page}' ? {field: 'page'} : piece === '{pages}' ? {field: 'pages'} : piece);
}

/** Query. Decodes an image's pixels: loads it and draws it to a canvas, returns PNG bytes and the natural size. */
async function rasterize(src, targetWidth) {
  const image = await new Promise((resolve, reject) => {
    const element = new Image();
    element.onload = () => resolve(element);
    element.onerror = () => reject(new Error('A picture in the document could not be read'));
    element.src = src;
  });
  const naturalWidth = image.naturalWidth || targetWidth, naturalHeight = image.naturalHeight || targetWidth;
  const scale = src.startsWith('data:image/svg') ? (targetWidth * IMAGE_SCALE) / naturalWidth : 1;
  const canvas = Object.assign(document.createElement('canvas'), {width: Math.round(naturalWidth * scale), height: Math.round(naturalHeight * scale)});
  canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
  return {data: new Uint8Array(await blob.arrayBuffer()), aspect: naturalHeight / naturalWidth};
}

/**
 * Command (async; loads pictures). Builds the .docx file for a document.
 *
 * Args:
 *   json: the document JSON (editor.getJSON())
 *   options: {headingPages: Map of heading position → page number (1-based), for the table of contents}
 *
 * Returns:
 *   Blob of the .docx file
 */
export async function docToDocx(json, {headingPages = new Map()} = {}) {
  const attrs = json.attrs;
  const set = styleSet(attrs.styleSet);
  const bodyFont = wordFont(set.body), headingFont = wordFont(set.heading);
  const page = attrs.page;
  const landscape = page.orientation === 'landscape';
  const contentTwips = Math.round((page.width - page.margins.left - page.margins.right) * TWIPS_PER_INCH);  // portrait width; landscape swaps below
  const contentWidth = landscape ? Math.round((page.height - page.margins.left - page.margins.right) * TWIPS_PER_INCH) : contentTwips;
  const footnotes = {}, comments = [];
  let footnoteCount = 0, changeCount = 0, listCount = 0;
  const commentIds = new Map();
  const threads = new Map((attrs.comments ?? []).map(thread => [thread.id, thread]));

  /** Command. Text runs for a block's inline content. */
  async function inlineRuns(content = [], base = {}) {
    const runs = [];
    const open = new Set();
    const closeComments = nodeComments => {
      for (const id of [...open]) if (!nodeComments.has(id)) { open.delete(id); runs.push(new CommentRangeEnd(commentIds.get(id)), new TextRun({children: [new CommentReference(commentIds.get(id))]})); }
    };
    for (const node of content) {
      const nodeMarks = node.marks ?? [];
      const nodeComments = new Set(nodeMarks.filter(mark => mark.type === 'comment').map(mark => mark.attrs.id));
      closeComments(nodeComments);
      for (const id of nodeComments) {
        if (open.has(id) || !threads.has(id)) continue;
        if (!commentIds.has(id)) {
          const thread = threads.get(id), numeric = comments.length;
          commentIds.set(id, numeric);
          comments.push({id: numeric, author: thread.author || 'Reviewer', date: new Date(thread.date), children: [new Paragraph({children: [new TextRun(thread.text)]}),
            ...thread.replies.map(reply => new Paragraph({children: [new TextRun(`${reply.author}: ${reply.text}`)]}))]});
        }
        open.add(id);
        runs.push(new CommentRangeStart(commentIds.get(id)));
      }
      if (node.type === 'hardBreak') runs.push(new TextRun({break: 1}));
      else if (node.type === 'footnote') {
        footnotes[++footnoteCount] = {children: [new Paragraph({children: [new TextRun({text: node.attrs.text, size: Math.round(set.size * 0.8 * HALF_POINTS_PER_PT)})]})]};
        runs.push(new FootnoteReferenceRun(footnoteCount));
      } else if (node.type === 'image') runs.push(await imageRun(node.attrs));
      else if (node.type === 'text') runs.push(textRun(node, nodeMarks, base));
    }
    closeComments(new Set());
    return runs;
  }

  /** Query. One text run with its marks as Word formatting; links wrap it. */
  function textRun(node, nodeMarks, base) {
    const has = name => nodeMarks.some(mark => mark.type === name);
    const find = name => nodeMarks.find(mark => mark.type === name)?.attrs;
    const style = find('textStyle') ?? {};
    const options = {
      text: node.text, ...base,
      bold: has('bold') || base.bold, italics: has('italic') || base.italics, underline: has('underline') ? {} : base.underline, strike: has('strike'),
      superScript: has('superscript'), subScript: has('subscript'), smallCaps: has('smallCaps'),
      color: hex(style.color) ?? base.color, font: wordFont(style.fontFamily) ?? (has('code') ? 'Courier New' : base.font), size: halfPoints(style.fontSize) ?? base.size,
      ...(has('highlight') && {shading: {type: ShadingType.CLEAR, fill: hex(find('highlight').color ?? '#fff176')}}),
    };
    const change = find('insertion') ?? find('deletion');
    if (change) {
      const Run = has('insertion') ? InsertedTextRun : DeletedTextRun;
      return new Run({...options, id: ++changeCount, author: change.author || 'Reviewer', date: change.date || new Date().toISOString()});
    }
    const run = new TextRun(options);
    return has('link') ? new ExternalHyperlink({link: find('link').href, children: [new TextRun({...options, color: options.color ?? '2F5FB8', underline: {}})]}) : run;
  }

  /** Command. A picture as an inline or floating image run. */
  async function imageRun(imageAttrs) {
    const width = imageAttrs.width ?? Math.min(contentWidth / TWIPS_PER_INCH * PX_PER_INCH, 480);
    const {data, aspect} = await rasterize(imageAttrs.src, width);
    const floating = imageAttrs.wrap === 'left' || imageAttrs.wrap === 'right';
    return new ImageRun({
      type: 'png', data, transformation: {width: Math.round(width), height: Math.round(width * aspect)},
      altText: {name: imageAttrs.alt || 'Picture', description: imageAttrs.alt || '', title: imageAttrs.title || ''},
      ...(floating && {floating: {
        horizontalPosition: {relative: HorizontalPositionRelativeFrom.MARGIN, align: imageAttrs.wrap === 'left' ? HorizontalPositionAlign.LEFT : HorizontalPositionAlign.RIGHT},
        verticalPosition: {relative: VerticalPositionRelativeFrom.PARAGRAPH, offset: 0},
        wrap: {type: TextWrappingType.SQUARE, side: TextWrappingSide.BOTH_SIDES}, margins: {top: 45720, bottom: 45720, left: 114300, right: 114300},
      }}),
    });
  }

  /** Pure function. Paragraph options from a block's attributes (alignment, indents, spacing, page break before). */
  const paragraphOptions = (blockAttrs = {}, extra = {}) => ({
    alignment: blockAttrs.textAlign ? {left: AlignmentType.LEFT, center: AlignmentType.CENTER, right: AlignmentType.RIGHT, justify: AlignmentType.JUSTIFIED}[blockAttrs.textAlign] : undefined,
    indent: {left: Math.round((blockAttrs.marginLeft ?? 0) * TWIPS_PER_INCH) + (extra.indentLeft ?? 0), firstLine: blockAttrs.textIndent ? Math.round(blockAttrs.textIndent * TWIPS_PER_INCH) : undefined},
    spacing: {
      ...(blockAttrs.marginTop != null && {before: Math.round(blockAttrs.marginTop * TWIPS_PER_PT)}),
      ...(blockAttrs.marginBottom != null && {after: Math.round(blockAttrs.marginBottom * TWIPS_PER_PT)}),
      ...(blockAttrs.lineHeight && {line: Math.round(blockAttrs.lineHeight * SINGLE_LINE_TWIPS), lineRule: LineRuleType.AUTO}),
    },
    pageBreakBefore: blockAttrs.pageBreakBefore || undefined,
    ...extra.paragraph,
  });

  /** Command. Docx elements for a list of block nodes. */
  async function blocks(nodes = [], context = {}) {
    const out = [];
    for (const node of nodes) out.push(...await block(node, context));
    return out;
  }

  /** Command. Docx elements for one block node. */
  async function block(node, context) {
    const attrs = node.attrs ?? {};
    switch (node.type) {
      case 'paragraph': {
        const styleId = {title: 'Title', subtitle: 'Subtitle', caption: 'Caption'}[attrs.pstyle];
        const quote = context.quote ? {indentLeft: QUOTE_INDENT_TWIPS, paragraph: {border: {left: {style: BorderStyle.SINGLE, size: 18, color: hex(set.accent), space: 8}}}} : {};
        const small = attrs.pstyle === 'small' ? {size: Math.round(set.size * 0.8 * HALF_POINTS_PER_PT)} : {};
        return [new Paragraph({...paragraphOptions(attrs, {...quote, indentLeft: (quote.indentLeft ?? 0) + (context.indent ?? 0), paragraph: {...quote.paragraph, ...context.paragraph}}),
          style: styleId, children: await inlineRuns(node.content, {...small, ...(context.quote && {italics: true}), ...context.run})})];
      }
      case 'heading':
        return [new Paragraph({...paragraphOptions(attrs), heading: [HeadingLevel.HEADING_1, HeadingLevel.HEADING_2, HeadingLevel.HEADING_3, HeadingLevel.HEADING_4][attrs.level - 1], children: await inlineRuns(node.content)})];
      case 'blockquote': return blocks(node.content, {...context, quote: true});
      case 'codeBlock': {
        const lines = (node.content?.[0]?.text ?? '').split('\n');
        return [new Paragraph({shading: {type: ShadingType.CLEAR, fill: CODE_FILL}, spacing: {after: 120}, children: lines.map((line, index) => new TextRun({text: line, font: 'Courier New', size: Math.round(set.size * 0.85 * HALF_POINTS_PER_PT), break: index ? 1 : 0}))})];
      }
      case 'horizontalRule': return [new Paragraph({border: {bottom: {style: BorderStyle.SINGLE, size: 6, color: RULE_COLOUR, space: 1}}, spacing: {before: 120, after: 120}})];
      case 'pageBreak': return [new Paragraph({children: [new PageBreak()]})];
      case 'bulletList': case 'orderedList': case 'taskList': return listItems(node, context, 0, node.type === 'orderedList' ? ++listCount : 0);
      case 'table': return [await table(node)];
      case 'tableOfContents': return tocRows(node);
      default: throw new Error(`Cannot export a "${node.type}" block to Word`);
    }
  }

  /** Command. A list's items, with nested lists one level deeper. */
  async function listItems(list, context, level, instance) {
    const out = [];
    for (const item of list.content ?? []) {
      const ordered = list.type === 'orderedList', task = list.type === 'taskList';
      let first = true;
      for (const child of item.content ?? []) {
        if (['bulletList', 'orderedList', 'taskList'].includes(child.type)) { out.push(...await listItems(child, context, Math.min(level + 1, LIST_LEVELS - 1), child.type === 'orderedList' ? ++listCount : 0)); continue; }
        const runs = await inlineRuns(child.content, context.run);
        const prefix = task && first ? [new TextRun({text: item.attrs.checked ? TASK_DONE : TASK_OPEN})] : [];
        out.push(new Paragraph({
          ...paragraphOptions(child.attrs), children: [...prefix, ...runs],
          ...(task ? {indent: {left: (level + 1) * LIST_INDENT_TWIPS / 2}} : first ? {numbering: ordered ? {reference: 'numbers', level, instance} : {reference: 'bullets', level}} : {indent: {left: (level + 1) * LIST_INDENT_TWIPS}}),
        }));
        first = false;
      }
    }
    return out;
  }

  /** Command. A table: equal columns across the text width, header shading, per-style borders. */
  async function table(node) {
    const tstyle = node.attrs.tstyle ?? 'grid';
    const columns = node.content[0].content.reduce((sum, cell) => sum + (cell.attrs.colspan ?? 1), 0);
    const columnWidth = Math.floor(contentWidth / columns);
    const line = {style: BorderStyle.SINGLE, size: 4, color: RULE_COLOUR}, none = {style: BorderStyle.NONE, size: 0, color: 'FFFFFF'};
    const borders = tstyle === 'grid' || tstyle === 'accent' ? {top: line, bottom: line, left: line, right: line} : {top: none, bottom: line, left: none, right: none};
    const rows = [];
    for (const [rowIndex, row] of node.content.entries()) {
      const cells = [];
      for (const cell of row.content) {
        const header = cell.type === 'tableHeader';
        const fill = cell.attrs.background ? hex(cell.attrs.background) : header ? (tstyle === 'accent' ? hex(set.accent) : tstyle === 'grid' ? 'F1F3F6' : undefined) : tstyle === 'striped' && rowIndex % 2 === 0 ? 'F3F5F8' : undefined;
        cells.push(new TableCell({
          width: {size: columnWidth * (cell.attrs.colspan ?? 1), type: WidthType.DXA}, columnSpan: cell.attrs.colspan ?? 1, rowSpan: cell.attrs.rowspan ?? 1, borders,
          shading: fill ? {type: ShadingType.CLEAR, fill} : undefined, verticalAlign: cell.attrs.verticalAlign === 'middle' ? VerticalAlign.CENTER : undefined,
          children: await blocks(cell.content, {run: {bold: header || undefined, color: header && tstyle === 'accent' ? 'FFFFFF' : undefined}, paragraph: {spacing: {before: 40, after: 40}}}),
        }));
      }
      rows.push(new TableRow({children: cells, tableHeader: row.content.every(cell => cell.type === 'tableHeader')}));
    }
    return new Table({rows, width: {size: contentWidth, type: WidthType.DXA}, columnWidths: Array(columns).fill(columnWidth)});
  }

  /** Query. The table of contents as plain rows with dotted leaders and the page numbers the editor measured. */
  function tocRows(node) {
    const rows = [new Paragraph({heading: undefined, spacing: {after: 160}, children: [new TextRun({text: node.attrs.title, bold: true, size: Math.round(set.size * 1.5 * HALF_POINTS_PER_PT), font: headingFont, color: hex(set.headingInk)})]})];
    for (const heading of headingList(json)) {
      if (heading.level > node.attrs.depth || !heading.text.trim()) continue;
      rows.push(new Paragraph({
        tabStops: [{type: TabStopType.RIGHT, position: contentWidth, leader: LeaderType.DOT}], indent: {left: (heading.level - 1) * HANGING_TWIPS},
        children: [new TextRun({text: heading.text, bold: heading.level === 1}), new TextRun({children: [new Tab(), String(headingPages.get(heading.index) ?? '')]})],
      }));
    }
    return rows;
  }

  /** Query. Header or footer content: left, centre and right templates on tab stops, with live page numbers. */
  function zone(template) {
    const piece = part => templateParts(part).map(item => typeof item === 'string' ? new TextRun({text: fillFields(item, {title: attrs.title, author: attrs.author, date: new Date().toLocaleDateString()}), size: Math.round(set.size * 0.82 * HALF_POINTS_PER_PT), color: '6B6F76'})
      : new TextRun({children: [item.field === 'page' ? PageNumber.CURRENT : PageNumber.TOTAL_PAGES], size: Math.round(set.size * 0.82 * HALF_POINTS_PER_PT), color: '6B6F76'}));
    return new Paragraph({tabStops: [{type: TabStopType.CENTER, position: Math.round(contentWidth / 2)}, {type: TabStopType.RIGHT, position: contentWidth}],
      children: [...piece(template.left), new TextRun({children: [new Tab()]}), ...piece(template.center), new TextRun({children: [new Tab()]}), ...piece(template.right)]});
  }

  const headingStyle = level => ({
    run: {font: headingFont, size: Math.round(set.size * HEADING_SCALE[level] * HALF_POINTS_PER_PT), bold: set.headingWeight >= 600, italics: level === 4, color: hex(set.headingInk), allCaps: set.headingCase === 'uppercase'},
    paragraph: {spacing: {before: Math.round(set.size * HEADING_SPACE[level][0] * TWIPS_PER_PT), after: Math.round(set.size * HEADING_SPACE[level][1] * TWIPS_PER_PT)}, keepNext: true},
  });
  const bodyChildren = await blocks(json.content);
  const bullet = level => ({level, format: LevelFormat.BULLET, text: ['\u2022', '\u25E6', '\u25AA'][level % 3], alignment: AlignmentType.LEFT, style: {paragraph: {indent: {left: (level + 1) * LIST_INDENT_TWIPS, hanging: HANGING_TWIPS}}}});
  const number = level => ({level, format: [LevelFormat.DECIMAL, LevelFormat.LOWER_LETTER, LevelFormat.LOWER_ROMAN][level % 3], text: `%${level + 1}.`, alignment: AlignmentType.LEFT, style: {paragraph: {indent: {left: (level + 1) * LIST_INDENT_TWIPS, hanging: HANGING_TWIPS}}}});

  const file = new Document({
    creator: attrs.author || 'Penguin Write', title: attrs.title,
    features: {trackRevisions: false},
    styles: {
      default: {
        document: {run: {font: bodyFont, size: Math.round(set.size * HALF_POINTS_PER_PT), color: hex(set.ink)}, paragraph: {spacing: {after: Math.round(set.after * TWIPS_PER_PT), line: Math.round(set.line * SINGLE_LINE_TWIPS), lineRule: LineRuleType.AUTO}, indent: {}}},
        heading1: headingStyle(1), heading2: headingStyle(2), heading3: headingStyle(3), heading4: headingStyle(4),
      },
      paragraphStyles: [
        {id: 'Title', name: 'Title', basedOn: 'Normal', next: 'Normal', run: {font: headingFont, size: Math.round(set.size * 2.8 * HALF_POINTS_PER_PT), bold: set.headingWeight >= 600, color: hex(set.headingInk)}, paragraph: {spacing: {after: Math.round(set.size * 0.4 * TWIPS_PER_PT)}}},
        {id: 'Subtitle', name: 'Subtitle', basedOn: 'Normal', next: 'Normal', run: {font: headingFont, size: Math.round(set.size * 1.35 * HALF_POINTS_PER_PT), color: hex(set.accent)}, paragraph: {spacing: {after: Math.round(set.size * 1.2 * TWIPS_PER_PT)}}},
        {id: 'Caption', name: 'caption', basedOn: 'Normal', next: 'Normal', run: {italics: true, size: Math.round(set.size * 0.85 * HALF_POINTS_PER_PT), color: '595959'}, paragraph: {spacing: {before: 60, after: 200}}},
      ],
    },
    numbering: {config: [
      {reference: 'bullets', levels: Array.from({length: LIST_LEVELS}, (_, level) => bullet(level))},
      {reference: 'numbers', levels: Array.from({length: LIST_LEVELS}, (_, level) => number(level))},
    ]},
    comments: comments.length ? {children: comments} : undefined,
    footnotes,
    sections: [{
      properties: {
        titlePage: Boolean(attrs.differentFirst),
        page: {
          size: {width: Math.round(page.width * TWIPS_PER_INCH), height: Math.round(page.height * TWIPS_PER_INCH), orientation: landscape ? PageOrientation.LANDSCAPE : PageOrientation.PORTRAIT},
          margin: {top: Math.round(page.margins.top * TWIPS_PER_INCH), right: Math.round(page.margins.right * TWIPS_PER_INCH), bottom: Math.round(page.margins.bottom * TWIPS_PER_INCH), left: Math.round(page.margins.left * TWIPS_PER_INCH),
            header: Math.round(page.header * TWIPS_PER_INCH), footer: Math.round(page.footer * TWIPS_PER_INCH)},
        },
      },
      headers: {default: new Header({children: [zone(attrs.header)]}), ...(attrs.differentFirst && {first: new Header({children: [new Paragraph('')]})})},
      footers: {default: new Footer({children: [zone(attrs.footer)]}), ...(attrs.differentFirst && {first: new Footer({children: [new Paragraph('')]})})},
      children: bodyChildren,
    }],
  });
  return Packer.toBlob(file);
}

/**
 * Pure function. Headings of a document JSON in order, with an index (the order among headings) for page lookups.
 *
 * @example headingList({content: [{type: 'heading', attrs: {level: 2}, content: [{type: 'text', text: 'Scope'}]}]}) // [{level: 2, text: 'Scope', index: 0}]
 */
export function headingList(json) {
  const out = [];
  const walk = nodes => nodes?.forEach(node => {
    if (node.type === 'heading') out.push({level: node.attrs.level, text: (node.content ?? []).map(child => child.text ?? '').join(''), index: out.length});
    else if (node.content && node.type !== 'table') walk(node.content);
  });
  walk(json.content);
  return out;
}
