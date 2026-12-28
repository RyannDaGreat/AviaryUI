/**
 * PDF export: one artboard as one vector PDF page, drawn from the same SVG the canvas uses (svgout.docToSvg) by svg2pdf.js
 * on top of jsPDF. Both libraries load only when a PDF is made, so the main bundle stays small.
 *
 * Page size: the artboard's CSS pixels at 96 per inch, so 1 artboard unit = 0.75 pt (an A4 artboard of 794 × 1123 is an
 * A4 page of 595 × 842 pt).
 *
 * What svg2pdf.js cannot carry over: blend modes other than "normal" are not applied. It draws neither filters (blur,
 * drop shadow) nor the fading of a gradient whose stops have different opacities (it averages them into one flat
 * opacity), so those nodes are embedded as images (rasterizeUnsupported). Gradients with opaque stops, opacity, clipping
 * masks, dashes and arrowheads survive as vectors. jsPDF cannot use the
 * bundled WOFF fonts, so every text node becomes outlines first (this loses a gradient's exact box on text).
 */
import {docToSvg} from "../doc/svgout.js";
import {outlineText} from "../doc/fonts.js";
import {svgToCanvas} from "./png.js";

export const PT_PER_PX = 72 / 96;  // a CSS pixel is 1/96 inch, a PDF point 1/72 inch
const IMAGE_SCALE = 1;  // a node embedded as an image has this many pixels per artboard unit (96 dpi): blurs and fades are smooth, so this is plenty
const MAX_IMAGE_PIXELS = 4_000_000;  // one embedded image holds at most this many pixels (16 MB of RGBA): bounds memory and time when a huge blur covers the whole artboard
const FILTER_MARGIN = 0.5;  // svgout's filters extend half the node's box beyond it on every side (x="-50%" width="200%")
const STROKE_REACH = 2;  // a stroke reaches this many stroke widths beyond the box (half a width, or a miter spike of up to 2 at the default miter limit of 4)
const SVG_NS = "http://www.w3.org/2000/svg";
const NON_RENDERING = new Set(["defs", "linearGradient", "radialGradient", "filter", "marker", "clipPath", "mask", "pattern", "style"]);  // the elements svgout puts before a node to define what it references

/**
 * Query (reads the parsed fonts). A node with its text turned into outlines, groups and clip groups included.
 *
 * Examples:
 *     >>> // outlineNode(text(0, 40, "Hi")).type → "path"
 *     >>> // outlineNode(group([text(0, 40, "Hi")])).children[0].type → "path"
 */
function outlineNode(n) {
  if (n.type === "text") return outlineText(n);  // text on a path becomes glyph outlines placed along the guide, as on the canvas
  if (n.children) return {...n, children: n.children.map(outlineNode)};
  return n;
}

/**
 * Query (reads the parsed fonts). The document with every text node converted to a path.
 *
 * Examples:
 *     >>> // outlineAllText(doc).layers[0].children.some(function hasText(n) { return n.type === "text" }) → false
 */
export const outlineAllText = doc => ({...doc, layers: doc.layers.map(l => ({...l, children: l.children.map(outlineNode)}))});

/**
 * Pure function. The axis-aligned rectangle around points.
 *
 * Examples:
 *     >>> boundsOf([{x: 1, y: 5}, {x: 4, y: 2}])
 *     {x: 1, y: 2, w: 3, h: 3}
 */
const boundsOf = points => {
  const xs = points.map(p => p.x), ys = points.map(p => p.y), x = Math.min(...xs), y = Math.min(...ys);
  return {x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y};
};

/**
 * Pure function. The overlap of two {x, y, w, h} rectangles, or null when they do not overlap.
 *
 * Examples:
 *     >>> intersect({x: 0, y: 0, w: 10, h: 10}, {x: 5, y: -5, w: 10, h: 10})
 *     {x: 5, y: 0, w: 5, h: 5}
 *     >>> intersect({x: 0, y: 0, w: 1, h: 1}, {x: 2, y: 2, w: 1, h: 1})
 *     null
 */
const intersect = (a, b) => {
  const x = Math.max(a.x, b.x), y = Math.max(a.y, b.y), w = Math.min(a.x + a.w, b.x + b.w) - x, h = Math.min(a.y + a.h, b.y + b.h) - y;
  return w > 0 && h > 0 ? {x, y, w, h} : null;
};

/** Pure function. The corners of a {x, y, w, h} rectangle as DOMPoints. Examples: >>> cornersOf({x: 0, y: 0, w: 2, h: 1}).length → 4 */
const cornersOf = r => [[0, 0], [1, 0], [0, 1], [1, 1]].map(([u, v]) => new DOMPoint(r.x + u * r.w, r.y + v * r.h));

/**
 * Query. The elements svg2pdf.js cannot draw faithfully: the outermost nodes with a filter, and shapes painted with a
 * gradient whose stops differ in opacity.
 */
function unsupportedElements(svg) {
  const fading = new Set([...svg.querySelectorAll("linearGradient, radialGradient")]
    .filter(g => [...g.querySelectorAll("stop")].some(stop => Number(stop.getAttribute("stop-opacity") ?? 1) < 1)).map(g => "url(#" + g.id + ")"));
  /** Pure function (of the element's attributes). Whether an element's fill or stroke is one of the fading gradients. */
  const fadingPaint = el => fading.has(el.getAttribute("fill")) || fading.has(el.getAttribute("stroke"));
  return [...svg.querySelectorAll("[filter], path")].filter(el => (el.hasAttribute("filter") || fadingPaint(el)) && !el.parentElement.closest("[filter]"));
}

