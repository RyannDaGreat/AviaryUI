// File commands for menus, shortcuts and OS file drops: new, open, save, save as, import media.
import {app, commit, loadProject, setStatus} from "../store.svelte.js";
import {newProject} from "../model/project.js";
import {pool, mediaKindOf} from "../engine/media.js";
import {ask} from "../../aviary/javascript/ask.svelte.js";
import {saveFile, openFile, handleOf} from "./files.js";
import {saveProject, openProject, PROJECT_EXTENSION, PROJECT_TYPES} from "./projectFile.js";

export const MEDIA_TYPES = [{description: "Video, audio and images", accept: {"video/*": [], "audio/*": [], "image/*": []}}];

/**
 * Pure function. True for a Penguin Motion project file.
 *
 * @param {{name: string}} file
 * @returns {boolean}
 *
 * @example isProjectFile({name: "Intro.PMOTION"}) // true
 * @example isProjectFile({name: "clip.mp4"}) // false
 */
export const isProjectFile = file => file.name.toLowerCase().endsWith(PROJECT_EXTENSION);

/**
 * Pure function. "1 file" / "3 files".
 *
 * @param {number} count
 * @param {string} noun
 * @returns {string}
 *
 * @example plural(3, "file") // "3 files"
 */
const plural = (count, noun) => `${count} ${noun}${count === 1 ? "" : "s"}`;

/**
 * Command (may open a question). True when the open project may be replaced: it is saved, or the user discards it.
 *
 * @param {string} action - Words for the question, e.g. "Open another project"
 * @returns {Promise<boolean>}
 */
async function mayReplace(action) {
  if (!app.dirty) return true;
  const answer = await ask(action, `"${app.project.name}" has unsaved changes. Discard them?`, [{value: "cancel", label: "Cancel"}, {value: "discard", label: "Discard"}]);
  return answer === "discard";
}

/** Command. Starts an empty project (asks first when there are unsaved changes). */
export async function newProjectCommand() {
  if (!await mayReplace("New project")) return;
  loadProject(newProject());
  setStatus("New project");
}

/**
 * Command. Opens a .pmotion file as the project.
 *
 * @param {File} file
 */
async function openProjectFile(file) {
  if (!await mayReplace("Open project")) return;
  setStatus(`Opening ${file.name}…`);
  const project = await openProject(file);
  loadProject(project, {fileName: file.name, fileHandle: handleOf(file)});
  setStatus(`Opened ${file.name}`);
  await pool.ensure(project);
}

/** Command. Asks for a project file and opens it. */
export async function openProjectCommand() {
  const files = await openFile({types: PROJECT_TYPES});
  if (files) await openProjectFile(files[0]);
}

/**
 * Command. Saves the project: into its file when it has one (Save), else through the save dialog or a download (Save as).
 *
 * @param {boolean} saveAs - Always ask where
 */
export async function saveProjectCommand(saveAs = false) {
  setStatus("Saving…");
  const blob = await saveProject(app.project);
  const suggestedName = app.fileName ?? `${app.project.name}${PROJECT_EXTENSION}`;
  const saved = await saveFile(blob, {suggestedName, types: PROJECT_TYPES, handle: saveAs ? null : app.fileHandle});
  if (!saved) { setStatus(""); return; }  // the user closed the save dialog
  app.fileHandle = saved.handle;
  app.fileName = saved.name;
  app.dirty = false;
  setStatus(saved.handle ? `Saved ${saved.name}` : `Downloaded ${saved.name}`);
}

/** Command. Asks for media files and imports them. */
export async function importMediaCommand() {
  const files = await openFile({types: MEDIA_TYPES, multiple: true});
  if (files) await importFiles(files);
}

/**
 * Pure function. True when a drag carries files from the OS (not an in-app drag of a bin tile).
 *
 * @param {DragEvent} event
 * @returns {boolean}
 *
 * @example carriesFiles({dataTransfer: {types: ["Files"]}}) // true
 * @example carriesFiles({dataTransfer: {types: ["application/x-pmotion"]}}) // false
 */
export const carriesFiles = event => [...(event.dataTransfer?.types ?? [])].includes("Files");

/**
 * Command. Makes OS files dropped anywhere on the page import (a .pmotion opens as the project). Drop targets that take
 * files themselves (the timeline places them where they land) stop the drop's propagation first.
 *
 * @param {EventTarget} target - Usually window
 * @returns {() => void} Removes the listeners (an $effect's cleanup)
 */
export function installFileDrop(target) {
  const over = event => {
    if (!carriesFiles(event)) return;
    event.preventDefault();  // without this the browser opens the file in place of the app
    event.dataTransfer.dropEffect = "copy";
  };
  const drop = event => {
    if (!carriesFiles(event)) return;
    event.preventDefault();
    importFiles([...event.dataTransfer.files]).catch(error => { console.error(error); setStatus(error.message); });
  };
  target.addEventListener("dragover", over);
  target.addEventListener("drop", drop);
  return () => { target.removeEventListener("dragover", over); target.removeEventListener("drop", drop); };
}

/**
 * Command. Imports files from a picker or an OS drop: a .pmotion opens as the project, media files join the project's
 * media (one undo step), anything else is skipped and named in the status line.
 *
 * @param {File[]} files
 * @returns {Promise<object[]>} The added media
 */
export async function importFiles(files) {
  const projectFile = files.find(isProjectFile);
  if (projectFile) await openProjectFile(projectFile);
  const others = files.filter(file => !isProjectFile(file));
  const importable = others.filter(file => mediaKindOf(file.name, file.type));
  const skipped = others.filter(file => !mediaKindOf(file.name, file.type));
  if (importable.length) setStatus(`Importing ${plural(importable.length, "file")}…`);
  const added = await Promise.all(importable.map(file => pool.addFile(file)));
  if (added.length) {
    commit(`Import ${plural(added.length, "file")}`, project => { for (const media of added) project.media[media.id] = media; });
    pool.ensure(app.project);  // decodes sound and images in the background; load errors show in the status line
  }
  const notes = [added.length && `Imported ${plural(added.length, "file")}`, skipped.length && `skipped ${skipped.map(file => file.name).join(", ")} (not media)`];
  if (added.length || skipped.length) setStatus(notes.filter(Boolean).join("; "));
  return added;
}
