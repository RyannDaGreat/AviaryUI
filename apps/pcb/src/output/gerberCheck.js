/**
 * Read our own Gerber and drill files back with an independent reader (tracespace) and compare them with the board.
 * Three checks: (a) the reader finds the same number of pads, strokes and regions per layer (and the same holes at the same places)
 * as layerPrimitives / drillList say, (b) it renders each layer, and that picture is compared pixel by pixel with renderBoardSvg of
 * the same layer in the same view box, (c) every file parses without unknown commands.
 * Works in node and in the browser. The pixel comparison needs a rasterizer: in a browser the built-in canvas one is used, in node
 * pass `options.rasterize` (see rasterizeSvgs below: run it inside a headless browser page).
 */
// The plotter (5.0.0-alpha.0) only understands trees from the parser of the same version, which npm keeps nested inside the plotter's
// folder because the app's own @tracespace/parser is 5.0.0-next.0 (that one drops everything after a drill file's "%" line and reads
// G85 slots wrongly). If the app moves to parser 5.0.0-alpha.0, import {parse} from "@tracespace/parser" instead.
import {parse} from "../../node_modules/@tracespace/plotter/node_modules/@tracespace/parser/dist/tracespace-parser.js";
import {plot} from "@tracespace/plotter";
import {render} from "@tracespace/renderer";
import {stringifySvg} from "@tracespace/core";
import {layerPrimitives} from "../core/primitives.js";
import {drillList} from "../core/primitives.js";
import {renderBoardSvg} from "../core/boardSvg.js";
import {placedPads} from "../core/board.js";
import {layerOfFileName} from "./gerber.js";

const DEFAULT_PX_PER_MM = 20;  // raster size of the comparison images
const VIEW_MARGIN = 2;  // mm around the board in both pictures
const INK_THRESHOLD = 128;  // gray level (0 black, 255 white) below which a pixel counts as drawn
const DEFAULT_MAX_MISMATCH = 3;  // percent of drawn pixels that may differ before a layer fails (anti-aliased edges differ by a pixel)
const HOLE_TOLERANCE = 0.001;  // mm between a hole in the file and the hole on the board
const MM_TO_FILE = 1;  // the files are in mm
const ATTRIBUTE_COMMANDS = /^%?(TF|TA|TO|TD)\./;  // X2 attribute commands: the parser lists them as "unimplemented" but they are fine

/**
 * Pure function. Count what a plotted layer holds: flashes, drawn line segments (the plotter merges strokes with the same pen into one
 * path, so segments are counted, not paths) and filled regions.
 * @example countImage({children: [{type: 'imageShape'}, {type: 'imageRegion'}, {type: 'imagePath', segments: [{}, {}]}]}) // {flashes: 1, draws: 2, regions: 1}
 */
export function countImage(image) {
  const count = type => image.children.filter(c => c.type === type).length;
  return {flashes: count("imageShape"), draws: image.children.filter(c => c.type === "imagePath").reduce((sum, c) => sum + c.segments.length, 0), regions: count("imageRegion")};
}

/** Pure function. A stroke's points without neighbours that are the same. */
const distinct = pts => pts.filter((p, k) => k === 0 || p[0] !== pts[k - 1][0] || p[1] !== pts[k - 1][1]);

/**
 * Pure function. The counts a layer's primitives should give when read back: a roundrect flash is written as a region, a stroke with no length as a dot, a stroke of n points as n - 1 segments.
 * @param {object[]} prims from layerPrimitives
 * @returns {{flashes: number, draws: number, regions: number}}
 * @example expectedCounts([{t: 'flash', shape: 'roundrect', x: 0, y: 0, w: 1, h: 1}, {t: 'draw', pts: [[0, 0], [1, 0], [1, 1]], w: 0.1}]) // {flashes: 0, draws: 2, regions: 1}
 */
export function expectedCounts(prims) {
  const strokes = prims.filter(p => p.t === "draw").map(p => distinct(p.pts).length - 1);
  const dots = strokes.filter(n => n === 0).length;
  return {
    flashes: prims.filter(p => p.t === "flash" && p.shape !== "roundrect").length + dots,
    draws: strokes.reduce((sum, n) => sum + n, 0),
    regions: prims.filter(p => p.t === "region" || (p.t === "flash" && p.shape === "roundrect")).length,
  };
}

