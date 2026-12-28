/**
 * The document engine: turns the rows of a graph document into plot specs and per-row results.
 *
 * Pipeline (see `Builder`): parse every row -> classify -> collect definitions (sliders, `a = ...`, table columns,
 * regression parameters) -> order them by dependency -> evaluate them into one shared `scope` -> compile every plotted row
 * into a plot spec. Compiled functions read `scope` at call time, so dragging a slider only rewrites scope values
 * (`Analysis.applySliders`): nothing is parsed or compiled again. The `Engine` decides which of the two paths a change needs.
 *
 * Plot specs (consumed by render/geometry.js and render/plots.js):
 *   explicit    {f, fi, axis: 'x'|'y', domain, ineq}      y = f(x) or x = f(y); ineq is the comparison or null
 *   parametric  {fx, fy, tmin, tmax}                      also polar curves
 *   implicit    {conds: [{F, Fi, op}]}                    every condition must hold
 *   points      {points: [[x, y]], drag, labels?}         drag: null or a descriptor for the App (see `dragFor`)
 *   polygon     {points: [[x, y]]}
 * Every spec also has {key, stamp, itemId, columnId?, sliderDeps}. `key` names the expression (it changes when the
 * expression changes); `stamp` names the slider values it was computed for (so cached geometry is reused exactly when
 * both match).
 */
import {parseLatex, ParseError} from '../parse.js';
import {CONSTANT_NAMES, sym, bin} from '../ast.js';
import {MathError, Point} from '../builtins.js';
import {compileLowered, scopeKinds} from '../compile.js';
import {compileIntervalLowered} from '../interval.js';
import {evaluate} from '../evaluate.js';
import {fitModel} from '../numeric.js';
import {lower, freeVars, substituteAll} from './lower.js';
import {elementAt, isListKind} from './kinds.js';
import {classifyStatement, isNumberLiteral} from './classify.js';
import {describeValue, describeNumber} from './describe.js';

const CONSTANTS = new Set(CONSTANT_NAMES);
const DEFAULT_PARAMETRIC_RANGE = [0, 1];  // Desmos' default t range: a bare (cos 2πt, sin 2πt) is one turn
const DEFAULT_POLAR_TURNS = 12;  // polar curves default to 12π radians: roses and spirals close or show their shape
const STAMP_SEPARATOR = ',';
const NUMBER_CELL = /^\s*-?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?\s*$/;

/**
 * Pure function. A short stable hash of a string (cyrb-style, 32 bits), base 36: keys for cached geometry.
 *
 * @param {string} text
 * @returns {string}
 * @example hashString('y=x^2') === hashString('y=x^2') // true
 * @example hashString('a') === hashString('b') // false
 */
export function hashString(text) {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ code, 2654435761);
    h2 = Math.imul(h2 ^ code, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(36) + (h1 >>> 0).toString(36);
}

/**
 * Pure function. The message to show for an error raised while analysing a row.
 *
 * @param {Error} error
 * @returns {string}
 * @example errorMessage(new MathError('Undefined variable: a')) // 'Undefined variable: a'
 */
function errorMessage(error) {
  if (error instanceof ParseError || error instanceof MathError) return error.message;
  console.error('Penguin Graph: unexpected engine error', error);  // a bug, not user error: reported here and on the row
  return `Internal error: ${error.message}`;
}

/**
 * Pure function. Parses the expression rows of a document (reusing the previous parse of a row whose text is unchanged).
 *
 * @param {object[]} items - document items
 * @param {Map<string, object>} [previous] - entries of the last call, by item id
 * @returns {Map<string, object>} id -> {item, latex, ast, statement, error}
 * @example prepare([{id: 'a', type: 'expr', latex: 'y=x'}]).get('a').statement.kind // 'explicit'
 */
export function prepare(items, previous = new Map()) {
  const entries = new Map();
  for (const item of items) {
    if (item.type !== 'expr') continue;
    const cached = previous.get(item.id);
    if (cached && cached.latex === item.latex) { entries.set(item.id, {...cached, item}); continue; }
    const entry = {item, latex: item.latex, ast: null, statement: {kind: 'empty'}, error: null};
    try {
      entry.ast = parseLatex(item.latex);
      entry.statement = classifyStatement(entry.ast);
    } catch (error) {
      if (!(error instanceof ParseError)) throw error;
      entry.error = error.message;
    }
    entries.set(item.id, entry);
  }
  return entries;
}

/**
 * Pure function. A string that changes exactly when the document needs a full re-analysis: it ignores slider VALUES
 * (those take the fast path) and every style field.
 *
 * @param {object[]} items
 * @param {{degrees?: boolean}} settings
 * @param {Map<string, object>} entries - from prepare
 * @returns {string}
 * @example structureKey([], {degrees: false}, new Map()) // 'deg0'
 */
