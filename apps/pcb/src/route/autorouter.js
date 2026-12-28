/**
 * Basic autorouter for 2 and 4 layer boards. Grid A* (8 directions: tracks run at 0, 45 and 90 degrees), clearance-aware masks per
 * track width, vias, bend and direction costs, nets routed short first, retries with other orders and a simple rip-up and reroute.
 *
 * What counts as connected comes from core/connectivity.js (pads, tracks, vias and copper pours). The router only joins the
 * separate pieces of each net, and can end a route on any copper of the piece it joins (a pad, a track, a via or a pour).
 * Every emitted piece of copper is checked with the DRC's own distance maths before it is kept.
 */
import {placedPads, padShape} from "../core/board.js";
import {computeConnectivity, spanningEdges} from "../core/connectivity.js";
import {fillZones} from "../core/zones.js";
import {netWidth} from "../core/model.js";
import {dist, newId, polygonArea, route45, round, simplifyPath} from "../core/geom.js";
import {eachNodeNear, cellPoint, colOf, inGrid, nodesInRings, rowOf} from "./grid.js";
import {addRouted, clearRouted, createContext, holesClear, layerOf, netClass, tooClose} from "./context.js";

const DEFAULT_GRID = 0.1;  // mm between routing nodes
const DEFAULT_PASSES = 3;  // retry orders, and rip-up rounds
const MAX_TERMINAL_TRIES = 6;  // searches for one connection when a pad stub fails the exact check (each retry bans that pad node)
const COORD_DIGITS = 3;  // output coordinates are multiples of 0.001 mm
const MAX_BLOCKERS = 3;  // rip up at most this many routed nets to make room for one stuck net (more rarely pays off)
const INSIDE_EPS = 1e-9;  // mm: node-in-copper test tolerance
const SNAP_CELLS = 2;  // routeBetween: how many cells around the cursor points may start or end the route

/** Pure function. Round a point to the output grid. @example roundPoint([1.00049, 2]) // [1, 2] */
const roundPoint = p => p.map(v => round(v, COORD_DIGITS));

/** Pure function. A piece of one net: {pads, tracks, vias, fills}. @example emptyPiece().pads // [] */
const emptyPiece = () => ({pads: [], tracks: [], vias: [], fills: []});

/**
 * Query. Split every net into pieces that are already connected, from computeConnectivity.
 * @param {object} board
 * @param {object[]} pads
 * @param {object[]} fills
 * @param {{find: Function}} connectivity
 * @returns {Map<string, object[]>} net -> pieces that hold at least one pad
 */
function findPieces(board, pads, fills, connectivity) {
  const byRoot = new Map();
  const piece = (net, root) => { const key = `${net}|${root}`; if (!byRoot.has(key)) byRoot.set(key, {net, ...emptyPiece()}); return byRoot.get(key); };
  for (const pad of pads) if (pad.net && !pad.npth) piece(pad.net, connectivity.find(`p:${pad.fpUid}:${pad.index}`)).pads.push(pad);
  for (const t of board.tracks) if (t.net) piece(t.net, connectivity.find(`t:${t.uid}`)).tracks.push(t);
  for (const v of board.vias) if (v.net) piece(v.net, connectivity.find(`v:${v.uid}`)).vias.push(v);
  for (const f of fills) f.polys.forEach((poly, k) => { if (f.net) piece(f.net, connectivity.find(`z:${f.uid}:${k}`)).fills.push({layer: f.layer, poly}); });
  const out = new Map();
  for (const p of byRoot.values()) if (p.pads.length) { if (!out.has(p.net)) out.set(p.net, []); out.get(p.net).push(p); }
  return out;
}

/**
 * Query. For each net whose pour touches none of its pads yet: the biggest piece of that pour (islands kept), so the router can tie
 * pads to the pour with vias. A pour with no same-net copper on its layer is thrown away by fillZones, so it is filled again here
 * with islands kept.
 * @returns {Map<string, {fills: object[]}>}
 */
