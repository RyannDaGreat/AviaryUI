/*
  Saving and loading table files. Uses the File System Access API where the browser has it (secure contexts only), and
  otherwise a download link and a file input, so it also works over plain http and in every browser.
  A table file is JSON: .pinball.json
*/
import {normalizeTable, validateTable} from "./table.js";

export const FILE_EXTENSION = ".pinball.json";
const PICKER_TYPES = [{description: "Penguin Pinball table", accept: {"application/json": [".json"]}}];

/** Query. Whether the real file pickers exist here (they need https or localhost). */
export const hasFilePickers = () => typeof window.showSaveFilePicker === "function" && window.isSecureContext;

/**
 * Pure function. A safe file name for a table name.
 * @example fileNameFor("Orbit Station!") // "orbit-station.pinball.json"
 * @example fileNameFor("") // "table.pinball.json"
 */
export const fileNameFor = name => `${name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "table"}${FILE_EXTENSION}`;

/**
 * Command. Saves a table to the user's computer.
 * @returns {Promise<string>} how it was saved: the file name picked, or "downloaded"
 */
export async function saveTable(table) {
  const text = JSON.stringify(table, null, 1);
  const name = fileNameFor(table.name);
  if (hasFilePickers()) {
    const handle = await window.showSaveFilePicker({suggestedName: name, types: PICKER_TYPES});
    const writable = await handle.createWritable();
    await writable.write(text);
    await writable.close();
    return handle.name;
  }
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([text], {type: "application/json"}));
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(link.href);
  return "downloaded";
}

/**
 * Command. Asks for a table file and returns it normalised. Rejects (with a readable message) for a broken file.
 * @returns {Promise<object>} a normalised table
 */
export async function openTable() {
  const text = hasFilePickers() ? await openWithPicker() : await openWithInput();
  return parseTable(text);
}

/** Command. The picker route. */
async function openWithPicker() {
  const [handle] = await window.showOpenFilePicker({types: PICKER_TYPES});
  return (await handle.getFile()).text();
}

/** Command. The file-input route: a hidden input is clicked and its file read. A cancelled dialog never resolves, so no promise is left hanging on it. */
function openWithInput() {
  return new Promise((resolve, reject) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json,application/json";
    input.onchange = () => (input.files[0] ? input.files[0].text().then(resolve, reject) : reject(new Error("No file chosen")));
    input.click();
  });
}

/**
 * Pure function. Table text to a normalised, checked table. Throws Error with a plain message.
 * @example parseTable('{"format": "penguin-pinball", "name": "X", "parts": []}').name // "X"
 * @example parseTable('{"name": "X"}') // throws "This file is not a Penguin Pinball table: it has no list of parts."
 */
export function parseTable(text) {
  let raw;
  try { raw = JSON.parse(text); } catch (error) { throw new Error(`The file is not valid JSON (${error.message})`); }
  if (raw === null || typeof raw !== "object" || !Array.isArray(raw.parts)) throw new Error("This file is not a Penguin Pinball table: it has no list of parts.");
  return normalizeTable(raw);
}

/**
 * Pure function. Problems that stop a table from playing (as readable strings; empty list: fine).
 * @example playProblems(parseTable('{"parts": []}')).length > 0 // true
 */
export const playProblems = table => validateTable(table);