export function structureKey(items, settings, entries) {
  const folderHidden = new Set(items.filter(i => i.type === 'folder' && i.hidden).map(i => i.id));
  const parts = [`deg${settings.degrees ? 1 : 0}`];
  for (const item of items) {
    const hidden = item.hidden || folderHidden.has(item.folder) ? 'h' : 'v';
    if (item.type === 'expr') {
      const {statement} = entries.get(item.id);
      const text = statement.kind === 'slider' ? `S:${statement.name}` : item.latex;
      parts.push(`${item.id}|${hidden}|${text}|${item.domain?.min}|${item.domain?.max}`);
    } else if (item.type === 'table') {
      parts.push(`${item.id}|${item.columns.map(c => `${c.id}:${c.latex}:${c.hidden ? 'h' : 'v'}:${c.drag}:${c.values.join(';')}`).join('|')}`);
    } else if (item.type === 'folder') {
      parts.push(`${item.id}|${item.hidden ? 'h' : 'v'}`);
    }
  }
  return parts.join('\n');
}

/** Builds one Analysis from a document's items. Single use: `new Builder(...).build()`. */
class Builder {
  scope = {};
  rows = new Map();  // item id -> row info (what the list shows)
  plots = [];
  defs = [];  // definitions in dependency order, once sorted
  functions = {};
  byName = new Map();  // defined name -> its definition
  sliders = new Map();  // slider name -> {itemId, value}
  pointSpecs = [];

  /**
   * Command. Sets up for one analysis.
   *
   * @param {object[]} items
   * @param {{degrees?: boolean}} settings
   * @param {Map<string, object>} entries - from prepare
   */
  constructor(items, settings, entries) {
    this.items = items;
    this.degrees = !!settings.degrees;
    this.entries = entries;
    this.env = {functions: this.functions, degrees: this.degrees};
    this.folderHidden = new Set(items.filter(i => i.type === 'folder' && i.hidden).map(i => i.id));
  }

  /**
   * Command (runs everything). The finished analysis.
   *
   * @returns {Analysis}
   */
  build() {
    for (const item of this.items) {
      const info = {kind: 'empty', plotted: false, name: null, display: null, error: null, missing: [], sliderValue: null};
      this.rows.set(item.id, info);
    }
    for (const [id, entry] of this.entries) if (entry.error) this.fail(id, entry.error);
    this.collectFunctions();
    this.collectDefinitions();
    this.sortDefinitions();
    this.runDefinitions();
    this.functionSig = Object.entries(this.functions).map(([name, f]) => `${name}(${f.params})=${f.text}`).sort().join(';');
    this.buildPlots();
    return new Analysis(this);
  }

  /**
   * Command. Records an error on a row (only the first error of a row is kept).
   *
   * @param {string} id - item id
   * @param {string} message
   * @param {string[]} [missing] - undefined variable names the row could offer sliders for
   */
  fail(id, message, missing = []) {
    const info = this.rows.get(id);
    if (info.error) return;
    info.error = message;
    info.missing = missing;
  }

  /** Query. Whether an item's plots are shown (not hidden itself, nor inside a hidden folder). */
  visible(item) {
    return !item.hidden && !this.folderHidden.has(item.folder);
  }

  /** Command. Registers every `f(x) = ...` row as a user function. */
  collectFunctions() {
    for (const [id, entry] of this.entries) {
      const s = entry.statement;
      if (s.kind !== 'function' || entry.error) continue;
      if (Object.hasOwn(this.functions, s.name)) { this.fail(id, `${s.name} is already defined`); continue; }
      this.functions[s.name] = {params: s.params, body: s.body, itemId: id, text: entry.latex};
    }
  }

  /**
   * Command. Lowers a parsed tree, reporting a problem on the row.
   *
   * @param {string} id
   * @param {object} ast
   * @returns {object|null} the lowered tree, or null (the row has the error)
   */
  lowerFor(id, ast) {
    try {
      return lower(ast, this.env);
    } catch (error) {
      this.fail(id, errorMessage(error));
      return null;
    }
  }

  /** Command. Creates one definition per slider, `a = ...` row, table column and regression. */
  collectDefinitions() {
    const pending = [];
    for (const item of this.items) {
      if (item.type === 'expr') this.collectExpression(item, pending);
      if (item.type === 'table') this.collectTable(item);
    }
    for (const {item, entry} of pending) this.collectRegression(item, entry);
  }