function pourRoots(board, pads, pieces) {
  const roots = new Map();
  if (!board.zones.length) return roots;
  const open = fillZones({...board, zones: board.zones.map(z => ({...z, removeIslands: false}))}, pads);
  const area = poly => Math.abs(polygonArea(poly.outer)) - poly.holes.reduce((s, h) => s + Math.abs(polygonArea(h)), 0);
  for (const net of new Set(open.map(f => f.net).filter(Boolean))) {
    if ((pieces.get(net) ?? []).some(p => p.fills.length)) continue;
    const all = open.filter(f => f.net === net).flatMap(f => f.polys.map(poly => ({layer: f.layer, poly})));
    if (all.length) roots.set(net, {fills: [all.sort((a, b) => area(b.poly) - area(a.poly))[0]]});
  }
  return roots;
}

/** Pure function. Smallest distance between the pads of two pieces. */
const pieceDistance = (a, b) => (b.pads.length ? Math.min(...a.pads.flatMap(p => b.pads.map(q => dist([p.x, p.y], [q.x, q.y])))) : 0);

/** Pure function. Total minimum-spanning-tree length of a net's pieces, to sort short nets first. */
const netLength = pieces => spanningEdges(pieces.map(p => p.pads)).reduce((sum, [a, b]) => sum + dist([a.x, a.y], [b.x, b.y]), 0);

/** Command. Merge piece `from` into piece `into`. */
function mergePiece(into, from) { for (const key of ["pads", "tracks", "vias", "fills"]) into[key].push(...from[key]); }

// ---------------------------------------------------------------------------------------------------- terminals

/**
 * Query. Terminal nodes of a piece: every routing node that lies inside its copper, on a layer a track may use.
 * A pad terminal carries a `stub` (the pad centre) and a cost (distance from the centre, in grid steps), so routes end on the centre.
 * Pours are returned as `areas` (cached node lists, cost 0) and only when asTarget: starting a route from a whole pour is pointless.
 * @returns {{entries: {ls: number, cost: number, stub: number[]|null}[], areas: Int32Array[], hubs: number[][]}} ls = layer * N + node
 */
function terminalsOf(R, piece, asTarget) {
  const {grid} = R, entries = [], areas = [], hubs = [];
  const add = (layer, shape, reach, stub) => {
    if (!R.allowed[layer]) return;
    let i1 = Infinity, j1 = Infinity, i2 = -Infinity, j2 = -Infinity;
    eachNodeNear(grid, shape, reach, cell => {
      const i = cell % grid.nx, j = (cell - i) / grid.nx;
      i1 = Math.min(i1, i); i2 = Math.max(i2, i); j1 = Math.min(j1, j); j2 = Math.max(j2, j);
      entries.push({ls: layer * grid.N + cell, cost: stub ? dist(cellPoint(grid, cell), stub) / grid.step : 0, stub});
    });
    if (i1 <= i2) hubs.push([i1, j1, i2, j2]);
  };
  for (const pad of piece.pads) for (const name of pad.layers) { const shape = padShape(pad); add(layerOf(R, name), shape, shape.r + INSIDE_EPS, [pad.x, pad.y]); }
  for (const t of piece.tracks) add(layerOf(R, t.layer), {pts: t.pts, r: 0, closed: false}, t.w / 2, null);
  for (const v of piece.vias) for (let l = 0; l < R.layerCount; l++) add(l, {pts: [[v.x, v.y]], r: 0, closed: false}, v.dia / 2, null);
  if (asTarget) for (const f of piece.fills) { const area = fillArea(R, f); if (area.ls.length) { areas.push(area.ls); hubs.push(area.hub); } }
  return {entries, areas, hubs};
}

