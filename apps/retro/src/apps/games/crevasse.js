/*
  Crevasse game logic (pure; Crevasse.svelte draws it). A field is a grid of snow tiles, some hiding crevasses.

  field = {cols, rows, mines,          size and crevasse count
           mine: boolean[] | null,     where the crevasses are; null until the first probe lays them (first probe is safe)
           open: boolean[],            probed tiles
           mark: number[],             0 none, 1 flag pole, 2 question mark
           phase,                      "ready" (no probe yet) | "playing" | "won" | "lost"
           hit}                        index of the crevasse that was stepped on, or -1

  Cells are indexed row by row: i = y * cols + x.
*/

export const LEVELS = {
  beginner: {cols: 9, rows: 9, mines: 10},
  intermediate: {cols: 16, rows: 16, mines: 40},
  expert: {cols: 30, rows: 16, mines: 99},
};

export const NONE = 0, FLAG = 1, QUESTION = 2;

/**
 * Pure function. A fresh field with no crevasses laid yet.
 *
 * Examples:
 *   newField(3, 2, 1).open // [false, false, false, false, false, false]
 *   newField(3, 2, 1).phase // "ready"
 */
export function newField(cols, rows, mines) {
  const n = cols * rows;
  return {cols, rows, mines, mine: null, open: Array(n).fill(false), mark: Array(n).fill(NONE), phase: "ready", hit: -1};
}

/**
 * Pure function. Indexes of the up-to-8 cells touching cell i.
 *
 * Examples:
 *   neighbours(0, 3, 3) // [1, 3, 4]
 *   neighbours(4, 3, 3).length // 8
 */
export function neighbours(i, cols, rows) {
  const x = i % cols, y = Math.floor(i / cols), out = [];
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const nx = x + dx, ny = y + dy;
    if ((dx || dy) && nx >= 0 && ny >= 0 && nx < cols && ny < rows) out.push(ny * cols + nx);
  }
  return out;
}

/**
 * Near-pure function (advances the generator). Lays `mines` crevasses at random, never on cell `safe` and, when
 * there is room, never next to it either, so the first probe opens an area.
 *
 * Examples:
 *   layMines(3, 3, 8, 4, seededRandomStub()).filter(Boolean).length // 8
 *   layMines(3, 3, 8, 4, seededRandomStub())[4] // false
 */
export function layMines(cols, rows, mines, safe, random) {
  const n = cols * rows, around = neighbours(safe, cols, rows);
  const keepClear = n - mines >= around.length + 1 ? new Set([safe, ...around]) : new Set([safe]);
  const spots = [];
  for (let i = 0; i < n; i++) if (!keepClear.has(i)) spots.push(i);
  for (let i = spots.length - 1; i > 0; i--) {  // Fisher-Yates over the allowed spots
    const j = Math.floor(random() * (i + 1));
    [spots[i], spots[j]] = [spots[j], spots[i]];
  }
  const mine = Array(n).fill(false);
  for (const i of spots.slice(0, mines)) mine[i] = true;
  return mine;
}

/** Pure function. A stand-in generator for the examples above: always 0.5. Example: seededRandomStub()() // 0.5 */
export function seededRandomStub() {
  return () => 0.5;
}

/**
 * Pure function. How many crevasses touch each cell.
 *
 * Examples:
 *   countAround([true, false, false, false], 2, 2) // [0, 1, 1, 1]
 *   countAround([false, true, false, false, false, false], 3, 2) // [1, 0, 1, 1, 1, 1]
 */
export function countAround(mine, cols, rows) {
  return mine.map((_, i) => neighbours(i, cols, rows).filter(j => mine[j]).length);
}

/**
 * Pure function. The field with crevasses laid where `mine` says (a forced board for tests and demos).
 *
 * Examples:
 *   withMines(newField(2, 1, 1), [true, false]).phase // "playing"
 */
export function withMines(field, mine) {
  return {...field, mine, mines: mine.filter(Boolean).length, phase: "playing"};
}