  /**
   * Command. Adds the definition of one expression row (a slider or `a = ...`); regressions wait until all names exist.
   *
   * @param {object} item
   * @param {object[]} pending - regressions to handle after the other definitions
   */
  collectExpression(item, pending) {
    const entry = this.entries.get(item.id);
    const s = entry.statement;
    const info = this.rows.get(item.id);
    if (entry.error) return;
    if (s.kind === 'regression') { pending.push({item, entry}); return; }
    if (s.kind === 'slider') {
      this.addDefinition({id: item.id, itemId: item.id, names: [s.name], literal: true, value: s.value, deps: new Set(), text: ''});
      info.kind = 'slider'; info.name = s.name;
    } else if (s.kind === 'definition') {
      const lowered = this.lowerFor(item.id, s.body);
      if (!lowered) return;
      this.addDefinition({id: item.id, itemId: item.id, names: [s.name], lowered, rawDeps: freeVars(lowered), text: entry.latex});
      info.kind = 'definition'; info.name = s.name;
    }
  }

  /**
   * Command. Adds the definitions of a table: one list per column, named by the column's header.
   *
   * @param {object} table
   */
  collectTable(table) {
    const info = this.rows.get(table.id);
    info.kind = 'table';
    table.columns.forEach((column, index) => {
      let header;
      try {
        header = parseLatex(column.latex);
      } catch (error) {
        if (!(error instanceof ParseError)) throw error;
        this.fail(table.id, `Column ${index + 1}: ${error.message}`);
        return;
      }
      const named = header?.type === 'sym';
      const cells = column.values.map(text => this.parseCell(table.id, index, text));
      const rawDeps = new Set();
      let lowered = null;
      if (named) {
        for (const cell of cells) if (cell.lowered) for (const n of freeVars(cell.lowered)) rawDeps.add(n);
      } else if (header) {
        lowered = this.lowerFor(table.id, header);
        if (lowered) for (const n of freeVars(lowered)) rawDeps.add(n);
      }
      this.addDefinition({
        id: column.id, itemId: table.id, columnId: column.id, names: named ? [header.name] : [], table: true, cells, lowered, rawDeps,
        text: `${column.latex}:${column.values.join(';')}`, headerless: !header,
      });
    });
  }

  /**
   * Command. Parses one table cell (blank, a number, or an expression that may use other names).
   *
   * @param {string} tableId
   * @param {number} columnIndex
   * @param {string} text
   * @returns {{text: string, ast: object|null, lowered: object|null, number: number|null}}
   */
  parseCell(tableId, columnIndex, text) {
    if (!text.trim()) return {text, ast: null, lowered: null, number: NaN};
    if (NUMBER_CELL.test(text)) return {text, ast: null, lowered: null, number: Number(text)};
    try {
      const ast = parseLatex(text);
      const lowered = ast ? this.lowerFor(tableId, ast) : null;
      return {text, ast, lowered, number: null};
    } catch (error) {
      if (!(error instanceof ParseError)) throw error;
      this.fail(tableId, `Column ${columnIndex + 1}: ${error.message}`);
      return {text, ast: null, lowered: null, number: NaN};
    }
  }

  /**
   * Command. Adds the definition of a regression: its parameters are the names in the model that nothing else defines.
   *
   * @param {object} item
   * @param {object} entry
   */
  collectRegression(item, entry) {
    const left = this.lowerFor(item.id, entry.statement.left);
    const right = this.lowerFor(item.id, entry.statement.right);
    if (!left || !right) return;
    const rightNames = freeVars(right);
    const params = [...rightNames].filter(n => !this.byName.has(n) && !CONSTANTS.has(n) && n !== 'x' && n !== 'y');
    const rawDeps = new Set([...freeVars(left), ...rightNames].filter(n => !params.includes(n)));
    this.addDefinition({id: item.id, itemId: item.id, names: params, regression: {left, right, params}, rawDeps, text: entry.latex});
    const info = this.rows.get(item.id);
    info.kind = 'regression'; info.plotted = true;
  }

  /**
   * Command. Registers a definition; a name that is already taken is an error on the later row.
   *
   * @param {object} def
   */
  addDefinition(def) {
    def.rawDeps ??= new Set();
    for (const name of def.names) {
      if (CONSTANTS.has(name)) { this.fail(def.itemId, `${name} is a constant`); return; }
      if (this.byName.has(name)) { this.fail(def.itemId, `${name} is already defined`); return; }
    }
    for (const name of def.names) this.byName.set(name, def);
    this.defs.push(def);
  }

  /** Command. Orders definitions so each comes after those it uses; a cycle is an error on its rows. */
  sortDefinitions() {
    const sorted = [], state = new Map();
    const visit = def => {
      if (state.get(def) === 'done') return;
      if (state.get(def) === 'active') { this.fail(def.itemId, 'Circular definition'); return; }
      state.set(def, 'active');
      def.deps = new Set();
      for (const name of def.rawDeps) {
        const dep = this.byName.get(name);
        if (!dep) continue;
        def.deps.add(name);
        if (dep !== def) visit(dep); else this.fail(def.itemId, `${name} is defined in terms of itself`);
      }
      state.set(def, 'done');
      sorted.push(def);
    };
    this.defs.forEach(visit);
    this.defs = sorted.filter(def => !this.rows.get(def.itemId).error || def.table);
    for (const def of this.defs) {
      def.sliderDeps = new Set(def.literal ? def.names : []);
      const sigs = [];
      for (const name of def.deps) {
        const dep = this.byName.get(name);
        for (const s of dep.sliderDeps ?? []) def.sliderDeps.add(s);
        if (dep.sig) sigs.push(dep.sig);
      }
      def.sig = def.literal ? '' : hashString(`${def.text}|${this.degrees}|${sigs.join(',')}`);
    }
  }

