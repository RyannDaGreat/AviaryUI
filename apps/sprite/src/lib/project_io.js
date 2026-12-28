/**
 * Project-level commands that touch files or replace the whole document: new, open, save, demos, image import and the
 * three exports (PNG, sprite sheet with JSON, animated GIF). Errors are shown in a dialog and logged, never swallowed.
 */
import {zipSync} from "fflate";
import {ask} from "../aviary/javascript/ask.svelte.js";
import {ed, ui} from "./app.svelte.js";
import {DEFAULT_PALETTE, celKey} from "./doc.svelte.js";
import {flattenFrame} from "./composite.js";
import {demoById} from "../demos/index.js";
import {serializeProject, parseProject} from "./io/project_file.js";
import {saveFile, openFile, blobFromPixels, pixelsFromImageFile} from "./io/files.js";
import {encodePng} from "./io/png.js";
import {buildSheet, sheetJson, scalePixels} from "./io/sheet.js";
import {encodeGif} from "./io/gif.js";
import {paletteFromPixels} from "./io/palette_formats.js";

const PROJECT_EXTENSION = ".penguin-sprite.json";
const PROJECT_TYPES = {"application/json": [".json"]};
const IMAGE_TYPES = {"image/*": [".png", ".gif", ".jpg", ".jpeg", ".webp", ".bmp"]};
export const FRAME_DURATION_MS = 100;  // a new frame lasts 100 ms: 10 frames per second

/**
 * Pure function. A blank project: one empty layer, one frame, the default palette.
 *
 * @param {number} width @param {number} height @param {string} [name]
 * @returns {object} ProjectData (see composite.js)
 *
 * @example blankProject(16, 8).width // 16
 */
export function blankProject(width, height, name = "Untitled") {
  return {name, width, height, palette: [...DEFAULT_PALETTE], layers: [{name: "Layer 1", kind: "pixels", visible: true, opacity: 1}],
    frames: [{duration: FRAME_DURATION_MS}], tags: [], cels: {}, tileset: null};
}

/**
 * Command. Show an error to the user in a dialog and log it. Used by every command that can fail on user data.
 *
 * @param {string} what - what was being done, e.g. "open the file"
 * @param {unknown} error
 */
export async function report(what, error) {
  console.error(`Could not ${what}:`, error);
  await ask("Something went wrong", `Could not ${what}.\n${error?.message ?? error}`, [{value: "ok", label: "OK"}]);
}

/** Command. Wrap a command so that a failure is reported in a dialog. */
export const guarded = (what, fn) => async (...args) => {
  try {
    return await fn(...args);
  } catch (error) {
    await report(what, error);
  }
};

/** Command. Ask before throwing away unsaved work; true when it is fine to go on. */
export async function confirmDiscard() {
  if (!ed.doc.dirty) return true;
  const answer = await ask("Unsaved changes", `"${ed.doc.name}" has changes that are not saved.`, [{value: "cancel", label: "Cancel"}, {value: "discard", label: "Discard changes"}]);
  return answer === "discard";
}

/** Command. Replace the document with ProjectData (after the unsaved-work question). */
export async function openProjectData(data, handle = null) {
  if (!(await confirmDiscard())) return false;
  ed.open(data);
  ui.handle = handle;
  ed.say(`Opened ${data.name}`);
  return true;
}

/** Command. Start a blank sprite. */
export const newProject = (width, height) => openProjectData(blankProject(width, height));

/** Command. Open a demo by id. */
export const openDemo = guarded("open the demo", id => openProjectData(demoById(id).build()));

/** Command. Load a project from a file (the open dialog, or a file dropped on the page). */
const openProjectFile = async (file, handle = null) => openProjectData(parseProject(await file.text()), handle);

/** Command. Show the open dialog and load a project file. */
export const openProject = guarded("open the project", async () => {
  const picked = await openFile({description: "Penguin Sprite project", accept: PROJECT_TYPES});
  if (picked) await openProjectFile(picked.file, picked.handle);
});

/** Command. Save the project; `saveAs` always asks where. A project opened from or saved to a file saves over it. */
export const saveProject = guarded("save the project", async (saveAs = false) => {
  ed.commitFloating();
  const text = serializeProject(ed.doc.toData());
  const result = await saveFile(new Blob([text], {type: "application/json"}), {
    suggestedName: `${ed.doc.name}${PROJECT_EXTENSION}`, description: "Penguin Sprite project", mime: "application/json", extensions: [".json"],
    handle: saveAs ? null : ui.handle,
  });
  if (!result) return;
  if (result !== true) ui.handle = result;
  ed.doc.dirty = false;
  ed.say(result === true ? "Downloaded the project file" : "Saved");
});

/** Query. The frame numbers an export covers: "current", "all", or a tag id. */
export function framesFor(which) {
  if (which === "current") return [ed.frame];
  if (which === "all") return ed.doc.frames.map((_, i) => i);
  const tag = ed.doc.tags.find(t => t.id === Number(which));
  if (!tag) throw new Error("That tag no longer exists");
  return Array.from({length: tag.to - tag.from + 1}, (_, i) => tag.from + i);
}

/** Query (commits a floating move first). The document as ProjectData for exporting. */
function exportData() {
  ed.commitFloating();
  return ed.doc.toData();
}

/**
 * Command. Export PNG: one frame, or every chosen frame as a ZIP of numbered PNGs.
 *
 * @param {{which: string, scale: number}} options - which: "current", "all" or a tag id; scale: whole number >= 1
 */
