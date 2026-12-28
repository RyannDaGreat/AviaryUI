<!--
  HelpDialog: the quick guide to keyboard note entry and the main shortcuts. Every command is also in the command palette
  (Ctrl+K), which lists them all with their keys.
-->
<script>
  import {onMount} from 'svelte';
  import Modal from './aviary/svelte/Modal.svelte';
  import KeyCombo from './aviary/svelte/KeyCombo.svelte';
  import {dialogs} from './ui.js';

  const SECTIONS = [
    ['Note input', [
      [['N'], 'Start or stop note input; it starts at the selected note'],
      [['A'], 'Enter a note by letter A to G, in the octave nearest the last note'],
      [['Shift', 'A'], 'Add that letter to the last chord'],
      [['5'], 'Choose the length: 1 is 64th, 4 eighth, 5 quarter, 6 half, 7 whole'],
      [['.'], 'Dot the length'],
      [['R'], 'Enter a rest'],
      [['ArrowUp'], 'Raise the last note a semitone (Ctrl for an octave)'],
      [['+'], 'Sharp for the next note; - flat, = natural'],
      [['Mod', 'Alt', '2'], 'Switch to voice 2 (voices 1 to 4)'],
      [['Backspace'], 'Take back the last note'],
    ]],
    ['Selecting and editing', [
      [['Click'], 'Select a note; Shift extends, Ctrl adds'],
      [['ArrowRight'], 'Next note (Shift extends the selection)'],
      [['A'], 'With a note selected, change its letter'],
      [['T'], 'Tie; S slur the selected notes'],
      [['Mod', 'C'], 'Copy; Ctrl+X cut, Ctrl+V paste at the selected note'],
      [['Alt', '3'], 'Make the selected note a triplet (Alt+2 to Alt+9)'],
    ]],
    ['Playing and view', [
      [['Space'], 'Play or pause'],
      [['Home'], 'Back to the start'],
      [['Ctrl', 'Wheel'], 'Zoom the score'],
      [['Mod', 'K'], 'Search every command'],
    ]],
  ];
  let modal = $state();
  onMount(() => { dialogs.help = () => modal.open(); });
</script>

<Modal bind:this={modal} title="Keyboard help" class="wide" cancel="Close">
  {#each SECTIONS as [title, rows] (title)}
    <h3>{title}</h3>
    {#each rows as [keys, text] (text)}
      <div class="row"><span class="keys"><KeyCombo {keys} /></span><span>{text}</span></div>
    {/each}
  {/each}
</Modal>

<style>
  h3 { margin: var(--space-large) var(--zero) var(--space-small); color: var(--muted); font-size: var(--font-size-small); text-transform: uppercase; letter-spacing: var(--letter-spacing); font-weight: normal; }
  h3:first-child { margin-top: var(--zero); }
  .row { display: grid; grid-template-columns: calc(6 * var(--toolbar-step)) 1fr; align-items: center; gap: var(--space-medium); min-height: var(--row-height); }
  .keys { display: flex; }
</style>
