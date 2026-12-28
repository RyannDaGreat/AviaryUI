<!--
  SlideSizeDialog — a custom slide size in inches (presentation files measure slides in inches; 96 slide units per
  inch). Apply changes the deck's size (setSlideSize asks whether to scale the content). Call open() to show it.
-->
<script>
  import Modal from "../aviary/svelte/Modal.svelte";
  import NumberField from "../components/ui/NumberField.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import {app} from "../lib/state/app.svelte.js";
  import {setSlideSize} from "./design-commands.svelte.js";

  const UNITS_PER_INCH = 96;
  const MIN_INCHES = 1;  // PPTX's slide size holds 1 to 56 inches (914400 EMU at least); a deck must save as PPTX
  let modal = $state();
  let w = $state(13.33), h = $state(7.5);

  /** Command. Show the dialog, filled in with the deck's size. */
  export function open() {
    w = Math.round(app.deck.size.w / UNITS_PER_INCH * 100) / 100;
    h = Math.round(app.deck.size.h / UNITS_PER_INCH * 100) / 100;
    modal.open();
  }

  /** Command. Close and apply the size. */
  function apply() {
    modal.close();
    setSlideSize({w: Math.round(w * UNITS_PER_INCH), h: Math.round(h * UNITS_PER_INCH)});
  }
</script>

<Modal bind:this={modal} title="Custom slide size" class="fit">
  <div class="theme-toolbar framed">
    <NumberField class="sq-4" label="Width" name="Slide width in inches" unit="in" step={0.1} decimals={2} min={MIN_INCHES} value={w} onchange={v => w = v} />
    <NumberField class="sq-4" label="Height" name="Slide height in inches" unit="in" step={0.1} decimals={2} min={MIN_INCHES} value={h} onchange={v => h = v} />
  </div>
  {#snippet actions()}<button class="theme-control primary" type="button" use:squares={{min: 2}} onclick={apply}>Apply</button>{/snippet}
</Modal>
