/**
 * Beacon Works puzzle planner (pure, no browser APIs, no world: it runs in the world workers and in node tests).
 *
 * A Beacon Works is a garden of towers on a square lattice. One lantern tower sends a beam along a lattice line at one height. Mirror towers
 * turn it a quarter turn, splitter towers send half of it sideways, filter towers keep one colour, and lamp towers (the targets) light when the
 * right light reaches them. The planner builds the SOLUTION first (a path of legs from the lantern to every target), then scrambles every mirror
 * and splitter away from its solved facing, then proves with the game's own beam tracer that
 *   - the solved facings light every target, and
 *   - the scrambled facings light none of them (it is NOT solved at generation).
 *
 * Frame: lattice node (c, r) sits at local (u, v) = ((c - mid) * SPACING, (r - mid) * SPACING). Directions are the light engine's (0 north = -v, 2 east = +u,
 * 4 south = +v, 6 west = -u). Mirror facings are the four diagonal ones (1, 3, 5, 7): a quarter turn (+2) takes a mirror to the next one, so a
 * mirror has four states and a splitter two (its plane p and p + 2 send the branch to opposite sides).
 */
import {DIR_DX, DIR_DZ, POWER_MIN} from "../light/constants.js";
import {CELL_CLEAR, CELL_PART, CELL_SOLID, binsTotal, cellKey, traceSource} from "../light/beam.js";
import {PARTS} from "../light/parts.js";

/** Blocks between neighbouring lattice nodes (a tower is 5 wide, so three blocks of gap). */
export const SPACING = 8;
/** Beam height above the plaza level, in blocks: the platform floor is one below, so the mirror is at chest height on it. */
export const HEIGHT_MIN = 9, HEIGHT_SPAN = 5;
/** Colour bins a puzzle may ask for (red, amber, green, blue: the four that have a tinted glass block to show them). */
export const COLOUR_BINS = [0, 1, 2, 4];
/** Colour names of the six light bins (light/constants.js BIN_NAMES). */
const BIN_NAMES = ["red", "amber", "green", "teal", "blue", "violet"];
/** A target that needs colours takes each of them when at least this many milli-lumens of it arrive, and any other colour only below the second number. */
export const NEED_MIN = 250, OTHER_MAX = 120;
/** Seconds the sweeping lantern holds each of its four facings. */
export const SWEEP_HOLD = 5;
/** Seconds all targets must stay lit before the puzzle counts as solved (a passing flicker of a sweeping beam does not count). */
export const HOLD_SECONDS = 1;
/** Longest leg between two towers, in lattice steps; search steps one path may spend; whole-puzzle attempts. */
const LEG_MAX = 3, SEARCH_BUDGET = 1500, ATTEMPTS = 60;
/** The four diagonal facings a mirror can take. */
const DIAGONALS = [1, 3, 5, 7];

/**
 * Pure function. The mirror facing (a diagonal one) that turns a beam heading `from` into one heading `to` (both compass directions).
 *
 * @example mirrorFacing(0, 2) // 3
 * @example mirrorFacing(2, 0) // 7
 */
export function mirrorFacing(from, to) {
  const bins = Int32Array.of(1, 0, 0, 0, 0, 0);
  for (const f of DIAGONALS) if (PARTS.get("mirror").respond({facing: f}, from, bins)[0]?.dir === to) return f;
  throw new Error(`beacon: no mirror turns ${from} into ${to}`);
}

/**
 * Pure function. The splitter plane (0..3) that sends the branch to the side `to` of a beam heading `from`; plane + 2 sends it to the other side.
 *
 * @example splitterPlane(2, 0) // 3
 * @example splitterPlane(2, 4) // 1
 */
export const splitterPlane = (from, to) => (((from + to - 4) & 7) >> 1) & 3;

/**
 * Pure function. Whether light with these colour bins lights a target that needs `need` (null: any light of at least a lamp's power).
 *
 * @param {number[]|null} need - colour bins the target wants
 * @param {Int32Array|number[]} bins - milli-lumens that arrived, per colour bin
 *
 * @example targetLit(null, [200, 200, 200, 200, 200, 200]) // true
 * @example targetLit([0], [300, 0, 0, 0, 0, 0]) // true
 * @example targetLit([0], [300, 0, 0, 0, 300, 0]) // false (blue too: not the red it asked for)
 * @example targetLit([0, 4], [300, 0, 0, 0, 300, 0]) // true
 */
