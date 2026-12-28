/**
 * PPTX export: the deck as a presentation file, with pptxgenjs (imported on demand, so it stays out of the main chunk).
 * Each slide gets its background, then the master's and layout's graphics as ordinary shapes, then its own elements;
 * text, tables and charts stay native and editable. pptx-map.js turns elements into pptxgenjs calls and holds the XML
 * patches applied to the written file afterwards. Pattern and picture fills (and pictures in formats the file cannot
 * hold) are painted on a canvas here and placed as pictures.
 */
import {toast} from "../lib/state/app.svelte.js";
import {resolveSlide} from "../lib/model/deck.js";
import {geomPath, ICON_BOX} from "../lib/model/shapes.js";
import {resolveColor} from "../lib/model/themes.js";
import {download, fileNameFor} from "./files.svelte.js";
import {solidHex} from "../design/theme-ops.js";
import {elementOps, colorOf, colorXml, gradFillXml, inch, transitionXml, patchSlideXml, MARK, UNITS_PER_INCH} from "./pptx-map.js";

const PPTX_MIME = "application/vnd.openxmlformats-officedocument.presentationml.presentation";
const RASTER_SCALE = 2;  // pixels per slide unit for painted fills: sharp on a 2x screen at full slide size
const NATIVE_IMAGES = new Set(["image/png", "image/jpeg", "image/gif"]);  // what every presentation program reads; others are painted to PNG

/**
 * Query (reads the DOM: decodes an image). An image element for a data URL, decoded.
 *
 * @param {string} src
 * @returns {Promise<HTMLImageElement>}
 */
async function loadImage(src) {
  const img = new Image();
  img.src = src;
  await img.decode();
  return img;
}

/**
 * Query (paints on an offscreen canvas). Draw a picture into a box as CSS "cover" or "contain" would.
 *
 * @param {CanvasRenderingContext2D} g
 * @param {HTMLImageElement} img
 * @param {number} w - box width (canvas units)
 * @param {number} h
 * @param {"cover"|"contain"} fit
 */
function drawFitted(g, img, w, h, fit) {
  const s = (fit === "contain" ? Math.min : Math.max)(w / img.naturalWidth, h / img.naturalHeight);
  const dw = img.naturalWidth * s, dh = img.naturalHeight * s;
  g.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
}

/**
 * Query (paints on an offscreen canvas). Paint a pattern or picture fill into a w x h area of the context (slide units,
 * the context already scaled). The caller clips it to the shape.
 *
 * @param {CanvasRenderingContext2D} g
 * @param {object} fill - {type: "pattern"|"image", ...}
 * @param {number} w
 * @param {number} h
 * @param {object} deck
 * @returns {Promise<void>}
 */
async function paintFill(g, fill, w, h, deck) {
  if (fill.type === "image") {
    const asset = deck.assets[fill.assetId];
    if (!asset) throw new Error("PPTX export: a picture fill's image is missing from the deck");
    drawFitted(g, await loadImage(asset.data), w, h, fill.fit ?? "cover");
    return;
  }
  if (fill.type !== "pattern") throw new Error(`PPTX export: cannot paint a "${fill.type}" fill`);
  const s = fill.spacing ?? 40;
  g.strokeStyle = resolveColor(fill.color, deck.theme);
  g.lineWidth = 1;
  g.beginPath();
  for (let x = s; x <= w; x += s) { g.moveTo(x - 0.5, 0); g.lineTo(x - 0.5, h); }  // as the editor's SVG pattern: a line at the end of each cell
  for (let y = s; y <= h; y += s) { g.moveTo(0, y - 0.5); g.lineTo(w, y - 0.5); }
  g.stroke();
}

/**
 * Query (paints on an offscreen canvas). A shape's pattern or picture fill, clipped to its outline (flips applied), as a
 * PNG data URL the size of its box.
 *
 * @param {object} el - shape element
 * @param {object} fill
 * @param {object} deck
 * @returns {Promise<string>}
 */
async function rasterShapeFill(el, fill, deck) {
  const canvas = Object.assign(document.createElement("canvas"), {width: Math.ceil(el.w * RASTER_SCALE), height: Math.ceil(el.h * RASTER_SCALE)});
  const g = canvas.getContext("2d");
  g.scale(RASTER_SCALE, RASTER_SCALE);
  g.save();
  if (el.flipH || el.flipV) { g.translate(el.flipH ? el.w : 0, el.flipV ? el.h : 0); g.scale(el.flipH ? -1 : 1, el.flipV ? -1 : 1); }
  if (el.geom === "icon") g.scale(el.w / ICON_BOX, el.h / ICON_BOX);
  g.clip(new Path2D(geomPath(el)));
  if (el.geom === "icon") g.scale(ICON_BOX / el.w, ICON_BOX / el.h);
  g.globalAlpha = el.opacity ?? 1;
  await paintFill(g, fill, el.w, el.h, deck);
  g.restore();
  return canvas.toDataURL("image/png");
}

