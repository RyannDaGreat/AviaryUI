// Settings of the SFX editor and the tracker that outlive the editors (the shell re-creates an editor on every tab
// switch): brushes, octaves, cursors, mutes and the clipboards. Not part of the cart; not saved.
import {CHANNELS} from "../../machine/spec.js";

export const sfxPrefs = $state({
  wave: 0,  // brush wave: pitch painting on a step gives it this wave
  volume: 5,  // brush volume 0-7: pitch painting on a silent step gives it this volume
  effect: 1,  // brush effect: what the effect lane paints
  octave: 4,  // keyboard piano: Z is C of this octave
  cursor: 0,  // keyboard entry step 0-31
  loop: false,  // preview repeats the whole SFX
  clipboard: null,  // a copied SFX object
});

export const musicPrefs = $state({
  octave: 4,  // tracker keyboard: Z is C of this octave, Q of the next
  step: 1,  // rows the cursor moves down after an entry
  follow: true,  // the view follows the song's playhead
  order: 0,  // selected order-list entry of the selected song
  cursor: {row: 0, channel: 0, field: 0},  // field 0 note, 1-2 instrument digits, 3 volume, 4 effect, 5-6 parameter digits
  mute: Array(CHANNELS).fill(false),
  solo: Array(CHANNELS).fill(false),
  clipboard: null,  // copied cells: cell[][] rows x channels
  songColumn: null,  // the song column: true / false as the user switched it, null = shown when it fits
  instrumentColumn: null,  // the instrument column: the same
});