  /** Command. Computes every definition once, in order, into the shared scope. */
  runDefinitions() {
    for (const name of Object.keys(this.scope)) delete this.scope[name];
    for (const def of this.defs) this.runDefinition(def, true);
  }

  /**
   * Command (writes scope and the row's display). Computes one definition. `first` compiles its code (kept for reruns).
   *
   * @param {object} def
   * @param {boolean} first
   */
  runDefinition(def, first) {
    const info = this.rows.get(def.itemId);
    try {
      if (def.literal) { this.scope[def.names[0]] = def.value; this.sliders.set(def.names[0], {itemId: def.itemId, value: def.value}); info.display = describeNumber(def.value); info.sliderValue = def.value; return; }
      if (def.table) { this.runTableColumn(def, first); return; }
      if (def.regression) { this.runRegression(def, first); return; }
      if (first) {
        this.assertDefined(def.itemId, def.lowered, []);
        def.compiled = compileLowered(def.lowered, [], this.scope);
      }
      const value = def.compiled.fn();
      this.scope[def.names[0]] = value;
      info.display = describeValue(value);
    } catch (error) {
      this.fail(def.itemId, errorMessage(error), error.missing);
      for (const name of def.names) delete this.scope[name];
    }
  }

  /**
   * Command. Throws a MathError naming the first variable of a lowered tree that nothing defines.
   *
   * @param {string} id - item id, for the error
   * @param {object} lowered
   * @param {string[]} params - names bound by the caller (x, y, t ...)
   */
  assertDefined(id, lowered, params) {
    const missing = [...freeVars(lowered)].filter(n => !params.includes(n) && !(n in this.scope) && !CONSTANTS.has(n));
    if (!missing.length) return;
    const error = new MathError(`Undefined variable: ${missing[0]}`);
    error.missing = missing;
    throw error;
  }

  /**
   * Command (writes scope). Evaluates a table column's cells into a list of numbers (NaN for blanks and bad cells).
   *
   * @param {object} def
   * @param {boolean} first
   */
  runTableColumn(def, first) {
    if (def.lowered) {  // a computed column: its header is an expression over other columns
      if (first) { this.assertDefined(def.itemId, def.lowered, []); def.compiled = compileLowered(def.lowered, [], this.scope); }
      const value = def.compiled.fn();
      def.value = isListKind(def.compiled.kind) ? value : [value];
    } else {
      def.value = def.cells.map(cell => {
        if (cell.number !== null) return cell.number;
        if (!cell.lowered) return NaN;
        try {
          this.assertDefined(def.itemId, cell.lowered, []);
          const value = evaluate(cell.ast, this.scope, this.env);
          return typeof value === 'number' ? value : NaN;
        } catch (error) {
          this.fail(def.itemId, errorMessage(error), error.missing);
          return NaN;
        }
      });
    }
    if (def.names[0]) this.scope[def.names[0]] = def.value;
  }

  /**
   * Command (writes scope and the row's display). Fits a regression: the parameters go into scope; the row shows them with r².
   *
   * @param {object} def
   * @param {boolean} first
   */
  runRegression(def, first) {
    const {left, right, params} = def.regression;
    const info = this.rows.get(def.itemId);
    if (first) {
      this.assertDefined(def.itemId, left, []);
      const kinds = scopeKinds(this.scope);
      const lists = [...freeVars(right)].filter(n => !params.includes(n) && kinds(n) === 'list');
      if (lists.length !== 1) throw new MathError('The model needs exactly one list of x values, like x_1');
      if (!params.length) throw new MathError('The model has no parameters to fit');
      for (const p of params) this.scope[p] = NaN;
      const model = substituteAll(right, new Map([[lists[0], sym('x')]]));
      def.regression.model = model;
      def.regression.fit = compileLowered(model, ['x', ...params], this.scope, name => (name === 'x' || params.includes(name) ? 'number' : scopeKinds(this.scope)(name)));
      def.regression.curve = compileLowered(model, ['x'], this.scope, name => (name === 'x' ? 'number' : scopeKinds(this.scope)(name)));
      def.regression.xs = lists[0];
      def.regression.y = compileLowered(left, [], this.scope);
    }
    const {fit, xs, y} = def.regression;
    const xValues = this.scope[xs], yValues = y.fn();
    if (!Array.isArray(yValues)) throw new MathError('The left side must be a list of y values');
    const previous = params.map(p => this.scope[p]);
    const initial = previous.every(Number.isFinite) ? previous : undefined;
    const result = fitModel((p, x) => fit.fn(x, ...p), params.length, xValues, yValues, {initial});
    params.forEach((p, i) => { this.scope[p] = result.params[i]; });
    def.regression.result = result;
    const fitted = params.map(p => `${p} = ${describeNumber(this.scope[p])}`);
    info.display = `${fitted.join('   ')}   R² = ${describeNumber(result.r2)}`;
    if (!result.converged) info.display += '   (did not converge)';
  }

