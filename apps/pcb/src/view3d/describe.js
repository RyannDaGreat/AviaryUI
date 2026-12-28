/**
 * What is under the pointer, in plain words. hitTestBoard finds the thing on a board face at a point (mm); describeHit turns any hit
 * (a part, a board face spot, a layer plane, the core, a hole) into {kind, title, text, ref?, net?} for a person who has never seen a circuit board.
 */
import {padPolygon, padShape, trackShape, viaShape} from "../core/board.js";
import {pointInPolygon, pointSegment, rectCorners, toBoard} from "../core/geom.js";
import {shapeGap} from "../core/shapes.js";
import {pointInFill} from "../core/zones.js";
import {footprintById} from "../core/footprints.js";
import {MASK_COLORS, FINISH_COLORS} from "./boardTexture.js";
import {ohmsInWords, parseResistance} from "./values.js";

const point = p => ({pts: [p], r: 0, closed: false});

/**
 * Pure function. What lies on one face of the board at a point, most visible thing first:
 * a drilled hole, a pad, silkscreen ink, a via, a track, a copper pour, or plain solder mask. Null outside the board outline.
 *
 * @param {object} board
 * @param {object[]} pads from placedPads
 * @param {number} x board mm
 * @param {number} y board mm (y down)
 * @param {'top'|'bottom'} side which face is being looked at
 * @param {{prims?: Map<string, object[]>, fills?: object[], tolerance?: number, custom?: object}} [extra] prims: layerPrimitives (needed to find silkscreen);
 *   fills: copper pour polygons (else the zone outlines are used); tolerance: extra reach in mm so a thin track can be hit (about 3 screen pixels)
 * @returns {{kind: 'hole'|'pad'|'silk'|'via'|'track'|'zone'|'mask', pad?: object, via?: object, track?: object, net?: string, layer?: string, plated?: boolean, d?: number, owner?: string}|null}
 * @example hitTestBoard({outline: [[0, 0], [10, 0], [10, 10], [0, 10]], tracks: [], vias: [], zones: []}, [], 5, 5, 'top').kind // 'mask'
 * @example hitTestBoard({outline: [[0, 0], [10, 0], [10, 10], [0, 10]], tracks: [], vias: [], zones: []}, [], 50, 5, 'top') // null
 * @example hitTestBoard({outline: [[0, 0], [10, 0], [10, 10], [0, 10]], tracks: [{uid: 't', net: 'A', layer: 'F.Cu', w: 0.5, pts: [[1, 5], [9, 5]]}], vias: [], zones: []}, [], 5, 5.2, 'top').net // 'A'
 * @example hitTestBoard({outline: [[0, 0], [10, 0], [10, 10], [0, 10]], tracks: [{uid: 't', net: 'A', layer: 'F.Cu', w: 0.5, pts: [[1, 5], [9, 5]]}], vias: [], zones: []}, [], 5, 5.2, 'bottom').kind // 'mask'
 */
