// Document nodes beyond the starter kit: page break, footnote, table of contents and a picture with text wrapping.
import {Node, Extension, mergeAttributes} from '@tiptap/core';
import {NodeSelection, Plugin, PluginKey} from '@tiptap/pm/state';
import {Decoration, DecorationSet} from '@tiptap/pm/view';
import Image from '@tiptap/extension-image';
import {search} from 'prosemirror-search';
import {tocNodeView} from './toc.svelte.js';

/**
 * Pure function. A short random id for footnotes, comments and changes.
 *
 * @example /^[a-z0-9]{8}$/.test(newId()) // true
 */
export function newId() {
  return Math.random().toString(36).slice(2, 10).padEnd(8, '0');
}

/** A hard page break: the next block starts on a new page. */
export const PageBreak = Node.create({
  name: 'pageBreak',
  group: 'block',
  atom: true,
  selectable: true,
  parseHTML: () => [{tag: 'div[data-page-break]'}, {tag: 'hr.page-break'}],
  renderHTML: () => ['div', {'data-page-break': '', class: 'pw-page-break', contenteditable: 'false'}],
  addCommands() {
    return {setPageBreak: () => ({chain}) => chain().insertContent([{type: this.name}, {type: 'paragraph'}]).run()};
  },
  addKeyboardShortcuts() { return {'Mod-Enter': () => this.editor.commands.setPageBreak()}; },
});

const SUP_PRIORITY = 1000;  // above the superscript mark's plain `sup` rule, which would otherwise swallow the empty footnote element

/** A footnote reference. Its text is an attribute; the page view prints it at the foot of the page that holds the reference. */
export const Footnote = Node.create({
  name: 'footnote',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,
  addAttributes() {
    return {
      id: {default: null, parseHTML: element => element.dataset.footnote, renderHTML: attributes => ({'data-footnote': attributes.id})},
      text: {default: '', parseHTML: element => element.dataset.text ?? element.title ?? '', renderHTML: attributes => ({'data-text': attributes.text})},
    };
  },
  parseHTML: () => [{tag: 'sup[data-footnote]', priority: SUP_PRIORITY}],
  renderHTML: ({HTMLAttributes}) => ['sup', mergeAttributes(HTMLAttributes, {class: 'pw-fn'})],
  addCommands() {
    return {
      /** Inserts a footnote at the caret; returns its id through the editor storage (storage.footnote.last). */
      insertFootnote: (text = '') => ({commands}) => {
        const id = newId();
        this.storage.last = id;
        return commands.insertContent({type: this.name, attrs: {id, text}});
      },
      /** Sets the text of the footnote with this id. */
      setFootnoteText: (id, text) => ({tr, state, dispatch}) => {
        let found = false;
        state.doc.descendants((node, pos) => {
          if (found || node.type.name !== this.name || node.attrs.id !== id) return !found;
          if (dispatch) tr.setNodeMarkup(pos, null, {...node.attrs, text});
          found = true;
          return false;
        });
        return found;
      },
    };
  },
  addStorage: () => ({last: null}),
  addKeyboardShortcuts() { return {'Mod-Alt-f': () => this.editor.commands.insertFootnote()}; },
  addProseMirrorPlugins() {
    const type = this.name;
    // Numbers every reference in document order (1, 2, 3…) as a node decoration, so renumbering never edits the document.
    return [new Plugin({
      key: new PluginKey('footnoteNumbers'),
      props: {decorations: state => {
        const decorations = [];
        let n = 0;
        state.doc.descendants((node, pos) => {
          if (node.type.name === type) decorations.push(Decoration.node(pos, pos + node.nodeSize, {'data-n': String(++n)}));
        });
        return DecorationSet.create(state.doc, decorations);
      }},
    })];
  },
});

/**
 * Pure function. The footnotes of a document in order: [{id, text, n, pos}].
 *
 * @example // doc with two footnotes → [{id: 'a1', text: 'See p. 4.', n: 1, pos: 17}, {id: 'b2', text: '', n: 2, pos: 90}]
 */
export function collectFootnotes(doc) {
  const notes = [];
  doc.descendants((node, pos) => {
    if (node.type.name === 'footnote') notes.push({id: node.attrs.id, text: node.attrs.text, n: notes.length + 1, pos});
  });
  return notes;
}

/**
 * Pure function. Headings of a document in order: [{pos, level, text}].
 *
 * @example // doc "Intro" (h1), "Scope" (h2) → [{pos: 0, level: 1, text: 'Intro'}, {pos: 7, level: 2, text: 'Scope'}]
 */
export function collectHeadings(doc) {
  const headings = [];
  doc.descendants((node, pos) => {
    if (node.type.name === 'heading') headings.push({pos, level: node.attrs.level, text: node.textContent});
    return node.isBlock && node.type.name !== 'heading';
  });
  return headings;
}

