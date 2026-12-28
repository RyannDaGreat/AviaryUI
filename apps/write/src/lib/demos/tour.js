// Demo: a short tour of Penguin Write that is itself a formatted document.
import {doc, b, i, code, link, highlight, fn, h, p, title, subtitle, quote, ul, ol, tasks, table, codeBlock} from '../doc/dsl.js';

const HIGHLIGHT_YELLOW = '#fff176';
const SHORTCUT_COLUMN = 'Shortcut';
const ACTION_COLUMN = 'What it does';

/** Keyboard shortcuts shown in the table: [keys, what they do]. Ctrl is Cmd on a Mac. */
const SHORTCUTS = [
  ['Ctrl+K', 'Open the command palette and search every command by name'],
  ['Ctrl+F', 'Find text in the document, and replace it'],
  ['Ctrl+S', 'Save the document'],
  ['Ctrl+P', 'Print, or save as PDF'],
  ['Ctrl+B / Ctrl+I / Ctrl+U', 'Bold, italic, underline'],
  ['Ctrl+Alt+1, 2, 3', 'Make the line a Heading 1, 2 or 3'],
  ['Ctrl+Alt+F', 'Insert a footnote'],
  ['Ctrl+Enter', 'Start a new page'],
  ['Ctrl+Alt+K', 'Add or edit a link'],
];

const CODE_SAMPLE = [
  'function countWords(text) {',
  '  return text.split(/\\s+/).filter(Boolean).length;',
  '}',
].join('\n');

/**
 * Near-pure function (footnote ids come from a counter in dsl.js). Builds the tour document.
 *
 * Returns:
 *   object: document JSON for the editor
 *
 * @example build().attrs.styleSet // 'modern'
 */
function build() {
  const shortcutRows = [[SHORTCUT_COLUMN, ACTION_COLUMN], ...SHORTCUTS.map(([keys, action]) => [[code(keys)], action])];
  return doc(
    {title: 'A tour of Penguin Write', author: 'The Penguin Suite', styleSet: 'modern', footer: {left: '', center: '{page}', right: ''}},
    title('Penguin Write'),
    subtitle('A word processor for people who want to write'),
    p('This page is a real document. Click anywhere in it and type. The table, the lists and the footnotes below are made with the same tools you have, and you can change any of them.'),

    h(1, 'Write first, with nothing in the way'),
    p('While you type, the toolbar, the menus and the side panels fade out so that only the page is left. Move the mouse to the edge of the window and they come back. Panels such as the outline, comments and find slide ', i('over'), ' the page instead of pushing it aside, so your text never jumps sideways when you open one.'),
    p('Pages are real pages. The sheet is Letter size with one inch margins until you change it, and the page breaks you see are the page breaks that print. Headers, footers, page numbers and footnotes sit where they would on paper.'),

    h(1, 'Shortcuts worth learning'),
    p('On a Mac, read Cmd wherever you see Ctrl. You can reach everything from the menus, but these nine will carry you a long way.'),
    table(shortcutRows, {tstyle: 'striped'}),

    h(1, 'What a page can hold'),
    p('Each part below is one example of something a page can hold. Put the cursor on it and look at the toolbar to see how it was made.'),

    ...h2Headings(),

    h(2, 'Quotes and lists'),
    p('A quotation sits in an indented block with a rule down its left side. Use it for someone else\u2019s words, or for a line you want to set apart.'),
    quote(p('The only way to finish a long document is to start with a bad page.')),
    p('Bulleted lists are for things in no particular order. Press Enter twice to leave one.'),
    ul(
      'Press Tab to move an item one level in',
      [p('Press Shift+Tab to move it back out'), ul('Nested items get their own marker', 'You can go as deep as you like')],
      'Click the list button again to turn the list back into plain paragraphs',
    ),
    p('Numbered lists count for you. Add a step in the middle and the numbers after it follow.'),
    ol('Write the paragraph', 'Read it out loud', 'Cut the first sentence', 'Read it out loud again'),

    h(2, 'Tables'),
    p('The shortcut table above is a real table. Tab moves to the next cell, and Tab in the last cell adds a row. A table can use any of four looks: grid, plain, striped or accent.'),

    h(2, 'Links, highlights, footnotes and code'),
    p('Select a few words and press Ctrl+Alt+K to make a link, like ', link('https://example.org', 'this one to an example page'), '. To mark a passage you want to come back to, ', highlight(HIGHLIGHT_YELLOW, 'highlight it'), ' in any colour.'),
    p('A footnote keeps a side remark out of the way of the sentence.', fn('A footnote prints at the foot of the page that holds its number. The numbers follow the order of the text, so if you move the paragraph, the notes move and renumber with it.'), ' Press Ctrl+Alt+F where you want the number to go and type the note. Code goes in a block with a fixed-width font:'),
    codeBlock(CODE_SAMPLE),

    h(1, 'Try it'),
    p('Click a box to check it off. Then do the last three.'),
    tasks(
      [true, 'Open this document'],
      [true, 'Read the shortcut table'],
      [false, 'Press Ctrl+K, type \u201Cpage\u201D and see what the palette offers'],
      [false, 'Add a footnote of your own with Ctrl+Alt+F'],
      [false, 'Press Ctrl+S to save a copy'],
    ),

    h(1, 'Your files, your computer'),
    p(b('Files > Open'), ' and ', b('Files > Save'), ' read and write files on your own computer. ', b('Export'), ' makes a Word (.docx) file for the people who still send those around, and a PDF comes from Print: press Ctrl+P and choose Save as PDF. The ', b('Demos'), ' menu holds more documents like this one: a letter, a resume, a report with charts and a novel manuscript. Open one and pull it apart.'),
  );
}

/**
 * Pure function. The section that shows the heading levels, as an array of blocks.
 *
 * Returns:
 *   object[]: a heading 2, a paragraph, a heading 3 and a paragraph
 *
 * @example h2Headings()[0].attrs.level // 2
 */
function h2Headings() {
  return [
    h(2, 'Headings come in levels'),
    p('The large line above each section is a Heading 1, this one is a Heading 2, and the next is a Heading 3. Press Ctrl+Alt+1, 2 or 3 on any line to change it. The outline and any table of contents are built from them.'),
    h(3, 'Heading 3 is for the small divisions'),
    p('Use it when a section needs a few labelled parts and a full heading would be too loud.'),
  ];
}

/** The tour document: what the app is, how it feels, and one example of everything a page can hold. */
export const tour = {
  id: 'tour',
  title: 'A tour of Penguin Write',
  blurb: 'A short tour of the app that is itself a formatted document: shortcuts, lists, tables, footnotes and more.',
  build,
};
