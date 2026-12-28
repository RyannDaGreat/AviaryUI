// Edits and playback data for the tracker's parts (order list, pattern grid, instruments): one undo step per edit in the
// "music" domain, and the chip always gets the cart's music with the muted channels silenced.
import {getCart, touch} from "../../state.svelte.js";
import {checkpoint} from "../../history.js";
import {audio, syncAudio} from "../../sound.js";
import {musicPrefs} from "./prefs.svelte.js";
import {mutePatterns, mutedChannels} from "./tracker.js";

/** Command. Sends the cart's sound data to the chip; with channels muted or soloed, their pattern cells are silenced. */
export function syncMusic() {
  const muted = mutedChannels(musicPrefs.mute, musicPrefs.solo);
  if (!muted.some(Boolean)) { syncAudio(); return; }
  const cart = getCart();
  audio.load({sfx: cart.sfx, instruments: cart.instruments, patterns: mutePatterns(cart.patterns, muted), songs: cart.songs});
}

/**
 * Command. One undo step that changes the cart's music (instruments, patterns, songs); the chip hears it at once.
 *
 * @param {string} label
 * @param {(cart: object) => void} change - mutates the cart's music
 */
export function editMusic(label, change) {
  checkpoint("music", label);
  change(getCart());
  touch("music");
  syncMusic();
}

/** Command. Marks the music changed by a gesture that already made its undo step (checkpoint("music") at its start). */
export function musicChanged() {
  touch("music");
  syncMusic();
}
