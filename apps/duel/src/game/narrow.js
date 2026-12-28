/**
 * Turns a list of legal actions that differ only in their choices (mode, X, targets, ...) into a short series of
 * questions, so a player can build one action step by step. Used for casting, activating and trigger targets.
 */

/** Fields that tell candidate actions apart, in the order the player decides them. Targets come after the plain choices. */
const PICK_FIELDS = ['i', 'flashback', 'mode', 'kicked', 'x'];
const SET_FIELDS = ['sac', 'discard'];

/** Pure function. Stable text key of a value, for comparing choices. @example key([1, 2]) // '[1,2]' */
const key = (v) => JSON.stringify(v === undefined ? null : v);

/**
 * Pure function. Distinct values, first occurrence order.
 *
 * @example distinct([3, 1, 3, 2, 1]) // [3, 1, 2]
 */
export function distinct(values) {
  const seen = new Set();
  return values.filter((v) => !seen.has(key(v)) && seen.add(key(v)));
}

/**
 * Pure function. The next question that still has more than one answer among the candidates, or null if every
 * candidate is the same choice.
 *
 * @param {object[]} cands - legal actions, e.g. `{t: 'cast', oid: 5, mode: 0, x: 2, targets: [7]}`
 * @returns {null | {field: string, index?: number, values: any[], kind: 'pick' | 'target' | 'set'}}
 *
 * @example nextQuestion([{x: 1, targets: [3]}, {x: 2, targets: [3]}]) // {field: 'x', kind: 'pick', values: [1, 2]}
 * @example nextQuestion([{targets: [3]}, {targets: [4]}]) // {field: 'targets', index: 0, kind: 'target', values: [3, 4]}
 * @example nextQuestion([{targets: [3]}]) // null
 */
export function nextQuestion(cands) {
  for (const field of PICK_FIELDS) {
    const values = distinct(cands.map((c) => c[field]));
    if (values.length > 1) return {field, kind: 'pick', values};
  }
  const slots = Math.max(0, ...cands.map((c) => (c.targets || []).length));
  for (let index = 0; index < slots; index++) {
    const values = distinct(cands.map((c) => (c.targets || [])[index]));
    if (values.length > 1) return {field: 'targets', index, kind: 'target', values};
  }
  for (const field of SET_FIELDS) {
    const values = distinct(cands.map((c) => c[field] || []));
    if (values.length > 1) return {field, kind: 'set', values};
  }
  return null;
}

/**
 * Pure function. Candidates that agree with one answer.
 *
 * @param {object[]} cands
 * @param {{field: string, index?: number}} question - from `nextQuestion`
 * @param {any} value - one of the question's values
 * @returns {object[]}
 *
 * @example narrow([{x: 1}, {x: 2}], {field: 'x'}, 2) // [{x: 2}]
 * @example narrow([{targets: [3]}, {targets: [4]}], {field: 'targets', index: 0}, 4) // [{targets: [4]}]
 */
export function narrow(cands, question, value) {
  const get = question.field === 'targets' ? (c) => (c.targets || [])[question.index] : (c) => (SET_FIELDS.includes(question.field) ? c[question.field] || [] : c[question.field]);
  return cands.filter((c) => key(get(c)) === key(value));
}

/**
 * Pure function. Short label for an answer value.
 *
 * @param {any} value
 * @param {{field: string}} question
 * @param {(target: number | string | null) => string} nameOf - names a target (card or player)
 * @returns {string}
 *
 * @example answerLabel(2, {field: 'x'}, String) // 'X = 2'
 * @example answerLabel(true, {field: 'kicked'}, String) // 'Kicked'
 */
export function answerLabel(value, question, nameOf) {
  switch (question.field) {
    case 'x': return `X = ${value}`;
    case 'kicked': return value ? 'Kicked' : 'Not kicked';
    case 'flashback': return value ? 'Flashback' : 'Cast from hand';
    case 'mode': return `Mode ${value + 1}`;
    case 'targets': return nameOf(value);
    default: return Array.isArray(value) ? (value.length ? value.map(nameOf).join(', ') : 'None') : String(value);
  }
}
