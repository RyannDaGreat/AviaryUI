/*
  A picture of the map: PNG export and print. The map canvas is copied (it keeps its drawing buffer for this), and a credit line is drawn
  on it, because the data licences ask for one wherever the map goes.
*/
import {niceScale, metresPerPixel} from "./geo.js";

const CREDIT_FONT = "12px sans-serif";
const CREDIT_PADDING = 6;
const CREDIT_HEIGHT = 22;
const SCALE_MAX_PIXELS = 120;
const CREDIT_BACKGROUND = "rgba(255, 255, 255, 0.85)";
const CREDIT_INK = "#222222";

/**
 * Query. The map as a PNG: waits for the map to finish drawing, then copies its canvas and adds a credit line and a scale bar.
 * @param {object} map MapLibre map
 * @param {string} credit text such as "© OpenStreetMap contributors"
 * @param {"metric"|"imperial"} units
 * @returns {Promise<Blob>}
 */
export async function mapToPng(map, credit, units) {
  if (!map.loaded()) await new Promise(resolve => map.once("idle", resolve));
  map.triggerRepaint();
  await new Promise(resolve => map.once("render", resolve));
  const source = map.getCanvas();
  const canvas = document.createElement("canvas");
  canvas.width = source.width;
  canvas.height = source.height;
  const context = canvas.getContext("2d");
  context.drawImage(source, 0, 0);
  const ratio = source.width / source.clientWidth;
  const bar = CREDIT_HEIGHT * ratio;
  context.fillStyle = CREDIT_BACKGROUND;
  context.fillRect(0, canvas.height - bar, canvas.width, bar);
  context.fillStyle = CREDIT_INK;
  context.font = CREDIT_FONT.replace("12", String(12 * ratio));
  context.textBaseline = "middle";
  const scale = niceScale(metresPerPixel(map.getCenter().lat, map.getZoom()), SCALE_MAX_PIXELS, units);
  const pad = CREDIT_PADDING * ratio;
  context.fillRect(pad, canvas.height - bar / 2 - ratio, scale.pixels * ratio, 2 * ratio);
  context.fillText(scale.label, pad * 2 + scale.pixels * ratio, canvas.height - bar / 2);
  context.textAlign = "right";
  context.fillText(credit, canvas.width - pad, canvas.height - bar / 2);
  return new Promise((resolve, reject) => canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error("The browser could not make a PNG of the map."))), "image/png"));
}

/**
 * Command. Opens the browser's print dialog for a picture of the map (the page itself is hidden while printing; see app.css).
 * @param {Blob} png
 * @returns {Promise<void>} resolves when the dialog closes
 */
export function printPicture(png) {
  const sheet = document.createElement("img");
  sheet.className = "print-sheet";
  sheet.alt = "Map";
  sheet.src = URL.createObjectURL(png);
  document.body.append(sheet);
  return new Promise(resolve => {
    const done = () => { sheet.remove(); URL.revokeObjectURL(sheet.src); window.removeEventListener("afterprint", done); resolve(); };
    window.addEventListener("afterprint", done);
    sheet.decode().then(() => window.print());
  });
}