  /** Command. Creates the plot specs of every visible expression row, table and regression. */
  buildPlots() {
    for (const item of this.items) {
      const info = this.rows.get(item.id);
      if (item.type === 'table') { if (this.visible(item)) this.plotTable(item); continue; }
      if (item.type !== 'expr') continue;
      const entry = this.entries.get(item.id);
      if (entry.error || info.error) continue;
      try {
        this.plotEntry(item, entry, info);
      } catch (error) {
        this.fail(item.id, errorMessage(error), error.missing);
      }
    }
  }

  /**
   * Command. Plots one expression row according to its kind and fills in what the list shows for it.
   *
   * @param {object} item
   * @param {object} entry
   * @param {object} info
   */
  plotEntry(item, entry, info) {
    const s = entry.statement;
    const shown = this.visible(item);
    switch (s.kind) {
      case 'empty': return;
      case 'slider': case 'definition': return;
      case 'regression': if (shown) this.plotRegression(item); return;
      case 'function': {
        info.kind = 'function'; info.name = s.name; info.plotted = s.params.length === 1;
        if (info.plotted && shown) this.plotExplicit(item, entry, {axis: 'x', body: s.body, op: '=', params: s.params});
        return;
      }
      case 'explicit': info.kind = s.op === '=' ? 'curve' : 'inequality'; info.plotted = true; if (shown) this.plotExplicit(item, entry, s); return;
      case 'implicit': info.kind = s.conds.every(c => c.op === '=') ? 'curve' : 'inequality'; info.plotted = true; if (shown) this.plotImplicit(item, entry, s); return;
      case 'polar': info.kind = 'curve'; info.plotted = true; if (shown) this.plotPolar(item, entry, s); return;
      case 'value': this.plotValue(item, entry, info, s.body, shown); return;
      default: throw new Error(`Unknown statement kind ${s.kind}`);
    }
  }

  /**
   * Query. A signature for a row: its text, domain, the document's functions and the definitions it reads.
   *
   * @param {object} item
   * @param {Set<string>} names - free names of the row's lowered trees
   * @returns {{sig: string, sliderDeps: string[]}}
   */
  signature(item, names) {
    const sigs = [], sliderDeps = new Set();
    for (const name of names) {
      const def = this.byName.get(name);
      if (!def) continue;
      if (def.sig) sigs.push(def.sig);
      for (const s of def.sliderDeps ?? []) sliderDeps.add(s);
    }
    const text = `${this.entries.get(item.id)?.latex}|${item.domain?.min}|${item.domain?.max}|${this.degrees}|${this.functionSig}|${sigs.sort().join(',')}`;
    return {sig: hashString(text), sliderDeps: [...sliderDeps].sort()};
  }

  /**
   * Query. The stamp of a spec: the current values of the sliders it depends on.
   *
   * @param {string[]} sliderDeps
   * @returns {string}
   */
  stampOf(sliderDeps) {
    return sliderDeps.map(name => this.scope[name]).join(STAMP_SEPARATOR);
  }

  /**
   * Command. Adds a plot spec with its key, stamp and slider dependencies.
   *
   * @param {object} item
   * @param {object} spec
   * @param {object} sigInfo - from signature
   * @param {string} [suffix] - distinguishes several specs of one row
   * @returns {object} the spec
   */
  addSpec(item, spec, sigInfo, suffix = '') {
    Object.assign(spec, {itemId: item.id, key: `${item.id}${suffix}:${sigInfo.sig}`, sliderDeps: sigInfo.sliderDeps, stamp: this.stampOf(sigInfo.sliderDeps)});
    this.plots.push(spec);
    return spec;
  }

