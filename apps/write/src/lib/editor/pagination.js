// Pagination: lays one continuous ProseMirror document out on fixed-size pages.
//
// The editor is a single column as wide as the page's text area, placed over a stack of page sheets. Where a page ends,
// a spacer widget (a decoration, never part of the document) pushes the following content down to the next sheet's top
// margin. The spacer covers the rest of the page, its bottom margin, the gap between sheets and the next top margin; the
// page view paints footnotes, footers and headers over that space.
//
// Breaks fall between blocks, between lines of a paragraph (an inline-block spacer as wide as the line), or between
// table rows (a spacer row). Rules: keep a heading with the next block, no single first or last line of a paragraph on
// a page (widows and orphans), a page break node or "page break before" forces a new page, and footnotes take room at
// the foot of the page that holds their reference.
//
// Each pass measures the layout with every spacer hidden (the natural layout), finds the breaks, sets spacer heights
// from the formula below, then a second pass corrects any rounding the browser added (margins around a spacer, table
// borders), so each page's first line lands exactly on its sheet's top margin.
//
//   unit k starts page p:  spacer height = pitch − (top_k − top of the first unit of page p−1)   (natural px)
import {Extension} from '@tiptap/core';
import {Plugin, PluginKey} from '@tiptap/pm/state';
import {Decoration, DecorationSet} from '@tiptap/pm/view';

export const paginationKey = new PluginKey('pagination');

const FIT_SLACK_PX = 0.5;        // sub-pixel rounding allowed past the text area's bottom edge
const CORRECT_EPS_PX = 0.25;     // smaller spacer errors are left alone
const MAX_PASSES = 6;            // passes per document change: breaks and corrections settle in two or three
const SPLITTABLE = new Set(['paragraph', 'heading', 'codeBlock']);
const CONTAINERS = new Set(['bulletList', 'orderedList', 'taskList', 'listItem', 'taskItem', 'blockquote']);

/**
 * Pure function. Groups glyph rectangles into visual lines: rectangles that overlap vertically are one line.
 *
 * Args:
 *   rects ({top, bottom, left}[]): client rectangles, any order
 *
 * Returns:
 *   {top, bottom, left}[] lines from top to bottom; left is the line's leftmost glyph
 *
 * @example groupLines([{top: 0, bottom: 14, left: 5}, {top: 2, bottom: 12, left: 50}, {top: 20, bottom: 34, left: 0}])
 * // [{top: 0, bottom: 14, left: 5}, {top: 20, bottom: 34, left: 0}]
 */
export function groupLines(rects) {
  const lines = [];
  for (const rect of [...rects].sort((a, b) => a.top - b.top || a.left - b.left)) {
    const line = lines.at(-1);
    const overlap = line && Math.min(line.bottom, rect.bottom) - Math.max(line.top, rect.top);
    if (line && overlap > Math.min(line.bottom - line.top, rect.bottom - rect.top) / 2) {
      line.top = Math.min(line.top, rect.top);
      line.bottom = Math.max(line.bottom, rect.bottom);
      line.left = Math.min(line.left, rect.left);
    } else lines.push({...rect});
  }
  return lines;
}

/**
 * Pure function. Where to split a paragraph's lines at a page end, applying widow and orphan control.
 *
 * Args:
 *   fitting (number): how many of its lines fit on the current page
 *   total (number): its line count
 *   atPageTop (boolean): the paragraph already starts the page (it cannot move whole)
 *
 * Returns:
 *   number: lines kept on this page (0 moves the whole paragraph to the next page)
 *
 * @example splitIndex(5, 9, false) // 5
 * @example splitIndex(1, 9, false) // 0   (no orphan: one first line alone)
 * @example splitIndex(8, 9, false) // 7   (no widow: one last line alone)
 * @example splitIndex(0, 9, true) // 1    (a line taller than the page still has to go somewhere)
 */
export function splitIndex(fitting, total, atPageTop) {
  if (atPageTop) return Math.max(1, total - fitting === 1 && fitting > 2 ? fitting - 1 : fitting);
  if (fitting <= 1) return 0;
  if (total - fitting === 1) return fitting - 1 >= 2 ? fitting - 1 : 0;
  return fitting;
}