export function hitTestBoard(board, pads, x, y, side, extra = {}) {
  const {prims, fills, tolerance = 0, custom = {}} = extra, p = [x, y], at = point(p);
  const copper = side === "bottom" ? "B.Cu" : "F.Cu";
  if (!pointInPolygon(p, board.outline)) return null;
  for (const pad of pads) {
    if (!pad.drill) continue;
    const slot = pad.drillH && pad.drillH !== pad.drill, reachX = pad.drill / 2, reachY = (slot ? pad.drillH : pad.drill) / 2;
    const inside = slot ? Math.abs(x - pad.x) <= reachX && Math.abs(y - pad.y) <= reachY : Math.hypot(x - pad.x, y - pad.y) <= reachX;
    if (inside) return {kind: "hole", plated: !pad.npth, d: pad.drill, pad};
  }
  for (const pad of pads) if (!pad.npth && pad.layers.includes(copper) && shapeGap(at, padShape(pad)) <= tolerance * 0.5) return {kind: "pad", pad, net: pad.net, layer: copper};
  const silkLayer = side === "bottom" ? "B.SilkS" : "F.SilkS";
  for (const s of prims?.get(silkLayer) ?? []) {
    if (s.t !== "draw") continue;
    for (let i = 0; i + 1 < s.pts.length; i++) if (pointSegment(p, s.pts[i], s.pts[i + 1]) <= s.w / 2 + tolerance * 0.5) return {kind: "silk", owner: silkOwner(board, custom, p)};
  }
  for (const via of board.vias) if (shapeGap(at, viaShape(via)) <= tolerance) return {kind: "via", via, net: via.net};
  for (const track of board.tracks) if (track.layer === copper && shapeGap(at, trackShape(track)) <= tolerance) return {kind: "track", track, net: track.net, layer: copper};
  const pour = pourAt(board, fills, copper, p);
  if (pour) return {kind: "zone", net: pour.net, layer: copper};
  return {kind: "mask"};
}

/** Pure function. The copper pour covering a point on a layer: a fill polygon (outer ring, not inside a hole), else a zone outline. */
function pourAt(board, fills, layer, p) {
  for (const fill of fills ?? []) {
    if (fill.layer !== layer) continue;
    for (const poly of fill.polys) if (pointInFill(p, poly)) return fill;
  }
  if (fills) return null;
  return (board.zones ?? []).find(z => z.layer === layer && pointInPolygon(p, z.poly)) ?? null;
}

/** Query. The ref of the footprint whose courtyard contains a board point (the part a piece of silkscreen belongs to), or ''. */
function silkOwner(board, custom, p) {
  for (const f of board.footprints) {
    const c = footprintById(f.fp, custom).courtyard;
    if (pointInPolygon(p, rectCorners((c.x1 + c.x2) / 2, (c.y1 + c.y2) / 2, c.x2 - c.x1, c.y2 - c.y1).map(q => toBoard(q, f)))) return f.ref;
  }
  return "";
}

/**
 * Pure function. One plain sentence about a net name, or '' when the name says nothing.
 * @example netBlurb('GND') // 'ground: the 0 volt line every current returns through'
 * @example netBlurb('+5V') // 'a power line carrying the supply voltage'
 * @example netBlurb('LED_OUT') // ''
 */
export function netBlurb(net) {
  const name = String(net ?? "").toUpperCase();
  if (/^(GND|AGND|DGND|PGND|VSS|0V|GROUND)$/.test(name)) return "ground: the 0 volt line every current returns through";
  if (/^(VCC|VDD|VBUS|VIN|VBAT|\+?\d+V\d*|\+\d+(\.\d+)?V|V\+)$/.test(name)) return "a power line carrying the supply voltage";
  return "";
}

/** Pure function. A net as words: its name plus what it is when known. @example netPhrase('GND') // 'GND (ground: the 0 volt line every current returns through)' */
export const netPhrase = net => (netBlurb(net) ? `${net} (${netBlurb(net)})` : String(net));