  /**
   * Command. Compiles a lowered tree that must be a number for each of `params`, or a list of numbers (one curve per item).
   *
   * @param {object} item
   * @param {object} lowered
   * @param {string[]} params
   * @returns {{fn: Function, node: object}[]} one entry per curve
   */
  compileSeries(item, lowered, params) {
    this.assertDefined(item.id, lowered, params);
    const kinds = scopeKinds(this.scope);
    const lookup = name => (params.includes(name) ? 'number' : kinds(name));
    const whole = compileLowered(lowered, params, this.scope, lookup);
    if (whole.kind === 'number') return [{fn: whole.fn, node: lowered, lookup}];
    if (whole.kind !== 'list') throw new MathError(`This is a ${whole.kind}, not a number`);
    const count = whole.fn(...params.map(() => 0)).length;
    return Array.from({length: count}, (_, i) => {
      const node = elementAt(lowered, i, lookup);
      return {fn: compileLowered(node, params, this.scope, lookup).fn, node, lookup};
    });
  }

  /**
   * Query. A number from a domain field's text (blank = the default), evaluated now.
   *
   * @param {string} text
   * @param {number} fallback
   * @returns {number}
   */
  domainBound(text, fallback) {
    if (!text?.trim()) return fallback;
    const value = evaluate(parseLatex(text), this.scope, this.env);
    if (typeof value !== 'number') throw new MathError('A domain limit must be a number');
    return value;
  }

  /**
   * Command. Plots `y = f(x)`, `x = f(y)` and their inequalities (one curve per item of a list).
   *
   * @param {object} item
   * @param {object} entry
   * @param {{axis: string, body: object, op: string, params?: string[]}} s
   */
  plotExplicit(item, entry, s) {
    const variable = s.axis;
    const own = s.params ?? [variable];
    const lowered = this.lowerFor(item.id, s.body);
    if (!lowered) return;
    const series = this.compileSeries(item, lowered, own);
    const sigInfo = this.signature(item, freeVars(lowered));
    const domain = this.rangeOf(item, -Infinity, Infinity);
    series.forEach(({fn, node, lookup}, i) => {
      const fi = compileIntervalLowered(node, own, this.scope, lookup);
      this.addSpec(item, {type: 'explicit', axis: variable, f: fn, fi, domain: domain[0] === -Infinity && domain[1] === Infinity ? null : domain, ineq: s.op === '=' ? null : s.op}, sigInfo, series.length > 1 ? `#${i}` : '');
    });
  }

  /**
   * Query. The [min, max] of a row's domain fields, with defaults.
   *
   * @param {object} item
   * @param {number} lo
   * @param {number} hi
   * @returns {number[]}
   */
  rangeOf(item, lo, hi) {
    return [this.domainBound(item.domain?.min, lo), this.domainBound(item.domain?.max, hi)];
  }

  /**
   * Command. Plots an equation or inequality in x and y: every condition F = left - right with its interval version.
   *
   * @param {object} item
   * @param {object} entry
   * @param {{conds: {left: object, right: object, op: string}[]}} s
   */
  plotImplicit(item, entry, s) {
    const params = ['x', 'y'];
    const names = new Set();
    const kinds = scopeKinds(this.scope);
    const lookup = name => (params.includes(name) ? 'number' : kinds(name));
    const conds = s.conds.map(({left, right, op}) => {
      const l = this.lowerFor(item.id, left), r = this.lowerFor(item.id, right);
      if (!l || !r) throw new MathError('Cannot plot this equation');
      const F = bin('-', l, r);
      this.assertDefined(item.id, F, params);
      for (const n of freeVars(F)) names.add(n);
      const compiled = compileLowered(F, params, this.scope, lookup);
      if (compiled.kind !== 'number') throw new MathError(`Cannot compare a ${compiled.kind} in an equation`);
      return {F: compiled.fn, Fi: compileIntervalLowered(F, params, this.scope, lookup), op};
    });
    this.addSpec(item, {type: 'implicit', conds}, this.signature(item, names));
  }

  /**
   * Command. Plots a polar curve r = f(theta) as a parametric curve (r cos θ, r sin θ).
   *
   * @param {object} item
   * @param {object} entry
   * @param {{body: object}} s
   */
  plotPolar(item, entry, s) {
    const lowered = this.lowerFor(item.id, s.body);
    if (!lowered) return;
    const [{fn: radius}] = this.compileSeries(item, lowered, ['theta']);
    const unit = this.degrees ? Math.PI / 180 : 1;
    const [tmin, tmax] = this.rangeOf(item, 0, DEFAULT_POLAR_TURNS * Math.PI / unit);
    const fx = t => radius(t) * Math.cos(t * unit), fy = t => radius(t) * Math.sin(t * unit);
    this.addSpec(item, {type: 'parametric', fx, fy, tmin, tmax}, this.signature(item, freeVars(lowered)));
  }