/** Command. Parse one file, returning the tree and plain-language problems (a parser exception is reported, not thrown). */
function parseFile(text) {
  try {
    const tree = parse(text);
    const unknown = tree.children.filter(n => n.type === "unimplemented" && !ATTRIBUTE_COMMANDS.test(String(n.value ?? "")));
    return {tree, errors: unknown.map(n => `unknown command ${JSON.stringify(n.value ?? n.type)}`)};
  } catch (error) {
    return {tree: null, errors: [`the file could not be parsed: ${error.message}`]};
  }
}

/** Pure function. Image bounding box in board coordinates (the file's y is flipped), or null for an empty layer. */
function boardBox(image) {
  const s = image.size;
  return s.length === 4 ? {x1: s[0] * MM_TO_FILE, y1: -s[3] * MM_TO_FILE, x2: s[2] * MM_TO_FILE, y2: -s[1] * MM_TO_FILE} : null;
}

/** Pure function. A hast SVG element as standalone SVG text of a fixed pixel size. */
function svgText(element, viewBox, widthPx, heightPx) {
  const [x, y, w, h] = viewBox;
  element.properties = {...element.properties, viewBox: `${x} ${y} ${w} ${h}`, width: widthPx, height: heightPx, preserveAspectRatio: "none"};
  return stringifySvg(element);
}

/** Pure function. Give an SVG text a pixel size that maps its view box exactly onto the pixels. @example withSize('<svg a="1"/>', 10, 20) // '<svg width="10" height="20" preserveAspectRatio="none" a="1"/>' */
export const withSize = (svg, width, height) => svg.replace("<svg ", `<svg width="${width}" height="${height}" preserveAspectRatio="none" `);

/**
 * Query (browser only: uses document, Image and canvas). Rasterize SVG texts to gray images, white page, 0 to 255 per pixel.
 * Self-contained on purpose: node tests send its source into a headless browser page.
 * @param {string[]} svgs complete SVG documents with width and height set
 * @param {number} width pixels
 * @param {number} height pixels
 * @returns {Promise<number[][]>} one array of width * height gray values per SVG
 */
export async function rasterizeSvgs(svgs, width, height) {
  const out = [];
  for (const svg of svgs) {
    const image = new Image();
    await new Promise((resolve, reject) => { image.onload = resolve; image.onerror = () => reject(new Error("The browser could not draw an SVG")); image.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg); });
    const canvas = document.createElement("canvas");
    canvas.width = width; canvas.height = height;
    const context = canvas.getContext("2d", {willReadFrequently: true});  // software canvas: the pixels are read back, and a GPU canvas anti-aliases the two pictures differently (the check once reported 7.7 % on a correct board)
    context.fillStyle = "#fff"; context.fillRect(0, 0, width, height);
    context.drawImage(image, 0, 0, width, height);
    const data = context.getImageData(0, 0, width, height).data, gray = new Array(width * height);
    for (let k = 0; k < gray.length; k++) gray[k] = Math.round(0.299 * data[4 * k] + 0.587 * data[4 * k + 1] + 0.114 * data[4 * k + 2]);
    out.push(gray);
  }
  return out;
}

/**
 * Pure function. Compare two gray images: how many drawn pixels (dark in either) differ in being drawn.
 * @returns {{mismatchPixels: number, drawnPixels: number, mismatchPercent: number}}
 * @example compareGray([0, 255, 0, 255], [0, 255, 255, 255]) // {mismatchPixels: 1, drawnPixels: 2, mismatchPercent: 50}
 */
export function compareGray(a, b) {
  let mismatch = 0, drawn = 0;
  for (let k = 0; k < a.length; k++) {
    const inkA = a[k] < INK_THRESHOLD, inkB = b[k] < INK_THRESHOLD;
    if (inkA || inkB) drawn++;
    if (inkA !== inkB) mismatch++;
  }
  return {mismatchPixels: mismatch, drawnPixels: drawn, mismatchPercent: drawn ? Math.round((mismatch / drawn) * 10000) / 100 : 0};
}

