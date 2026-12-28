/**
 * The graph document (what is saved to a file) and its undo history.
 *
 * The document is plain JSON (see `blankDocument`). The UI mutates `graph.doc` through the commands here, each of which
 * records an undo step first. Typing in one field, or dragging one slider, coalesces into a single step.
 */
import {nextColor} from './palette.js';

export const DOC_VERSION = 1;
const COALESCE_MS = 1200;  // edits with the same key closer together than this are one undo step (a burst of typing)
const DEFAULT_SLIDER = {min: '-10', max: '10', step: '', playing: false, speed: 1, loop: 'pingpong'};
const DEFAULT_VIEW = {xmin: -10, xmax: 10, ymin: -7, ymax: 7};

let idCounter = 0;

/**
 * Near-pure function (reads the clock and a counter). A new unique id for an item or table column.
 *
 * @returns {string}
 * @example // newId() -> 'i1734791234567-1'
 */
export function newId() {
  idCounter += 1;
  return `i${Date.now().toString(36)}${idCounter.toString(36)}`;
}

/**
 * Pure function. Default graph-paper settings.
 *
 * @returns {object}
 * @example defaultSettings().degrees // false
 */
export function defaultSettings() {
  return {degrees: false, grid: true, minorGrid: true, axes: true, axisNumbers: true, piTicksX: false, xLabel: '', yLabel: '', lockAspect: true};
}

/**
 * Near-pure function (new ids). An expression row with default style.
 *
 * @param {string} latex
 * @param {string} color
 * @param {object} [extra] - fields to override (slider, domain, label, style)
 * @returns {object}
 * @example makeExpr('y=x^2', '#c74440').type // 'expr'
 */
export function makeExpr(latex, color, extra = {}) {
  return {
    id: newId(), type: 'expr', latex, color, hidden: false,
    lineStyle: 'solid', lineWidth: 2.5, lineOpacity: 0.9, fillOpacity: 0.25, pointStyle: 'point', pointSize: 9,
    slider: {...DEFAULT_SLIDER}, domain: {min: '', max: ''}, label: {show: false, text: ''},
    ...extra,
  };
}

/**
 * Near-pure function (new ids). A table with an x column and one y column.
 *
 * @param {string} color
 * @param {object[]} [columns] - column overrides ({latex, values, ...})
 * @returns {object}
 * @example makeTable('#2d70b3').columns.length // 2
 */
export function makeTable(color, columns = null) {
  const base = columns ?? [{latex: 'x_1', values: ['', '', '']}, {latex: 'y_1', values: ['', '', '']}];
  return {
    id: newId(), type: 'table',
    columns: base.map((column, i) => ({
      id: newId(), latex: column.latex, values: column.values, color: column.color ?? color, hidden: i === 0 ? true : false,
      pointStyle: 'point', pointSize: 9, lines: false, lineStyle: 'solid', lineWidth: 2.5, drag: 'both', ...column,
    })),
  };
}

/**
 * Near-pure function (new ids). A note row (free text).
 *
 * @param {string} text
 * @returns {object}
 * @example makeNote('Hello').text // 'Hello'
 */
export function makeNote(text) {
  return {id: newId(), type: 'note', text};
}

/**
 * Near-pure function (new ids). A folder row; items join it through `item.folder`.
 *
 * @param {string} title
 * @returns {object}
 * @example makeFolder('Wings').collapsed // false
 */
export function makeFolder(title) {
  return {id: newId(), type: 'folder', title, collapsed: false, hidden: false};
}

/**
 * Near-pure function (new ids). An empty document with one empty expression row.
 *
 * @returns {object}
 * @example blankDocument().items.length // 1
 */
export function blankDocument() {
  return {version: DOC_VERSION, title: 'Untitled graph', settings: defaultSettings(), viewport: {...DEFAULT_VIEW}, items: [makeExpr('', nextColor(0))]};
}

/**
 * Near-pure function (new ids for items that lack one). Fills defaults into a loaded or demo document so older or
 * hand-written files work: missing settings, styles, ids.
 *
 * @param {object} raw - parsed JSON
 * @returns {object} a complete document
 * @example normalizeDocument({items: [{type: 'expr', latex: 'y=x'}]}).items[0].lineWidth // 2.5
 */
export function normalizeDocument(raw) {
  if (!raw || !Array.isArray(raw.items)) throw new Error('Not a Penguin Graph file: it has no "items" list.');
  let colorCount = 0;
  const items = raw.items.map(item => {
    if (item.type === 'expr' || !item.type) {
      const color = item.color ?? nextColor(colorCount);
      colorCount += 1;
      const made = makeExpr(item.latex ?? '', color);
      return {...made, ...item, type: 'expr', id: item.id ?? made.id, slider: {...DEFAULT_SLIDER, ...item.slider}, domain: {...made.domain, ...item.domain}, label: {...made.label, ...item.label}};
    }
    if (item.type === 'table') {
      const color = item.columns?.[1]?.color ?? nextColor(colorCount);
      colorCount += 1;
      const made = makeTable(color, item.columns);
      return {...made, ...item, columns: made.columns};
    }
    if (item.type === 'note') return {...makeNote(''), ...item};
    if (item.type === 'folder') return {...makeFolder(''), ...item};
    throw new Error(`Unknown item type "${item.type}" in the file.`);
  });
  return {version: DOC_VERSION, title: raw.title ?? 'Untitled graph', settings: {...defaultSettings(), ...raw.settings}, viewport: {...DEFAULT_VIEW, ...raw.viewport}, items};
}

