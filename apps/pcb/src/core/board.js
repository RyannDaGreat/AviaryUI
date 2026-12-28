/**
 * Board helpers: placed pads, board outline, "update PCB from schematic", and copper geometry used by DRC, zones and routing.
 * Footprint instance: {uid, part (schematic part uid or null), ref, value, fp (footprint id), x, y, rot (0/90/180/270), side: 'top'|'bottom', locked?, nets: {padNumber: netName}}
 */
import {boardPads, footprintById} from "./footprints.js";
import {symbolById, padFor} from "./symbols.js";
import {buildNetlist} from "./netlist.js";
import {copperLayers} from "./model.js";
import {bbox, newId, rectCorners, round, toBoard} from "./geom.js";

const CIRCLE_SIDES = 24;  // polygon corners used to approximate a circle for distance maths
const STAGING_GAP = 4;  // mm between new footprints parked beside the board

/**
 * Query. Every pad on the board in board coordinates, with its net and its owner.
 * @param {object} board
 * @param {Record<string, object>} [custom] project.library.footprints
 * @returns {object[]} [{n, x, y, w, h, shape, drill, drillH, npth, layers, net, ref, fpUid, index}]
 * @example placedPads({layers: 2, footprints: []}).length // 0
 */
export function placedPads(board, custom = {}) {
  const layers = copperLayers(board);
  return board.footprints.flatMap(fpi => {
    const fp = footprintById(fpi.fp, custom);
    return boardPads(fp, fpi, layers).map((pad, index) => ({...pad, net: fpi.nets?.[pad.n] ?? "", ref: fpi.ref, fpUid: fpi.uid, index}));
  });
}

/**
 * Pure function. A pad as a convex shape for distance maths: {pts, r, closed}. Rounded rectangles count as rectangles (a safe overestimate).
 * @example padShape({x: 0, y: 0, w: 2, h: 1, shape: 'rect'}).pts.length // 4
 * @example padShape({x: 0, y: 0, w: 1, h: 1, shape: 'circle'}).r // 0.5
 */
export function padShape(pad) {
  if (pad.shape === "circle" && Math.abs(pad.w - pad.h) < 1e-9) return {pts: [[pad.x, pad.y]], r: pad.w / 2, closed: false};
  if (pad.shape === "oval" || pad.shape === "circle") {
    const long = pad.w >= pad.h, half = (Math.max(pad.w, pad.h) - Math.min(pad.w, pad.h)) / 2;
    return {pts: long ? [[pad.x - half, pad.y], [pad.x + half, pad.y]] : [[pad.x, pad.y - half], [pad.x, pad.y + half]], r: Math.min(pad.w, pad.h) / 2, closed: false};
  }
  return {pts: rectCorners(pad.x, pad.y, pad.w, pad.h, 0), r: 0, closed: true};
}

/**
 * Pure function. Polygon outline of a pad (for fills and rendering), circles as {CIRCLE_SIDES}-gons.
 * @example padPolygon({x: 0, y: 0, w: 2, h: 2, shape: 'rect'}).length // 4
 */
export function padPolygon(pad, sides = CIRCLE_SIDES) {
  const shape = padShape(pad);
  if (shape.closed) return shape.pts;
  const [a, b] = [shape.pts[0], shape.pts.at(-1)], r = shape.r, out = [];
  const arc = (c, from) => { for (let i = 0; i <= sides / 2; i++) { const t = from + (Math.PI * i) / (sides / 2); out.push([c[0] + r * Math.cos(t), c[1] + r * Math.sin(t)]); } };
  const horizontal = Math.abs(a[1] - b[1]) < 1e-9;
  if (horizontal) { arc(b, -Math.PI / 2); arc(a, Math.PI / 2); } else { arc(b, 0); arc(a, Math.PI); }
  return out;
}

/** Pure function. A track as a shape {pts, r, closed}. @example trackShape({pts: [[0, 0], [1, 0]], w: 0.2}).r // 0.1 */
export const trackShape = track => ({pts: track.pts, r: track.w / 2, closed: false});
/** Pure function. A via as a shape. @example viaShape({x: 1, y: 2, dia: 0.6}).r // 0.3 */
export const viaShape = via => ({pts: [[via.x, via.y]], r: via.dia / 2, closed: false});

/**
 * Pure function. Bounding box of the board outline.
 * @example outlineBox({outline: [[0, 0], [10, 5]]}) // {x1: 0, y1: 0, x2: 10, y2: 5}
 */
export const outlineBox = board => bbox(board.outline);

/**
 * Pure function. Pads of a part on one footprint that the schematic wires to which nets, using the symbol's pin-to-pad map.
 * @param {object} part schematic part
 * @param {Map<string, string>} pinNet from buildNetlist
 * @returns {Record<string, string>} {padNumber: netName}
 * @example padNets({uid: 'a', symbol: 'R', footprint: 'R_0603'}, new Map([['a:1', 'VCC']])) // {1: 'VCC'}
 */