/** Query (cached per pour polygon). The nodes inside one pour polygon (outer ring minus holes): {ls, hub}. */
function fillArea(R, fill) {
  R.areaCache ??= new WeakMap();
  if (R.areaCache.has(fill.poly)) return R.areaCache.get(fill.poly);
  const {grid} = R, layer = layerOf(R, fill.layer), list = [];
  let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
  nodesInRings(grid, [fill.poly.outer, ...fill.poly.holes], (i, j) => {
    list.push(layer * grid.N + j * grid.nx + i);
    a = Math.min(a, i); c = Math.max(c, i); b = Math.min(b, j); d = Math.max(d, j);
  });
  const area = {ls: Int32Array.from(list), hub: [a, b, c, d]};
  R.areaCache.set(fill.poly, area);
  return area;
}

// ---------------------------------------------------------------------------------------------------- path to copper

/**
 * Pure function. A stub: the straight-and-diagonal two-leg path from a pad centre to a grid node.
 * @example stubPath([0, 0], [1, 0.5]).length // 3
 */
const stubPath = (from, to) => route45(from, to);

/**
 * Pure function. Turn a path of (layer, node) states into tracks and vias.
 * @param {object} R
 * @param {number[]} path ls values
 * @param {{net: string, width: number}} info
 * @param {number[]|null} startStub pad centre to start at (null: start at the first node)
 * @param {number[]|null} endStub pad centre to end at
 * @returns {{tracks: object[], vias: object[]}} rounded, simplified, new uids
 */
function pathToCopper(R, path, info, startStub, endStub) {
  const {grid} = R, runs = [], vias = [];
  let prev = null;
  for (const ls of path) {
    const layer = Math.floor(ls / grid.N), cell = ls - layer * grid.N, point = cellPoint(grid, cell);
    if (!prev || prev.layer !== layer) {
      if (prev) vias.push({uid: newId("v"), net: info.net, x: round(point[0], COORD_DIGITS), y: round(point[1], COORD_DIGITS), dia: R.rules.viaDia, drill: R.rules.viaDrill});
      runs.push({layer, pts: []});
    }
    runs.at(-1).pts.push(point);
    prev = {layer};
  }
  if (startStub) runs[0].pts = [...stubPath(startStub, runs[0].pts[0]), ...runs[0].pts.slice(1)];
  if (endStub) runs.at(-1).pts = [...runs.at(-1).pts, ...stubPath(runs.at(-1).pts.at(-1), endStub).slice(1)];
  const tracks = runs.map(run => ({uid: newId("t"), net: info.net, layer: R.layerNames[run.layer], w: info.width, pts: simplifyPath(run.pts.map(roundPoint))})).filter(t => t.pts.length >= 2);
  return {tracks, vias};
}

/** Query. Whether new copper keeps every distance rule (clearance, edge, holes) against all other copper. */
function copperIsClear(R, info, copper) {
  for (const t of copper.tracks) if (tooClose(R, info.net, layerOf(R, t.layer), {pts: t.pts, r: t.w / 2, closed: false})) return false;
  for (const v of copper.vias) {
    for (let l = 0; l < R.layerCount; l++) if (tooClose(R, info.net, l, {pts: [[v.x, v.y]], r: v.dia / 2, closed: false})) return false;
    if (!holesClear(R, v.x, v.y, v.drill)) return false;
  }
  return true;
}

// ---------------------------------------------------------------------------------------------------- one connection

/**
 * Query. Find copper joining any source terminal to any target terminal. Retries (banning the end nodes) when a pad stub
 * fails the exact clearance check.
 * @param {object} R
 * @param {{net: string, netId: number, width: number, cls: number}} info
 * @param {{entries: object[], hubs: number[][]}} from source terminals
 * @param {{entries: object[], hubs: number[][]}} to target terminals
 * @param {{ghost?: boolean}} [options] ghost: ignore routed copper and skip the exact check (to learn what blocks)
 * @returns {{tracks: object[], vias: object[]}|null}
 */