/**
 * The live document plus undo history. One instance (`graph`) is shared by the whole app.
 */
class GraphState {
  doc = $state(blankDocument());
  past = $state([]);
  future = $state([]);
  selectedId = $state(null);
  fileName = $state(null);  // name of the file last opened or saved, shown in the bar
  dirty = $state(false);
  #lastKey = null;
  #lastTime = 0;

  /**
   * Command. Records an undo step before a change (pushes a snapshot of the document onto `past`, clears `future`).
   * Calls with the same non-null key within COALESCE_MS share one step.
   *
   * @param {string|null} key - coalescing key, e.g. 'latex:<id>'
   * @returns {void}
   */
  record(key = null) {
    const now = performance.now();
    const coalesce = key !== null && key === this.#lastKey && now - this.#lastTime < COALESCE_MS;
    this.#lastKey = key;
    this.#lastTime = now;
    this.dirty = true;
    if (coalesce) return;
    this.past.push(JSON.stringify($state.snapshot(this.doc)));
    this.future = [];
  }

  /** Command. Restores the previous document (moves the current one onto `future`). */
  undo() {
    if (!this.past.length) return;
    this.future.push(JSON.stringify($state.snapshot(this.doc)));
    this.doc = JSON.parse(this.past.pop());
    this.#lastKey = null;
  }

  /** Command. Re-applies the last undone change. */
  redo() {
    if (!this.future.length) return;
    this.past.push(JSON.stringify($state.snapshot(this.doc)));
    this.doc = JSON.parse(this.future.pop());
    this.#lastKey = null;
  }

  /**
   * Command. Replaces the whole document (open file, demo, new), clearing history.
   *
   * @param {object} doc - a normalized document
   * @param {string|null} fileName
   */
  load(doc, fileName = null) {
    this.doc = doc;
    this.past = [];
    this.future = [];
    this.selectedId = null;
    this.fileName = fileName;
    this.dirty = false;
    this.#lastKey = null;
  }

  /**
   * Query. The item with this id, or undefined.
   *
   * @param {string} id
   * @returns {object|undefined}
   */
  item(id) {
    return this.doc.items.find(item => item.id === id);
  }

  /**
   * Query. How many coloured rows exist (to pick the next colour).
   *
   * @returns {number}
   */
  colorCount() {
    return this.doc.items.filter(item => item.type === 'expr' || item.type === 'table').length;
  }

  /**
   * Command. Inserts a new item after `afterId` (or at the end), records an undo step, selects it.
   *
   * @param {object} item
   * @param {string|null} afterId
   * @returns {object} the inserted item (the reactive proxy)
   */
  insert(item, afterId = null) {
    this.record();
    const index = afterId ? this.doc.items.findIndex(other => other.id === afterId) + 1 : this.doc.items.length;
    const after = afterId && this.item(afterId);
    if (after?.folder) item.folder = after.folder;
    if (after?.type === 'folder') item.folder = after.id;
    this.doc.items.splice(index, 0, item);
    this.selectedId = item.id;
    return this.doc.items[index];
  }

  /**
   * Command. Inserts several items after `afterId` as one undo step, selects the last.
   *
   * @param {object[]} items
   * @param {string|null} afterId
   */
  insertMany(items, afterId = null) {
    this.record();
    const index = afterId ? this.doc.items.findIndex(other => other.id === afterId) + 1 : this.doc.items.length;
    this.doc.items.splice(index, 0, ...items);
    this.selectedId = items.at(-1).id;
  }

  /**
   * Command. Deletes an item (and a folder's members), records an undo step.
   *
   * @param {string} id
   */
  remove(id) {
    this.record();
    this.doc.items = this.doc.items.filter(item => item.id !== id && item.folder !== id);
    if (!this.doc.items.length) this.doc.items.push(makeExpr('', nextColor(0)));
  }

  /**
   * Command. Sets fields of an item, recording an undo step (coalesced by key).
   *
   * @param {string} id
   * @param {object} fields
   * @param {string|null} key - coalescing key
   */
  update(id, fields, key = null) {
    const item = this.item(id);
    if (!item) throw new Error(`No item ${id}`);
    this.record(key);
    Object.assign(item, fields);
  }

  /**
   * Command. Applies a new order of the SHOWN items (a drag in the list), records one undo step. Items not in `ids`
   * (members of a folded folder) stay right behind their folder.
   *
   * @param {string[]} ids
   */
  setOrder(ids) {
    const byId = new Map(this.doc.items.map(item => [item.id, item]));
    const unseen = this.doc.items.filter(item => !ids.includes(item.id));
    const order = ids.map(id => byId.get(id));
    for (const item of unseen) {
      const at = order.findIndex(other => other.id === item.folder);
      order.splice(at < 0 ? order.length : at + 1 + order.filter(o => unseen.includes(o) && o.folder === item.folder).length, 0, item);
    }
    if (order.every((item, i) => item === this.doc.items[i])) return;
    this.record();
    this.doc.items = order;
  }

  /**
   * Command. Moves an item to a new index, records an undo step.
   *
   * @param {string} id
   * @param {number} toIndex
   */
  move(id, toIndex) {
    this.record();
    const from = this.doc.items.findIndex(item => item.id === id);
    const [item] = this.doc.items.splice(from, 1);
    this.doc.items.splice(toIndex, 0, item);
  }
}

export const graph = new GraphState();