/**
 * Pure function. Spacer heights corrected from measured positions: each page's first unit should start at its page's
 * multiple of the pitch; an error found at one break also moves every later one, so it is subtracted once.
 *
 * @example correctHeights([{height: 100}, {height: 100}], [1078, 2160], 1080) // [102, 100]
 */
export function correctHeights(spacers, measuredTops, pitch) {
  let carried = 0;
  return spacers.map((spacer, index) => {
    const error = (index + 1) * pitch - (measuredTops[index] + carried);
    carried += error;
    return spacer.height + error;
  });
}

/** Command. Builds the spacer widget DOM for one break. */
function spacerDOM(spec) {
  if (spec.kind === 'row') {
    const row = document.createElement('tr');
    row.className = 'pg-spacer pg-row';
    const cell = document.createElement('td');
    cell.colSpan = spec.colspan;
    cell.style.height = `${spec.height}px`;
    row.append(cell);
    return row;
  }
  const element = document.createElement(spec.kind === 'inline' ? 'span' : 'div');
  element.className = `pg-spacer pg-${spec.kind}`;
  element.style.height = `${spec.height}px`;
  element.contentEditable = 'false';
  return element;
}

/**
 * Pure function. The decoration set for a list of breaks.
 *
 * @example // breaks [{pos: 120, kind: 'block', height: 300}] → one widget at 120
 */
function breakDecorations(doc, breaks) {
  return DecorationSet.create(doc, breaks.map(spec => Decoration.widget(spec.pos, () => spacerDOM(spec),
    {side: -1, ignoreSelection: true, key: `${spec.kind}:${spec.pos}:${spec.height.toFixed(2)}`, pageBreak: spec})));
}

/** Query. The current breaks, read back from the (mapped) decorations, in document order. */
function currentBreaks(state) {
  return paginationKey.getState(state).find().map(decoration => ({...decoration.spec.pageBreak, pos: decoration.from}));
}

/**
 * Query (reads layout; toggles a measuring class on the page stack and restores it). Measures the natural layout and
 * returns the breaks, the pages (their footnotes) and the page of each heading.
 *
 * Args:
 *   view: ProseMirror EditorView
 *   geometry: {contentHeight, pitch}
 *   footnoteHeight: (id) => px the footnote takes at the foot of a page
 *   footnoteSeparator: px of the rule above a page's footnotes
 */