export function targetLit(need, bins) {
  if (!need) return binsTotal(bins) >= POWER_MIN;
  return Array.from(bins).every((v, i) => (need.includes(i) ? v >= NEED_MIN : v <= OTHER_MAX));
}

/**
 * Pure function. How many quarter turns bring a part from `start` to `solved` (a quarter turn moves a facing by 2).
 *
 * @example turnsToSolve(1, 5, 4) // 2
 * @example turnsToSolve(3, 1, 4) // 3
 * @example turnsToSolve(1, 3, 2) // 1
 */
export const turnsToSolve = (start, solved, states) => ((((solved - start) / 2) % states) + states) % states;

/** Why attempts failed, by reason (a counter the tests print: a planner that mostly retries is wasting the world workers' time). */
export const FAILED = {};
/** Command. Counts a failed attempt and returns null. @example why("no trunk") // null */
const why = reason => { FAILED[reason] = (FAILED[reason] ?? 0) + 1; return null; };

/** Pure function. The key of a lattice node. @example nodeKey(2, 3) // "2,3" */
const nodeKey = (c, r) => `${c},${r}`;

/** Near-pure function (consumes randomness). A shuffled copy of a list (Fisher-Yates, so every engine gives the same order for the same stream). */
function shuffled(rnd, list) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}

/**
 * Query (consumes randomness). Grows a path of legs on the lattice: from `from` it heads `dir` for 1 to LEG_MAX steps, turns a quarter turn at the
 * node it reaches (that node gets a mirror), and so on; the last node is where the path ends (a target). Nodes it passes straight through stay
 * empty and are returned as `through` (no tower may stand there; a splitter or filter may go on one that exactly one leg passes).
 *
 * @param {() => number} rnd
 * @param {number} G - lattice size (G x G nodes)
 * @param {number[]} from - [c, r] start node (already a tower)
 * @param {number} dir - first heading
 * @param {number} turns - quarter turns on the way
 * @param {Set<string>} taken - nodes holding towers
 * @param {Map<string, number>} through - nodes beams pass straight through -> how many legs pass
 * @returns {{nodes: number[][], dirs: number[], through: string[]}|null} nodes[0] is `from`; dirs[i] is the heading of the leg nodes[i] -> nodes[i + 1]
 */
function growPath(rnd, G, from, dir, turns, taken, through) {
  let budget = SEARCH_BUDGET;
  const inside = (c, r) => c >= 0 && r >= 0 && c < G && r < G;
  const visit = (nodes, dirs, thru) => {
    if (--budget < 0) return null;
    const [c0, r0] = nodes.at(-1), d = dirs.at(-1), legs = dirs.length - 1;
    for (const len of shuffled(rnd, [1, 2, 3].slice(0, LEG_MAX))) {
      const c1 = c0 + DIR_DX[d] * len, r1 = r0 + DIR_DZ[d] * len, end = nodeKey(c1, r1);
      if (!inside(c1, r1) || taken.has(end) || through.has(end) || thru.includes(end) || nodes.some(n => nodeKey(n[0], n[1]) === end)) continue;
      const mids = Array.from({length: len - 1}, (_, k) => nodeKey(c0 + DIR_DX[d] * (k + 1), r0 + DIR_DZ[d] * (k + 1)));
      if (mids.some(k => taken.has(k) || nodes.some(n => nodeKey(n[0], n[1]) === k))) continue;
      const next = [...nodes, [c1, r1]], thru1 = [...thru, ...mids];
      if (legs === turns) return {nodes: next, dirs, through: thru1};
      for (const turn of shuffled(rnd, [2, -2])) {
        const found = visit(next, [...dirs, (d + turn + 8) & 7], thru1);
        if (found) return found;
      }
    }
    return null;
  };
  return visit([from], [dir], []);
}

