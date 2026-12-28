// App state shared by the shell and the editors. The cart itself is a plain (non-reactive) object that editors mutate in
// place; each edit bumps a revision counter in `rev`, which is what views react to. Undo snapshots live in history.js.
import {newCart} from "./machine/cart.js";

export const TABS = [
  {id: "code", label: "Code", icon: "mdi:code-braces", key: "1"},
  {id: "sprites", label: "Sprites", icon: "mdi:grid", key: "2"},
  {id: "map", label: "Map", icon: "mdi:map-outline", key: "3"},
  {id: "sfx", label: "SFX", icon: "mdi:waveform", key: "4"},
  {id: "music", label: "Music", icon: "mdi:music-note-eighth", key: "5"},
];

/** Domains a cart edit can touch; each has a revision counter and an undo snapshot (history.js). */
export const DOMAINS = ["code", "gfx", "map", "sfx", "music", "meta"];

export const app = $state({
  tab: "code",
  fileName: "untitled.floe.png",
  dirty: false,
  rev: Object.fromEntries(DOMAINS.map(domain => [domain, 0])),
  cartRev: 0,  // bumps when a whole new cart is loaded (editors reset their selection, scroll and zoom)
  selectedSprite: 1,  // shared by the sprite and map editors
  selectedSfx: 0,
  selectedPattern: 0,
  selectedSong: 0,
  selectedInstrument: 0,
  historyRev: 0,
  gotoLine: null,  // {line, at}: the code editor scrolls to and selects this line (set by the console)  // bumps on every checkpoint, undo and redo (the undo and redo buttons enable from it)
});

let cart = newCart();

/** Query. The current cart (plain object; mutate it, then call touch()). */
export const getCart = () => cart;

/** Command. Marks a domain as changed: views redraw, the title shows unsaved changes, and a running game can pick it up. */
export function touch(domain) {
  if (!(domain in app.rev)) throw new Error(`Unknown cart domain "${domain}"`);
  app.rev[domain]++;
  app.dirty = true;
}

/** Command. Replaces the whole cart (open, new, demo); clears dirty. */
export function setCart(next, fileName) {
  cart = next;
  app.fileName = fileName;
  app.dirty = false;
  app.selectedSprite = 1; app.selectedSfx = 0; app.selectedPattern = 0; app.selectedSong = 0; app.selectedInstrument = 0;
  for (const domain of DOMAINS) app.rev[domain]++;
  app.cartRev++;
}
