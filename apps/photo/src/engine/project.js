// The layered project file (.penguinphoto): a zip holding project.json (the layer tree, settings, selection) and one PNG
// per layer, mask and saved selection. Plain zip, so any archive tool can open it and pull the layers out.
import {zipSync, unzipSync, strToU8, strFromU8} from "fflate";
import {Surface} from "./surface.js";
import {Mask} from "./mask.js";
import {reserveIds} from "./doc.js";
import {canvasBlob, fileToCanvas} from "./io.js";

/** The `format` and `version` project.json carries; a file with another format is refused. */
export const PROJECT_FORMAT = "penguin-photo";
export const PROJECT_VERSION = 1;

/** Command (async, encodes PNGs). A surface or mask as a PNG file's bytes. */
async function pngBytes(canvas) {
  return new Uint8Array(await (await canvasBlob(canvas, "image/png")).arrayBuffer());
}

/**
 * Command (async). Serialize a document to project file bytes.
 *
 * @param {object} doc - The editor's document
 * @returns {Promise<Uint8Array>}
 */
export async function saveProject(doc) {
  const files = {};
  const jobs = [];
  const store = (path, canvas) => { jobs.push(pngBytes(canvas).then(bytes => { files[path] = [bytes, {level: 0}]; })); return path; };  // PNG is already compressed
  const encodeNode = node => {
    const {surface, mask, children, ...rest} = node;
    const out = {...rest};
    if (surface) out.surface = {file: store(`layers/${node.id}.png`, surface.canvas), x: surface.x, y: surface.y};
    if (mask) out.mask = {file: store(`masks/${node.id}.png`, mask.canvas), x: mask.x, y: mask.y};
    if (children) out.children = children.map(encodeNode);
    return out;
  };
  const project = {
    format: PROJECT_FORMAT, version: PROJECT_VERSION, name: doc.name, width: doc.width, height: doc.height, activeId: doc.activeId,
    layers: doc.layers.map(encodeNode),
    selection: doc.selection ? store("selection.png", doc.selection.canvas()) : null,
    channels: doc.channels.map(channel => ({id: channel.id, name: channel.name, file: store(`channels/${channel.id}.png`, channel.mask.canvas())})),
  };
  await Promise.all(jobs);
  files["project.json"] = strToU8(JSON.stringify(project));
  return zipSync(files);
}

/**
 * Command (async). Read a project file's bytes into a document. Throws an Error that says what is wrong with a file that
 * is not a Penguin Photo project.
 *
 * @param {Uint8Array} bytes
 * @returns {Promise<object>}
 */
export async function loadProject(bytes) {
  let files;
  try { files = unzipSync(bytes); } catch (error) { throw new Error(`This is not a Penguin Photo project: ${error.message}`); }  // a wrong file is an expected mistake; say what it was
  if (!files["project.json"]) throw new Error("This is not a Penguin Photo project: it has no project.json.");
  const project = JSON.parse(strFromU8(files["project.json"]));
  if (project.format !== PROJECT_FORMAT) throw new Error(`This is not a Penguin Photo project (format “${project.format}”).`);
  if (project.version > PROJECT_VERSION) throw new Error(`This project was saved by a newer version (${project.version}); this one reads up to ${PROJECT_VERSION}.`);
  const canvases = new Map();
  const load = async path => {
    if (!files[path]) throw new Error(`The project is missing ${path}.`);
    if (!canvases.has(path)) canvases.set(path, await fileToCanvas(new Blob([files[path]], {type: "image/png"}), path));
    return canvases.get(path);
  };
  const decodeNode = async node => {
    const out = {...node};
    if (node.surface) out.surface = Surface.fromImage(await load(node.surface.file), node.surface.x, node.surface.y);
    if (node.mask) out.mask = Surface.fromImage(await load(node.mask.file), node.mask.x, node.mask.y);
    if (node.children) out.children = await Promise.all(node.children.map(decodeNode));
    return out;
  };
  const maskFrom = async path => Mask.fromCanvasAlpha(await load(path));
  const layers = await Promise.all(project.layers.map(decodeNode));
  reserveIds(layers);
  reserveIds(project.channels.map(channel => ({id: channel.id})));
  return {
    name: project.name, width: project.width, height: project.height, layers, activeId: project.activeId,
    selection: project.selection ? await maskFrom(project.selection) : null,
    channels: await Promise.all(project.channels.map(async channel => ({id: channel.id, name: channel.name, mask: await maskFrom(channel.file)}))),
  };
}

