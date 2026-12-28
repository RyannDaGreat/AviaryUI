<!--
  Help dialog: the short path from a MIDI file to a sung cover. Call `open()` (bind:this). Text only.
-->
<script>
  import Modal from "../aviary/svelte/Modal.svelte";

  let modal;
  /** Command. Show the dialog. */
  export function open() { modal.open(); }
  const STEPS = [
    ["Import MIDI", "File > Import MIDI… (or drop a .mid file on the window). Every MIDI track becomes a channel. Bring your own file; the app has none."],
    ["Sing this track", "The summary names the likely melody. Press its Sing button, or press Sing in the piano roll on any channel. The channel switches to the Penguin Voice. If it played chords, only the top note of each chord stays."],
    ["Paste lyrics", "The Lyrics panel opens. Paste the words of your song."],
    ["Fit lyrics", "Fit lyrics splits the words into syllables and puts one on each note of the track, in order. The preview shows every note. When there are fewer syllables than notes, the extra notes hold the vowel before them (_). Extra syllables are marked. Press Apply fit."],
    ["Play and export", "Press Play, fix single notes in the piano roll (double-click a note to type its word), then File > Export WAV…"],
  ];
</script>

<Modal bind:this={modal} title="Help" class="wide" cancel="Close">
  <h2>Sing your own words on a MIDI file</h2>
  <ol class="steps">
    {#each STEPS as [name, text]}<li><strong>{name}</strong><span>{text}</span></li>{/each}
  </ol>
  <p class="note">Syllable breaks come from a dictionary. A hyphen marks a break by hand ("pen-guin"), and [HH AH] sets the sounds of one note.</p>
</Modal>

<style>
  h2 { margin: var(--zero) var(--zero) var(--space-large); font-size: var(--font-size-normal); font-family: var(--font-label); }
  .steps { margin: var(--zero); padding-left: var(--space-large); display: grid; gap: var(--space-large); }
  .steps li { display: flex; flex-direction: column; gap: var(--space-small); }
  .steps span, .note { color: var(--muted); font-size: var(--font-size-small); line-height: 1.5; }
  .note { margin: var(--space-large) var(--zero) var(--zero); }
</style>
