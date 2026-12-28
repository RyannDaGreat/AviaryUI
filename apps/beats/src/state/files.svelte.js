/**
 * Saving to and loading from the user's computer. Uses the File System Access API where the browser has it (save in
 * place, pick files), and falls back to a download link and a file input elsewhere (plain http, other browsers).
 */
import {app, openProject, edit} from "./app.svelte.js";
import {engine} from "../audio/engine.js";
import {FILE_EXTENSION, createChannel, uid, PALETTE} from "../model/project.js";
import {soloCount} from "../model/solo.js";
import {ask} from "../aviary/javascript/ask.svelte.js";
import {startSinging} from "./channels.svelte.js";

const PROJECT_TYPE = {description: "Penguin Beats project", accept: {"application/json": [FILE_EXTENSION]}};
const WAV_TYPE = {description: "WAV audio", accept: {"audio/wav": [".wav"]}};
const MIDI_TYPE = {description: "MIDI file", accept: {"audio/midi": [".mid", ".midi"]}};
const MIDI_ACCEPT = ".mid,.midi,audio/midi";
const MIDI_NAME = /\.midi?$/i;
const AUDIO_ACCEPT = "audio/*,.wav,.mp3,.ogg,.flac,.m4a";

let projectHandle = null;  // the file the project was opened from or saved to, for Save in place

/** Query. Whether this browser can open native save and open pickers (needs a secure context). */
const hasPickers = () => typeof window.showSaveFilePicker === "function" && window.isSecureContext;

/**
 * Pure function. A file name made safe for every operating system.
 *
 * @example safeName("My song: v2") // "My song- v2"
 */
