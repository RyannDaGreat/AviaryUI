/**
 * Model file loader: dispatches on the file extension. Result is always a list of printable objects.
 */
import {parseStl} from "./stl.js";
import {parseObj} from "./obj.js";
import {parseThreeMf} from "./threemf.js";

/** Extensions loadModelFile understands (lower case, with dot). */
export const MODEL_EXTENSIONS = [".stl", ".obj", ".3mf"];

/**
 * Pure function. File name without directory and extension.
 * @param {string} fileName
 * @returns {string}
 * @example baseName("C:\\models\\gear.v2.STL") // "gear.v2"
 */
export const baseName = fileName => fileName.split(/[\\/]/).pop().replace(/\.[^.]*$/, "");

/**
 * Pure function. Lower-case extension with the dot, or "" if none.
 * @param {string} fileName
 * @returns {string}
 * @example extensionOf("a/b/Cube.STL") // ".stl"
 */
export const extensionOf = fileName => (/\.[^./\\]+$/.exec(fileName) || [""])[0].toLowerCase();

/**
 * Pure function. Loads a model file (STL binary/ASCII, OBJ, 3MF). Throws on an unsupported extension or a malformed file.
 * @param {string} fileName used for the extension and the default object name
 * @param {ArrayBuffer} buffer file bytes
 * @returns {{name: string, triangles: Float32Array}[]} STL and OBJ give one object, 3MF gives one per build item
 * @example loadModelFile("cube.stl", writeStl(tri))[0].name // "cube"
 */
export function loadModelFile(fileName, buffer) {
  const ext = extensionOf(fileName);
  const name = baseName(fileName);
  switch (ext) {
    case ".stl": return [{name, triangles: parseStl(buffer)}];
    case ".obj": return [{name, triangles: parseObj(new TextDecoder().decode(buffer))}];
    case ".3mf": return parseThreeMf(buffer);
    default: throw new Error(`Unsupported model file type "${ext}" (supported: ${MODEL_EXTENSIONS.join(", ")})`);
  }
}