export function padNets(part, pinNet) {
  const symbol = symbolById(part.symbol), nets = {};
  for (const pin of symbol.pins) {
    const net = pinNet.get(`${part.uid}:${pin.num}`);
    if (net && !net.startsWith("unconnected-")) nets[padFor(symbol, part.footprint, pin.num)] = net;
  }
  return nets;
}

/**
 * Command-like pure function. Bring the schematic into the board: new footprints are parked beside the board, existing ones keep
 * their position and get new values, footprint ids and pad nets; footprints of deleted parts go. Returns a new board; the input is not changed.
 * @param {object} board
 * @param {object} schematic
 * @param {Record<string, object>} custom project.library.footprints
 * @returns {{board: object, added: string[], removed: string[], changed: string[], warnings: string[]}}
 * @example updateFromSchematic({layers: 2, footprints: [], tracks: [], vias: [], zones: [], texts: [], lines: [], outline: [[0, 0], [10, 10]]}, {parts: [], wires: [], labels: [], powers: [], noconnects: []}, {}).added // []
 */
export function updateFromSchematic(board, schematic, custom = {}) {
  const netlist = buildNetlist(schematic);
  const next = {...board, footprints: board.footprints.map(f => ({...f}))};
  const added = [], removed = [], changed = [], warnings = [];
  const partsByUid = new Map(schematic.parts.filter(p => p.footprint).map(p => [p.uid, p]));
  next.footprints = next.footprints.filter(f => {
    if (f.part && !partsByUid.has(f.part)) { removed.push(f.ref); return false; }
    return true;
  });
  const box = outlineBox(board);
  let cursorY = box.y1;
  for (const part of partsByUid.values()) {
    let fpi = next.footprints.find(f => f.part === part.uid);
    try { footprintById(part.footprint, custom); } catch (error) { warnings.push(`${part.ref}: ${error.message}`); continue; }
    const nets = padNets(part, netlist.pinNet);
    if (!fpi) {
      const fp = footprintById(part.footprint, custom);
      const h = fp.courtyard.y2 - fp.courtyard.y1;
      fpi = {uid: newId("f"), part: part.uid, ref: part.ref, value: part.value, fp: part.footprint, x: round(box.x1 - STAGING_GAP - (fp.courtyard.x2 - fp.courtyard.x1) / 2), y: round(cursorY + h / 2), rot: 0, side: "top", nets};
      cursorY += h + 1;
      next.footprints.push(fpi);
      added.push(part.ref);
    } else {
      const same = fpi.ref === part.ref && fpi.value === part.value && fpi.fp === part.footprint && JSON.stringify(fpi.nets) === JSON.stringify(nets);
      Object.assign(fpi, {ref: part.ref, value: part.value, fp: part.footprint, nets});
      if (!same) changed.push(part.ref);
    }
  }
  const names = new Set(netlist.nets.map(n => n.name));
  for (const track of board.tracks) if (track.net && !names.has(track.net)) warnings.push(`A track is on net ${track.net}, which the schematic no longer has`);
  return {board: next, added, removed, changed, warnings};
}

/**
 * Pure function. Group copper shapes per layer for distance maths: tracks, vias and pads.
 * @param {object} board
 * @param {object[]} pads from placedPads
 * @returns {Map<string, object[]>} layer -> [{kind: 'pad'|'track'|'via', id, net, shape, ref?, n?}]
 * @example copperByLayer({layers: 2, tracks: [], vias: []}, []).get('F.Cu') // []
 */
export function copperByLayer(board, pads) {
  const map = new Map(copperLayers(board).map(layer => [layer, []]));
  for (const pad of pads) {
    if (pad.npth) continue;
    for (const layer of pad.layers) map.get(layer)?.push({kind: "pad", id: `${pad.fpUid}:${pad.index}`, net: pad.net, shape: padShape(pad), ref: pad.ref, n: pad.n, pad});
  }
  for (const track of board.tracks) map.get(track.layer)?.push({kind: "track", id: track.uid, net: track.net, shape: trackShape(track), track});
  for (const via of board.vias) for (const layer of map.keys()) map.get(layer).push({kind: "via", id: via.uid, net: via.net, shape: viaShape(via), via});
  return map;
}

export {toBoard};

/**
 * Pure function. Points that tie a copper item to a pour: a pad's centre, a via's centre, every vertex of a track.
 * @example anchorPoints({kind: 'pad', pad: {x: 1, y: 2}, shape: {pts: [[0, 0]]}}) // [[1, 2]]
 */
export const anchorPoints = item => (item.kind === "pad" ? [[item.pad.x, item.pad.y]] : item.kind === "track" ? item.shape.pts : [item.shape.pts[0]]);