/**
 * Query (paints on an offscreen canvas). A pattern or picture slide background over the theme's background colour,
 * as a slide-sized image data URL (JPEG for photos, PNG for patterns).
 *
 * @param {object} fill
 * @param {object} deck
 * @returns {Promise<string>}
 */
async function rasterBackground(fill, deck) {
  const {w, h} = deck.size;
  const canvas = Object.assign(document.createElement("canvas"), {width: w * RASTER_SCALE, height: h * RASTER_SCALE});
  const g = canvas.getContext("2d");
  g.scale(RASTER_SCALE, RASTER_SCALE);
  g.fillStyle = resolveColor("background", deck.theme);
  g.fillRect(0, 0, w, h);
  await paintFill(g, fill, w, h, deck);
  const PHOTO_QUALITY = 0.92;  // JPEG quality: no visible artefacts on photos at a fraction of PNG's size
  return fill.type === "image" ? canvas.toDataURL("image/jpeg", PHOTO_QUALITY) : canvas.toDataURL("image/png");
}

/**
 * Query (paints on an offscreen canvas). A picture in a format the file cannot hold (SVG, WebP…) as PNG, at twice its
 * size on the slide.
 *
 * @param {string} data - data URL
 * @param {number} w - slide units
 * @param {number} h
 * @returns {Promise<string>}
 */
async function rasterPicture(data, w, h) {
  const img = await loadImage(data);
  const canvas = Object.assign(document.createElement("canvas"), {width: Math.ceil(w * RASTER_SCALE), height: Math.ceil(h * RASTER_SCALE)});
  canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/png");
}

/**
 * Command (adds to the pptxgenjs slide). Set a slide's background: a solid colour or gradient (patched in later), or a
 * painted pattern or picture.
 *
 * @param {object} slide - pptxgenjs slide
 * @param {object} fill
 * @param {object} deck
 * @returns {Promise<string|null>} the OOXML fill to patch into the slide's background, or null
 */
async function setBackground(slide, fill, deck) {
  if (fill.type === "pattern" || fill.type === "image") {
    slide.background = {data: await rasterBackground(fill, deck), path: fill.type === "image" ? "background.jpg" : "background.png"};  // pptxgenjs names the media file by `path`
    return null;
  }
  slide.background = {color: colorOf("background", deck.theme).color};  // a placeholder fill pptxgenjs writes; patched below
  const opaque = color => solidHex(color, deck.theme);  // a translucent background colour shows over the theme's background, as in the editor
  if (fill.type === "solid") return `<a:solidFill>${colorXml(opaque(fill.color), deck.theme)}</a:solidFill>`;
  if (fill.type === "gradient" || fill.type === "radial") return gradFillXml({...fill, stops: fill.stops.map(st => ({...st, color: opaque(st.color)}))}, deck.theme);
  return `<a:solidFill>${colorXml("background", deck.theme)}</a:solidFill>`;  // "none": the slide shows the theme background, as in the editor
}

/**
 * Command (adds to the pptxgenjs slide). Run one op from pptx-map.js. An op with a patch gets a numbered marker in its
 * object name so the patch finds it in the slide XML.
 *
 * @param {object} pptx - the pptxgenjs presentation
 * @param {object} slide - pptxgenjs slide
 * @param {object} op
 * @param {{deck: object, patches: Map<number, object>, notes: Set<string>}} run
 * @returns {Promise<void>}
 */
async function runOp(pptx, slide, op, run) {
  const options = {...op.options};
  if (op.patch) {
    const id = run.patches.size + 1;
    run.patches.set(id, op.patch);
    options.objectName = `${options.objectName ?? "Shape"} ${MARK}${id}`;
  }
  switch (op.kind) {
    case "shape":
      if (op.text) slide.addText(op.text, {...options, shape: op.shape});
      else slide.addShape(op.shape, options);
      return;
    case "image": {
      if (!NATIVE_IMAGES.has(op.mime)) options.data = await rasterPicture(options.data, options.w * UNITS_PER_INCH, options.h * UNITS_PER_INCH);
      slide.addImage(options);
      return;
    }
    case "raster": {
      const {el, fill} = op;
      const data = await rasterShapeFill(el, fill, run.deck);
      slide.addImage({data, x: inch(el.x), y: inch(el.y), w: inch(el.w), h: inch(el.h), ...(el.rot ? {rotate: el.rot} : {}), objectName: `${el.name ?? el.geom} fill`});
      return;
    }
    case "table": slide.addTable(op.rows, options); return;
    case "chart": slide.addChart(pptx.ChartType[op.type], op.data, options); return;
    case "note": run.notes.add(op.text); return;
    default: throw new Error(`PPTX export: unknown op "${op.kind}"`);
  }
}

