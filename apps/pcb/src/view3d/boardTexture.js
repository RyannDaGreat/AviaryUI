/**
 * Textures of the board faces and layers, drawn from layerPrimitives (core/primitives.js): the same data the Gerber files come from.
 * A face is three images that share one UV layout: colour (what you see), "rm" (R clearcoat, G roughness, B metalness: bare metal is
 * shiny and unvarnished, mask is satin and varnished) and bump (the mask wraps over the copper, silkscreen is raised).
 * Every image covers the board's bounding box exactly; the bottom face is NOT mirrored here (its silkscreen text is already mirrored by the core).
 */
import {ROUND_RECT_RATIO} from "../core/primitives.js";
import {round} from "../core/geom.js";

export const WANTED_PX_PER_MM = 32;  // a 0.15 mm track is 5 px wide, a 0.15 mm silkscreen stroke 5 px: sharp up close and still light enough
export const MIN_PX_PER_MM = 25;  // below this the finest silkscreen text turns to mush; only the GPU texture-size limit may push a very large board under it
const AUX_SCALE = 0.5;  // rm and bump images are this fraction of the colour image: they hold soft transitions only
const LAYER_PX_PER_MM = 14;  // exploded layer pictures are viewed from further away than the board itself

/** Solder mask colours: `base` over bare fibreglass, `over` where copper lies under it (the mask is a little see-through, so traces show lighter). */
export const MASK_COLORS = Object.freeze({
  green: {base: "#0a5a2b", over: "#1f9150", word: "green"},
  blue: {base: "#0a357a", over: "#1d62b8", word: "blue"},
  black: {base: "#0d0d0e", over: "#26272a", word: "black"},
  red: {base: "#86120f", over: "#c9302a", word: "red"},
  white: {base: "#cbcbc3", over: "#efefe8", word: "white"},
  purple: {base: "#431765", over: "#6e2f9b", word: "purple"},
  yellow: {base: "#bf9a0b", over: "#e8c72b", word: "yellow"},
});
/** Surface finish of the exposed pads. */
export const FINISH_COLORS = Object.freeze({hasl: {color: "#c4c8cd", word: "tin-lead or lead-free solder (HASL)"}, enig: {color: "#dfb04c", word: "a thin layer of gold over nickel (ENIG)"}});
export const SILK_COLORS = Object.freeze({white: "#f3f2e8", black: "#111112"});
export const FR4_COLOR = "#8a7840";  // the cut edge of the fibreglass core
export const COPPER_COLOR = "#d58d4a";
/** Colour of each copper layer's own picture in the exploded view. */
export const LAYER_COPPER = Object.freeze({"F.Cu": "#d99a52", "In1.Cu": "#c9b34a", "In2.Cu": "#b06fb8", "B.Cu": "#d99a52"});
const LAMINATE = "#a79a60";  // bare fibreglass seen in the thin ring where the mask opening is larger than the pad

/** Image palettes (see the file header): the same drawing code makes all three. */
export function facePalettes(maskColor, finish, silkColor) {
  const mask = MASK_COLORS[maskColor] ?? MASK_COLORS.green, metal = FINISH_COLORS[finish] ?? FINISH_COLORS.hasl;
  return {
    color: {base: mask.base, over: mask.over, laminate: LAMINATE, finish: metal.color, silk: SILK_COLORS[silkColor] ?? SILK_COLORS.white},
    rm: {base: "rgb(92,100,0)", over: "rgb(92,100,0)", laminate: "rgb(0,200,0)", finish: "rgb(0,72,255)", silk: "rgb(0,185,0)"},  // R: how much clearcoat (the mask is varnished), G: roughness, B: metalness
    bump: {base: "#808080", over: "#909090", laminate: "#707070", finish: "#8a8a8a", silk: "#a8a8a8"},
  };
}

/**
 * Pure function. Pixel size of a texture covering a board: the wanted density, reduced only when the GPU's largest texture could not hold it.
 * @param {number} w board width, mm
 * @param {number} h board height, mm
 * @param {number} maxSize the GPU's largest texture side (renderer.capabilities.maxTextureSize)
 * @param {number} [wanted] pixels per mm
 * @returns {{pxPerMm: number, width: number, height: number, capped: boolean}} capped: true when the GPU limit forced a lower density than wanted
 * @example texturePlan(50, 40, 8192) // {pxPerMm: 32, width: 1600, height: 1280, capped: false}
 * @example texturePlan(400, 100, 8192).pxPerMm // 20.48
 */
export function texturePlan(w, h, maxSize, wanted = WANTED_PX_PER_MM) {
  const pxPerMm = Math.min(wanted, maxSize / Math.max(w, h));  // the GPU's texture side limit is a hard limit: a larger image fails to upload
  return {pxPerMm: round(pxPerMm, 4), width: Math.ceil(w * pxPerMm), height: Math.ceil(h * pxPerMm), capped: pxPerMm < wanted};
}

