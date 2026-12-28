/**
 * Draws a DOM element to a PNG. The element is copied with every computed style written inline, wrapped in an SVG
 * foreignObject together with the bundled font files as data URLs, and that SVG is drawn on a canvas. No network, no library.
 */
import {fetchBytes, cssFamily} from "./fontload.js";
import {parseKey} from "./catalogue.js";

const SVG_NS = "http://www.w3.org/2000/svg", XHTML_NS = "http://www.w3.org/1999/xhtml";
const BYTES_PER_CHUNK = 0x8000;  // String.fromCharCode.apply takes a limited number of arguments

/** Pure function. Base64 of bytes. @example toBase64(new Uint8Array([72, 105])) // "SGk=" */
export function toBase64(bytes) {
  let binary = "";
  for (let at = 0; at < bytes.length; at += BYTES_PER_CHUNK) binary += String.fromCharCode.apply(null, bytes.subarray(at, at + BYTES_PER_CHUNK));
  return btoa(binary);
}

/** Query. CSS @font-face rules (data URLs) for every bundled file of a family. */
export async function fontFaceCss(entry) {
  const rules = await Promise.all(Object.keys(entry.files).map(async key => {
    const {weight, italic} = parseKey(key);
    const range = weight === null && entry.axes?.wght ? `${entry.axes.wght[0]} ${entry.axes.wght[1]}` : String(weight ?? 400);
    const data = toBase64(new Uint8Array(await fetchBytes(entry, key)));
    return `@font-face{font-family:"${cssFamily(entry)}";font-weight:${range};font-style:${italic ? "italic" : "normal"};src:url(data:font/woff2;base64,${data}) format("woff2");}`;
  }));
  return rules.join("\n");
}

/** Command. Copies each computed style of `source` and its descendants onto the matching node of `copy`. */
function inlineStyles(source, copy) {
  const computed = getComputedStyle(source);
  for (const name of computed) copy.style.setProperty(name, computed.getPropertyValue(name));
  [...source.children].forEach((child, at) => inlineStyles(child, copy.children[at]));
}

/**
 * Command (async). Renders an element to a PNG blob.
 * @param {HTMLElement} element - Element with a fixed pixel size
 * @param {object} entry - The family whose font files are embedded
 * @param {number} scale - Pixel ratio of the PNG (2 = twice the element's size)
 * @returns {Promise<Blob>}
 */
export async function elementToPng(element, entry, scale) {
  const {offsetWidth: width, offsetHeight: height} = element;  // layout size: getBoundingClientRect would include the on-screen scale
  const copy = element.cloneNode(true);
  inlineStyles(element, copy);
  copy.style.transform = "none";
  copy.setAttribute("xmlns", XHTML_NS);
  const svg = `<svg xmlns="${SVG_NS}" width="${width}" height="${height}"><style>${await fontFaceCss(entry)}</style><foreignObject width="100%" height="100%">${new XMLSerializer().serializeToString(copy)}</foreignObject></svg>`;
  const image = new Image();
  await new Promise((resolve, reject) => { image.onload = resolve; image.onerror = () => reject(new Error("the browser could not draw the poster as an image")); image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`; });
  const canvas = Object.assign(document.createElement("canvas"), {width: Math.round(width * scale), height: Math.round(height * scale)});
  canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("the canvas gave no image")), "image/png"));
}
