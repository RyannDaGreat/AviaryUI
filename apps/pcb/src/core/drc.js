/**
 * Design rule check: clearance (and shorts), track width, drill size, annular ring, hole spacing, copper near the board edge,
 * parts outside the board, unrouted nets, silkscreen over pads and overlapping courtyards.
 */
import {copperByLayer, placedPads, padShape} from "./board.js";
import {computeConnectivity} from "./connectivity.js";
import {fillZones} from "./zones.js";
import {shapeBox, shapeGap, spatialIndex} from "./shapes.js";
import {footprintById} from "./footprints.js";
import {boxesOverlap, growBox, pointInPolygon, round, toBoard} from "./geom.js";

const EPS = 1e-4;  // mm of rounding slack: a gap of 0.1999 passes a 0.2 rule
const GRID_CELL = 5;  // mm, spatial index cell
const COURTYARD_OVERLAP = 0.01;  // mm a courtyard may poke into another before a warning

/** Pure function. Midpoint of two shapes' first points, to place a marker. */
const mid = (a, b) => [(a.pts[0][0] + b.pts[0][0]) / 2, (a.pts[0][1] + b.pts[0][1]) / 2];

/**
 * Pure function. The rounded outline of the board as shapes: one polyline per edge (radius 0).
 * @example outlineEdges([[0, 0], [1, 0], [1, 1]]).length // 3
 */
export const outlineEdges = outline => outline.map((p, i) => ({pts: [p, outline[(i + 1) % outline.length]], r: 0, closed: false}));

/**
 * Query. Run the whole check.
 * @param {object} board
 * @param {Record<string, object>} custom project.library.footprints
 * @param {{fills?: object[], pads?: object[], connectivity?: object}} [cache] precomputed pieces (the app reuses them)
 * @returns {{severity: 'error'|'warning', code: string, message: string, x: number, y: number, net?: string, ids?: string[]}[]}
 * @example runDrc({layers: 2, outline: [[0, 0], [10, 0], [10, 10], [0, 10]], footprints: [], tracks: [], vias: [], zones: [], texts: [], lines: [], rules: {clearance: 0.2, minTrackWidth: 0.15, minViaDrill: 0.3, minAnnular: 0.13, copperEdge: 0.3, holeToHole: 0.25}}, {}) // []
 */
