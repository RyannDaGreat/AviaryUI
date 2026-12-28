/**
 * The File actions: what each File command does. The commands themselves (labels, shortcuts) are in commands/file.js; the
 * File menu, the palette and the keyboard all run those.
 */
import {app, loadDeck} from "../lib/state/app.svelte.js";
import {newDeck} from "../lib/model/deck.js";
import {confirmDiscard} from "../components/actions.js";
import {saveDeck, openDeck} from "./files.svelte.js";
import {insertImagesFromComputer} from "./assets.js";

export const FILE_ACTIONS = {
  new: async () => { if (await confirmDiscard()) loadDeck(newDeck(app.deck.theme.id)); },
  open: async () => { if (await confirmDiscard()) await openDeck(); },
  save: () => saveDeck(false),
  saveAs: () => saveDeck(true),
  images: () => insertImagesFromComputer(),
  pptx: async () => (await import("./pptx.js")).exportPptx(app.deck),
  pdf: async () => (await import("./print.js")).printDeck(),
};