export function safeName(name) {
  return (name || "Untitled").replace(/[\\/:*?"<>|]+/g, "-").trim() || "Untitled";
}

/**
 * Command. Save a Blob: native picker when available (returns the handle), else a download (returns null).
 * Returns undefined when the user cancels the picker.
 */
async function saveBlob(blob, suggestedName, type, handle = null) {
  if (hasPickers()) {
    try {
      handle ??= await window.showSaveFilePicker({suggestedName, types: [type]});
    } catch (error) {
      if (error.name === "AbortError") return undefined;  // the user closed the picker: nothing to save, nothing failed
      throw error;
    }
    const writable = await handle.createWritable();
    await writable.write(blob);
    await writable.close();
    return handle;
  }
  const url = URL.createObjectURL(blob);
  const link = Object.assign(document.createElement("a"), {href: url, download: suggestedName});
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
  return null;
}

/** Command. Ask for one file: native picker when available, else a file input. Resolves with a File or null (cancelled). */
async function pickFile(type, accept) {
  if (hasPickers() && typeof window.showOpenFilePicker === "function") {
    try {
      const [handle] = await window.showOpenFilePicker({types: [type], multiple: false});
      return {file: await handle.getFile(), handle};
    } catch (error) {
      if (error.name === "AbortError") return null;  // the user closed the picker
      throw error;
    }
  }
  return new Promise(resolve => {
    const input = Object.assign(document.createElement("input"), {type: "file", accept});
    input.addEventListener("change", () => resolve(input.files[0] ? {file: input.files[0], handle: null} : null));
    input.addEventListener("cancel", () => resolve(null));
    input.click();
  });
}

/** Command. Save the project (in place if it has a file handle, unless `asNew`). */
export async function saveProject(asNew = false) {
  const json = JSON.stringify($state.snapshot(app.project));
  const name = `${safeName(app.project.name)}${FILE_EXTENSION}`;
  const handle = await saveBlob(new Blob([json], {type: "application/json"}), name, PROJECT_TYPE, asNew ? null : projectHandle);
  if (handle === undefined) return;
  projectHandle = handle;
  app.fileName = handle?.name ?? name;
  app.dirty = false;
  app.status = `Saved ${app.fileName}`;
}

/** Command. Ask before throwing away unsaved changes; resolves true to go on. */
export async function confirmDiscard() {
  if (!app.dirty) return true;
  return (await ask("Discard changes", "The open project has unsaved changes.", [{value: "cancel", label: "Keep"}, {value: "discard", label: "Discard"}])) === "discard";
}

/** Command. Open a project file (a File) as the open project; `handle` is the file's handle when it came from a picker. */
async function openProjectFrom(file, handle) {
  try {
    openProject(JSON.parse(await file.text()), {fileName: file.name});
  } catch (error) {
    await reportFailure("Cannot open project", error);
  }
  projectHandle = handle;
  app.status = `Opened ${file.name}`;
}

/** Command. Open a project file from the user's computer. Asks first when there are unsaved changes (File > Open and Ctrl+O). */
export async function openProjectFile() {
  if (!(await confirmDiscard())) return;
  const picked = await pickFile(PROJECT_TYPE, `${FILE_EXTENSION},application/json`);
  if (picked) await openProjectFrom(picked.file, picked.handle);
}

/**
 * Command. Show a failure to the user (a dialog and the status bar), then throw it again so it also reaches the console.
 *
 * @param {string} title - dialog title
 * @param {Error} error
 */
async function reportFailure(title, error) {
  app.status = `Error: ${error.message}`;
  await ask(title, error.message, [{value: "ok", label: "OK"}]);
  throw error;
}

/**
 * Command. Replace the open project with the contents of a MIDI file (a File): every track becomes a channel with the
 * nearest built-in sound, the notes go into patterns on the song timeline, tempo and time signature come from the file.
 * Asks before discarding unsaved changes, then shows a short summary. A file that cannot be read shows an error dialog.
 */
export async function openMidiFile(file) {
  const {midiToProject, summaryText} = await import("../model/midiImport.js");
  let converted;
  try {
    converted = midiToProject(await file.arrayBuffer(), file.name);
  } catch (error) {
    await reportFailure("Cannot import MIDI", error);
  }
  if (!(await confirmDiscard())) return;
  forgetFile();
  openProject(converted.project, {mode: "song"});
  const {summary} = converted;
  app.status = `Imported ${file.name}: ${summary.tracks.length} tracks, ${summary.notes} notes, ${summary.bpm} BPM`;
  const choices = [{value: "ok", label: "OK"}, ...(summary.melody ? [{value: "sing", label: `Sing ${summary.melody.name}`}] : [])];
  const answer = await ask("MIDI imported", summaryText(summary, file.name), choices);
  if (answer === "sing") showSinging(summary.melody.channelId);
}

/**
 * Command. The import summary's "Sing" button: select the track's channel and its first pattern, open the piano roll, and
 * ask it to make the channel sing and open the Lyrics panel (PianoRoll.svelte does that part).
 *
 * @param {string} channelId
 */
function showSinging(channelId) {
  const pattern = app.project.patterns.find(each => each.notes[channelId]?.length);
  app.channelId = channelId;
  app.patternId = pattern.id;
  app.dock = "piano";
  startSinging(channelId);
}

/** Command. Pick a MIDI file on the user's computer and import it (see openMidiFile). */
export async function importMidi() {
  const picked = await pickFile(MIDI_TYPE, MIDI_ACCEPT);
  if (picked) await openMidiFile(picked.file);
}

/**
 * Command. Open a file dropped on the window: a MIDI file is imported, a project file is opened. Anything else shows an error.
 *
 * @param {File} file
 */
export async function openDroppedFile(file) {
  if (MIDI_NAME.test(file.name)) return openMidiFile(file);
  if (file.name.endsWith(FILE_EXTENSION)) {
    if (await confirmDiscard()) await openProjectFrom(file, null);
    return;
  }
  await reportFailure("Cannot open file", new Error(`${file.name} is not a MIDI file (.mid, .midi) or a Penguin Beats project (${FILE_EXTENSION}).`));
}

/** Command. Forget the save target (a new project or a demo is not saved over the last file). */
export function forgetFile() { projectHandle = null; }

/** Command. Render the song (or the current pattern in pattern mode) offline and save it as a WAV file. */
export async function exportWav() {
  app.status = "Rendering WAV…";
  await engine.start();
  const blob = await engine.renderWav($state.snapshot(app.project), {mode: app.mode, patternId: app.patternId, tailSeconds: 2});
  const handle = await saveBlob(blob, `${safeName(app.project.name)}.wav`, WAV_TYPE);
  const soloed = soloCount(app.project);  // a render plays what the project plays: solos change the audio, so say so
  app.status = handle === undefined ? "" : `Exported ${safeName(app.project.name)}.wav${soloed ? ` (with ${soloed} solo${soloed === 1 ? "" : "s"} on)` : ""}`;
}

/**
 * Pure function. Base64 text of bytes (for storing a user sample inside the project file).
 *
 * @example bytesToBase64(new Uint8Array([72, 105])) // "SGk="
 */
export function bytesToBase64(bytes) {
  let text = "";
  const CHUNK = 0x8000;  // String.fromCharCode takes its bytes as arguments: large arrays overflow the call stack
  for (let index = 0; index < bytes.length; index += CHUNK) text += String.fromCharCode(...bytes.subarray(index, index + CHUNK));
  return btoa(text);
}

/** Command. Load an audio file as a user sample and add a sampler channel that plays it. */
export async function importSample() {
  const picked = await pickFile({description: "Audio", accept: {"audio/*": [".wav", ".mp3", ".ogg", ".flac", ".m4a"]}}, AUDIO_ACCEPT);
  if (!picked) return;
  const bytes = new Uint8Array(await picked.file.arrayBuffer());
  const id = uid();
  await engine.start();
  await engine.loadUserSample(id, bytes.slice().buffer);
  const name = picked.file.name.replace(/\.[^.]+$/, "");
  app.project.samples[id] = {name, mime: picked.file.type || "audio/wav", data: bytesToBase64(bytes)};
  edit(project => {
    const channel = createChannel(name, "sampler", {sample: `user:${id}`, oneShot: false}, {color: PALETTE[project.channels.length % PALETTE.length]});
    project.channels.push(channel);
    app.channelId = channel.id;
  });
  app.status = `Imported ${picked.file.name}`;
}
