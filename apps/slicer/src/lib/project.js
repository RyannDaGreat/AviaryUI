/**
 * Project files: the whole session (models with their placement, settings, profiles in use) as one zip, extension `.penguin`.
 * Layout: project.json + models/<n>.stl (binary STL of each model's local geometry).
 */
import {zipSync, unzipSync, strToU8, strFromU8} from "fflate";
import {parseStl, writeStl} from "../formats/stl.js";
import {newId} from "./placement.js";

export const PROJECT_FORMAT = "penguin-slicer-project";
const PROJECT_VERSION = 1;
export const PROJECT_EXTENSION = ".penguin";

/**
 * Pure function. Serialises a project.
 * @param {{models: object[], values: object, active: object, userProfiles: object[]}} state
 * @returns {Uint8Array} zip bytes
 * @example unzipSync(buildProject({models: [], values: {}, active: {}, userProfiles: []}))["project.json"].length > 0 // true
 */
export function buildProject({models, values, active, userProfiles}) {
  const files = {};
  const meta = models.map((model, i) => {
    const file = `models/${i}.stl`;
    files[file] = new Uint8Array(writeStl(model.tri));
    return {name: model.name, file, pos: model.pos, quat: model.quat, scale: model.scale};
  });
  files["project.json"] = strToU8(JSON.stringify({format: PROJECT_FORMAT, version: PROJECT_VERSION, models: meta, values, active, userProfiles}, null, 1));
  return zipSync(files);
}

/**
 * Pure function. Reads a project; throws a readable Error when the file is not a Penguin Slicer project.
 * @param {ArrayBuffer} buffer
 * @returns {{models: object[], values: object, active: object, userProfiles: object[]}}
 */
export function readProject(buffer) {
  const files = unzipSync(new Uint8Array(buffer));
  if (!files["project.json"]) throw new Error("This file is not a Penguin Slicer project (no project.json).");
  const project = JSON.parse(strFromU8(files["project.json"]));
  if (project.format !== PROJECT_FORMAT) throw new Error("This file is not a Penguin Slicer project.");
  if (project.version > PROJECT_VERSION) throw new Error(`Project version ${project.version} is newer than this app (${PROJECT_VERSION}).`);
  const models = project.models.map(entry => {
    const bytes = files[entry.file];
    if (!bytes) throw new Error(`Project is missing ${entry.file}.`);
    const tri = parseStl(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
    return {id: newId(), name: entry.name, tri, pos: entry.pos, quat: entry.quat, scale: entry.scale};
  });
  return {models, values: project.values, active: project.active, userProfiles: project.userProfiles ?? []};
}
