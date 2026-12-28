// Export to HTML, Markdown and plain text. (Word is in docx-export.js; PDF is the print dialog.)
import TurndownService from 'turndown';
import {gfm} from 'turndown-plugin-gfm';
import {styleSet, styleSetVars} from '../doc/styles.js';

/** Typography of an exported web page: the style set's variables drive it, so it reads like the document did. */
const PAGE_CSS = `
body { margin: 0; background: #f3f4f6; }
main { max-width: 42rem; margin: 2rem auto; padding: 3rem 3.5rem; background: #fff; color: var(--d-ink); font: var(--d-size)/var(--d-line) var(--d-body); box-shadow: 0 1px 6px rgb(0 0 0 / 15%); }
h1, h2, h3, h4 { font-family: var(--d-heading); color: var(--d-heading-ink); line-height: 1.2; }
a { color: var(--d-accent); } blockquote { margin-left: 0; padding-left: 1em; border-left: 3px solid var(--d-accent); font-style: italic; }
table { border-collapse: collapse; width: 100%; } td, th { border: 1px solid #c9ced6; padding: .3em .5em; text-align: left; } img { max-width: 100%; }
pre, code { font-family: monospace; background: #f1f2f4; } pre { padding: .7em .9em; white-space: pre-wrap; }
`;

/**
 * Pure function. A complete HTML page for a document: its HTML body wrapped with a title and the style set's typography.
 *
 * @example exportHtml('<p>Hi</p>', {title: 'Note', styleSet: 'classic'}).includes('<title>Note</title>') // true
 */
export function exportHtml(bodyHtml, attrs) {
  const escape = text => text.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  return `<!doctype html>\n<html lang="${attrs.language ?? 'en'}">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>${escape(attrs.title)}</title>\n<style>\n:root { ${styleSetVars(styleSet(attrs.styleSet))} }${PAGE_CSS}</style>\n</head>\n<body>\n<main>\n${bodyHtml}\n</main>\n</body>\n</html>\n`;
}

/**
 * Pure function. Markdown for an HTML body (headings, lists, tables, links, emphasis; pictures keep their alt text only,
 * because the document's pictures are embedded data and would make the file unreadable).
 *
 * @example exportMarkdown('<h1>Plan</h1><p>A <strong>bold</strong> idea.</p>') // '# Plan\n\nA **bold** idea.'
 */
export function exportMarkdown(bodyHtml) {
  const service = new TurndownService({headingStyle: 'atx', bulletListMarker: '-', codeBlockStyle: 'fenced'});
  service.use(gfm);
  service.addRule('picture', {filter: 'img', replacement: (_, node) => `*[picture${node.alt ? `: ${node.alt}` : ''}]*`});
  service.addRule('tableOfContents', {filter: node => node.hasAttribute?.('data-toc'), replacement: () => ''});
  service.addRule('pageBreak', {filter: node => node.hasAttribute?.('data-page-break'), replacement: () => '\n\n---\n\n'});
  const dom = new window.DOMParser().parseFromString(bodyHtml, 'text/html');
  const notes = [];
  dom.querySelectorAll('sup[data-footnote]').forEach(sup => {  // before turndown: it drops empty elements, which a footnote mark is
    notes.push(sup.getAttribute('data-text'));
    sup.replaceWith(`[^${notes.length}]`);
  });
  dom.querySelectorAll('colgroup').forEach(group => group.remove());  // the GFM table rule needs the header row first in its section
  dom.querySelectorAll('td > p, th > p').forEach(paragraph => paragraph.replaceWith(...paragraph.childNodes));  // a table cell is one line in Markdown
  const body = service.turndown(dom.body);
  return notes.length ? `${body}\n\n${notes.map((note, index) => `[^${index + 1}]: ${note}`).join('\n')}` : body;
}

/**
 * Pure function. Plain text of a document: blocks separated by blank lines.
 *
 * @param {import('@tiptap/pm/model').Node} doc
 * @example // a heading and a paragraph → 'Title\n\nBody text.'
 */
export function exportText(doc) {
  return doc.textBetween(0, doc.content.size, '\n\n', ' ');
}