export function runDrc(board, custom = {}, cache = {}) {
  const rules = board.rules, out = [];
  const add = (severity, code, message, x, y, extra = {}) => out.push({severity, code, message, x: round(x, 3), y: round(y, 3), ...extra});
  const pads = cache.pads ?? placedPads(board, custom);
  const fills = cache.fills ?? fillZones(board, pads);
  const connectivity = cache.connectivity ?? computeConnectivity(board, pads, fills);

  // --- clearance and shorts, layer by layer
  const byLayer = copperByLayer(board, pads);
  const reported = new Set();
  for (const [layer, items] of byLayer) {
    const index = spatialIndex(items.map(item => ({item, box: shapeBox(item.shape)})), GRID_CELL);
    for (const item of items) {
      for (const other of index(growBox(shapeBox(item.shape), rules.clearance))) {
        const o = other.item;
        if (o === item || item.id > o.id) continue;  // each pair once
        if (item.net && item.net === o.net) continue;
        if (item.kind === "pad" && o.kind === "pad" && item.pad.fpUid === o.pad.fpUid && item.pad.n === o.pad.n) continue;  // two pads of one footprint with the same number (a tab, a shield)
        const gap = shapeGap(item.shape, o.shape);
        if (gap >= rules.clearance - EPS) continue;
        const key = `${item.id}|${o.id}`;
        if (reported.has(key)) continue;
        reported.add(key);
        const [x, y] = mid(item.shape, o.shape);
        const label = it => (it.kind === "pad" ? `pad ${it.ref}.${it.n}` : it.kind === "via" ? "via" : "track");
        const short = gap <= 0;
        add("error", short ? "short" : "clearance", short ? `Short: ${label(item)} (${item.net || "no net"}) touches ${label(o)} (${o.net || "no net"}) on ${layer}` : `Clearance ${Math.max(gap, 0).toFixed(3)} mm between ${label(item)} (${item.net || "no net"}) and ${label(o)} (${o.net || "no net"}) on ${layer}; the rule is ${rules.clearance} mm`, x, y, {ids: [item.id, o.id], layer});
      }
    }
  }
  // --- zone fills against foreign copper are clear by construction; a zone with no net is reported
  for (const zone of board.zones) if (!zone.net) add("warning", "zone-no-net", `A copper pour on ${zone.layer} has no net`, zone.poly[0][0], zone.poly[0][1], {ids: [zone.uid]});

  // --- widths, drills, rings
  for (const t of board.tracks) {
    if (t.w < rules.minTrackWidth - EPS) add("error", "track-width", `Track is ${t.w} mm wide; the narrowest allowed is ${rules.minTrackWidth} mm`, t.pts[0][0], t.pts[0][1], {ids: [t.uid], net: t.net});
  }
  const holes = [];
  for (const v of board.vias) {
    if (v.drill < rules.minViaDrill - EPS) add("error", "drill-size", `Via drill ${v.drill} mm is under the ${rules.minViaDrill} mm minimum`, v.x, v.y, {ids: [v.uid], net: v.net});
    if ((v.dia - v.drill) / 2 < rules.minAnnular - EPS) add("error", "annular-ring", `Via ring is ${((v.dia - v.drill) / 2).toFixed(3)} mm; it needs ${rules.minAnnular} mm`, v.x, v.y, {ids: [v.uid], net: v.net});
    holes.push({x: v.x, y: v.y, r: v.drill / 2, id: v.uid, label: "via"});
  }
  const seenHoles = new Set();
  for (const pad of pads.filter(p => p.drill)) {
    const slot = pad.drillH && pad.drillH !== pad.drill;
    const small = Math.min(pad.drill, pad.drillH ?? pad.drill);
    if (small < rules.minViaDrill - EPS) add("error", "drill-size", `Drill ${small} mm on ${pad.ref} is under the ${rules.minViaDrill} mm minimum`, pad.x, pad.y, {ids: [`${pad.fpUid}:${pad.index}`]});
    if (!pad.npth && (Math.min(pad.w, pad.h) - small) / 2 < rules.minAnnular - EPS) add("error", "annular-ring", `Ring on ${pad.ref}.${pad.n} is ${((Math.min(pad.w, pad.h) - small) / 2).toFixed(3)} mm; it needs ${rules.minAnnular} mm`, pad.x, pad.y, {ids: [`${pad.fpUid}:${pad.index}`]});
    const k = `${pad.fpUid}:${pad.index}`;
    if (!slot && !seenHoles.has(k)) { seenHoles.add(k); holes.push({x: pad.x, y: pad.y, r: pad.drill / 2, id: k, label: `${pad.ref}.${pad.n || "hole"}`}); }
  }
  for (let i = 0; i < holes.length; i++) for (let j = i + 1; j < holes.length; j++) {
    const a = holes[i], b = holes[j];
    const gap = Math.hypot(a.x - b.x, a.y - b.y) - a.r - b.r;
    if (gap < rules.holeToHole - EPS) add("error", "hole-spacing", `Holes ${a.label} and ${b.label} are ${Math.max(gap, 0).toFixed(3)} mm apart; the rule is ${rules.holeToHole} mm`, (a.x + b.x) / 2, (a.y + b.y) / 2, {ids: [a.id, b.id]});
  }

  // --- board edge
  const edges = outlineEdges(board.outline);
  const closedOutline = board.outline.length >= 3;
  if (!closedOutline) add("error", "outline", "The board outline needs at least three corners", 0, 0);
  const copperAll = [...byLayer.values()].flat();
  const seenEdge = new Set();
  for (const item of copperAll) {
    const key = `${item.kind}:${item.id}`;
    if (seenEdge.has(key)) continue;
    seenEdge.add(key);
    const outside = closedOutline && !pointInPolygon(item.shape.pts[0], board.outline);
    const gap = Math.min(...edges.map(e => shapeGap(item.shape, e)));
    if (outside || gap < rules.copperEdge - EPS) {
      const [x, y] = item.shape.pts[0];
      if (item.kind === "pad" && outside) continue;  // reported once per footprint below
      add("error", outside ? "outside-board" : "edge-clearance", outside ? `A ${item.kind} is outside the board` : `Copper is ${Math.max(gap, 0).toFixed(3)} mm from the board edge; the rule is ${rules.copperEdge} mm`, x, y, {ids: [item.id], net: item.net});
    }
  }
  for (const f of board.footprints) {
    const fp = footprintById(f.fp, custom);
    const inside = [[fp.courtyard.x1, fp.courtyard.y1], [fp.courtyard.x2, fp.courtyard.y1], [fp.courtyard.x2, fp.courtyard.y2], [fp.courtyard.x1, fp.courtyard.y2]].map(p => toBoard(p, f)).every(p => pointInPolygon(p, board.outline));
    if (!inside) add("error", "outside-board", `${f.ref} is outside the board`, f.x, f.y, {ids: [f.uid]});
  }

  // --- unrouted
  for (const r of connectivity.ratsnest) add("error", "unrouted", `Net ${r.net} is not connected: ${r.padA.ref}.${r.padA.n} to ${r.padB.ref}.${r.padB.n}`, (r.a[0] + r.b[0]) / 2, (r.a[1] + r.b[1]) / 2, {net: r.net, ids: [`${r.padA.fpUid}:${r.padA.index}`, `${r.padB.fpUid}:${r.padB.index}`]});

  // --- silk over bare copper, and courtyards
  const silkWidth = rules.silkWidth ?? 0.15;
  for (const f of board.footprints) {
    const fp = footprintById(f.fp, custom);
    const sidePads = pads.filter(p => p.layers.includes(f.side === "bottom" ? "B.Cu" : "F.Cu") && !p.npth);
    for (const s of fp.silk.filter(s => s.t === "line")) {
      const a = toBoard([s.x1, s.y1], f), b = toBoard([s.x2, s.y2], f), shape = {pts: [a, b], r: silkWidth / 2, closed: false};
      const hit = sidePads.find(p => shapeGap(shape, padShape(p)) < 0);
      if (hit) { add("warning", "silk-over-pad", `Silkscreen of ${f.ref} runs over pad ${hit.ref}.${hit.n}`, a[0], a[1], {ids: [f.uid]}); break; }
    }
  }
  const boxes = board.footprints.map(f => {
    const c = footprintById(f.fp, custom).courtyard;
    const pts = [[c.x1, c.y1], [c.x2, c.y2]].map(p => toBoard(p, f));
    return {f, box: {x1: Math.min(pts[0][0], pts[1][0]), y1: Math.min(pts[0][1], pts[1][1]), x2: Math.max(pts[0][0], pts[1][0]), y2: Math.max(pts[0][1], pts[1][1])}};
  });
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    const a = boxes[i], b = boxes[j];
    if (a.f.side !== b.f.side && a.f.fp !== undefined && !(footprintById(a.f.fp, custom).kind === "tht" && footprintById(b.f.fp, custom).kind === "tht")) continue;
    if (boxesOverlap(growBox(a.box, -COURTYARD_OVERLAP), b.box) && boxesOverlap(a.box, growBox(b.box, -COURTYARD_OVERLAP))) add("warning", "courtyard", `${a.f.ref} and ${b.f.ref} overlap`, (a.f.x + b.f.x) / 2, (a.f.y + b.f.y) / 2, {ids: [a.f.uid, b.f.uid]});
  }
  return out;
}

/**
 * Pure function. Count issues by severity.
 * @example summarize([{severity: 'error'}, {severity: 'warning'}, {severity: 'error'}]) // {errors: 2, warnings: 1}
 */
export const summarize = list => ({errors: list.filter(i => i.severity === "error").length, warnings: list.filter(i => i.severity === "warning").length});
