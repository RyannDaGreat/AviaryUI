/**
 * Small builders for demo documents. They make RAW items (the app runs `normalizeDocument` over the finished
 * document, which fills every default and every id that is missing).
 */

/**
 * Pure function. An expression row.
 *
 * @param {string} latex - the row as MathLive writes it
 * @param {string} color - '#rrggbb'
 * @param {object} [extra] - style fields (lineWidth, fillOpacity, domain, label, folder, id ...)
 * @returns {object}
 * @example expr('y=x^2', '#c74440').type // 'expr'
 * @example expr('y=x', '#000', {lineWidth: 4}).lineWidth // 4
 */
export const expr = (latex, color, extra = {}) => ({type: 'expr', latex, color, ...extra});

/**
 * Pure function. A slider row `name=value` (Desmos style: a lone number literal is a slider).
 *
 * @param {string} name - LaTeX name, e.g. 'a' or 'v_0'
 * @param {number|string} value
 * @param {number|string} min
 * @param {number|string} max
 * @param {object} [options] - {step, playing, speed, loop} plus any row field (folder, ...)
 * @returns {object}
 * @example slider('a', 2, -5, 5, {step: 0.1}).latex // 'a=2'
 * @example slider('t', 0, 0, 6, {playing: true}).slider.playing // true
 */
export function slider(name, value, min, max, {step = '', playing = false, speed = 1, loop = 'pingpong', ...row} = {}) {
  return expr(`${name}=${value}`, '#6042a6', {slider: {min: String(min), max: String(max), step: String(step), playing, speed, loop}, ...row});
}

/**
 * Pure function. A restriction suffix, so a row only exists where the condition holds.
 *
 * @param {string} condition - e.g. '0<x<2'
 * @returns {string}
 * @example only('0<x<2') // '\\left\\{0<x<2\\right\\}'
 */
export const only = condition => `\\left\\{${condition}\\right\\}`;

/**
 * Pure function. A table. The first column is the x column (never drawn); every other column is one series.
 *
 * @param {object[]} columns - [{latex: 'x_1', values: ['1', '2']}, {latex: 'y_1', values: [...], color, lines, drag, pointSize}]
 * @param {object} [extra] - fields of the table item (folder ...)
 * @returns {object}
 * @example table([{latex: 'x_1', values: ['1']}, {latex: 'y_1', values: ['2'], color: '#c74440'}]).columns.length // 2
 */
export const table = (columns, extra = {}) => ({type: 'table', columns, ...extra});

/**
 * Pure function. A note row.
 *
 * @param {string} text
 * @param {object} [extra]
 * @returns {object}
 * @example note('Hello').text // 'Hello'
 */
export const note = (text, extra = {}) => ({type: 'note', text, ...extra});

/**
 * Pure function. A folder row; members join it with `folder: id`.
 *
 * @param {string} id
 * @param {string} title
 * @param {object} [extra]
 * @returns {object}
 * @example folder('wings', 'Wings').type // 'folder'
 */
export const folder = (id, title, extra = {}) => ({type: 'folder', id, title, ...extra});

/**
 * Pure function. A shaded region painted fully opaque with no outline (graph art). The app paints ALL fills in row
 * order first and ALL outlines afterwards, so an outline would show through shapes drawn later: art uses fills only.
 *
 * @param {string} latex - an inequality such as 'x^2+y^2\\le1'
 * @param {string} color
 * @param {object} [extra]
 * @returns {object}
 * @example fill('x^2+y^2\\le1', '#fa7e19').fillOpacity // 1
 */
export const fill = (latex, color, extra = {}) => expr(latex, color, {fillOpacity: 1, lineOpacity: 1, lineWidth: 0, ...extra});

/**
 * Pure function. A crisp ink line (parametric stroke, curve) with full opacity.
 *
 * @param {string} latex
 * @param {string} color
 * @param {number} [width]
 * @param {object} [extra]
 * @returns {object}
 * @example ink('y=x', '#000', 4).lineWidth // 4
 */
export const ink = (latex, color, width = 3, extra = {}) => expr(latex, color, {lineWidth: width, lineOpacity: 1, fillOpacity: 0, ...extra});