/** Pure function. The light parts of a puzzle at given facings, keyed for the tracer: every tower is a part at height 0. */
const partsOf = (puzzle, facings) => new Map(puzzle.towers.map(t => [cellKey(t.c * SPACING, 0, t.r * SPACING), {kind: t.part, x: t.c * SPACING, y: 0, z: t.r * SPACING, facing: facings[t.id], a: 0, b: 0}]));

/**
 * Query. Traces the beam of a puzzle with the given facings and tells which targets are lit. The tracer is the game's own (light/beam.js), the
 * parts answer as the game's parts do, the pylons are solid, everything else is clear air.
 *
 * @param {object} puzzle
 * @param {number[]} facings - facing of each tower, by tower id
 * @param {number} [sourceFacing] - the lantern's heading (default: the solved one; -1: it sends nothing, as a sun lantern at night)
 * @returns {{lit: boolean[], bins: Int32Array[]}} per target, in `puzzle.targets` order
 */
export function evaluate(puzzle, facings, sourceFacing = puzzle.source.facing) {
  const parts = partsOf(puzzle, facings), pylons = new Set(puzzle.pylons.map(p => cellKey(p.c * SPACING, 0, p.r * SPACING)));
  const env = {
    cellKind: (x, y, z) => (parts.has(cellKey(x, y, z)) ? CELL_PART : pylons.has(cellKey(x, y, z)) ? CELL_SOLID : CELL_CLEAR),
    partAt: (x, y, z) => parts.get(cellKey(x, y, z)),
    respond: (part, dir, bins) => PARTS.get(part.kind).respond(part, dir, bins, {tickCount: 0}),
  };
  const src = puzzle.towers[puzzle.source.tower];
  const bins = sourceFacing < 0 ? new Int32Array(6) : PARTS.get("lantern").source(src);
  const traced = binsTotal(bins) ? traceSource(env, src.c * SPACING, 0, src.r * SPACING, sourceFacing, bins) : {hits: new Map()};
  const got = puzzle.targets.map(i => traced.hits.get(cellKey(puzzle.towers[i].c * SPACING, 0, puzzle.towers[i].r * SPACING))?.inBins ?? new Int32Array(6));
  return {lit: puzzle.targets.map((i, k) => targetLit(puzzle.towers[i].need, got[k])), bins: got};
}

/** Pure function. The facing of every tower when solved, by tower id. */
export const solvedFacings = puzzle => puzzle.towers.map(t => t.solved);
/** Pure function. The facing of every tower as the site starts (scrambled), by tower id. */
export const startFacings = puzzle => puzzle.towers.map(t => t.start);

/**
 * Pure function. The lantern's heading at a moment, for the three kinds of source.
 *
 * @param {{mode: string, facing: number}} source
 * @param {number} seconds - game clock
 * @param {boolean} day - whether the sun is up
 * @returns {number} compass heading, or -1 when it sends nothing (a sun lantern at night)
 *
 * @example sourceHeading({mode: "fixed", facing: 2}, 99, false) // 2
 * @example sourceHeading({mode: "sun", facing: 2}, 0, false) // -1
 * @example sourceHeading({mode: "sweep", facing: 2}, 0, true) // 2
 * @example sourceHeading({mode: "sweep", facing: 2}, 5, true) // 4
 */
export function sourceHeading({mode, facing}, seconds, day) {
  if (mode === "sun") return day ? facing : -1;
  if (mode === "sweep") return (facing + 2 * (Math.floor(seconds / SWEEP_HOLD) & 3)) & 7;
  return facing;
}

/**
 * Query (consumes randomness). One attempt at a puzzle; null when the random shape does not fit (the caller tries again).
 *
 * @param {() => number} rnd
 * @param {{mirrors: number, splitters: number, colours: boolean, decoys: number, pylons: number, mode: string}} want
 * @returns {object|null}
 */
