<!--
  Canvas size: change the sprite's width and height. "Crop or pad" keeps the pixels where the anchor says; "Scale" resamples
  every layer (nearest neighbour). Registers as refs.dialogs.canvas.
-->
<script>
  import Modal from "../aviary/svelte/Modal.svelte";
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import FormRow from "./FormRow.svelte";
  import {refs, ed} from "../lib/app.svelte.js";
  import {MAX_CANVAS_SIDE, canvasFits, CANVAS_LIMIT_TEXT} from "../lib/limits.js";

  const MODES = [{value: "crop", label: "Crop or pad"}, {value: "scale", label: "Scale"}];
  const HALF = 0.5;
  const ANCHORS = [[0, 0], [HALF, 0], [1, 0], [0, HALF], [HALF, HALF], [1, HALF], [0, 1], [HALF, 1], [1, 1]];
  const ARROW_ICONS = ["mdi:arrow-top-left", "mdi:arrow-up", "mdi:arrow-top-right", "mdi:arrow-left", "mdi:circle-small", "mdi:arrow-right", "mdi:arrow-bottom-left", "mdi:arrow-down", "mdi:arrow-bottom-right"];
  const ARROW_NAMES = ["top left", "top", "top right", "left", "centre", "right", "bottom left", "bottom", "bottom right"];

  const CENTRE_ANCHOR = 4;  // index into ANCHORS
  let modal, width = $state(32), height = $state(32), mode = $state("crop"), anchor = $state(CENTRE_ANCHOR);
  refs.dialogs.canvas = {open() {
    ({width, height} = ed.doc);
    mode = "crop";
    anchor = CENTRE_ANCHOR;  // each opening starts centred, not where the last resize left the anchor
    modal.open();
  }};

  const valid = $derived(canvasFits(width, height));

  /** Command. Resize the sprite and close. */
  function apply() {
    if (!valid) return;
    ed.deselect();
    ed.doc.resize(width, height, {mode, anchor: ANCHORS[anchor]});
    modal.close();
    ed.say(`Canvas is ${width} x ${height}`);
  }
</script>

<Modal bind:this={modal} title="Canvas size" class="fit">
  <form onsubmit={event => { event.preventDefault(); apply(); }}>
    <FormRow label="Width"><label class="joined-control bar-input sq-5"><input type="number" min="1" max={MAX_CANVAS_SIDE} aria-label="Width in pixels" bind:value={width} /><span>px</span></label></FormRow>
    <FormRow label="Height"><label class="joined-control bar-input sq-5"><input type="number" min="1" max={MAX_CANVAS_SIDE} aria-label="Height in pixels" bind:value={height} /><span>px</span></label></FormRow>
    <FormRow label="Mode"><div class="bar-slot sq-5"><Dropdown items={MODES} bind:value={mode} ariaLabel="Resize mode" /></div></FormRow>
    <div class="anchor">
      {#each [0, 1, 2] as row}
        <div class="theme-toolbar framed" role="group" aria-label="Anchor row {row + 1}">
          {#each [0, 1, 2] as col}
            {@const index = row * 3 + col}
            <button class="icon-button theme-control" class:active={anchor === index} type="button" aria-label="Anchor {ARROW_NAMES[index]}" aria-pressed={anchor === index} disabled={mode === "scale"} onclick={() => (anchor = index)}>
              <iconify-icon icon={ARROW_ICONS[index]}></iconify-icon></button>
          {/each}
        </div>
      {/each}
      <span class="note">{mode === "scale" ? "Scale ignores the anchor." : "The anchor is where the old pixels stay."}</span>
    </div>
  </form>
  {#snippet actions()}<button class="theme-control primary" type="button" use:squares={{min: 2}} disabled={!valid} onclick={apply}>Resize</button>{/snippet}
</Modal>

<style>
  form { min-width: var(--menu-width); }
  .anchor { margin-top: var(--space-medium); display: grid; grid-template-columns: calc(3 * var(--toolbar-step) + var(--line-width)) 1fr; grid-template-rows: repeat(3, var(--toolbar-step)); column-gap: var(--space-medium); }
  .anchor .theme-toolbar { grid-column: 1; }
  .note { grid-column: 2; grid-row: 1 / 4; align-self: center; color: var(--muted); font-size: var(--font-size-small); }
</style>
