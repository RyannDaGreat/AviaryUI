// The one sound chip of the app, shared by the running cart and the editors' previews. Browsers allow audio only after a
// user gesture, so it starts on the first pointer or key press anywhere (calls made earlier are remembered by Audio).
import {Audio} from "./machine/audio/audio.js";
import {getCart} from "./state.svelte.js";

export const audio = new Audio();

/** Command. Starts the AudioContext (idempotent); call from a gesture handler. */
export const ensureAudio = () => audio.start();

/** Command. Sends the current cart's sound data to the chip (after an SFX or music edit, before a preview). */
export function syncAudio() {
  const cart = getCart();
  audio.load({sfx: cart.sfx, instruments: cart.instruments, patterns: cart.patterns, songs: cart.songs});
}

if (typeof window !== "undefined") {
  const unlock = () => { ensureAudio(); removeEventListener("pointerdown", unlock, true); removeEventListener("keydown", unlock, true); };
  addEventListener("pointerdown", unlock, true);
  addEventListener("keydown", unlock, true);
}