/**
 * Pure function. Holes read from a plotted drill file, in board coordinates: round holes {x, y, d} and slots {x, y, d, x2, y2}.
 * @param {object} image plotter output of an Excellon file
 */
export function holesOfImage(image) {
  return image.children.flatMap(c => {
    if (c.type === "imageShape" && c.shape.type === "circle") return [{x: c.shape.cx, y: -c.shape.cy, d: 2 * c.shape.r}];
    if (c.type === "imagePath") { const a = c.segments[0].start, b = c.segments.at(-1).end; return [{x: a[0], y: -a[1], x2: b[0], y2: -b[1], d: c.width}]; }
    return [];
  });
}

/**
 * Pure function. Match holes read from a file with the holes the board should have. Slots may be listed from either end.
 * @param {object[]} found from holesOfImage
 * @param {object[]} wanted from drillList (plated or not)
 * @returns {{missing: object[], extra: object[]}}
 * @example holeDiff([{x: 1, y: 2, d: 0.3}], [{x: 1, y: 2, d: 0.3}]) // {missing: [], extra: []}
 */
export function holeDiff(found, wanted) {
  const near = (a, b) => Math.abs(a - b) <= HOLE_TOLERANCE;
  const same = (f, w) => near(f.d, w.d) && ((near(f.x, w.x) && near(f.y, w.y) && (!w.slot || (near(f.x2, w.slot.x2) && near(f.y2, w.slot.y2)))) || (w.slot && near(f.x, w.slot.x2) && near(f.y, w.slot.y2) && near(f.x2, w.x) && near(f.y2, w.y)));
  const left = [...found], missing = [];
  for (const w of wanted) {
    const k = left.findIndex(f => same(f, w));
    if (k < 0) missing.push(w); else left.splice(k, 1);
  }
  return {missing, extra: left};
}

/** Pure function. A short plain-language line for a hole. */
const holeText = h => `${h.slot ? "slot" : "hole"} ${h.d} mm at (${Math.round(h.x * 1000) / 1000}, ${Math.round(h.y * 1000) / 1000})`;

/**
 * Query. Check the exported files against the board.
 * @param {Record<string, string>} files file name -> text, as from exportGerbers and exportDrills
 * @param {object} board
 * @param {Record<string, object>} custom project.library.footprints
 * @param {object} [options]
 * @param {object[]} [options.fills] from fillZones
 * @param {object[]} [options.pads] from placedPads
 * @param {(svgs: string[], width: number, height: number) => Promise<number[][]>} [options.rasterize] defaults to rasterizeSvgs in a browser
 * @param {number} [options.pxPerMm=20]
 * @param {number} [options.maxMismatchPercent=3] a layer fails above this share of differing drawn pixels
 * @returns {Promise<{ok: boolean, pixelChecked: boolean, layers: object[], drills: object[], diffs: object[], messages: string[]}>}
 *   layers: {layer, file, svg, parseErrors, flashes, draws, regions, bbox, expected}; drills: {file, plated, holes, expected, missing, extra, parseErrors};
 *   diffs: {layer, mismatchPercent, mismatchPixels, drawnPixels}; messages: plain-language lines
 */