function measure(view, geometry, footnoteHeight, footnoteSeparator) {
  const dom = view.dom;
  const stack = dom.closest('.pw-stack') ?? dom.parentElement;
  stack.classList.add('pw-measuring');  // hides every spacer: the layout as if the document were one long page
  const origin = dom.getBoundingClientRect();
  const scale = origin.width / dom.offsetWidth || 1;
  const local = y => (y - origin.top) / scale;
  const box = element => {
    const rect = element.getBoundingClientRect();
    return {top: local(rect.top), bottom: local(rect.bottom)};
  };
  const {contentHeight, pitch} = geometry;

  const breaks = [];
  const pages = [{footnotes: []}];
  const headings = [];
  let pageStart = 0, notesHeight = 0, forced = false;
  let last = null;  // the last unit placed: {node, pos, top, first (it started its page)}
  let first = true;  // the next unit placed starts the page

  const notesArea = height => height > 0 ? height + footnoteSeparator : 0;
  const fits = (bottom, extraNotes) => bottom - pageStart + notesArea(notesHeight + extraNotes) <= contentHeight + FIT_SLACK_PX;
  /** Starts a new page whose first unit has natural top `top`, with a spacer of `kind` at `pos`. */
  const newPage = (top, pos, kind, colspan) => {
    breaks.push({pos, kind, colspan, height: pitch - (top - pageStart)});
    pageStart = top; notesHeight = 0; first = true;
    pages.push({footnotes: []});
  };
  const place = (node, pos, top, notes) => {
    for (const id of notes) { pages.at(-1).footnotes.push(id); notesHeight += footnoteHeight(id); }
    if (node.type.name === 'heading' && !headings.some(entry => entry.pos === pos)) headings.push({pos, page: pages.length - 1});  // the page of its first line
    last = {node, pos, top, first};
    first = false;
  };
  const notesIn = (node, pos) => {
    const ids = [];
    node.descendants((child, offset) => { if (child.type.name === 'footnote') ids.push({id: child.attrs.id, pos: pos + 1 + offset}); });
    return ids;
  };
  const heightOf = ids => ids.reduce((sum, note) => sum + footnoteHeight(note.id), 0);
  /** Breaks before `pos`, or before the heading just placed when it would be left alone at the page's foot. */
  const breakBefore = (top, pos, kind, colspan) => {
    if (last && !last.first && last.node.type.name === 'heading' && kind === 'block') {
      const heading = last;
      pages.at(-1).footnotes = pages.at(-1).footnotes.filter(id => !notesIn(heading.node, heading.pos).some(note => note.id === id));
      const entry = headings.find(item => item.pos === heading.pos);
      newPage(heading.top, heading.pos, 'block');
      if (entry) entry.page = pages.length - 1;
      place(heading.node, heading.pos, heading.top, notesIn(heading.node, heading.pos).map(note => note.id));
      return;
    }
    newPage(top, pos, kind, colspan);
  };

  /** Lines of a textblock in local coordinates, with each line's start position. */
  const linesOf = element => {
    const rects = [];
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    const range = document.createRange();
    for (let current = walker.nextNode(); current; current = walker.nextNode()) {
      if (current.nodeType === Node.TEXT_NODE) {
        range.selectNodeContents(current);
        for (const rect of range.getClientRects()) if (rect.width > 0) rects.push({top: rect.top, bottom: rect.bottom, left: rect.left});
      } else if (current.matches('img, sup.pw-fn') && !current.closest('.wrap-left, .wrap-right')) {
        const rect = current.getBoundingClientRect();
        rects.push({top: rect.top, bottom: rect.bottom, left: rect.left});
      }
    }
    return groupLines(rects).map(line => ({top: local(line.top), bottom: local(line.bottom), clientLeft: line.left, clientMid: (line.top + line.bottom) / 2}));
  };

  const hasFloat = element => Boolean(element.querySelector('.wrap-left, .wrap-right'));
  const floatBottom = element => Math.max(-Infinity, ...[...element.querySelectorAll('.wrap-left, .wrap-right')].map(child => box(child).bottom));

  /** Places a textblock, splitting it between lines across as many pages as it needs. */
  const placeLines = (node, pos, element, rect, notes) => {
    const lines = linesOf(element);
    if (lines.length < 2 || hasFloat(element)) {
      if (!first) breakBefore(rect.top, pos, 'block');
      place(node, pos, rect.top, notes.map(note => note.id));
      return;
    }
    const lineOf = notePos => {  // which line holds a footnote reference
      const coords = view.coordsAtPos(notePos);
      const y = local((coords.top + coords.bottom) / 2);
      const index = lines.findIndex(line => y >= line.top - 1 && y <= line.bottom + 1);
      return index < 0 ? lines.length - 1 : index;
    };
    const noteLines = notes.map(note => ({...note, line: lineOf(note.pos)}));
    let start = 0;  // first line not yet placed
    let blockTop = rect.top;
    while (start < lines.length) {
      let fitting = 0, extra = 0;
      for (let index = start; index < lines.length; index++) {
        const lineNotes = heightOf(noteLines.filter(note => note.line === index));
        const bottom = index === lines.length - 1 ? Math.max(lines[index].bottom, rect.bottom - lastLinePadding(element)) : lines[index].bottom;
        if (!fits(bottom, extra + lineNotes)) break;
        extra += lineNotes;
        fitting++;
      }
      const remaining = lines.length - start;
      if (fitting === remaining) {
        place(node, pos, blockTop, noteLines.filter(note => note.line >= start).map(note => note.id));
        return;
      }
      const keep = splitIndex(fitting, remaining, first);
      if (keep === 0) {  // the whole rest moves
        if (start === 0) breakBefore(rect.top, pos, 'block');
        else breakAtLine(start);
        continue;
      }
      place(node, pos, blockTop, noteLines.filter(note => note.line >= start && note.line < start + keep).map(note => note.id));
      start += keep;
      breakAtLine(start);
    }
    /** Starts a new page at line `index`: the spacer goes at the line's first position. */
    function breakAtLine(index) {
      const target = view.posAtCoords({left: lines[index].clientLeft + 0.5, top: lines[index].clientMid});
      const inside = target && target.pos > pos && target.pos < pos + node.nodeSize - 1;
      const top = (lines[index - 1].bottom + lines[index].top) / 2;  // the line box top: half the leading above the glyphs
      if (!inside) {  // no position found (an unusual line): keep the paragraph whole on the next page
        if (!first) breakBefore(rect.top, pos, 'block');
        start = lines.length;
        place(node, pos, rect.top, notes.map(note => note.id));
        return;
      }
      newPage(top, target.pos, 'inline');
      blockTop = top;
    }
  };

  /** Places one block (recursing into lists, quotes and tables when they do not fit whole). */
  const placeBlock = (node, pos) => {
    if (node.type.name === 'pageBreak') { forced = true; return; }
    const element = view.nodeDOM(pos);
    if (!(element instanceof HTMLElement)) return;
    const rect = box(element);
    if (forced || node.attrs.pageBreakBefore) {
      if (!first || forced) newPage(rect.top, pos, 'block');
      forced = false;
    }
    const notes = notesIn(node, pos);
    const bottom = hasFloat(element) ? Math.max(rect.bottom, floatBottom(element)) : rect.bottom;
    if (fits(bottom, heightOf(notes))) { place(node, pos, rect.top, notes.map(note => note.id)); return; }
    const name = node.type.name;
    if (SPLITTABLE.has(name)) { placeLines(node, pos, element, rect, notes); return; }
    if (CONTAINERS.has(name) && node.childCount > 0) { node.forEach((child, offset) => placeBlock(child, pos + 1 + offset)); return; }
    if (name === 'table') { placeRows(node, pos); return; }
    if (!first) breakBefore(rect.top, pos, 'block');
    place(node, pos, rect.top, notes.map(note => note.id));
  };

  /** Places a table row by row; a row that does not fit starts the next page with a spacer row. */
  const placeRows = (table, pos) => {
    const columns = table.firstChild ? Array.from({length: table.firstChild.childCount}, (_, index) => table.firstChild.child(index).attrs.colspan ?? 1).reduce((a, b) => a + b, 0) : 1;
    const second = table.childCount > 1 ? view.nodeDOM(pos + 1 + table.firstChild.nodeSize) : null;
    if (!first && second instanceof HTMLElement && !fits(box(second).bottom, 0)) breakBefore(box(view.nodeDOM(pos)).top, pos, 'block');  // never leave a header row alone at a page foot
    table.forEach((row, offset) => {
      const rowPos = pos + 1 + offset;
      const element = view.nodeDOM(rowPos);
      if (!(element instanceof HTMLElement)) return;
      const rect = box(element);
      const notes = notesIn(row, rowPos);
      if (!fits(rect.bottom, heightOf(notes)) && !first) {
        if (offset === 0) breakBefore(box(view.nodeDOM(pos)).top, pos, 'block');
        else newPage(rect.top, rowPos, 'row', columns);
      }
      place(row, rowPos, rect.top, notes.map(note => note.id));
    });
  };

  view.state.doc.forEach((node, offset) => placeBlock(node, offset));
  stack.classList.remove('pw-measuring');
  return {breaks, pages, headings};
}