function connect(R, info, from, to, options = {}) {
  const banned = new Set();
  for (let attempt = 0; attempt < MAX_TERMINAL_TRIES; attempt++) {
    const sources = from.entries.filter(e => !banned.has(e.ls)), targets = to.entries.filter(e => !banned.has(e.ls));
    if (!sources.length || (!targets.length && !to.areas?.length)) return null;
    const stubOf = new Map([...sources, ...targets].filter(e => e.stub).map(e => [e.ls, e.stub]));
    const result = R.searcher.run({
      net: info.netId, fix: R.fix[info.cls], dyn: R.dyn[info.cls], viaFix: R.fix[R.viaClass], viaDyn: R.dyn[R.viaClass], noVia: R.noVia,
      allowed: R.allowed, horizontal: R.horizontal, sources, targets, areas: to.areas ?? [], hubs: to.hubs, costs: R.costs, ignoreDyn: !!options.ghost,
    });
    R.expansions += result.expansions;
    if (!result.path) return null;
    const first = result.path[0], last = result.path.at(-1);
    const copper = pathToCopper(R, result.path, info, stubOf.get(first) ?? null, stubOf.get(last) ?? null);
    if (options.ghost || copperIsClear(R, info, copper)) return copper;
    if (!stubOf.has(first) && !stubOf.has(last)) return null;
    if (stubOf.has(first)) banned.add(first);
    if (stubOf.has(last)) banned.add(last);
  }
  return null;
}

// ---------------------------------------------------------------------------------------------------- one net

/**
 * Command. Route every separate piece of one net into one tree (Prim order: the nearest piece next). With ghost = false the new
 * copper is added to the router's masks as it is made.
 * @returns {{net: string, tracks: object[], vias: object[], failed: {net: string, from: number[], to: number[]}[]}}
 */
function routeNet(R, entry, ghost = false) {
  const {net, pieces: original} = entry;
  const info = {net, netId: R.ownerOf(net), ...netClass(R, net)};
  const pieces = original.map(p => ({...emptyPiece(), ...Object.fromEntries(Object.entries(p).map(([k, v]) => [k, Array.isArray(v) ? [...v] : v]))}));
  pieces.sort((a, b) => b.fills.length - a.fills.length || b.pads.length - a.pads.length);
  const tree = entry.root ? {...emptyPiece(), fills: [...entry.root.fills]} : pieces.shift(), out = {net, tracks: [], vias: [], failed: []};
  while (pieces.length) {
    let pick = 0;
    pieces.forEach((p, k) => { if (pieceDistance(p, tree) < pieceDistance(pieces[pick], tree)) pick = k; });
    const [piece] = pieces.splice(pick, 1);
    const copper = connect(R, info, terminalsOf(R, piece, false), terminalsOf(R, tree, true), {ghost});
    if (!copper) { out.failed.push(nearestPads(piece, tree, net)); continue; }
    out.tracks.push(...copper.tracks); out.vias.push(...copper.vias);
    tree.tracks.push(...copper.tracks); tree.vias.push(...copper.vias);
    mergePiece(tree, piece);
    if (!ghost) addRouted(R, net, copper.tracks, copper.vias);
  }
  return out;
}

/** Pure function. The closest pair of pad centres between two pieces, as a failure record. */
function nearestPads(a, b, net) {
  if (!b.pads.length) return {net, from: [a.pads[0].x, a.pads[0].y], to: b.fills[0].poly.outer[0]};
  let best = [Infinity];
  for (const p of a.pads) for (const q of b.pads) { const d = dist([p.x, p.y], [q.x, q.y]); if (d < best[0]) best = [d, [p.x, p.y], [q.x, q.y]]; }
  return {net, from: best[1], to: best[2]};
}

// ---------------------------------------------------------------------------------------------------- passes and rip-up

/** Command. Route all nets in an order from scratch. Returns net -> result. */
function runPass(R, entries, order) {
  clearRouted(R);
  const results = new Map();
  for (const net of order) results.set(net, routeNet(R, entries.get(net)));
  return results;
}

/** Pure function. How many connections a result set failed. */
const failedCount = results => [...results.values()].reduce((sum, r) => sum + r.failed.length, 0);