/** What each kind of part is and does, keyed by designator letters. [short name, what it does]. */
const PART_BLURBS = {
  R: ["a resistor", "It slows current down. It is often used so an LED does not burn out."],
  C: ["a capacitor", "It stores a little electric charge and gives it back in a burst. It smooths power and soaks up electrical noise."],
  L: ["an inductor", "A coil of wire. It resists sudden changes in current and stores energy in a magnetic field."],
  D: ["a diode", "It lets current flow one way only. The stripe marks the end the current leaves from."],
  LED: ["an LED", "A tiny lamp. It lights up when current flows through it the right way round, and it needs a resistor to limit that current."],
  Q: ["a transistor", "An electronic switch or amplifier: a small signal on one leg controls a bigger current between the other two."],
  U: ["an integrated circuit (a chip)", "Thousands of tiny parts in one package. The printed name tells you which chip it is."],
  IC: ["an integrated circuit (a chip)", "Thousands of tiny parts in one package. The printed name tells you which chip it is."],
  J: ["a connector", "A socket or pins for plugging in a cable or another board."],
  P: ["a connector", "A socket or pins for plugging in a cable or another board."],
  SW: ["a switch", "A button or lever that joins or breaks a connection when you press it."],
  Y: ["a crystal", "A slice of quartz that vibrates at one exact speed. It keeps a chip in step like a metronome."],
  X: ["a crystal", "A slice of quartz that vibrates at one exact speed. It keeps a chip in step like a metronome."],
  FB: ["a ferrite bead", "It lets steady current through and blocks fast electrical noise."],
  BZ: ["a buzzer", "It makes a sound when a signal is sent to it."],
  TP: ["a test point", "A bare copper spot where you can touch a probe to measure the circuit."],
  RV: ["a trimmer potentiometer", "A resistor you can adjust with a screwdriver by turning the screw."],
  VR: ["a trimmer potentiometer", "A resistor you can adjust with a screwdriver by turning the screw."],
  H: ["a mounting hole", "A plain hole for a screw to hold the board in a case."],
  MH: ["a mounting hole", "A plain hole for a screw to hold the board in a case."],
  F: ["a fuse", "It melts and cuts the circuit if too much current flows, protecting the other parts."],
};
/** Same by footprint family when the designator says nothing useful. */
const FAMILY_BLURBS = {
  chip: PART_BLURBS.R, sot: PART_BLURBS.Q, soic: PART_BLURBS.U, qfp: PART_BLURBS.U, qfn: PART_BLURBS.U, dip: PART_BLURBS.U, axial: PART_BLURBS.R, radial: PART_BLURBS.C,
  led5: PART_BLURBS.LED, header: PART_BLURBS.J, usbc: PART_BLURBS.J, jack: PART_BLURBS.J, terminal: PART_BLURBS.J, tactile: PART_BLURBS.SW, switch: PART_BLURBS.SW, crystal: PART_BLURBS.Y,
  pot: PART_BLURBS.RV, buzzer: PART_BLURBS.BZ, to92: PART_BLURBS.Q, to220: PART_BLURBS.Q, hole: PART_BLURBS.H,
};

/**
 * Pure function. Which blurb a part gets: by the letters of its designator, but a footprint that clearly says otherwise (an LED footprint on R1) wins.
 * @example partBlurb('R1', 'chip', 'R_0603')[0] // 'a resistor'
 * @example partBlurb('LED2', 'led5', 'LED_D5mm')[0] // 'an LED'
 * @example partBlurb('X', 'dip', 'DIP-8_W7.62mm')[0] // 'a crystal'
 * @example partBlurb('', 'soic', 'SOIC-8')[0] // 'an integrated circuit (a chip)'
 */
export function partBlurb(ref, family, footprintId = "") {
  const letters = String(ref ?? "").match(/^[A-Za-z]+/)?.[0].toUpperCase() ?? "";
  if (/^LED/.test(footprintId) || family === "led5") return PART_BLURBS.LED;
  if (/^D_|^SOD|^SMA/.test(footprintId)) return PART_BLURBS.D;
  return PART_BLURBS[letters] ?? FAMILY_BLURBS[family] ?? ["a part", "A component soldered to the board."];
}

/** Pure function. The value of a part as plain words (resistors in ohms), or ''. @example valueWords('R1', '4k7') // 'Value 4.7 kilo-ohms (4700 ohms).' */
export function valueWords(ref, value) {
  const text = String(value ?? "").trim();
  if (!text) return "";
  const ohms = /^R/i.test(String(ref)) ? parseResistance(text) : null;
  return `Value ${ohms === null ? text : ohmsInWords(ohms)}.`;
}