/**
 * Command (renders on a canvas; replaces elements in the tree). Every element unsupportedElements finds is drawn by the
 * browser into a transparent PNG covering its extent (the part inside the artboard) and replaced by that image, in the
 * same place in the tree, so its parents' clipping and opacity still apply. The element must be in the page (getBBox
 * and the matrices need layout).
 *
 * Args:
 *     svg (SVGSVGElement): the artboard's SVG, attached to the document
 *
 * Returns:
 *     Promise<number> how many nodes were replaced
 */
async function rasterizeUnsupported(svg) {
  const targets = unsupportedElements(svg);
  const view = svg.viewBox.baseVal;  // the artboard, in world units
  const worldToScreen = DOMMatrix.fromMatrix(svg.getScreenCTM());  // DOMMatrix: SVGMatrix has no transformPoint
  for (const el of targets) {
    const box = el.getBBox();
    if (!(box.width > 0 && box.height > 0)) continue;  // an empty box has no filter region: the browser draws nothing for it either
    const own = DOMMatrix.fromMatrix(el.transform.baseVal.consolidate()?.matrix ?? new DOMMatrix());
    const padX = el.hasAttribute("filter") ? box.width * FILTER_MARGIN : Number(el.getAttribute("stroke-width") ?? 0) * STROKE_REACH;
    const padY = el.hasAttribute("filter") ? box.height * FILTER_MARGIN : padX;
    const extent = {x: box.x - padX, y: box.y - padY, w: box.width + 2 * padX, h: box.height + 2 * padY};
    const parentToWorld = worldToScreen.inverse().multiply(DOMMatrix.fromMatrix(el.parentElement.getScreenCTM()));
    const artboard = boundsOf(cornersOf({x: view.x, y: view.y, w: view.width, h: view.height}).map(p => parentToWorld.inverse().transformPoint(p)));  // the artboard in the parent's coordinates
    const crop = intersect(boundsOf(cornersOf(extent).map(p => own.transformPoint(p))), artboard);
    if (!crop) { el.remove(); continue; }  // entirely off the artboard
    const density = Math.min(IMAGE_SCALE * Math.hypot(parentToWorld.a, parentToWorld.b), Math.sqrt(MAX_IMAGE_PIXELS / (crop.w * crop.h)));
    const standalone = document.createElementNS(SVG_NS, "svg");
    standalone.setAttribute("viewBox", `${crop.x} ${crop.y} ${crop.w} ${crop.h}`);
    standalone.setAttribute("width", crop.w * density);
    standalone.setAttribute("height", crop.h * density);
    for (const sibling of el.parentElement.children) if (NON_RENDERING.has(sibling.localName)) standalone.append(sibling.cloneNode(true));  // the gradients, clip paths and filter this node refers to
    standalone.append(el.cloneNode(true));
    const canvas = await svgToCanvas(new XMLSerializer().serializeToString(standalone), crop.w * density, crop.h * density);
    const image = document.createElementNS(SVG_NS, "image");
    for (const [name, value] of Object.entries({x: crop.x, y: crop.y, width: crop.w, height: crop.h, preserveAspectRatio: "none", href: canvas.toDataURL("image/png")})) image.setAttribute(name, value);
    el.replaceWith(image);
  }
  return targets.length;
}

/**
 * Command (loads jsPDF and svg2pdf.js; briefly adds an element to the page, which svg2pdf measures). An artboard as a
 * one-page PDF.
 *
 * Args:
 *     doc (Document)
 *     artboard (Artboard)
 *     opts ({transparent?: boolean}): leaves out the artboard background (the page then shows the viewer's white)
 *
 * Returns:
 *     Promise<Blob> application/pdf, page size artboard.w × artboard.h pixels = × 0.75 pt
 *
 * Examples:
 *     >>> // (await exportPdf(doc, doc.artboards[0])).type → "application/pdf"
 */
export async function exportPdf(doc, artboard, {transparent = false} = {}) {
  const [{jsPDF}, {svg2pdf}] = await Promise.all([import("jspdf"), import("svg2pdf.js")]);
  const svg = docToSvg(outlineAllText(doc), artboard, {transparent, prefix: "pdf-"});
  const parsed = new DOMParser().parseFromString(svg, "image/svg+xml");
  if (parsed.documentElement.nodeName !== "svg") throw new Error(`The artboard's SVG could not be parsed for PDF: ${parsed.documentElement.textContent}`);
  const w = artboard.w * PT_PER_PX, h = artboard.h * PT_PER_PX;
  const pdf = new jsPDF({unit: "pt", format: [w, h], orientation: w > h ? "landscape" : "portrait", compress: true});
  pdf.setProperties({title: `${doc.name ?? "Untitled"} - ${artboard.name}`, creator: "Penguin Vector"});
  const host = document.createElement("div");
  host.style.cssText = "position:absolute;visibility:hidden;pointer-events:none";
  host.append(document.adoptNode(parsed.documentElement));
  document.body.append(host);
  try {
    await rasterizeUnsupported(host.firstElementChild);
    await svg2pdf(host.firstElementChild, pdf, {x: 0, y: 0, width: w, height: h});
  } finally {
    host.remove();
  }
  return pdf.output("blob");
}
