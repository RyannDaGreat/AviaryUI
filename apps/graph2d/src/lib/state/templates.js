/**
 * New rows: the Add menu's rows and the Calculus menu's helper rows (derivative, tangent line, definite integral,
 * regression). Each helper returns a list of plain row descriptions that the App turns into document items.
 */

const SLIDER_LETTERS = 'abcdhknpqrsuvwz'.split('');  // letters a slider may take: x, y, t, e, f, g, i are used by the math itself or by functions
const FUNCTION_LETTERS = 'fghpq'.split('');
const DEFAULT_FUNCTION = 'x^{3}-3x';  // a cubic with two turning points: tangent lines and areas look good on it
const TABLE_PAIRS = 'xy';

/**
 * Pure function. The first candidate not in `taken`, else the first candidate with a numeric subscript that is free.
 *
 * @param {Set<string>} taken
 * @param {string[]} candidates
 * @returns {string}
 * @example freshName(new Set(['a']), ['a', 'b']) // 'b'
 * @example freshName(new Set(['a', 'b']), ['a', 'b']) // 'a_1'
 */
export function freshName(taken, candidates) {
  const free = candidates.find(name => !taken.has(name));
  if (free) return free;
  for (let k = 1; ; k++) {
    const name = `${candidates[0]}_${k}`;
    if (!taken.has(name)) return name;
  }
}

/**
 * Pure function. LaTeX of a name (Greek stays as typed by callers, subscripts braced).
 *
 * @param {string} name
 * @returns {string}
 * @example nameLatex('a_1') // 'a_{1}'
 * @example nameLatex('f') // 'f'
 */
export function nameLatex(name) {
  return name.includes('_') ? name.replace(/_(.+)$/, '_{$1}') : name;
}

/**
 * Pure function. The right-hand side of an equation row's LaTeX (`y=x^2` gives `x^2`), or the whole text without `=`.
 *
 * @param {string} latex
 * @returns {string}
 * @example rightSide('y=x^2') // 'x^2'
 * @example rightSide('x^2') // 'x^2'
 */
export function rightSide(latex) {
  const at = latex.indexOf('=');
  return at < 0 ? latex : latex.slice(at + 1);
}

/** Regression models by name: the right-hand side given the x list name and the fitted parameter names (a, b, c). */
const REGRESSION_MODELS = {
  linear: (x, [a, b]) => `${a}${x}+${b}`,
  quadratic: (x, [a, b, c]) => `${a}${x}^{2}+${b}${x}+${c}`,
  exponential: (x, [a, b]) => `${a}e^{${b}${x}}`,
  power: (x, [a, b]) => `${a}${x}^{${b}}`,
  logarithmic: (x, [a, b]) => `${a}\\ln\\left(${x}\\right)+${b}`,
  sine: (x, [a, b, c, d]) => `${a}\\sin\\left(${b}${x}+${c}\\right)+${d}`,
};
const REGRESSION_SAMPLE = {x: ['1', '2', '3', '4', '5', '6'], y: ['2.1', '3.9', '6.2', '7.8', '10.1', '12.2']};  // a roughly linear cloud: every model fits it visibly

/**
 * Pure function. The names of a table's first two columns when the selected row is a table.
 *
 * @param {{columns: {latex: string}[]}|null} table
 * @returns {{x: string, y: string}|null}
 * @example tableNames({columns: [{latex: 'x_1'}, {latex: 'y_1'}]}) // {x: 'x_{1}', y: 'y_{1}'}
 */
export function tableNames(table) {
  return table && table.columns.length > 1 ? {x: nameLatex(table.columns[0].latex.trim()), y: nameLatex(table.columns[1].latex.trim())} : null;
}

/**
 * Pure function. The helper rows of a calculus tool. `fn` is the function to work on: the selected function row, or null,
 * in which case the helper adds a `f(x) = ...` row first. Regression tools (`regression:linear`, `:quadratic`,
 * `:exponential`, `:power`, `:logarithmic`, `:sine`) fit the selected table, or add a sample table.
 *
 * @param {string} tool
 * @param {{name: string, latex: string}|null} fn - the selected function row (name, LaTeX) or null
 * @param {Set<string>} taken - names already defined
 * @param {{x: string, y: string}|null} [columns] - the selected table's column names, for regressions
 * @returns {{latex?: string, table?: object[]}[]} rows to add in order (a `table` row holds its columns)
 * @example calculusRows('tangent', {name: 'f', latex: 'f(x)=x^2'}, new Set(['f'])).map(r => r.latex) // ['a=1', "y=f'(a)(x-a)+f(a)", '(a,f(a))']
 * @example calculusRows('derivative', {name: 'f', latex: 'f(x)=x^2'}, new Set(['f']))[0].latex // "y=f'(x)"
 * @example calculusRows('regression:linear', null, new Set(), {x: 'x_{1}', y: 'y_{1}'})[0].latex // 'y_{1}\\sim ax_{1}+b'
 */
export function calculusRows(tool, fn, taken, columns = null) {
  if (tool.startsWith('regression:')) {
    const model = REGRESSION_MODELS[tool.slice('regression:'.length)];
    const parameters = [];
    for (const letter of ['a', 'b', 'c', 'd']) parameters.push(freshName(new Set([...taken, ...parameters]), [letter, 'm']));
    const x = columns?.x ?? 'x_{1}', y = columns?.y ?? 'y_{1}';
    const rows = [];
    if (!columns) rows.push({table: [{latex: 'x_1', values: REGRESSION_SAMPLE.x}, {latex: 'y_1', values: REGRESSION_SAMPLE.y}]});
    rows.push({latex: `${y}\\sim ${model(x, parameters)}`});
    return rows;
  }
  const rows = [];
  let name = fn?.name;
  if (!name) {
    name = freshName(taken, FUNCTION_LETTERS);
    rows.push({latex: `${name}(x)=${DEFAULT_FUNCTION}`});
    taken = new Set([...taken, name]);
  }
  const a = freshName(taken, SLIDER_LETTERS);
  switch (tool) {
    case 'derivative': return [...rows, {latex: `y=${name}'(x)`}];
    case 'tangent': return [...rows, {latex: `${a}=1`}, {latex: `y=${name}'(${a})(x-${a})+${name}(${a})`}, {latex: `(${a},${name}(${a}))`}];
    case 'integral': {
      const area = freshName(taken, ['A', 'S']);
      return [...rows, {latex: `${a}=2`}, {latex: `0<y<${name}(x)\\left\\{0<x<${a}\\right\\}`}, {latex: `${area}=\\int_{0}^{${a}}${name}(x)dx`}];
    }
    default: throw new Error(`Unknown calculus tool ${tool}`);
  }
}

/**
 * Pure function. Table columns for a new table.
 *
 * @param {number} count - number of columns
 * @param {number} rows - number of empty rows
 * @returns {{latex: string, values: string[]}[]}
 * @example newTableColumns(2, 3).map(c => c.latex) // ['x_1', 'y_1']
 */
export function newTableColumns(count, rows) {
  return Array.from({length: count}, (_, i) => ({latex: `${TABLE_PAIRS[i] ?? 'z'}_{1}`.replace('{1}', '1'), values: Array(rows).fill('')}));
}