/**
 * Query (lays slides out offscreen). The shrink-to-fit scale the renderer gives each text that does not fit its box, by
 * element id: each slide is drawn once, hidden, and its scales read back, so the file shows the text as the editor does.
 *
 * @param {object} deck
 * @returns {Promise<Map<string, number>>}
 */
async function measureFits(deck) {
  const [{mount, unmount, tick}, {default: SlideView}] = await Promise.all([import("svelte"), import("../lib/render/SlideView.svelte")]);
  const host = document.createElement("div");
  host.style.cssText = "position: fixed; left: -100000px; top: 0; pointer-events: none";  // laid out (so text measures) but off screen
  document.body.append(host);
  const fits = new Map();
  try {
    await document.fonts.ready;
    for (const slide of deck.slides) {
      const view = mount(SlideView, {target: host, props: {deck, slide, width: deck.size.w, mode: "thumb"}});
      await tick();
      await new Promise(requestAnimationFrame);
      for (const node of host.querySelectorAll(".element[data-id] .tb-content")) {
        const scale = node.style.getPropertyValue("--fit");
        if (scale) fits.set(node.closest(".element").dataset.id, Number(scale));
      }
      unmount(view);
    }
  } finally {
    host.remove();
  }
  return fits;
}

/**
 * Query (builds the file in memory; paints fills on offscreen canvases). The deck as a .pptx file, and the notes about
 * what could not be carried over.
 *
 * @param {object} deck
 * @returns {Promise<{blob: Blob, notes: string[]}>}
 */
export async function buildPptx(deck) {
  const [{default: PptxGenJS}, {default: JSZip}] = await Promise.all([import("pptxgenjs"), import("jszip")]);
  const pptx = new PptxGenJS();
  pptx.defineLayout({name: "DECK", width: deck.size.w / UNITS_PER_INCH, height: deck.size.h / UNITS_PER_INCH});
  pptx.layout = "DECK";
  pptx.title = deck.title ?? "";
  pptx.theme = {headFontFace: deck.theme.fonts.heading, bodyFontFace: deck.theme.fonts.body};
  const run = {deck, patches: new Map(), notes: new Set()};
  const edits = [];
  const fits = await measureFits(deck);
  for (const [index, model] of deck.slides.entries()) {
    run.patches = new Map();
    const resolved = resolveSlide(deck, model);
    const slide = pptx.addSlide();
    const background = await setBackground(slide, resolved.background ?? {type: "none"}, deck);
    const ctx = {theme: deck.theme, assets: deck.assets, number: index + 1, count: deck.slides.length, fits};
    for (const el of [...resolved.under.filter(e => !e.placeholder), ...resolved.elements]) {
      for (const op of elementOps(el, ctx)) await runOp(pptx, slide, op, run);
    }
    if (model.notes?.trim()) slide.addNotes(model.notes);
    if (model.hidden) slide.hidden = true;
    if (model.animations?.length) run.notes.add("animations are not exported");
    edits.push({patches: run.patches, background, transition: transitionXml(model)});
  }
  const zip = await JSZip.loadAsync(await pptx.write({outputType: "arraybuffer"}));
  for (const [i, edit] of edits.entries()) {
    const path = `ppt/slides/slide${i + 1}.xml`;
    const file = zip.file(path);
    if (!file) throw new Error(`PPTX export: ${path} is missing from the written file`);
    zip.file(path, patchSlideXml(await file.async("string"), edit));
  }
  const blob = await zip.generateAsync({type: "blob", mimeType: PPTX_MIME, compression: "DEFLATE"});
  return {blob, notes: [...run.notes]};
}

/**
 * Command. Export the deck as a .pptx file: written where the user picks (File System Access API) or downloaded. A
 * toast names the file and anything that could not be carried over.
 *
 * @param {object} deck
 * @returns {Promise<void>}
 */
export async function exportPptx(deck) {
  toast("Exporting presentation…");
  const {blob, notes} = await buildPptx(deck);
  const name = fileNameFor(deck.title).replace(/\.pslides$/, ".pptx");
  if (window.showSaveFilePicker) {
    let handle;
    try { handle = await showSaveFilePicker({suggestedName: name, types: [{description: "Presentation", accept: {[PPTX_MIME]: [".pptx"]}}]}); }
    catch (error) { if (error.name === "AbortError") return; throw error; }
    const writable = await handle.createWritable();
    await writable.write(blob);
    await writable.close();
  } else {
    download(blob, name);
  }
  toast(notes.length ? `Exported ${name} (${notes.join("; ")})` : `Exported ${name}`);
}