function attempt(rnd, want) {
  const onTrunk = want.splitters ? Math.max(1, Math.ceil(want.mirrors * 0.6)) : want.mirrors;
  const G = Math.max(5, Math.min(9, Math.ceil(Math.sqrt(want.mirrors + want.decoys + want.splitters * 3)) + 3));
  const taken = new Set(), through = new Map(), towers = [];
  const add = (c, r, role, extra = {}) => { const t = {id: towers.length, c, r, role, solved: 0, ...extra}; towers.push(t); taken.add(nodeKey(c, r)); return t; };
  const bump = keys => keys.forEach(k => through.set(k, (through.get(k) ?? 0) + 1));
  /** The nodes a path passes straight through, in order, each with the heading of the leg that passes it. */
  const legMids = path => path.dirs.flatMap((d, i) => {
    const [c0, r0] = path.nodes[i], [c1, r1] = path.nodes[i + 1], len = Math.max(Math.abs(c1 - c0), Math.abs(r1 - r0));
    return Array.from({length: len - 1}, (_, k) => ({m: [c0 + DIR_DX[d] * (k + 1), r0 + DIR_DZ[d] * (k + 1)], d}));
  });
  const midsOf = path => legMids(path).map(s => s.m);
  const mirrorsOf = path => path.nodes.slice(1, -1).forEach((n, i) => add(n[0], n[1], "mirror", {part: "mirror", din: path.dirs[i], dout: path.dirs[i + 1]}));
  // the lantern on the lattice's border, heading inward
  const edge = Math.floor(rnd() * 4), along = 1 + Math.floor(rnd() * (G - 2));
  const start = [[along, 0], [G - 1, along], [along, G - 1], [0, along]][edge], heading = [4, 6, 0, 2][edge];
  const lantern = add(...start, "source", {part: "lantern", solved: heading});
  const trunk = growPath(rnd, G, start, heading, onTrunk, taken, through);
  if (!trunk) return why("no trunk path");
  mirrorsOf(trunk); bump(trunk.through);
  const paths = [{path: trunk, target: add(...trunk.nodes.at(-1), "target", {part: "lamp", need: null})}];
  // splitters: each on a node exactly one trunk leg passes, sending a branch off to the side
  const spare = shuffled(rnd, legMids(trunk).map((s, i) => ({...s, i})).filter(s => through.get(nodeKey(...s.m)) === 1)), left = want.mirrors - onTrunk;
  let lastSplit = -1;
  for (let s = 0; s < want.splitters; s++) {
    const spot = spare.pop();
    if (!spot) return why("no node for a splitter");
    const branchDir = (spot.d + (rnd() < 0.5 ? 2 : -2) + 8) & 7, share = s === want.splitters - 1 ? left - Math.floor(left / want.splitters) * s : Math.floor(left / want.splitters);
    add(...spot.m, "splitter", {part: "splitter", din: spot.d, dout: branchDir, solved: splitterPlane(spot.d, branchDir)});
    through.delete(nodeKey(...spot.m)); lastSplit = Math.max(lastSplit, spot.i);
    const branch = growPath(rnd, G, spot.m, branchDir, share, taken, through);
    if (!branch) return why("no branch path");
    mirrorsOf(branch); bump(branch.through);
    paths.push({path: branch, target: add(...branch.nodes.at(-1), "target", {part: "lamp", need: null})});
  }
  // colours: a filter on a node one leg passes (on the trunk only after the last splitter), one colour per target
  if (want.colours) {
    const colours = shuffled(rnd, [...COLOUR_BINS]);
    for (const [i, {path, target}] of paths.entries()) {
      const spots = midsOf(path).filter((m, k) => through.get(nodeKey(...m)) === 1 && (i > 0 || k > lastSplit));
      if (!spots.length) return why("no node for a filter");
      const spot = spots[Math.floor(rnd() * spots.length)], bin = colours[i];
      add(...spot, "filter", {part: `filter_${BIN_NAMES[bin]}`, bin});
      through.delete(nodeKey(...spot));
      target.need = [bin];
    }
  }
  // decoy mirrors and pylons on free nodes: the solved beam touches none of them
  const free = [];
  for (let r = 0; r < G; r++) for (let c = 0; c < G; c++) if (!taken.has(nodeKey(c, r)) && !through.has(nodeKey(c, r))) free.push([c, r]);
  const spots = shuffled(rnd, free), pylons = [];
  for (let k = 0; k < want.decoys && spots.length; k++) add(...spots.pop(), "decoy", {part: "mirror", solved: DIAGONALS[Math.floor(rnd() * 4)]});
  for (let k = 0; k < want.pylons && spots.length; k++) { const [c, r] = spots.pop(); pylons.push({c, r}); }
  // facings: mirrors solved by their legs, then scrambled to any other state
  for (const t of towers) {
    if (t.role === "mirror") t.solved = mirrorFacing(t.din, t.dout);
    const states = t.part === "splitter" ? [t.solved, (t.solved + 2) & 3] : t.part === "mirror" ? DIAGONALS : [t.solved];
    const others = states.filter(s => s !== t.solved);
    t.turn = states.length > 1 ? 2 : 0;
    t.states = states.length;
    t.start = t.role === "decoy" || !others.length ? t.solved : others[Math.floor(rnd() * others.length)];
  }
  const puzzle = {
    G, mode: want.mode, towers, pylons, colours: want.colours, source: {tower: lantern.id, facing: heading, mode: want.mode},
    targets: towers.filter(t => t.role === "target").map(t => t.id), mirrors: towers.filter(t => t.role === "mirror" || t.role === "splitter").map(t => t.id),
  };
  const solved = evaluate(puzzle, solvedFacings(puzzle));
  if (!solved.lit.every(Boolean)) return why("solution does not light every target");
  const headings = want.mode === "sweep" ? [0, 2, 4, 6].map(k => (heading + k) & 7) : [heading]; // a sweeping lantern passes all four: none may solve the scramble
  return headings.some(h => evaluate(puzzle, startFacings(puzzle), h).lit.some(Boolean)) ? why("scramble already lights a target") : puzzle;
}