/** Command. Put routed copper of a result set back into the router's masks. */
function loadRouted(R, results) { clearRouted(R); for (const r of results.values()) addRouted(R, r.net, r.tracks, r.vias); }

/**
 * Query. Which routed nets sit in the way of a stuck net: route it ignoring routed copper, then list the nets whose copper that
 * route would touch.
 */
function findBlockers(R, entry, results) {
  const ghost = routeNet(R, entry, true);
  if (ghost.failed.length) return [];
  const blockers = new Set();
  for (const t of ghost.tracks) {
    const shape = {pts: t.pts, r: t.w / 2, closed: false}, layer = layerOf(R, t.layer);
    const item = tooClose(R, entry.net, layer, shape, [R.dynIndex]);
    if (item) blockers.add(item.net);
  }
  for (const v of ghost.vias) for (let l = 0; l < R.layerCount; l++) {
    const item = tooClose(R, entry.net, l, {pts: [[v.x, v.y]], r: v.dia / 2, closed: false}, [R.dynIndex]);
    if (item) blockers.add(item.net);
  }
  blockers.delete(entry.net);
  return [...blockers].filter(n => results.has(n));
}

/** Command. One rip-up round: for each stuck net, remove the nets in its way, route it first, then re-route them; keep it if fewer connections fail. */
function ripUpRound(R, entries, results, stats) {
  let improved = false;
  for (const stuck of [...results.values()].filter(r => r.failed.length).map(r => r.net)) {
    if (!results.get(stuck).failed.length) continue;
    loadRouted(R, results);
    const blockers = findBlockers(R, entries.get(stuck), results);
    if (!blockers.length || blockers.length > MAX_BLOCKERS) continue;
    stats.ripupTrials++;
    const trial = new Map(results), redo = [stuck, ...blockers];
    redo.forEach(n => trial.delete(n));
    loadRouted(R, trial);
    for (const n of redo) trial.set(n, routeNet(R, entries.get(n)));
    if (failedCount(trial) < failedCount(results)) { for (const [n, r] of trial) results.set(n, r); improved = true; stats.ripupsKept++; }
    else loadRouted(R, results);
  }
  return improved;
}

// ---------------------------------------------------------------------------------------------------- tidy up

/**
 * Pure function. Join new tracks of the same net, layer and width that meet end to end at a point where nothing else of the net
 * (pad, via or a third track) touches. The result has fewer, longer polylines.
 * @param {object[]} tracks
 * @param {Set<string>} keepPoints "x,y" keys where a join is not allowed (pad centres and vias)
 * @example mergeTracks([{uid: 'a', net: 'N', layer: 'F.Cu', w: 0.25, pts: [[0, 0], [1, 0]]}, {uid: 'b', net: 'N', layer: 'F.Cu', w: 0.25, pts: [[1, 0], [1, 1]]}], new Set()).length // 1
 */
export function mergeTracks(tracks, keepPoints = new Set()) {
  const list = tracks.map(t => ({...t, pts: [...t.pts]}));
  const key = p => `${p[0]},${p[1]}`, group = t => `${t.net}|${t.layer}|${t.w}`;
  for (let changed = true; changed;) {
    changed = false;
    const ends = new Map();  // "group|x,y" -> [{k: track number, side: 0 start / 1 end, point: "x,y"}]
    list.forEach((t, k) => [t.pts[0], t.pts.at(-1)].forEach((p, side) => {
      const id = `${group(t)}|${key(p)}`;
      if (!ends.has(id)) ends.set(id, []);
      ends.get(id).push({k, side, point: key(p)});
    }));
    for (const hits of ends.values()) {
      if (hits.length !== 2 || hits[0].k === hits[1].k || keepPoints.has(hits[0].point)) continue;
      const [a, b] = hits, ta = list[a.k], tb = list[b.k];
      const head = a.side === 0 ? [...ta.pts].reverse() : ta.pts, tail = b.side === 0 ? tb.pts : [...tb.pts].reverse();
      ta.pts = simplifyPath([...head, ...tail.slice(1)]);
      list.splice(b.k, 1);
      changed = true;
      break;
    }
  }
  return list;
}