/**
 * Pure function. Opens cell i and, if no crevasse touches it, flood-opens the empty area around it. Flags stop the
 * flood; question marks do not.
 *
 * Examples:
 *   const f = withMines(newField(3, 1, 1), [false, false, true]);
 *   openArea(f, 0).open // [true, true, false]
 */
export function openArea(field, i) {
  const open = [...field.open], mark = [...field.mark], counts = countAround(field.mine, field.cols, field.rows);
  const stack = [i];
  while (stack.length) {
    const j = stack.pop();
    if (open[j] || mark[j] === FLAG) continue;
    open[j] = true;
    mark[j] = NONE;
    if (counts[j] === 0 && !field.mine[j]) stack.push(...neighbours(j, field.cols, field.rows));
  }
  return {...field, open, mark};
}

/**
 * Pure function. Ends the game when every safe cell is open: phase "won" and every crevasse flagged.
 *
 * Examples:
 *   settle(withMines({...newField(2, 1, 1), open: [false, true]}, [true, false])).phase // "won"
 *   settle(withMines({...newField(2, 1, 1), open: [false, true]}, [true, false])).mark // [1, 0]
 *   settle(withMines(newField(2, 1, 1), [true, false])).phase // "playing"
 */
export function settle(field) {
  if (field.phase !== "playing") return field;
  const safeLeft = field.open.some((open, i) => !open && !field.mine[i]);
  if (safeLeft) return field;
  return {...field, phase: "won", mark: field.mine.map((mine, i) => (mine ? FLAG : field.mark[i] === FLAG ? NONE : field.mark[i]))};
}

/**
 * Near-pure function (the generator advances on the first probe). Probes cell i: a crevasse loses the game, an
 * empty tile opens its area. The first probe lays the crevasses away from i. Flagged and open cells ignore probes.
 *
 * Examples:
 *   probe(newField(5, 5, 1), 12, seededRandomStub()).open.filter(Boolean).length > 9 // true
 *   probe(withMines(newField(2, 1, 1), [true, false]), 0, null).phase // "lost"
 *   probe(withMines(newField(2, 1, 1), [true, false]), 0, null).hit // 0
 *   probe(withMines(newField(2, 1, 1), [true, false]), 1, null).phase // "won"
 *   probe(cycleMark(newField(2, 1, 1), 0, true), 0, null).phase // "ready"
 */
export function probe(field, i, random) {
  if (field.phase === "won" || field.phase === "lost") return field;
  if (field.open[i] || field.mark[i] === FLAG) return field;  // a flagged tile is protected: it must not start the game either
  if (field.phase === "ready") field = withMines(field, layMines(field.cols, field.rows, field.mines, i, random));
  if (field.mine[i]) return {...field, phase: "lost", hit: i, open: field.open.map((open, j) => open || j === i)};
  return settle(openArea(field, i));
}

/**
 * Pure function. Right click: cycles the mark of a closed cell: none -> flag -> question (if marks are on) -> none.
 *
 * Examples:
 *   cycleMark(newField(2, 1, 1), 0, true).mark // [1, 0]
 *   cycleMark(cycleMark(newField(2, 1, 1), 0, true), 0, true).mark // [2, 0]
 *   cycleMark(cycleMark(newField(2, 1, 1), 0, false), 0, false).mark // [0, 0]
 */
export function cycleMark(field, i, marks) {
  if (field.open[i] || field.phase === "won" || field.phase === "lost") return field;
  const next = field.mark[i] === NONE ? FLAG : field.mark[i] === FLAG && marks ? QUESTION : NONE;
  return {...field, mark: field.mark.map((m, j) => (j === i ? next : m))};
}

/**
 * Pure function. Chord on an open number: when as many flags touch it as its number, probes all its other closed
 * neighbours (which loses if a flag was wrong). Otherwise nothing happens.
 *
 * Examples:
 *   const f = withMines({...newField(3, 1, 1), open: [false, true, false], mark: [1, 0, 0]}, [true, false, false]);
 *   chord(f, 1).open // [false, true, true]
 *   chord(f, 1).phase // "won"
 *   chord({...f, mark: [0, 0, 0]}, 1).open // [false, true, false]
 */
