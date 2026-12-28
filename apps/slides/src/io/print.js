/**
 * Export PDF / print: shows every visible slide as a print page (PrintView), opens the browser's print dialog (where
 * "Save as PDF" makes the PDF), then returns to the editor.
 */
import {app} from "../lib/state/app.svelte.js";

/** Command. Print the deck (one slide per page). */
export function printDeck() {
  app.editingTextId = null;
  app.printReturn = app.view;
  app.view = "print";
}