const n = v => String(round(v, 4));

/** Pure function. One primitive as SVG markup. */
function primSvg(p, fill) {
  if (p.t === "flash") {
    if (p.shape === "circle" && Math.abs(p.w - p.h) < 1e-9) return `<circle cx="${n(p.x)}" cy="${n(p.y)}" r="${n(p.w / 2)}" fill="${fill}"/>`;
    const rx = p.shape === "oval" || p.shape === "circle" ? Math.min(p.w, p.h) / 2 : p.shape === "roundrect" ? Math.min(p.w, p.h) * ROUND_RECT_RATIO : 0;
    return `<rect x="${n(p.x - p.w / 2)}" y="${n(p.y - p.h / 2)}" width="${n(p.w)}" height="${n(p.h)}" rx="${n(rx)}" fill="${fill}"/>`;
  }
  if (p.t === "draw") return `<polyline points="${p.pts.map(q => `${n(q[0])},${n(q[1])}`).join(" ")}" fill="none" stroke="${fill}" stroke-width="${n(p.w)}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const ring = pts => `M${pts.map(q => `${n(q[0])} ${n(q[1])}`).join("L")}Z`;
  return `<path d="${ring(p.outer)}${p.holes.map(ring).join("")}" fill="${fill}" fill-rule="evenodd"/>`;
}

/** Pure function. Several primitives in one fill colour. @example primsSvg([{t: 'flash', shape: 'rect', x: 0, y: 0, w: 1, h: 1}], '#fff').includes('<rect') // true */
export const primsSvg = (prims, fill) => prims.map(p => primSvg(p, fill)).join("");

/** Pure function. The opening for the SVG header: width/height in pixels and a viewBox that is exactly the board box. */
function svgOpen(frame, plan) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${plan.width}" height="${plan.height}" viewBox="${n(frame.x1)} ${n(frame.y1)} ${n(frame.w)} ${n(frame.h)}" preserveAspectRatio="none">`;
}
const wholeBoard = frame => `x="${n(frame.x1)}" y="${n(frame.y1)}" width="${n(frame.w)}" height="${n(frame.h)}"`;

/**
 * Pure function. One face of the board as SVG text in a palette: mask over fibreglass, copper showing through the mask, the exposed metal
 * (copper inside a mask opening: pads, with a thin ring of bare fibreglass around them) and the silkscreen (not printed over exposed metal).
 *
 * @param {Map<string, object[]>} prims from layerPrimitives
 * @param {{x1: number, y1: number, w: number, h: number}} frame from boardFrame
 * @param {'top'|'bottom'} side
 * @param {{base: string, over: string, laminate: string, finish: string, silk: string}} palette from facePalettes
 * @param {{width: number, height: number}} plan from texturePlan
 * @returns {string} SVG markup
 * @example faceSvg(new Map(), {x1: 0, y1: 0, w: 4, h: 3}, 'top', facePalettes('green', 'hasl', 'white').color, {width: 128, height: 96}).startsWith('<svg') // true
 */
export function faceSvg(prims, frame, side, palette, plan) {
  const k = side === "top" ? "F" : "B";
  const copper = prims.get(`${k}.Cu`) ?? [], openings = (prims.get(`${k}.Mask`) ?? []).filter(p => p.t === "flash"), silk = prims.get(`${k}.SilkS`) ?? [];
  return `${svgOpen(frame, plan)}<defs><clipPath id="open">${primsSvg(openings, "#000")}</clipPath>`
    + `<mask id="nosilk"><rect ${wholeBoard(frame)} fill="#fff"/>${primsSvg(openings, "#000")}</mask></defs>`
    + `<rect ${wholeBoard(frame)} fill="${palette.base}"/>`
    + `<g>${primsSvg(copper, palette.over)}</g>`
    + `<g>${primsSvg(openings, palette.laminate)}</g>`
    + `<g clip-path="url(#open)">${primsSvg(copper, palette.finish)}</g>`
    + `<g mask="url(#nosilk)">${primsSvg(silk, palette.silk)}</g></svg>`;
}

/**
 * Pure function. One layer of the stack as SVG text on a transparent background, for the exploded and X-ray views.
 * Silkscreen: ink only. Mask: a sheet of mask colour with the openings cut out. Copper: the layer's copper (pads in the finish colour on the outside layers).
 * @param {'silk'|'mask'|'copper'} kind
 * @param {string} layer 'F' or 'B' for silk and mask; a copper layer name for copper
 * @example layerSvg(new Map(), {x1: 0, y1: 0, w: 4, h: 3}, 'mask', 'F', {mask: '#0a5a2b', finish: '#ccc', silk: '#fff'}, {width: 64, height: 48}).includes('mask=') // true
 */