export async function checkGerbers(files, board, custom = {}, options = {}) {
  const {fills = [], pxPerMm = DEFAULT_PX_PER_MM, maxMismatchPercent = DEFAULT_MAX_MISMATCH} = options;
  const pads = options.pads ?? placedPads(board, custom);
  const rasterize = options.rasterize ?? (typeof document !== "undefined" ? rasterizeSvgs : null);
  const prims = layerPrimitives(board, custom, {pads, fills});
  const mine = renderBoardSvg(board, custom, {fills, pads, margin: VIEW_MARGIN, holes: false});
  const {x, y, w, h} = mine.viewBox, widthPx = Math.ceil(w * pxPerMm), heightPx = Math.ceil(h * pxPerMm);
  const messages = [], layers = [], drills = [], pairs = [];
  let ok = true;
  for (const [file, text] of Object.entries(files)) {
    if (file.endsWith(".drl")) continue;
    const layer = layerOfFileName(file);
    if (!layer) { messages.push(`${file}: not a layer file this app writes; skipped.`); continue; }
    const {tree, errors} = parseFile(text);
    const expected = expectedCounts(prims.get(layer) ?? []);
    if (!tree) { ok = false; layers.push({layer, file, svg: "", parseErrors: errors, flashes: 0, draws: 0, regions: 0, bbox: null, expected}); messages.push(`${file}: ${errors[0]}.`); continue; }
    const image = plot(tree), found = countImage(image);
    const svg = svgText(render(image, [x, y, w, h]), [x, y, w, h], widthPx, heightPx);
    layers.push({layer, file, svg, parseErrors: errors, ...found, bbox: boardBox(image), expected});
    const same = ["flashes", "draws", "regions"].every(k => found[k] === expected[k]);
    if (errors.length) { ok = false; messages.push(`${file}: ${errors.length} command(s) the reader did not know (${errors[0]}).`); }
    if (!same) { ok = false; messages.push(`${file} (${layer}): the reader found ${found.flashes} pads, ${found.draws} strokes and ${found.regions} filled areas; the board has ${expected.flashes}, ${expected.draws} and ${expected.regions}.`); }
    pairs.push({layer, svg, mine: withSize(renderBoardSvg(board, custom, {fills, pads, margin: VIEW_MARGIN, holes: false, layers: [layer], background: "#ffffff", style: {[layer]: {color: "#000000", opacity: 1}}}).svg, widthPx, heightPx)});
  }
  for (const wantPlated of [true, false]) drills.push(...checkDrillFile(files, board, pads, wantPlated, messages));
  if (drills.some(d => d.missing.length || d.extra.length || d.parseErrors.length)) ok = false;
  const diffs = [];
  if (rasterize && pairs.length) {
    const theirs = await rasterize(pairs.map(p => p.svg), widthPx, heightPx), ours = await rasterize(pairs.map(p => p.mine), widthPx, heightPx);
    pairs.forEach((p, k) => {
      const diff = {layer: p.layer, ...compareGray(theirs[k], ours[k])};
      diffs.push(diff);
      if (diff.mismatchPercent > maxMismatchPercent) { ok = false; messages.push(`${p.layer}: the picture drawn from the file differs from the board in ${diff.mismatchPercent}% of the drawn pixels.`); }
    });
  } else if (!rasterize) messages.push("The pixel comparison was skipped: there is no way to draw SVG here (pass options.rasterize in node).");
  if (ok) messages.push(`All ${layers.length} layer files and ${drills.length} drill files match the board.`);
  return {ok, pixelChecked: !!rasterize, layers, drills, diffs, messages};
}

/** Query. Check one drill file (plated or not) against drillList; pushes plain-language lines into messages. */
function checkDrillFile(files, board, pads, plated, messages) {
  const file = Object.keys(files).find(f => f.endsWith(plated ? "-PTH.drl" : "-NPTH.drl"));
  if (!file) return [];
  const {tree, errors} = parseFile(files[file]);
  const wanted = drillList(board, pads).filter(hole => hole.plated === plated);
  if (!tree) { messages.push(`${file}: ${errors[0]}.`); return [{file, plated, holes: 0, expected: wanted.length, missing: wanted, extra: [], parseErrors: errors}]; }
  const found = holesOfImage(plot(tree)), {missing, extra} = holeDiff(found, wanted);
  if (missing.length) messages.push(`${file}: ${missing.length} hole(s) the board has are not in the file, for example ${holeText(missing[0])}.`);
  if (extra.length) messages.push(`${file}: ${extra.length} hole(s) in the file are not on the board, for example ${holeText(extra[0])}.`);
  if (errors.length) messages.push(`${file}: ${errors.length} command(s) the reader did not know (${errors[0]}).`);
  return [{file, plated, holes: found.length, expected: wanted.length, missing, extra, parseErrors: errors}];
}
