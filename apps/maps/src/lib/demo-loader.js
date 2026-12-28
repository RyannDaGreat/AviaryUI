/*
  Opens one of the built-in demo projects.
*/
import {demos} from "../demos/index.js";
import {app} from "./state.svelte.js";
import {confirmDiscard, showProject, showError} from "./project-files.js";
import {say} from "./actions.js";

/**
 * Command. Opens a demo by id (asks first if the current map has unsaved changes).
 * @param {string} id demo id from demos/index.js
 */
export async function openDemo(id) {
  const demo = demos.find(entry => entry.id === id);
  if (!demo) throw new Error(`Unknown demo: ${id}`);
  if (!await confirmDiscard()) return;
  say(`Opening ${demo.name}…`);
  try {
    showProject(await demo.load());
    say(demo.description);
  } catch (error) {
    app.message = "";
    await showError(`Cannot open the demo ${demo.name}`, error);
  }
}
