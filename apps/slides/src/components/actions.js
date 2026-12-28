/**
 * App-level actions shared by bars, menus and shortcuts.
 */
import {app, edit, loadDeck, toast} from "../lib/state/app.svelte.js";
import {DEMOS} from "../lib/demos/index.js";
import {ask} from "../aviary/javascript/ask.svelte.js";
import {showSession} from "../show/player.svelte.js";
import {openMasterView, closeMasterView} from "../design/design-commands.svelte.js";

/**
 * Command. Open a built-in demo deck (replaces the current deck; asks first if it has unsaved changes).
 *
 * @param {string} id - demo id
 */
export async function openDemo(id) {
  const demo = DEMOS.find(item => item.id === id);
  if (!demo) throw new Error(`Unknown demo "${id}"`);
  if (!(await confirmDiscard())) return;
  loadDeck(await demo.build(), `${demo.name}.pslides`);
  toast(`Opened demo: ${demo.name}`);
}

/**
 * Command. Start the full-screen slideshow at a slide.
 *
 * @param {number} index
 * @param {boolean} [presenter] - open presenter view instead
 */
export function startShow(index, presenter = false) {
  app.showStart = index;
  app.editingTextId = null;
  app.view = presenter ? "presenter" : "show";
}

/**
 * Command. If the deck has unsaved changes, ask whether to discard them. Resolves true when it is fine to go on.
 *
 * @returns {Promise<boolean>}
 */
export async function confirmDiscard() {
  if (!app.dirty) return true;
  return (await ask("Unsaved changes", "This deck has unsaved changes. Discard them?", [{value: "cancel", label: "Cancel"}, {value: "discard", label: "Discard"}])) === "discard";
}

/**
 * Command. Rehearse: presenter view from the first slide, recording each slide's time.
 */
export function startRehearsal() {
  showSession.rehearse = true;
  startShow(0, true);
}

/**
 * Command. Reading view: the show from the current slide, inside the window instead of full screen.
 */
export function startReading() {
  if (app.view === "master") closeMasterView();
  app.reading = true;
  startShow(app.slideIndex);
}

/**
 * Command. Switch the editing view (normal, sorter or master), entering or leaving master view as needed.
 *
 * @param {"normal"|"sorter"|"master"} id
 */
export function setView(id) {
  if (id === app.view) return;
  if (id === "master") { openMasterView(); return; }
  if (app.view === "master") closeMasterView();
  app.view = id;
}

/**
 * Pure function. The deck's show options with defaults filled in.
 *
 * @param {object} deck
 * @returns {{loop: boolean, slideNumbers: boolean}}
 *
 * @example showOptions({show: {loop: true}}) // {loop: true, slideNumbers: false}
 */
export function showOptions(deck) {
  return {loop: false, slideNumbers: false, ...deck.show};
}

/**
 * Command. Flip one of the deck's show options (one undo step).
 *
 * @param {"loop"|"slideNumbers"} key
 * @param {string} label - undo label
 */
export function toggleShowOption(key, label) {
  edit(label, deck => { deck.show = {...showOptions(deck), [key]: !showOptions(deck)[key]}; });
}
