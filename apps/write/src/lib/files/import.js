// Import: Word (.docx via mammoth), web pages, Markdown and plain text become document JSON for the editor's schema.
import mammoth from 'mammoth/mammoth.browser.js';
import JSZip from 'jszip';
import {marked} from 'marked';
import {DOMParser as ModelParser} from '@tiptap/pm/model';
import {DEFAULT_DOC_ATTRS} from '../editor/document.js';
import {PAPER_SIZES, DEFAULT_PAGE} from '../doc/page.js';

const TWIPS_PER_INCH = 1440;
const SIZE_TOLERANCE_IN = 0.05;  // a page within this of a known paper size is that size (Word rounds A4 to 11906 x 16838 twips)

/** Word styles that mammoth maps to this app's paragraph styles and headings (classes read by format.js). */
const STYLE_MAP = [
  "p[style-name='Title'] => p.ps-title:fresh", "p[style-name='Subtitle'] => p.ps-subtitle:fresh", "p[style-name='Caption'] => p.ps-caption:fresh",
  "p[style-name='caption'] => p.ps-caption:fresh", "p[style-name='Quote'] => blockquote > p:fresh", "p[style-name='Intense Quote'] => blockquote > p:fresh",
  "p[style-name='Heading 5'] => h4:fresh", "p[style-name='Heading 6'] => h4:fresh", "u => u", "strike => s", "p[style-name='Code'] => pre:fresh",
];

/**
 * Pure function. The page setup in a Word document's XML (the last section's size and margins), or the default page.
 *
 * @example pageFromXml('<w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="720" w:footer="720"/>').size // 'letter'
 * @example pageFromXml('<w:body/>') // DEFAULT_PAGE
 */
export function pageFromXml(xml) {
  const sizes = [...xml.matchAll(/<w:pgSz\b[^>]*>/g)].at(-1)?.[0];
  const margins = [...xml.matchAll(/<w:pgMar\b[^>]*>/g)].at(-1)?.[0];
  if (!sizes) return DEFAULT_PAGE;
  const read = (tag, name) => {
    const value = new RegExp(`w:${name}="(-?\\d+)"`).exec(tag ?? '')?.[1];
    return value == null ? null : Number(value) / TWIPS_PER_INCH;
  };
  const [w, h] = [read(sizes, 'w'), read(sizes, 'h')];
  const [width, height] = [Math.min(w, h), Math.max(w, h)];
  const known = PAPER_SIZES.find(paper => Math.abs(paper.width - width) < SIZE_TOLERANCE_IN && Math.abs(paper.height - height) < SIZE_TOLERANCE_IN);
  const margin = name => Math.abs(read(margins, name) ?? DEFAULT_PAGE.margins[name]);
  return {
    size: known?.id ?? 'custom', width: known?.width ?? Math.round(width * 100) / 100, height: known?.height ?? Math.round(height * 100) / 100,
    orientation: w > h ? 'landscape' : 'portrait',
    margins: {top: margin('top'), right: margin('right'), bottom: margin('bottom'), left: margin('left')},
    header: read(margins, 'header') ?? DEFAULT_PAGE.header, footer: read(margins, 'footer') ?? DEFAULT_PAGE.footer,
  };
}

/**
 * Command (mutates the parsed DOM). Turns mammoth's footnote markup into the footnote nodes' markup: each reference
 * becomes <sup data-footnote data-text>, and the trailing footnote list is removed.
 *
 * @param {Document} dom - Parsed HTML from mammoth
 */
export function inlineFootnotes(dom) {
  const notes = new Map();
  for (const item of dom.querySelectorAll('li[id^="footnote-"]')) {
    const clone = item.cloneNode(true);
    clone.querySelectorAll('a[href^="#footnote-ref-"]').forEach(back => back.remove());
    notes.set(item.id, clone.textContent.trim());
  }
  dom.querySelectorAll('sup > a[id^="footnote-ref-"]').forEach((reference, index) => {
    const id = reference.getAttribute('href').slice(1);
    const sup = reference.parentElement;
    const replacement = Object.assign(dom.createElement('sup'), {});
    replacement.setAttribute('data-footnote', `n${index + 1}`);
    replacement.setAttribute('data-text', notes.get(id) ?? '');
    sup.replaceWith(replacement);
  });
  if (notes.size) dom.querySelector('li[id^="footnote-"]')?.closest('ol')?.remove();
}

/**
 * Query. Parses an HTML string into document JSON for the editor's schema (unknown markup becomes plain text blocks).
 *
 * @param {import('@tiptap/pm/model').Schema} schema
 * @param {string|Document} html
 */
export function htmlToDocJson(schema, html) {
  const dom = typeof html === 'string' ? new window.DOMParser().parseFromString(html, 'text/html') : html;
  const parsed = ModelParser.fromSchema(schema).parse(dom.body);
  return parsed.toJSON();
}

/**
 * Command (async). Reads a .docx file into document JSON: text, styles, lists, tables, pictures, footnotes and the page setup.
 *
 * @param {import('@tiptap/pm/model').Schema} schema
 * @param {ArrayBuffer} buffer - The file's bytes
 * @param {string} title - The document title (the file name without extension)
 * @returns {Promise<object>} document JSON
 */
export async function docxToDoc(schema, buffer, title) {
  const {value: html} = await mammoth.convertToHtml({arrayBuffer: buffer}, {styleMap: STYLE_MAP});
  const dom = new window.DOMParser().parseFromString(html, 'text/html');
  inlineFootnotes(dom);
  const json = htmlToDocJson(schema, dom);
  const xml = await (await JSZip.loadAsync(buffer)).file('word/document.xml')?.async('string');
  if (!xml) throw new Error('This .docx file has no word/document.xml: it may be damaged');
  json.attrs = {...DEFAULT_DOC_ATTRS, title, page: pageFromXml(xml)};
  if (!json.content?.length) json.content = [{type: 'paragraph'}];
  return json;
}

/** Command. Reads an HTML file into document JSON. */
export const htmlFileToDoc = (schema, text, title) => ({...htmlToDocJson(schema, text), attrs: {...DEFAULT_DOC_ATTRS, title}});

/** Command. Reads a Markdown file into document JSON. */
export const markdownToDoc = (schema, text, title) => htmlFileToDoc(schema, marked.parse(text, {async: false}), title);

/**
 * Pure function. Plain text as HTML paragraphs (a blank line starts a new paragraph; single newlines stay line breaks).
 *
 * @example textToHtml('One\ntwo\n\nThree') // '<p>One<br>two</p><p>Three</p>'
 * @example textToHtml('a < b') // '<p>a &lt; b</p>'
 */
export function textToHtml(text) {
  const escape = line => line.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return text.replace(/\r\n?/g, '\n').split(/\n{2,}/).filter(chunk => chunk.trim()).map(chunk => `<p>${chunk.split('\n').map(escape).join('<br>')}</p>`).join('');
}

/** Command. Reads a text file into document JSON. */
export const textToDoc = (schema, text, title) => htmlFileToDoc(schema, textToHtml(text) || '<p></p>', title);