/**
 * Query (consumes randomness). A puzzle for a site: builds the solution, scrambles it, and checks both with the game's tracer. Tries shapes
 * until one fits and checks out; it throws if none does (a planner bug, never hidden).
 *
 * @param {() => number} rnd - a seeded float source (noise.js rng)
 * @param {{mirrors?: number, splitters?: number, colours?: boolean, decoys?: number, pylons?: number, mode?: string}} [want] - leave a field out for the seed's own choice
 * @returns {object} {G, mode, towers: [{id, c, r, role, part, solved, start, states, turn, need?, din?, dout?}], pylons: [{c, r}], colours, source, targets, mirrors, attempts}
 *
 * @example // const p = planPuzzle(rng(7)); evaluate(p, solvedFacings(p)).lit.every(Boolean) // true
 * @example // const p = planPuzzle(rng(7)); evaluate(p, startFacings(p)).lit.some(Boolean) // false
 */
export function planPuzzle(rnd, want = {}) {
  const mirrors = want.mirrors ?? 3 + Math.floor(rnd() ** 1.4 * 10);
  const splitters = want.splitters ?? (mirrors >= 5 && rnd() < 0.55 ? 1 + (mirrors >= 9 && rnd() < 0.5 ? 1 : 0) : 0);
  const full = {
    mirrors: Math.max(mirrors, splitters + 3), splitters, colours: want.colours ?? (splitters > 0 && rnd() < 0.55), decoys: want.decoys ?? Math.floor(rnd() * (mirrors / 2 + 1)),
    pylons: want.pylons ?? Math.floor(rnd() * 5), mode: want.mode ?? (rnd() < 0.55 ? "fixed" : rnd() < 0.55 ? "sun" : "sweep"),
  };
  // a shape that keeps failing is eased a step at a time: first the colours and decoys go, then the second splitter, then the splitters and the size
  for (let n = 1; n <= ATTEMPTS; n++) {
    const eased = n > ATTEMPTS * 0.25 ? {...full, colours: false, decoys: 0} : full;
    const easier = n > ATTEMPTS * 0.5 ? {...eased, splitters: Math.min(eased.splitters, 1)} : eased;
    const easiest = n > ATTEMPTS * 0.75 ? {...easier, splitters: 0, mirrors: Math.min(easier.mirrors, 8)} : easier;
    const puzzle = attempt(rnd, easiest);
    if (puzzle) return {...puzzle, attempts: n};
  }
  throw new Error(`beacon: no puzzle fits ${JSON.stringify(full)} after ${ATTEMPTS} attempts`);
}
