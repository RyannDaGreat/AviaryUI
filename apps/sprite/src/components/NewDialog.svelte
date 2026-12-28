<!--
  New sprite: pick a size (a preset or any width and height) and start a blank document. Registers as refs.dialogs.new.
  This dialog is the pattern for the app's forms: FormRow bars with whole-square labels and controls, Cancel at the left, the
  main action last.
-->
<script>
  import Modal from "../aviary/svelte/Modal.svelte";
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import FormRow from "./FormRow.svelte";
  import {refs} from "../lib/app.svelte.js";
  import {newProject} from "../lib/project_io.js";
  import {MAX_CANVAS_SIDE, canvasFits, CANVAS_LIMIT_TEXT} from "../lib/limits.js";

  const PRESETS = [[16, 16], [32, 32], [48, 48], [64, 64], [128, 128], [32, 64], [64, 32], [256, 144]];
  const presetItems = PRESETS.map(([w, h]) => ({value: `${w}x${h}`, label: `${w} x ${h}`}));

  let modal, width = $state(32), height = $state(32), preset = $state("32x32");
  refs.dialogs.new = {open: () => modal.open()};

  /** Command. Apply a preset to the width and height fields. */
  function choosePreset(value) {
    [width, height] = value.split("x").map(Number);
  }

  const valid = $derived(canvasFits(width, height));

  /** Command. Make the sprite and close. */
  async function create() {
    if (!valid) return;
    modal.close();
    await newProject(width, height);
  }
</script>

<Modal bind:this={modal} title="New sprite" class="fit">
  <form onsubmit={event => { event.preventDefault(); create(); }}>
    <FormRow label="Preset">
      <div class="bar-slot sq-5"><Dropdown items={presetItems} bind:value={preset} ariaLabel="Size preset" onchange={choosePreset} /></div>
    </FormRow>
    <FormRow label="Width"><label class="joined-control bar-input sq-5"><input type="number" min="1" max={MAX_CANVAS_SIDE} aria-label="Width in pixels" bind:value={width} oninput={() => (preset = "")} /><span>px</span></label></FormRow>
    <FormRow label="Height"><label class="joined-control bar-input sq-5"><input type="number" min="1" max={MAX_CANVAS_SIDE} aria-label="Height in pixels" bind:value={height} oninput={() => (preset = "")} /><span>px</span></label></FormRow>
    <p class="note" role="status">{valid ? "Starts with one empty layer and one frame." : `${CANVAS_LIMIT_TEXT}.`}</p>
  </form>
  {#snippet actions()}<button class="theme-control primary" type="button" use:squares={{min: 2}} disabled={!valid} onclick={create}>Create</button>{/snippet}
</Modal>

<style>
  .note { margin: var(--space-medium) var(--zero) var(--zero); color: var(--muted); font-size: var(--font-size-small); min-height: calc(2 * var(--font-size-normal) * 1.4); }  /* two lines kept: the dialog does not jump when the hint changes */
  form { min-width: var(--menu-width); }
</style>
