<!-- Shortcut list: every key the app answers to, grouped by where it works. -->
<script>
  import Modal from "../aviary/svelte/Modal.svelte";
  import {studio} from "../studio-instance.js";
  import {TOOLS} from "../app/tools.js";

  let modal;
  const GROUPS = [
    {name: "Anywhere", rows: [["Space", "Start, pause, resume"], ["R", "Reset"], ["Tab", "Build or Play"], ["[  ]", "Slower, faster"], ["1 2 3", "Free, follow, top camera"], ["?", "This list"]]},
    {name: "Build", rows: [["Ctrl+Z / Ctrl+Y", "Undo, redo"], ["Ctrl+S / Ctrl+O", "Save, open file"], ["Ctrl+D / Ctrl+A", "Duplicate, select all"], ["Q  E", "Turn selection"], ["Arrows", "Nudge selection"], ["Del", "Delete selection"], ["F", "Show everything"], ["Right drag", "Orbit"], ["Middle drag", "Pan"], ["Wheel", "Zoom"], ["Shift", "Snap angle while dragging"]]},
    {name: "Tools", rows: TOOLS.map(t => [t.key.toUpperCase(), t.label])},
    {name: "Play", rows: [["W A S D", "Walk (Shift runs)"], ["Mouse", "Look"], ["Click or F", "Throw a ball"], ["E", "Push the tile you look at"], ["Q", "Flick it hard"], ["Esc", "Back to Build"]]},
  ];
  $effect(() => { if (studio.helpOpen) modal.open(); });
</script>

<Modal bind:this={modal} title="Shortcuts" class="wide" cancel="Close" onclose={() => studio.helpOpen = false}>
  <div class="groups">
    {#each GROUPS as group}
      <section aria-label={group.name} style:grid-area={group.name.toLowerCase()}>
        <h2>{group.name}</h2>
        <dl>{#each group.rows as [keys, what]}<dt>{keys}</dt><dd>{what}</dd>{/each}</dl>
      </section>
    {/each}
  </div>
</Modal>

<style>
  /* Three columns so the 16-row tool list does not make the dialog taller than a 900 px window (it opened scrolled to its footer, hiding the top rows). */
  .groups { display: grid; grid-template-columns: repeat(3, 1fr); grid-template-areas: "anywhere build tools" "play build tools"; align-content: start; gap: var(--space-large); }
  h2 { margin: var(--zero) var(--zero) var(--space-small); font-family: var(--font-label); font-size: var(--font-size-small); font-weight: normal; text-transform: uppercase; letter-spacing: var(--letter-spacing); color: var(--muted); }
  dl { display: grid; grid-template-columns: max-content 1fr; margin: var(--zero); border-top: var(--line-width) solid var(--line); }
  dt, dd { margin: var(--zero); height: var(--row-height); display: flex; align-items: center; border-bottom: var(--line-width) solid var(--line); }
  dt { padding-right: var(--space-large); font-family: var(--font-code); font-size: var(--font-size-small); color: var(--accent); }
</style>