/** Plain-words notes for the layers of the stack, by the key the 3D view uses. */
export function layerInfo(layer, options = {}) {
  const maskWord = (MASK_COLORS[options.maskColor] ?? MASK_COLORS.green).word;
  const metal = (FINISH_COLORS[options.finish] ?? FINISH_COLORS.hasl).word;
  const side = layer.startsWith("B") ? "bottom" : "top";
  const table = {
    silk: ["Silkscreen", `White ink printed on the ${side} for humans: part names, outlines and markings. It does nothing electrically.`],
    mask: ["Solder mask", `The ${maskWord} coating over the ${side} copper. It keeps solder only on the pads and protects the traces. The gaps in it are where parts get soldered.`],
    copper: ["Copper", `A thin sheet of copper (about the thickness of a hair) etched into traces and pads. This is the wiring. The bare pads are coated with ${metal} so they do not rust.`],
    inner: ["Inner copper", "A copper layer buried inside the board. It carries more wiring, or a large sheet of ground or power, and cannot be seen from outside."],
    core: ["FR-4 core", `Fibreglass cloth soaked in resin: the stiff base of the board that holds everything. It does not conduct electricity. ${options.thickness ?? 1.6} mm thick.`],
  };
  const key = /Silk|silk/.test(layer) ? "silk" : /Mask/.test(layer) ? "mask" : /^In/.test(layer) ? "inner" : /Cu/.test(layer) ? "copper" : "core";
  return {title: table[key][0] + (key === "silk" || key === "mask" || key === "copper" ? ` (${side})` : ""), text: table[key][1]};
}

/** Pure function. Pad numbers of a net as "R1 pin 2" phrases, at most `limit` of them. @example padsOnNet([{net: 'A', ref: 'R1', n: '2'}], 'A') // ['R1 pin 2'] */
export function padsOnNet(pads, net, limit = 4) {
  return pads.filter(p => p.net === net && p.n !== "").slice(0, limit).map(p => `${p.ref} pin ${p.n}`);
}

/**
 * Pure function. Turn a hit into plain words.
 *
 * @param {object} hit one of: {type: 'part', fpi, fp}, {type: 'surface', side, hit: hitTestBoard result}, {type: 'layer', layer}, {type: 'core'}, {type: 'wall'}
 * @param {{pads?: object[], describePart?: (fpi: object) => (string|{title?: string, text: string}|null), options?: object, board?: object}} context
 * @returns {{kind: string, title: string, text: string, ref?: string, net?: string}}
 * @example describeHit({type: 'core'}, {options: {thickness: 1.6}}).title // 'FR-4 core'
 * @example describeHit({type: 'part', fpi: {ref: 'R1', value: '330'}, fp: {family: 'chip', id: 'R_0603', desc: 'Resistor'}}, {}).text.startsWith('R1: a resistor.') // true
 * @example describeHit({type: 'surface', side: 'top', hit: {kind: 'pad', net: 'GND', pad: {ref: 'R1', n: '2', drill: 0}}}, {}).text.includes('GND') // true
 */
export function describeHit(hit, context = {}) {
  const {pads = [], describePart, options = {}} = context;
  if (hit.type === "part") return describePartHit(hit, describePart);
  if (hit.type === "layer") return {kind: "layer", ...layerInfo(hit.layer, options)};
  if (hit.type === "core" || hit.type === "wall") {
    const info = layerInfo("Core", options);
    return {kind: "core", title: info.title, text: `FR-4: fibreglass and resin, the stiff base of the board, ${options.thickness ?? 1.6} mm thick. Thin lines along the edge are the copper layers and the solder mask.`};
  }
  if (hit.type === "hole") return holeHit(hit);
  return surfaceHit(hit, pads, options, context.board);
}