/**
 * Pure function. A parametric domain for a row.
 *
 * @param {string} min - LaTeX
 * @param {string} max - LaTeX
 * @returns {{min: string, max: string}}
 * @example range('0', '2\\pi') // {min: '0', max: '2\\pi'}
 */
export const range = (min, max) => ({min, max});

/**
 * Pure function. A point row with a label and no halo style changes.
 *
 * @param {string} latex - '(a,b)'
 * @param {string} color
 * @param {string} text - label text ('' shows the coordinates)
 * @param {object} [extra]
 * @returns {object}
 * @example dot('(1,2)', '#c74440', 'A').label.show // true
 */
export const dot = (latex, color, text = '', extra = {}) => expr(latex, color, {label: {show: true, text}, ...extra});

/**
 * Pure function. A folder followed by its members (each gets `folder: id`), so a demo lists a group in one go.
 *
 * @param {string} id
 * @param {string} title
 * @param {object[]} members
 * @param {boolean} [collapsed] - start folded in the list
 * @returns {object[]}
 * @example group('g', 'Wings', [expr('y=x', '#000')]).map(i => i.type) // ['folder', 'expr']
 * @example group('g', 'Wings', [expr('y=x', '#000')])[1].folder // 'g'
 */
export const group = (id, title, members, collapsed = false) => [folder(id, title, {collapsed}), ...members.map(member => ({...member, folder: id}))];

/**
 * Pure function. An arrow from (x0, y0) by the vector (dx, dy): two helper definitions (the unit vector), a shaft and a
 * V-shaped head, all parametric. Arguments are LaTeX expressions and may read sliders. A zero vector gives NaN and
 * draws nothing.
 *
 * (The engine does not refresh polygon rows when a slider moves, so the head is a parametric chevron:
 * (X - L u |t| + W w t, Y - L w |t| - W u t) for t in [-1, 1], tip (X, Y), unit vector (u, w).)
 *
 * @param {string} name - unique suffix for the helper names, e.g. 'v' makes u_{v} and w_{v}
 * @param {string} x0 - LaTeX
 * @param {string} y0 - LaTeX
 * @param {string} dx - LaTeX
 * @param {string} dy - LaTeX
 * @param {string} color
 * @param {{headLength?: number, headHalfWidth?: number, width?: number, extra?: object}} [options] - head size in graph units
 * @returns {object[]} [u, w, shaft, head]
 * @example arrow('v', '1', '2', '3', '0', '#000').map(i => i.type) // ['expr', 'expr', 'expr', 'expr']
 * @example arrow('v', '1', '2', '3', '0', '#000')[0].latex // 'u_{v}=\\frac{3}{\\sqrt{\\left(3\\right)^2+\\left(0\\right)^2}}'
 */
export function arrow(name, x0, y0, dx, dy, color, {headLength = 1, headHalfWidth = 0.4, width = 3, extra = {}} = {}) {
  const length = `\\sqrt{\\left(${dx}\\right)^2+\\left(${dy}\\right)^2}`;
  const u = `u_{${name}}`, w = `w_{${name}}`;
  const tipX = `\\left(${x0}\\right)+\\left(${dx}\\right)`, tipY = `\\left(${y0}\\right)+\\left(${dy}\\right)`;
  const shaft = `\\left(\\left(${x0}\\right)+\\left(${dx}\\right)t,\\left(${y0}\\right)+\\left(${dy}\\right)t\\right)`;
  const head = `\\left(${tipX}-${headLength}${u}\\left|t\\right|+${headHalfWidth}${w}t,${tipY}-${headLength}${w}\\left|t\\right|-${headHalfWidth}${u}t\\right)`;
  const style = {lineWidth: width, lineOpacity: 1, ...extra};
  return [
    expr(`${u}=\\frac{${dx}}{${length}}`, color, {hidden: true}),
    expr(`${w}=\\frac{${dy}}{${length}}`, color, {hidden: true}),
    expr(shaft, color, {...style, domain: {min: '0', max: '1'}}),
    expr(head, color, {...style, domain: {min: '-1', max: '1'}}),
  ];
}