/** Query. Every pad centre and via position as "x,y" keys, for the merge step. */
const joinBlockers = (pads, vias) => new Set([...pads.map(p => `${round(p.x, COORD_DIGITS)},${round(p.y, COORD_DIGITS)}`), ...vias.map(v => `${v.x},${v.y}`)]);

// ---------------------------------------------------------------------------------------------------- public API

/**
 * Query (pure: the board is not changed). Route the nets of a board that are not connected yet.
 * @param {object} board project.board
 * @param {Record<string, object>} custom project.library.footprints
 * @param {object} [options]
 * @param {object[]} [options.fills] copper pours (default: fillZones of the board)
 * @param {object[]} [options.pads] placedPads (default: computed)
 * @param {number} [options.grid=0.1] node spacing in mm; 0.05 helps fine pitch parts
 * @param {string[]} [options.layers] copper layers a track may use (default: outer layers, and inner layers with no pour)
 * @param {number} [options.viaCost=5] mm of track a via is worth
 * @param {number} [options.bendCost=0.2] mm of track a 45 degree bend is worth
 * @param {number} [options.directionPenalty=0.25] extra cost (steps) of a step against a layer's preferred direction (F.Cu horizontal, B.Cu vertical)
 * @param {number} [options.passes=3] retry orders and rip-up rounds
 * @param {boolean} [options.powerFirst=true] route nets with a wider track first
 * @param {string[]} [options.onlyNets] route only these nets
 * @returns {{tracks: object[], vias: object[], routed: number, failed: {net: string, from: number[], to: number[]}[], stats: object}}
 *   tracks and vias are NEW items (not in board.tracks / board.vias). failed lists the connections still open after routing.
 */
export function autoroute(board, custom = {}, options = {}) {
  const started = performance.now(), rules = board.rules;
  const opts = {grid: DEFAULT_GRID, ...options};
  const pads = options.pads ?? placedPads(board, custom);
  const fills = options.fills ?? fillZones(board, pads);
  const connectivity = computeConnectivity(board, pads, fills);
  const pieces = findPieces(board, pads, fills, connectivity);
  const roots = pourRoots(board, pads, pieces);
  const entries = new Map();
  for (const [net, list] of pieces) if (list.length > 1 && (!opts.onlyNets || opts.onlyNets.includes(net))) entries.set(net, {net, pieces: list, root: roots.get(net), length: netLength(list)});
  const wantedEdges = connectivity.ratsnest.filter(r => entries.has(r.net)).length;
  const stats = {grid: opts.grid, nets: entries.size, connections: wantedEdges, passes: 0, ripupRounds: 0, ripupTrials: 0, ripupsKept: 0, expansions: 0, ms: 0};
  const finish = (tracks, vias, failed) => ({tracks, vias, routed: Math.max(0, wantedEdges - failed.length), failed, stats: {...stats, ms: Math.round(performance.now() - started)}});
  if (!entries.size) return finish([], [], []);
  const R = createContext(board, pads, opts, [...entries.keys()].map(n => netWidth(rules, n)), [...entries.keys()]);
  const results = routeAll(R, entries, rules, opts, stats);
  const tracks = [...results.values()].flatMap(r => r.tracks), vias = [...results.values()].flatMap(r => r.vias);
  const merged = mergeTracks(tracks, joinBlockers(pads, [...board.vias, ...vias]));
  const failed = openConnections(board, pads, merged, vias, entries);
  const length = merged.reduce((sum, t) => sum + t.pts.slice(1).reduce((acc, p, k) => acc + dist(p, t.pts[k]), 0), 0);
  Object.assign(stats, {expansions: R.expansions, tracks: merged.length, vias: vias.length, length: round(length, 2)});
  return finish(merged, vias, failed);
}

/**
 * Command. The routing passes: a first pass, retries with the failed nets first, then rip-up rounds.
 * @returns {Map<string, object>} net -> {net, tracks, vias, failed}
 */