  /**
   * Command. A bare expression: a curve y = f(x) when it has x, a parametric curve when it is a point in t, else a value
   * (a number shows its result, points and polygons are drawn).
   *
   * @param {object} item
   * @param {object} entry
   * @param {object} info
   * @param {object} body
   * @param {boolean} shown
   */
  plotValue(item, entry, info, body, shown) {
    const lowered = this.lowerFor(item.id, body);
    if (!lowered) return;
    const names = freeVars(lowered);
    const kinds = scopeKinds(this.scope);
    if (names.has('x') && !this.byName.has('x')) {
      info.kind = 'curve'; info.plotted = true;
      if (shown) this.plotExplicit(item, entry, {axis: 'x', body, op: '='});
      return;
    }
    const free = [...names].filter(n => !(n in this.scope) && !CONSTANTS.has(n));
    if (free.length === 1 && free[0] === 't') { info.kind = 'curve'; info.plotted = true; if (shown) this.plotParametric(item, lowered); return; }
    this.assertDefined(item.id, lowered, []);
    const compiled = compileLowered(lowered, [], this.scope, kinds);
    const value = compiled.fn();
    info.display = describeValue(value);
    if (compiled.kind === 'point' || compiled.kind === 'pointlist') {
      info.kind = 'points'; info.plotted = true;
      if (shown) this.plotPoints(item, entry, compiled, body, names);
    } else if (compiled.kind === 'polygon') {
      info.kind = 'polygon'; info.plotted = true;
      if (shown) this.addSpec(item, {type: 'polygon', points: value.points.map(p => [p.x, p.y])}, this.signature(item, names));
    } else {
      info.kind = 'value';
    }
  }

  /**
   * Command. Plots a point (x(t), y(t)) over the row's t domain (0 to 1 unless set).
   *
   * @param {object} item
   * @param {object} lowered
   */
  plotParametric(item, lowered) {
    this.assertDefined(item.id, lowered, ['t']);
    const kinds = scopeKinds(this.scope);
    const compiled = compileLowered(lowered, ['t'], this.scope, name => (name === 't' ? 'number' : kinds(name)));
    if (compiled.kind !== 'point') throw new MathError(`A curve in t must be a point, not a ${compiled.kind}`);
    let lastT = NaN, last = null;
    const at = t => { if (t !== lastT) { last = compiled.fn(t); lastT = t; } return last; };  // fx and fy share one evaluation per t
    const fx = t => (at(t) instanceof Point ? at(t).x : NaN), fy = t => (at(t) instanceof Point ? at(t).y : NaN);
    const [tmin, tmax] = this.rangeOf(item, ...DEFAULT_PARAMETRIC_RANGE);
    this.addSpec(item, {type: 'parametric', fx, fy, tmin, tmax}, this.signature(item, freeVars(lowered)));
  }

  /**
   * Command. Plots a point or a list of points; one point made of plain numbers or sliders is draggable.
   *
   * @param {object} item
   * @param {object} entry
   * @param {{fn: Function, kind: string}} compiled
   * @param {object} body - the parsed tree (to see what the coordinates are)
   * @param {Set<string>} names
   */
  plotPoints(item, entry, compiled, body, names) {
    const toPoints = value => (Array.isArray(value) ? value : [value]).filter(p => p instanceof Point).map(p => [p.x, p.y]);
    const spec = this.addSpec(item, {type: 'points', points: toPoints(compiled.fn()), drag: this.dragFor(item, body)}, this.signature(item, names));
    spec.refresh = () => { spec.points = toPoints(compiled.fn()); };
    this.pointSpecs.push(spec);
  }

  /**
   * Query. How a point row can be dragged: `{kind: 'literal'}` when both coordinates are numbers (the row's text is
   * rewritten), `{kind: 'vars', x, y}` when they are sliders (the sliders move; x or y is null for a coordinate that is
   * not a slider), or null.
   *
   * @param {object} item
   * @param {object} body - parsed tree
   * @returns {object|null}
   */
  dragFor(item, body) {
    if (body.type !== 'point') return null;
    const [a, b] = body.items;
    if (isNumberLiteral(a) && isNumberLiteral(b)) return {kind: 'literal', itemId: item.id};
    const slider = node => {
      if (node.type !== 'sym') return null;
      const def = this.byName.get(node.name);
      return def?.literal ? {name: node.name, itemId: def.itemId} : null;
    };
    const x = isNumberLiteral(a) ? null : slider(a), y = isNumberLiteral(b) ? null : slider(b);
    const fixed = node => isNumberLiteral(node) || !!slider(node);
    if (!fixed(a) || !fixed(b) || (!x && !y)) return null;
    return {kind: 'vars', x, y};
  }

  /**
   * Command. Plots a regression's fitted curve y = model(x); the parameters are read from scope at call time.
   *
   * @param {object} item
   */
  plotRegression(item) {
    const def = this.defs.find(d => d.itemId === item.id && d.regression);
    const {right, left, curve, model} = def?.regression ?? {};
    if (!curve) return;
    const lookup = name => (name === 'x' ? 'number' : scopeKinds(this.scope)(name));
    const fi = compileIntervalLowered(model, ['x'], this.scope, lookup);
    const sigInfo = this.signature(item, new Set([...freeVars(right), ...freeVars(left)]));
    this.addSpec(item, {type: 'explicit', axis: 'x', f: curve.fn, fi, domain: null, ineq: null}, sigInfo);
  }

