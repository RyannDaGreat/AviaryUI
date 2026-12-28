/**
 * Layer primitives: the single source for what each manufacturing layer contains. The Gerber writer, the SVG renderer, the 3D
 * textures and the prints all read these, so what you see is what is exported.
 * Primitives (mm, y down, board coordinates):
 *   {t: 'flash', shape: 'rect'|'roundrect'|'circle'|'oval', x, y, w, h, net?, ref?, n?}  a pad
 *   {t: 'draw', pts, w, net?}                                                           a stroke with a round pen (track, silkscreen line)
 *   {t: 'region', outer, holes, net?}                                                   a filled polygon (copper pour)
 * Layers: F.Cu In1.Cu In2.Cu B.Cu, F.Mask B.Mask (openings: where mask is removed), F.Paste B.Paste, F.SilkS B.SilkS, Edge.Cuts.
 */
import {boardPads, footprintById} from "./footprints.js";
import {copperLayers} from "./model.js";
import {placedPads} from "./board.js";
import {textOnBoard} from "./strokefont.js";
import {toBoard, round} from "./geom.js";

export const ROUND_RECT_RATIO = 0.25;  // corner radius of a roundrect pad, as a share of its short side
const ARC_STEPS = 12;  // line segments per arc or circle quarter
const EDGE_WIDTH = 0.1;  // outline stroke, mm
const REF_TEXT_SIZE = 1.0;  // designator character height on the silkscreen, mm
export const ALL_LAYERS = ["F.Cu", "In1.Cu", "In2.Cu", "B.Cu", "F.Mask", "B.Mask", "F.Paste", "B.Paste", "F.SilkS", "B.SilkS", "Edge.Cuts"];

/**
 * Pure function. A circle or arc as a polyline.
 * @example arcPoints(0, 0, 1, 0, 90).length // 13
 */
export function arcPoints(cx, cy, r, a1, a2, steps = ARC_STEPS) {
  const n = Math.max(2, Math.ceil((Math.abs(a2 - a1) / 90) * steps));
  return Array.from({length: n + 1}, (_, i) => { const t = ((a1 + ((a2 - a1) * i) / n) * Math.PI) / 180; return [round(cx + r * Math.cos(t), 4), round(cy + r * Math.sin(t), 4)]; });
}

/**
 * Pure function. The polygon of a rounded-rectangle pad.
 * @param {{x: number, y: number, w: number, h: number}} pad
 * @returns {number[][]} corners counter-clockwise on screen
 * @example roundRectPolygon({x: 0, y: 0, w: 2, h: 1}).length // 4 * 5
 */
export function roundRectPolygon({x, y, w, h}) {
  const r = Math.min(w, h) * ROUND_RECT_RATIO, hx = w / 2 - r, hy = h / 2 - r;
  return [[x + hx, y + hy, 0], [x - hx, y + hy, 90], [x - hx, y - hy, 180], [x + hx, y - hy, 270]].flatMap(([cx, cy, a]) => arcPoints(cx, cy, r, a, a + 90, 4));
}

/** Pure function. Silkscreen lines, circles and arcs of a footprint instance as strokes on the board. */
function footprintSilk(f, fp, width) {
  const out = [];
  for (const s of fp.silk) {
    if (s.t === "line") out.push({t: "draw", pts: [toBoard([s.x1, s.y1], f), toBoard([s.x2, s.y2], f)], w: width});
    else if (s.t === "circle") out.push({t: "draw", pts: arcPoints(s.cx, s.cy, s.r, 0, 360).map(p => toBoard(p, f)), w: width});
    else if (s.t === "arc") out.push({t: "draw", pts: arcPoints(s.cx, s.cy, s.r, s.a1, s.a2).map(p => toBoard(p, f)), w: width});
  }
  return out;
}

/** Pure function. A pad as a flash primitive (optionally grown on every side). */
const flash = (pad, grow = 0) => ({t: "flash", shape: pad.shape, x: pad.x, y: pad.y, w: round(pad.w + 2 * grow, 4), h: round(pad.h + 2 * grow, 4), net: pad.net, ref: pad.ref, n: pad.n});

/**
 * Query. Everything on every layer.
 * @param {object} board
 * @param {Record<string, object>} custom project.library.footprints
 * @param {{pads?: object[], fills?: object[]}} cache placedPads and fillZones results; pads are recomputed when missing, fills default to none
 * @returns {Map<string, object[]>} layer name -> primitives (all ALL_LAYERS present, the unused copper layers empty)
 * @example layerPrimitives({layers: 2, outline: [[0, 0], [5, 0], [5, 5], [0, 5]], footprints: [], tracks: [], vias: [], zones: [], texts: [], lines: [], rules: {maskExpansion: 0.05, silkWidth: 0.15}}, {}).get('Edge.Cuts').length // 1
 */