/** A table of contents, rebuilt from the headings as you type, with the page number of each. */
export const TableOfContents = Node.create({
  name: 'tableOfContents',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: false,
  addAttributes() {
    return {
      title: {default: 'Contents', parseHTML: element => element.dataset.title ?? 'Contents', renderHTML: attributes => ({'data-title': attributes.title})},
      depth: {default: 3, parseHTML: element => Number(element.dataset.depth) || 3, renderHTML: attributes => ({'data-depth': attributes.depth})},
    };
  },
  parseHTML: () => [{tag: 'div[data-toc]'}],
  renderHTML: ({HTMLAttributes}) => ['div', mergeAttributes(HTMLAttributes, {'data-toc': '', class: 'pw-toc'})],
  addNodeView: () => tocNodeView,
  addCommands() {
    return {insertTableOfContents: (attrs = {}) => ({commands}) => commands.insertContent({type: this.name, attrs})};
  },
});

const WRAPS = ['inline', 'block', 'left', 'right'];

/** A picture: inline with the text, on its own line (block), or floated left or right with text wrapping round it. */
export const Picture = Image.extend({
  inline: true,
  group: 'inline',
  draggable: true,
  addAttributes() {
    return {
      ...this.parent?.(),
      width: {default: null, parseHTML: element => parseFloat(element.getAttribute('width') || element.style.width) || null, renderHTML: attributes => attributes.width ? {width: Math.round(attributes.width)} : {}},
      wrap: {default: 'block', parseHTML: element => WRAPS.find(wrap => element.classList.contains(`wrap-${wrap}`)) ?? 'block', renderHTML: () => ({})},
      align: {default: 'center', parseHTML: element => element.dataset.align ?? 'center', renderHTML: () => ({})},
    };
  },
  renderHTML({node, HTMLAttributes}) {
    return ['img', mergeAttributes(HTMLAttributes, {class: `pw-image wrap-${node.attrs.wrap}`, 'data-align': node.attrs.align})];
  },
  addNodeView() {
    return ({node, editor, getPos}) => pictureView(node, editor, getPos);
  },
}).configure({inline: true, allowBase64: true});

/**
 * Command. Node view of a picture: the image in a frame that floats or centres it, with corner handles to resize it
 * while selected. Width is stored in CSS px of the page.
 */
function pictureView(initial, editor, getPos) {
  let node = initial;
  let selected = false;
  const dom = document.createElement('span');
  const img = document.createElement('img');
  img.draggable = false;
  dom.append(img);
  for (const corner of ['nw', 'ne', 'sw', 'se']) {
    const handle = document.createElement('span');
    handle.className = `pw-handle ${corner}`;
    handle.addEventListener('pointerdown', event => startResize(event, corner));
    dom.append(handle);
  }
  /** Command. Copies the node's attributes onto the DOM. */
  function render() {
    dom.className = `pw-image wrap-${node.attrs.wrap} align-${node.attrs.align}${selected ? ' ProseMirror-selectednode' : ''}`;  // re-set on every update, so the selected look is kept here
    img.src = node.attrs.src;
    img.alt = node.attrs.alt ?? '';
    if (node.attrs.title) img.title = node.attrs.title; else img.removeAttribute('title');
    dom.style.width = node.attrs.width ? `${node.attrs.width}px` : '';
  }
  /** Command. Drags a corner handle: the picture keeps its aspect ratio, and the new width is one undoable step. */
  function startResize(event, corner) {
    event.preventDefault();
    event.stopPropagation();
    const startX = event.clientX, scale = dom.getBoundingClientRect().width / dom.offsetWidth || 1;
    const startWidth = dom.offsetWidth, sign = corner.endsWith('w') ? -1 : 1;
    const maxWidth = dom.closest('.ProseMirror')?.clientWidth ?? Infinity;  // a picture never grows past the text column: the page would clip it
    let width = startWidth;
    const move = moveEvent => {
      width = Math.max(MIN_PICTURE_PX, Math.min(maxWidth, startWidth + sign * (moveEvent.clientX - startX) / scale));
      dom.style.width = `${width}px`;
    };
    const up = () => {
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', up);
      editor.chain().command(({tr}) => { tr.setNodeMarkup(getPos(), null, {...node.attrs, width: Math.round(width)}).setSelection(NodeSelection.create(tr.doc, getPos())); return true; }).run();
    };
    addEventListener('pointermove', move);
    addEventListener('pointerup', up);
  }
  img.addEventListener('load', () => dom.dispatchEvent(new CustomEvent('pw-relayout', {bubbles: true})));
  render();
  return {
    dom,
    update(next) {
      if (next.type !== node.type) return false;
      node = next;
      render();
      return true;
    },
    selectNode() { selected = true; dom.classList.add('ProseMirror-selectednode'); },
    deselectNode() { selected = false; dom.classList.remove('ProseMirror-selectednode'); },
    ignoreMutation: () => true,
  };
}
const MIN_PICTURE_PX = 1;  // a picture keeps one pixel so it can still be selected; its handles sit outside the corners, and when they overlap the top one still resizes (a 0 width would mean "natural size")

/** Search highlighting and replace (prosemirror-search), driven by the find bar. */
export const Search = Extension.create({
  name: 'search',
  addProseMirrorPlugins: () => [search()],
});
