/**
 * Predicates over the command context (see registry.svelte.js), shared by the command lists. A predicate answers one
 * question about where the user is: which view, what is selected, whether text is being typed.
 */

/** Query. A slide or the sorter is shown (not a master, not a show). @param {object} c - the context */
export const onSlides = c => c.view === "normal" || c.view === "sorter";
/** Query. Any editing view: slides, sorter or slide master. */
export const inEditView = c => c.view === "normal" || c.view === "sorter" || c.view === "master";
/** Query. The normal slide view. */
export const slideView = c => c.view === "normal";
/** Query. A slide or the master is on the canvas and no text is being typed: the canvas's own commands apply. */
export const onCanvas = c => c.canvas && !c.editingText;
/** Query. On the canvas with something selected. */
export const hasSelection = c => onCanvas(c) && c.selected > 0;
/** Query. On the canvas, something selected, not cropping: the selection can be changed. */
export const editable = c => hasSelection(c) && !c.cropping;
/** Query. The keyboard focus is not in the slide or master list (keys there belong to the list). */
export const notInList = c => c.focus !== "rail";
/** Query. The slide show runs. */
export const showing = c => c.showing;
/** Query. A show is not running. */
export const notShowing = c => !c.showing && c.view !== "presenter";

/**
 * Pure function. A hint that shows only where a condition holds.
 *
 * @param {(c: object) => boolean} condition
 * @param {string} text
 * @returns {(c: object) => string|false}
 * @example when(c => c.selected > 0, "Delete")({selected: 1}) // "Delete"
 * @example when(c => c.selected > 0, "Delete")({selected: 0}) // false
 */
export const when = (condition, text) => c => condition(c) ? text : false;

/**
 * Pure function. A command id piece from words: lower case, dashes between runs of other characters.
 *
 * @param {string} text
 * @returns {string}
 * @example slug("Title and Content") // "title-and-content"
 * @example slug("Q&A, 2 columns") // "q-a-2-columns"
 */
export const slug = text => text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
