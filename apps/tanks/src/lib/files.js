/**
 * Saving and loading files on the user's computer. The File System Access API (a save or open dialog) exists only in
 * secure contexts (https or localhost) in some browsers; everywhere else a download link and a file input do the same job,
 * so this also works on a plain http:// page.
 */

/**
 * Command. Saves text as a file: a save dialog where the browser has one, otherwise a download.
 *
 * @param {string} name - suggested file name, e.g. "match.penguin.json"
 * @param {string} text - file contents
 * @returns {Promise<"saved"|"downloaded"|"cancelled">}
 */
export async function saveTextFile(name, text) {
  if (window.showSaveFilePicker) {
    let handle;
    try { handle = await window.showSaveFilePicker({suggestedName: name, types: [{description: "Penguin Artillery file", accept: {"application/json": [".json"]}}]}); }
    catch (error) { if (error.name === "AbortError") return "cancelled"; throw error; }
    const writable = await handle.createWritable();
    await writable.write(text); await writable.close();
    return "saved";
  }
  const url = URL.createObjectURL(new Blob([text], {type: "application/json"})), link = document.createElement("a");
  link.href = url; link.download = name; document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return "downloaded";
}

/**
 * Command. Asks the user for a file and returns its text: an open dialog where the browser has one, otherwise a file input.
 *
 * @returns {Promise<{name:string, text:string}|null>} null when the user cancels
 */
export async function loadTextFile() {
  if (window.showOpenFilePicker) {
    let handles;
    try { handles = await window.showOpenFilePicker({types: [{description: "Penguin Artillery file", accept: {"application/json": [".json"]}}]}); }
    catch (error) { if (error.name === "AbortError") return null; throw error; }
    const file = await handles[0].getFile();
    return {name: file.name, text: await file.text()};
  }
  return new Promise((resolve, reject) => {
    const input = document.createElement("input");
    input.type = "file"; input.accept = ".json,application/json";
    input.addEventListener("change", async () => {
      const file = input.files[0];
      if (!file) { resolve(null); return; }
      try { resolve({name: file.name, text: await file.text()}); } catch (error) { reject(error); }
    });
    input.addEventListener("cancel", () => resolve(null));
    input.click();
  });
}

/**
 * Pure function. Parses a saved file and checks what kind it is.
 *
 * @param {string} text
 * @param {"match"|"setup"} kind
 * @returns {object} the payload (a game snapshot, or a config)
 * @throws {Error} with a readable message for a file of the wrong kind, or one with no content
 *
 * @example parseSaved('{"kind":"penguin-artillery-setup","version":1,"cfg":{"rounds":2}}', "setup").rounds // 2
 */
export function parseSaved(text, kind) {
  let data;
  try { data = JSON.parse(text); } catch { throw new Error("That file is not a Penguin Artillery file (it is not valid JSON)."); }
  const found = data?.kind;
  if (typeof found !== "string" || !found.startsWith("penguin-artillery-")) throw new Error("That file is not a Penguin Artillery file.");
  if (found !== "penguin-artillery-" + kind) throw new Error(`That file is a ${found.replace("penguin-artillery-", "")}, not a ${kind}.`);
  const payload = kind === "match" ? data.snapshot : data.cfg;
  if (!payload || typeof payload !== "object") throw new Error(`That ${kind} file is empty or damaged.`);
  return payload;
}

/** Pure function. The text of a saved file. @example JSON.parse(wrapSaved("setup", {rounds: 3})).kind // "penguin-artillery-setup" */
export function wrapSaved(kind, payload) {
  return JSON.stringify({kind: "penguin-artillery-" + kind, version: 1, [kind === "match" ? "snapshot" : "cfg"]: payload});
}