  /**
   * Command. Plots a table: the first column holds x, every other visible column is a series of points.
   *
   * @param {object} table
   */
  plotTable(table) {
    const [xColumn, ...rest] = table.columns;
    const xDef = this.defs.find(d => d.columnId === xColumn.id);
    if (!xDef?.value) return;
    for (const column of rest) {
      const def = this.defs.find(d => d.columnId === column.id);
      if (column.hidden || !def?.value) continue;
      const build = () => {
        const points = [], rowIndex = [];
        const count = Math.min(xDef.value.length, def.value.length);
        for (let i = 0; i < count; i++) {
          if (Number.isFinite(xDef.value[i]) && Number.isFinite(def.value[i])) { points.push([xDef.value[i], def.value[i]]); rowIndex.push(i); }
        }
        return {points, rowIndex};
      };
      const sliderDeps = [...new Set([...xDef.sliderDeps, ...def.sliderDeps])].sort();
      const editable = !def.lowered && !xDef.lowered && column.drag !== 'none';
      const spec = {type: 'points', ...build(), columnId: column.id, drag: editable ? {kind: 'table', itemId: table.id, xColumnId: xColumn.id, columnId: column.id, mode: column.drag} : null};
      this.addSpec(table, spec, {sig: hashString(`${xDef.sig}|${def.sig}|${xDef.text}|${def.text}`), sliderDeps}, `@${column.id}`);
      spec.refresh = () => Object.assign(spec, build());
      this.pointSpecs.push(spec);
    }
  }
}

/** The result of analysing a document: plot specs, per-row info and the values everything reads. */
export class Analysis {
  /**
   * Command. Takes over a finished builder's results.
   *
   * @param {Builder} builder
   */
  constructor(builder) {
    this.plots = builder.plots;
    this.rows = builder.rows;
    this.scope = builder.scope;
    this.sliders = builder.sliders;
    this.#builder = builder;
  }

  #builder;

  /**
   * Query. The value of a defined name, or undefined.
   *
   * @param {string} name
   * @returns {*}
   */
  valueOf(name) {
    return this.scope[name];
  }

  /**
   * Command (mutates scope, specs and row displays). The fast path for slider changes: sets the slider values, reruns the
   * definitions that depend on them, refreshes point specs and restamps affected specs, so cached geometry is
   * recomputed only for curves that actually move.
   *
   * @param {Map<string, number>} changes - slider name -> new value
   * @returns {boolean} whether anything changed
   */
  applySliders(changes) {
    const b = this.#builder;
    const changed = new Set();
    for (const [name, value] of changes) {
      const slider = this.sliders.get(name);
      if (!slider || slider.value === value) continue;
      slider.value = value;
      b.scope[name] = value;
      const def = b.byName.get(name);
      def.value = value;
      b.rows.get(def.itemId).display = describeNumber(value);
      b.rows.get(def.itemId).sliderValue = value;
      changed.add(name);
    }
    if (!changed.size) return false;
    const affected = def => [...def.sliderDeps].some(n => changed.has(n));
    for (const def of b.defs) if (!def.literal && affected(def)) b.runDefinition(def, false);
    for (const spec of b.pointSpecs) if (spec.sliderDeps.some(n => changed.has(n))) spec.refresh();
    for (const spec of this.plots) if (spec.sliderDeps.some(n => changed.has(n))) spec.stamp = b.stampOf(spec.sliderDeps);
    return true;
  }
}

/**
 * Stateful wrapper: decides per document change whether a full analysis or the slider fast path is needed.
 */
export class Engine {
  #entries = new Map();
  #key = null;
  analysis = null;

  /**
   * Command. Brings the analysis up to date with the document.
   *
   * @param {object[]} items - document items (plain objects)
   * @param {{degrees?: boolean}} settings
   * @returns {{analysis: Analysis, mode: 'full'|'values'|'none'}}
   */
  sync(items, settings) {
    this.#entries = prepare(items, this.#entries);
    const key = structureKey(items, settings, this.#entries);
    if (this.analysis && key === this.#key) {
      const changes = new Map();
      for (const entry of this.#entries.values()) {
        const {kind, name, value} = entry.statement;
        if (kind === 'slider' && this.analysis.sliders.get(name)?.itemId === entry.item.id) changes.set(name, value);  // a duplicate name is an error row: it owns nothing
      }
      return {analysis: this.analysis, mode: this.analysis.applySliders(changes) ? 'values' : 'none'};
    }
    this.#key = key;
    this.analysis = new Builder(items, settings, this.#entries).build();
    return {analysis: this.analysis, mode: 'full'};
  }
}