export function chord(field, i) {
  if (field.phase !== "playing" || !field.open[i]) return field;
  const around = neighbours(i, field.cols, field.rows);
  const count = around.filter(j => field.mine[j]).length;
  const flags = around.filter(j => field.mark[j] === FLAG).length;
  if (count === 0 || flags !== count) return field;
  return around.reduce((f, j) => (f.open[j] || f.mark[j] === FLAG ? f : probe(f, j, null)), field);
}

/**
 * Pure function. Crevasses left to find: the count minus the flags planted (negative when over-flagged).
 *
 * Examples:
 *   minesLeft(cycleMark(newField(9, 9, 10), 0, true)) // 9
 */
export function minesLeft(field) {
  return field.mines - field.mark.filter(m => m === FLAG).length;
}

/**
 * Pure function. What to draw for cell i: "hidden" | "pressed" | "flag" | "question" | "question-pressed" |
 * "open0".."open8" | "crevasse" (shown after a loss) | "hit" (the one stepped on) | "wrong" (a flag on safe snow).
 * pressed: the cell is held down under the pointer.
 *
 * Examples:
 *   cellLook(newField(2, 1, 1), 0, false) // "hidden"
 *   cellLook(newField(2, 1, 1), 0, true) // "pressed"
 *   cellLook(probe(withMines(newField(3, 1, 1), [true, false, false]), 1, null), 1, false) // "open1"
 *   cellLook(probe(withMines({...newField(2, 1, 1), mark: [0, 1]}, [true, false]), 0, null), 1, false) // "wrong"
 */
export function cellLook(field, i, pressed) {
  const lost = field.phase === "lost";
  if (field.open[i]) {
    if (field.mine[i]) return i === field.hit ? "hit" : "crevasse";
    return "open" + countAround(field.mine, field.cols, field.rows)[i];
  }
  const mark = field.mark[i];
  if (lost && mark === FLAG && !field.mine[i]) return "wrong";
  if (lost && mark !== FLAG && field.mine[i]) return "crevasse";
  if (mark === FLAG) return "flag";
  if (mark === QUESTION) return pressed ? "question-pressed" : "question";
  return pressed ? "pressed" : "hidden";
}

/**
 * Pure function. The level name a size matches, or "custom".
 *
 * Examples:
 *   levelOf({cols: 16, rows: 16, mines: 40}) // "intermediate"
 *   levelOf({cols: 16, rows: 16, mines: 41}) // "custom"
 */
export function levelOf({cols, rows, mines}) {
  const hit = Object.entries(LEVELS).find(([, l]) => l.cols === cols && l.rows === rows && l.mines === mines);
  return hit ? hit[0] : "custom";
}

/**
 * Pure function. A custom field size made playable: whole numbers, at least one row, at least `minCols` columns
 * (narrower boards cannot hold the counters and the face button), at most what fits the screen, and at least one
 * crevasse-free cell (the first probe must be safe).
 *
 * Examples:
 *   fitCustom({cols: 50, rows: 3.7, mines: 999}, {minCols: 8, maxCols: 40, maxRows: 24}) // {cols: 40, rows: 3, mines: 119}
 *   fitCustom({cols: 0, rows: 0, mines: -4}, {minCols: 8, maxCols: 40, maxRows: 24}) // {cols: 8, rows: 1, mines: 0}
 */
export function fitCustom({cols, rows, mines}, {minCols, maxCols, maxRows}) {
  const whole = (v, lo, hi) => Math.min(hi, Math.max(lo, Math.floor(Number(v) || 0)));
  const c = whole(cols, minCols, maxCols), r = whole(rows, 1, maxRows);
  return {cols: c, rows: r, mines: whole(mines, 0, c * r - 1)};
}

/**
 * Pure function. A field from a picture of it, for tests and demos: "*" is a crevasse, "." safe snow.
 *
 * Examples:
 *   fieldFromRows(["*..", "..."]).mine // [true, false, false, false, false, false]
 *   fieldFromRows(["*..", "..."]).cols // 3
 */
export function fieldFromRows(rows) {
  const mine = rows.join("").split("").map(ch => ch === "*");
  return withMines(newField(rows[0].length, rows.length, 0), mine);
}