export const exportPng = guarded("export the PNG", async ({which, scale}) => {
  const project = exportData(), frames = framesFor(which), {width, height, name} = project;
  const png = frame => encodePng(scalePixels(flattenFrame(project, frame), width, height, scale), width * scale, height * scale);
  if (frames.length === 1) {
    const saved = await saveFile(new Blob([png(frames[0])], {type: "image/png"}), {suggestedName: `${name}.png`, description: "PNG image", mime: "image/png", extensions: [".png"]});
    return exported(saved, `${name}.png`);
  }
  const files = Object.fromEntries(frames.map(frame => [`${name}_${String(frame).padStart(3, "0")}.png`, png(frame)]));
  const saved = await saveFile(new Blob([zipSync(files)], {type: "application/zip"}), {suggestedName: `${name}_frames.zip`, description: "ZIP archive", mime: "application/zip", extensions: [".zip"]});
  return exported(saved, `${name}_frames.zip`);
});

/**
 * Command. Say "Exported <what>" in the status bar when the file was saved or downloaded.
 *
 * @param {boolean|object} saved - the result of saveFile: false when the person cancelled
 * @param {string} what - file name(s) for the message
 * @returns {boolean} true when exported
 */
const exported = (saved, what) => {
  if (!saved) return false;
  ed.say(`Exported ${what}`);
  return true;
};

/**
 * Command. Export a sprite sheet PNG and, when `json`, its description file (Aseprite-style array JSON).
 *
 * @param {{which: string, layout: string, columns?: number, padding: number, border: number, scale: number, json: boolean}} options
 */
export const exportSheet = guarded("export the sprite sheet", async ({which, json, ...options}) => {
  const project = exportData(), frames = framesFor(which);
  const sheet = buildSheet(project, frames, options);
  const saved = await saveFile(await blobFromPixels(sheet.pixels, sheet.width, sheet.height), {suggestedName: `${project.name}_sheet.png`, description: "PNG image", mime: "image/png", extensions: [".png"]});
  if (!json || !saved) return exported(saved, `${project.name}_sheet.png`);
  const text = JSON.stringify(sheetJson(project, frames, sheet.layout, {imageName: `${project.name}_sheet.png`, scale: options.scale}), null, 2);
  const savedJson = await saveFile(new Blob([text], {type: "application/json"}), {suggestedName: `${project.name}_sheet.json`, description: "Sheet description", mime: "application/json", extensions: [".json"]});
  return exported(savedJson, `${project.name}_sheet.png and .json`);
});

/**
 * Command. Export an animated GIF of the chosen frames, with each frame's duration.
 *
 * @param {{which: string, scale: number, loop: boolean}} options
 */
export const exportGif = guarded("export the GIF", async ({which, scale, loop}) => {
  const project = exportData(), frames = framesFor(which);
  const bytes = encodeGif(frames.map(frame => ({pixels: flattenFrame(project, frame), duration: project.frames[frame].duration})), project.width, project.height, {scale, loop});
  const saved = await saveFile(new Blob([bytes], {type: "image/gif"}), {suggestedName: `${project.name}.gif`, description: "GIF animation", mime: "image/gif", extensions: [".gif"]});
  return exported(saved, `${project.name}.gif`);
});

/**
 * Command. Import an image file (PNG or other): as a new sprite, or as a new layer on the current frame (cropped to the
 * canvas). A new sprite takes the image's colours as its palette when the image has at most 256 of them.
 */
const importImageFile = async file => {
  const {width, height, pixels} = await pixelsFromImageFile(file);
  const name = file.name.replace(/\.[^.]*$/, "");
  const how = await ask("Import image", `${file.name} is ${width} by ${height} pixels.`, [{value: "cancel", label: "Cancel"}, {value: "layer", label: "New layer"}, {value: "sprite", label: "New sprite"}]);
  if (how === "sprite") {
    const colors = paletteFromPixels(pixels);
    await openProjectData({...blankProject(width, height, name), palette: colors.length && colors.length <= 256 ? colors : [...DEFAULT_PALETTE], cels: {"0:0": pixels}});
  } else if (how === "layer") {
    importAsLayer(pixels, width, height, name);
  }
};

/** Command. Show the open dialog and import an image. */
export const importImage = guarded("import the image", async () => {
  const picked = await openFile({description: "Image", accept: IMAGE_TYPES});
  if (picked) await importImageFile(picked.file);
});

/** Command. A file dropped on the page: a project file opens, an image imports. */
export const openDropped = guarded("open the dropped file", async file => {
  if (/\.json$/i.test(file.name)) await openProjectFile(file);
  else await importImageFile(file);
});

/** Command (undoable). Put image pixels on a new layer of the current frame, at the top-left, cropped to the canvas. */
export function importAsLayer(pixels, width, height, name) {
  const doc = ed.doc, {width: W, height: H} = doc;
  const cel = new Uint32Array(W * H);
  for (let y = 0; y < Math.min(H, height); y++) cel.set(pixels.subarray(y * width, y * width + Math.min(W, width)), y * W);
  const id = doc.addLayer("pixels", doc.layers.length - 1, name);  // one undo step for the layer, one for its pixels
  ed.layerId = id;
  doc.replaceBuffers("Import image", [{key: celKey(id, ed.frameObj.id), data: cel}]);
}