export function layerSvg(prims, frame, kind, layer, colors, plan) {
  const head = svgOpen(frame, plan);
  if (kind === "silk") return `${head}${primsSvg(prims.get(`${layer}.SilkS`) ?? [], colors.silk)}</svg>`;
  if (kind === "mask") {
    const openings = (prims.get(`${layer}.Mask`) ?? []).filter(p => p.t === "flash");
    return `${head}<defs><mask id="cut"><rect ${wholeBoard(frame)} fill="#fff"/>${primsSvg(openings, "#000")}</mask></defs><rect ${wholeBoard(frame)} fill="${colors.mask}" mask="url(#cut)"/></svg>`;
  }
  const copper = prims.get(layer) ?? [], outer = layer === "F.Cu" || layer === "B.Cu";
  const pads = outer ? copper.filter(p => p.t === "flash" && p.ref !== undefined) : [];
  return `${head}${primsSvg(copper, colors.copper)}${primsSvg(pads, colors.finish)}</svg>`;
}

/**
 * Query. Draw SVG text into a canvas. Throws a plain Error naming `what` when the browser cannot draw the image.
 * @param {string} svg
 * @param {{width: number, height: number}} size canvas size in pixels
 * @param {string} what name for the error message
 * @param {number} [blurPx] soften the picture (used for the bump image)
 * @returns {Promise<HTMLCanvasElement>}
 */
export async function rasterize(svg, size, what, blurPx = 0) {
  const url = URL.createObjectURL(new Blob([svg], {type: "image/svg+xml"}));
  try {
    const image = new Image();
    image.src = url;
    await image.decode().catch(error => { throw new Error(`The 3D view could not draw the ${what} picture of the board (${error.message}).`); });
    const canvas = document.createElement("canvas");
    canvas.width = size.width;
    canvas.height = size.height;
    const ctx = canvas.getContext("2d");
    if (blurPx) ctx.filter = `blur(${blurPx}px)`;
    ctx.drawImage(image, 0, 0, size.width, size.height);
    return canvas;
  } finally { URL.revokeObjectURL(url); }
}

/** Pure function. A smaller plan (for the rm and bump images). @example auxPlan({width: 100, height: 50}) // {width: 50, height: 25} */
export const auxPlan = plan => ({width: Math.max(1, Math.round(plan.width * AUX_SCALE)), height: Math.max(1, Math.round(plan.height * AUX_SCALE))});

/** Pure function. The plan for an exploded-layer picture. @example layerPlan({w: 10, h: 5}).width // 140 */
export const layerPlan = frame => ({width: Math.ceil(frame.w * LAYER_PX_PER_MM), height: Math.ceil(frame.h * LAYER_PX_PER_MM)});

/**
 * Command. Draw the cut edge of the board (the thin stripes you see from the side) into a canvas: copper lines under the mask at each
 * copper layer, fibreglass between. v = 1 is the top row of the image, as the wall's UV expects.
 * @param {number} thickness board thickness, mm
 * @param {2|4} layers
 * @param {string} maskColor key of MASK_COLORS
 * @returns {HTMLCanvasElement}
 */
export function wallCanvas(thickness, layers, maskColor) {
  const height = 512, canvas = document.createElement("canvas");
  canvas.width = 8;
  canvas.height = height;
  const ctx = canvas.getContext("2d"), px = height / thickness;
  ctx.fillStyle = FR4_COLOR;
  ctx.fillRect(0, 0, 8, height);
  const COPPER_MM = 0.035, MASK_MM = 0.03, PREPREG_MM = Math.min(0.2, thickness / 4);  // 1 oz copper; mask coat; usual spacing of an inner copper layer from its outer face
  const stripe = (fromTopMm, mm, color) => { ctx.fillStyle = color; ctx.fillRect(0, Math.floor(fromTopMm * px), 8, Math.max(2, Math.round(mm * px))); };
  const mask = (MASK_COLORS[maskColor] ?? MASK_COLORS.green).base;
  const coppers = [MASK_MM, thickness - MASK_MM - COPPER_MM];
  if (layers === 4) coppers.push(PREPREG_MM, thickness - PREPREG_MM - COPPER_MM);
  stripe(0, MASK_MM, mask);
  stripe(thickness - MASK_MM, MASK_MM, mask);
  for (const at of coppers) stripe(at, COPPER_MM, COPPER_COLOR);
  let seed = 7;  // fibre speckle: a fixed sequence so the same board always gets the same edge
  const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 260; i++) { ctx.fillStyle = random() < 0.5 ? "rgba(255,244,200,0.16)" : "rgba(60,45,10,0.16)"; ctx.fillRect(Math.floor(random() * 8), Math.floor(random() * height), 1 + Math.floor(random() * 3), 1); }
  return canvas;
}