/** Query. Padding and border below a block's last line, which belongs to the block's height. */
function lastLinePadding(element) {
  const style = getComputedStyle(element);
  return parseFloat(style.paddingBottom) + parseFloat(style.borderBottomWidth);
}

/** Query. Measured top of the content that follows each spacer, in local px, for the correction pass. */
function followingTops(view) {
  const dom = view.dom;
  const origin = dom.getBoundingClientRect();
  const scale = origin.width / dom.offsetWidth || 1;
  return [...dom.querySelectorAll('.pg-spacer')].map(spacer => {
    const next = spacer.classList.contains('pg-inline') ? null : spacer.nextElementSibling;
    const rect = (next ?? spacer).getBoundingClientRect();
    return ((next ? rect.top : rect.bottom) - origin.top) / scale;
  });
}

/**
 * Pure function. Whether two break lists put the same breaks in the same places (heights aside).
 *
 * @example sameBreaks([{pos: 4, kind: 'block'}], [{pos: 4, kind: 'block', height: 9}]) // true
 */
export function sameBreaks(a, b) {
  return a.length === b.length && a.every((item, index) => item.pos === b[index].pos && item.kind === b[index].kind);
}

/**
 * The pagination extension. Options:
 *   geometry(): {contentHeight, pitch} of the current page, or null for one continuous column (draft view)
 *   footnoteHeight(id): px a footnote takes at a page's foot
 *   footnoteSeparator: px of the separator rule and its spacing above a page's footnotes
 *   onLayout({pages, headings, paged}): receives every new layout
 */