/** Pure function. The sentence set for a part. */
function describePartHit({fpi, fp}, describePart) {
  const given = describePart?.(fpi);
  if (given) return typeof given === "string" ? {kind: "part", title: fpi.ref, text: given, ref: fpi.ref} : {kind: "part", title: given.title ?? fpi.ref, text: given.text, ref: fpi.ref};
  const [name, does] = partBlurb(fpi.ref, fp.family, fp.id);
  const value = valueWords(fpi.ref, fpi.value);
  const text = `${fpi.ref}: ${name}. ${does} ${value}`.trim() + (fp.desc ? ` Package: ${fp.desc.replace(/\.$/, "")}.` : "");
  return {kind: "part", title: `${fpi.ref}  ${fp.name ?? ""}`.trim(), text, ref: fpi.ref};
}

/** Pure function. A drilled hole. */
function holeHit(hit) {
  if (hit.plated) return {kind: "hole", title: "Plated hole", text: "A hole drilled through the board and lined with copper, so a leg soldered in it joins the top and the bottom copper."};
  return {kind: "hole", title: "Mounting hole", text: "A plain hole with no copper inside. A screw goes through it to hold the board in place."};
}

/** Pure function. A spot on a board face. */
function surfaceHit({side, hit}, pads, options, board) {
  const faceWord = side === "bottom" ? "bottom" : "top";
  const maskWord = (MASK_COLORS[options.maskColor] ?? MASK_COLORS.green).word;
  const silkWord = options.silkColor === "black" ? "Black" : "White";
  if (hit.kind === "hole") return {...holeHit(hit), net: hit.net};
  if (hit.kind === "pad") {
    const {pad, net} = hit, where = pad.ref ? `pin ${pad.n} of ${pad.ref}` : "a part";
    const through = pad.drill ? " The leg goes through the hole and is soldered on both sides." : "";
    const joined = net ? ` Connected to net ${netPhrase(net)}.` : " Not connected to any other pad.";
    const shape = pad.shape === "rect" || pad.shape === "roundrect" ? "square" : "round";
    return {kind: "pad", title: pad.ref ? `Pad ${pad.ref}.${pad.n}` : "Pad", text: `A pad: the shiny metal ${shape} where ${where} is soldered to the board.${through}${joined}`, ref: pad.ref, net: net || undefined};
  }
  if (hit.kind === "via") return {kind: "via", title: "Via", text: `A via: a tiny plated hole that carries a trace from the top copper layer to the bottom one.${hit.net ? ` This one carries net ${netPhrase(hit.net)}.` : ""}`, net: hit.net || undefined};
  if (hit.kind === "track") {
    const net = hit.net, ends = net ? padsOnNet(pads, net) : [];
    const where = ends.length ? ` It joins ${ends.join(", ")}${padsOnNet(pads, net, 99).length > ends.length ? " and more" : ""}.` : "";
    return {kind: "track", title: `Trace${net ? `: ${net}` : ""}`, text: `Copper trace: a flat wire printed on the board${hit.layer === "B.Cu" ? " (bottom copper)" : ""}. It carries ${net ? (netBlurb(net) ? netPhrase(net) : `the signal ${net}`) : "a signal"} from one part to another.${where}`, net: net || undefined};
  }
  if (hit.kind === "zone") return {kind: "zone", title: `Copper pour${hit.net ? `: ${hit.net}` : ""}`, text: `Copper pour: a wide area of copper left on the ${faceWord} layer, joined to ${hit.net ? netPhrase(hit.net) : "no net"}. It works like a very wide wire and also helps carry heat away.`, net: hit.net || undefined};
  if (hit.kind === "silk") return {kind: "silk", title: "Silkscreen", text: `Silkscreen: ${silkWord.toLowerCase()} ink printed on the ${faceWord} for humans: part names and markings.${hit.owner ? ` This belongs to ${hit.owner}.` : ""}`, ref: hit.owner || undefined};
  return {kind: "mask", title: "Solder mask", text: `Solder mask: the ${maskWord} coating over the copper. It keeps solder only on pads and protects the traces. The lighter ${maskWord} lines under it are the copper traces.`};
}