function routeAll(R, entries, rules, opts, stats) {
  const maxPasses = opts.passes ?? DEFAULT_PASSES, powerFirst = opts.powerFirst !== false;
  const wide = n => (powerFirst && netWidth(rules, n) > rules.trackWidth ? 0 : 1);
  const order = (urgent = []) => [...entries.keys()].sort((a, b) => (urgent.includes(a) ? 0 : 1) - (urgent.includes(b) ? 0 : 1) || wide(a) - wide(b) || entries.get(a).length - entries.get(b).length);
  let best = runPass(R, entries, order());
  stats.passes = 1;
  while (stats.passes < maxPasses && failedCount(best)) {
    const next = runPass(R, entries, order([...best.values()].filter(r => r.failed.length).map(r => r.net)));
    stats.passes++;
    if (failedCount(next) < failedCount(best)) best = next;
  }
  for (let k = 0; k < maxPasses && failedCount(best); k++) {
    stats.ripupRounds++;
    loadRouted(R, best);
    if (!ripUpRound(R, entries, best, stats)) break;
  }
  return best;
}

/** Query. Connections still open after adding the new copper (pours are filled again, so a via into a pour counts only if it lands in it). */
function openConnections(board, pads, tracks, vias, entries) {
  const after = {...board, tracks: [...board.tracks, ...tracks], vias: [...board.vias, ...vias]};
  const fills = board.zones.length ? fillZones(after, pads) : [];
  return computeConnectivity(after, pads, fills).ratsnest.filter(r => entries.has(r.net)).map(r => ({net: r.net, from: r.a, to: r.b}));
}

/**
 * Query. One route for the editor's "walk around obstacles" mode: the net's own copper is passable, other copper is an obstacle.
 * @param {object} board
 * @param {Record<string, object>} custom
 * @param {object} request
 * @param {string} request.net
 * @param {{x: number, y: number, layer: string}} request.from start point, on this copper layer
 * @param {{x: number, y: number, layer?: string}} request.to end point; with no layer, any layer a track may use
 * @param {number} [request.width] track width (default: the net's width)
 * @param {object[]} [request.pads] placedPads
 * @param {number} [request.grid=0.1]
 * @param {string[]} [request.layers] layers a track may use
 * @returns {{tracks: object[], vias: object[]}|null} null when no path exists
 */
export function routeBetween(board, custom = {}, request = {}) {
  const {net, from, to} = request;
  const pads = request.pads ?? placedPads(board, custom);
  const width = request.width ?? netWidth(board.rules, net);
  const R = createContext(board, pads, {grid: request.grid ?? DEFAULT_GRID, layers: request.layers}, [width], [net]);
  const info = {net, netId: R.ownerOf(net), width, cls: R.classes.indexOf(round(width, 4))};
  const ends = (point, layerName) => {
    const entries = [], hubs = [];
    const cx = colOf(R.grid, point.x), cy = rowOf(R.grid, point.y);
    const layers = layerName ? [layerOf(R, layerName)] : R.layerNames.map((_, l) => l).filter(l => R.allowed[l]);
    if (!inGrid(R.grid, cx, cy)) return {entries, hubs};
    for (const layer of layers) for (let dj = -SNAP_CELLS; dj <= SNAP_CELLS; dj++) for (let di = -SNAP_CELLS; di <= SNAP_CELLS; di++) {
      const cell = (cy + dj) * R.grid.nx + cx + di;
      entries.push({ls: layer * R.grid.N + cell, cost: dist(cellPoint(R.grid, cell), [point.x, point.y]) / R.grid.step, stub: [point.x, point.y]});
    }
    hubs.push([cx - SNAP_CELLS, cy - SNAP_CELLS, cx + SNAP_CELLS, cy + SNAP_CELLS]);
    return {entries, hubs};
  };
  const copper = connect(R, info, ends(from, from.layer), ends(to, to.layer));
  return copper && {tracks: copper.tracks, vias: copper.vias};
}

