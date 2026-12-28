// Node view of the table of contents: one row per heading (down to the node's depth) with a dotted leader and the page
// number the pagination engine found. Rows link to their headings. Rebuilt from the document on every change.
import {ed, layout} from '../state.svelte.js';

/**
 * Pure function. Table-of-contents rows: headings down to `depth`, each with its page (1-based) when known.
 *
 * @example tocRows([{pos: 4, level: 1, text: 'Intro'}, {pos: 30, level: 4, text: 'Deep'}], [{pos: 4, page: 1}], 3)
 * // [{pos: 4, level: 1, text: 'Intro', page: 2}]
 */
export function tocRows(headings, pages, depth) {
  const pageAt = new Map(pages.map(entry => [entry.pos, entry.page]));
  return headings.filter(heading => heading.level <= depth && heading.text.trim())
    .map(heading => ({...heading, page: pageAt.has(heading.pos) ? pageAt.get(heading.pos) + 1 : null}));
}

/** Command. Creates the node view (Tiptap addNodeView). */
export function tocNodeView({node: initial, editor}) {
  let node = initial;
  const dom = document.createElement('div');
  dom.className = 'pw-toc';
  dom.contentEditable = 'false';
  dom.dataset.toc = '';
  let drawn = '';
  /** Command. Redraws the rows when the headings, page numbers or title changed. */
  function draw() {
    const headings = [];
    editor.state.doc.descendants((child, pos) => {
      if (child.type.name === 'heading') headings.push({pos, level: child.attrs.level, text: child.textContent});
      return child.isBlock && child.type.name !== 'heading';
    });
    const rows = tocRows(headings, layout.current.headings, node.attrs.depth);
    const key = JSON.stringify([node.attrs, rows]);
    if (key === drawn) return;
    drawn = key;
    dom.replaceChildren();
    const title = document.createElement('div');
    title.className = 'pw-toc-title';
    title.textContent = node.attrs.title;
    dom.append(title);
    if (!rows.length) {
      const empty = document.createElement('div');
      empty.className = 'pw-toc-empty';
      empty.textContent = 'Add headings (Heading 1 to 3) and they appear here.';
      dom.append(empty);
    }
    for (const row of rows) {
      const line = document.createElement('a');
      line.className = `pw-toc-row level-${row.level}`;
      line.href = '#';
      line.addEventListener('click', event => {
        event.preventDefault();
        editor.chain().setTextSelection(row.pos + 1).scrollIntoView().run();
        editor.view.focus();
      });
      const text = document.createElement('span');
      text.className = 'pw-toc-text';
      text.textContent = row.text;
      const leader = document.createElement('span');
      leader.className = 'pw-toc-leader';
      const page = document.createElement('span');
      page.className = 'pw-toc-page';
      page.textContent = row.page ?? '';
      line.append(text, leader, page);
      dom.append(line);
    }
  }
  const stop = $effect.root(() => { $effect(() => { void ed.tick; void layout.current; draw(); }); });
  return {
    dom,
    update(next) {
      if (next.type !== node.type) return false;
      node = next;
      draw();
      return true;
    },
    ignoreMutation: () => true,
    stopEvent: event => Boolean(event.target.closest?.('.pw-toc-row')),  // a row is a link; elsewhere a click selects the whole table
    destroy: stop,
  };
}