export const Pagination = Extension.create({
  name: 'pagination',
  addOptions: () => ({geometry: () => null, footnoteHeight: () => 0, footnoteSeparator: 0, onLayout: () => {}}),
  addProseMirrorPlugins() {
    const options = this.options;
    return [new Plugin({
      key: paginationKey,
      state: {
        init: (_, state) => DecorationSet.empty,
        apply: (tr, decorations, _, state) => {
          const breaks = tr.getMeta(paginationKey)?.breaks;
          return breaks ? breakDecorations(state.doc, breaks) : decorations.map(tr.mapping, tr.doc);
        },
      },
      props: {decorations: state => paginationKey.getState(state)},
      view: view => {
        let scheduled = false, passes = 0, destroyed = false;
        /** Command. Measures and dispatches new breaks if they changed; runs before the next paint. */
        const run = () => {
          scheduled = false;
          if (destroyed || !view.dom.isConnected) return;
          const geometry = options.geometry();
          const current = currentBreaks(view.state);
          if (!geometry) {
            if (current.length) view.dispatch(view.state.tr.setMeta(paginationKey, {breaks: []}).setMeta('addToHistory', false));
            options.onLayout({pages: [{footnotes: []}], headings: [], paged: false});
            return;
          }
          const result = measure(view, geometry, options.footnoteHeight, options.footnoteSeparator);
          options.onLayout({pages: result.pages, headings: result.headings, paged: true});
          let next = result.breaks;
          if (sameBreaks(current, next)) {
            const heights = correctHeights(current, followingTops(view), geometry.pitch);
            if (heights.every((height, index) => Math.abs(height - current[index].height) < CORRECT_EPS_PX)) return;
            next = current.map((spec, index) => ({...spec, height: heights[index]}));
          }
          if (++passes > MAX_PASSES) return;  // never loop: a layout that will not settle keeps its last breaks
          view.dispatch(view.state.tr.setMeta(paginationKey, {breaks: next}).setMeta('addToHistory', false));
        };
        const schedule = () => { if (!scheduled) { scheduled = true; queueMicrotask(run); } };
        const relayout = () => { passes = 0; schedule(); };
        view.dom.addEventListener('pw-relayout', relayout);
        document.fonts?.addEventListener('loadingdone', relayout);
        relayout();
        return {
          update: (_, previous) => {
            if (view.state.doc !== previous.doc) { passes = 0; schedule(); }
            else if (paginationKey.getState(view.state) !== paginationKey.getState(previous)) schedule();  // new spacers: check them
          },
          destroy: () => { destroyed = true; view.dom.removeEventListener('pw-relayout', relayout); document.fonts?.removeEventListener('loadingdone', relayout); },
        };
      },
    })];
  },
});

/** Command. Asks the pagination engine to measure again (page setup, view mode or fonts changed). */
export function relayout(view) {
  view.dom.dispatchEvent(new CustomEvent('pw-relayout'));
}