export function layerPrimitives(board, custom = {}, cache = {}) {
  const rules = board.rules, copper = copperLayers(board);
  const pads = cache.pads ?? placedPads(board, custom);
  const map = new Map(ALL_LAYERS.map(layer => [layer, []]));
  const silkWidth = rules.silkWidth ?? 0.15;
  for (const pad of pads) {
    if (pad.npth) continue;
    for (const layer of pad.layers) map.get(layer).push(flash(pad));
  }
  for (const pad of pads) {
    const sides = pad.layers.includes("F.Cu") ? ["F"] : [];
    if (pad.layers.includes("B.Cu")) sides.push("B");
    for (const side of sides) {
      map.get(`${side}.Mask`).push(flash(pad, rules.maskExpansion));
      if (!pad.drill && !pad.npth && pad.paste !== false) map.get(`${side}.Paste`).push(flash(pad));
    }
    if (pad.npth) for (const side of ["F", "B"]) map.get(`${side}.Mask`).push({t: "flash", shape: "circle", x: pad.x, y: pad.y, w: round(pad.drill + 2 * rules.maskExpansion, 4), h: round(pad.drill + 2 * rules.maskExpansion, 4)});
  }
  for (const t of board.tracks) map.get(t.layer)?.push({t: "draw", pts: t.pts, w: t.w, net: t.net});
  for (const v of board.vias) for (const layer of copper) map.get(layer).push({t: "flash", shape: "circle", x: v.x, y: v.y, w: v.dia, h: v.dia, net: v.net});
  for (const fill of cache.fills ?? []) for (const poly of fill.polys) map.get(fill.layer)?.push({t: "region", outer: poly.outer, holes: poly.holes, net: fill.net});
  for (const f of board.footprints) {
    const fp = footprintById(f.fp, custom), layer = f.side === "bottom" ? "B.SilkS" : "F.SilkS";
    map.get(layer).push(...footprintSilk(f, fp, silkWidth));
    if (!f.hideRef && f.ref) {
      const [x, y] = toBoard([f.refPos?.x ?? fp.ref.x, f.refPos?.y ?? fp.ref.y], f);
      for (const pts of textOnBoard(f.ref, {x, y, size: REF_TEXT_SIZE, mirror: f.side === "bottom"})) map.get(layer).push({t: "draw", pts, w: silkWidth});
    }
  }
  for (const text of board.texts ?? []) {
    const bottom = text.layer?.startsWith("B.");
    const target = map.get(text.layer);
    if (!target) continue;
    for (const pts of textOnBoard(text.text, {x: text.x, y: text.y, size: text.size ?? 1, rot: text.rot ?? 0, mirror: bottom})) target.push({t: "draw", pts, w: text.w ?? silkWidth});
  }
  for (const l of board.lines ?? []) map.get(l.layer)?.push({t: "draw", pts: l.pts ?? [[l.x1, l.y1], [l.x2, l.y2]], w: l.w ?? silkWidth});
  if (board.outline.length > 2) map.get("Edge.Cuts").push({t: "draw", pts: [...board.outline, board.outline[0]], w: EDGE_WIDTH});
  return map;
}

/**
 * Pure function. Every hole to drill: {x, y, d, plated, slot?: {x2, y2}} (a slot runs from (x, y) to (x2, y2) with a tool of diameter d).
 * @param {object} board
 * @param {object[]} pads from placedPads
 * @returns {{x: number, y: number, d: number, plated: boolean, slot?: {x2: number, y2: number}}[]}
 * @example drillList({vias: [{x: 1, y: 2, drill: 0.3}]}, []) // [{x: 1, y: 2, d: 0.3, plated: true}]
 */
export function drillList(board, pads) {
  const holes = board.vias.map(v => ({x: v.x, y: v.y, d: v.drill, plated: true}));
  for (const p of pads.filter(p => p.drill)) {
    if (p.drillH && p.drillH !== p.drill) {
      const along = (Math.max(p.drill, p.drillH) - Math.min(p.drill, p.drillH)) / 2, tool = Math.min(p.drill, p.drillH), vertical = p.drillH > p.drill;
      holes.push({x: round(p.x - (vertical ? 0 : along), 4), y: round(p.y - (vertical ? along : 0), 4), d: tool, plated: !p.npth, slot: {x2: round(p.x + (vertical ? 0 : along), 4), y2: round(p.y + (vertical ? along : 0), 4)}});
    } else holes.push({x: p.x, y: p.y, d: p.drill, plated: !p.npth});
  }
  return holes;
}

export {boardPads};
