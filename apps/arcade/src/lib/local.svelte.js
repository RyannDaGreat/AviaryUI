// "Open SWF": plays a .swf from the user's computer. The bytes stay in memory for the session (nothing is uploaded or stored).
import {openFile} from "./files.js";
import {go} from "./router.svelte.js";

export const local = $state({game: null});

/**
 * Pure function. The catalogue-shaped record of a local file, so the player and info panel treat it like any game.
 *
 * @param {string} name - file name
 * @param {Uint8Array} data - the SWF bytes
 *
 * @example localGame("x.swf", new Uint8Array(3)).title // "x.swf"
 */
export const localGame = (name, data) => ({
  id: "local", title: name, authors: ["Unknown (your file)"], publisher: "", portal: "Your computer", year: new Date().getFullYear(), genre: "Arcade", tags: [],
  description: "A Flash movie you opened from your computer. It is played in Ruffle in this browser tab only; nothing is uploaded.",
  history: "", controls: [], hosts: [], sources: [], licence: "Your own file: the app keeps no copy, and its saves are not stored.",
  ruffle: "works", ruffleNotes: "A single file cannot bring its own assets: a movie that loads other files from the network or from folders will not find them.",
  data, local: true,
});

/** Command. Plays a SWF file (a File from the picker or a drop). Resolves with a status sentence; throws if the file is not a Flash movie. */
export async function playFile(file) {
  const data = new Uint8Array(await file.arrayBuffer());
  const signature = String.fromCharCode(...data.slice(0, 3));
  if (!["FWS", "CWS", "ZWS"].includes(signature)) throw new Error(`${file.name} is not a Flash movie (a .swf file starts with FWS, CWS or ZWS).`);
  local.game = localGame(file.name, data);
  go("open");
  return `Opened ${file.name} (${data.length.toLocaleString()} bytes)`;
}

/** Command. Asks for a .swf and plays it. Resolves with a status sentence, or null when the user cancels. */
export async function openLocal() {
  const file = await openFile([".swf"], "Flash movie");
  return file ? playFile(file) : null;
}
