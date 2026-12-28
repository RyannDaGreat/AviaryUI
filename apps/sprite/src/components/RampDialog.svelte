<!--
  Colour ramp: dark-to-light steps from the primary colour (rampFrom: OKLab blend with a hue lean). Fields for the
  steps, the hue shift and the lightness range; the preview and the Result line update as you type. "Add to palette"
  appends the steps; "Set primary to middle" makes the middle step the primary colour. Registers as refs.dialogs.ramp.
  The preview is a fixed-size area with equal-width swatches, so it never jumps when the step count changes.
-->
<script module>
  const PERCENT = 100;  // the fields show shift and range as 0..100, rampFrom takes 0..1
  const MIN_STEPS = 2;  // rampFrom is defined for two or more steps (a ramp has a dark and a light end)
  const DEFAULT_STEPS = 7, DEFAULT_SHIFT = 50, DEFAULT_RANGE = 70;  // percent: rampFrom's own defaults (0.5 and 0.7), 7 steps

  /**
   * Pure function. The first problem with the ramp fields, or "" when they are fine.
   *
   * @param {{steps: number|null, shift: number|null, range: number|null}} fields - null is an empty field
   * @returns {string}
   *
   * @example spec = {steps: 7, shift: 50, range: 70}; rampProblem(spec) // ""
   * @example rampProblem({steps: 1, shift: 50, range: 70}) // "Steps must be a whole number from 2"
   * @example rampProblem({steps: 5, shift: null, range: 70}) // "Shift needs a number"
   */
  export function rampProblem({steps, shift, range}) {
    if (!(Number.isInteger(steps) && steps >= MIN_STEPS)) return `Steps must be a whole number from ${MIN_STEPS}`;
    if (!Number.isFinite(shift)) return "Shift needs a number";
    if (!Number.isFinite(range)) return "Range needs a number";
    return "";
  }
</script>

<script>
  import Modal from "../aviary/svelte/Modal.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import FormRow from "./FormRow.svelte";
  import {mergePalette} from "./PaletteDialog.svelte";
  import {ed, refs} from "../lib/app.svelte.js";
  import {pixelToHex, hexToPixel} from "../lib/color.js";
  import {rampFrom} from "../lib/raster_ops.js";

  let modal;
  let steps = $state(DEFAULT_STEPS), shift = $state(DEFAULT_SHIFT), range = $state(DEFAULT_RANGE);
  refs.dialogs.ramp = {open: () => modal.open()};

  const doc = $derived(ed.doc);
  const primaryHex = $derived(pixelToHex(ed.primary));
  const problem = $derived(rampProblem({steps, shift, range}) || (ed.primary >>> 24 === 0 ? "The primary colour is transparent" : ""));
  const ramp = $derived(problem ? [] : rampFrom(ed.primary, steps, {shift: shift / PERCENT, range: range / PERCENT}).map(pixelToHex));
  const fresh = $derived(mergePalette(doc.palette, ramp).length - doc.palette.length);
  const result = $derived(problem || `${ramp.length} colours, ${fresh} not in the palette yet`);
  const middle = $derived(ramp[Math.floor((ramp.length - 1) / 2)]);

  /** Command (undoable). Append the ramp to the palette and close. */
  function addToPalette() {
    if (problem) return;
    doc.setPalette(mergePalette(doc.palette, ramp), "Add ramp");
    ed.say(`Added ${fresh} colours to the palette`);
    modal.close();
  }

  /** Command. Make the middle step the primary colour. */
  function setPrimary() {
    if (problem) return;
    ed.primary = hexToPixel(middle);
  }
</script>

<Modal bind:this={modal} title="Colour ramp" class="fit" cancel="Close">
  <div class="form">
    <div class="theme-toolbar framed" aria-label="Primary colour">
      <span class="bar-label joined-control sq-3">Primary</span>
      <span class="joined-control sq-1 base" style:background={primaryHex} role="img" aria-label={`Primary colour ${primaryHex}`}></span>
      <span class="joined-control bar-readout fill">{primaryHex}</span>
    </div>
    <FormRow label="Ramp">
      <label class="joined-control bar-input sq-3"><span>Steps</span><input type="number" min={MIN_STEPS} aria-label="Steps" bind:value={steps} /></label>
      <label class="joined-control bar-input sq-3"><span>Shift</span><input type="number" aria-label="Hue shift in percent" bind:value={shift} /></label>
      <label class="joined-control bar-input sq-3"><span>Range</span><input type="number" aria-label="Lightness range in percent" bind:value={range} /></label>
    </FormRow>
    <div class="theme-toolbar framed tall" role="img" aria-label={`Ramp preview: ${ramp.join(", ")}`}>
      <span class="bar-label joined-control sq-3">Preview</span>
      <div class="joined-control ramp">{#each ramp as color, index (index)}<span style:background={color} title={color}></span>{/each}</div>
    </div>
    <FormRow label="Result"><span class="joined-control bar-readout fill" class:problem={!!problem} role="status" aria-live="polite">{result}</span></FormRow>
  </div>
  {#snippet actions()}
    <button class="theme-control" type="button" use:squares={{min: 2}} disabled={!!problem} onclick={setPrimary}>Set primary to middle</button>
    <button class="theme-control primary" type="button" use:squares={{min: 2}} disabled={!!problem} onclick={addToPalette}>Add to palette</button>
  {/snippet}
</Modal>

<style>
  .form { width: calc(12 * var(--toolbar-step) + var(--line-width)); max-width: var(--full); }  /* 12 squares: a 3-square label and 9 squares of controls */
  .fill { flex: 1; min-width: var(--zero); }  /* the row's last control takes what is left of the 12 squares: a whole number of squares by construction */
  .fill + :global(.bar-fill) { display: none; }
  .tall { height: calc(2 * var(--toolbar-step) + var(--line-width)); }  /* two squares tall */
  .ramp { flex: 1; display: flex; padding: var(--zero); min-width: var(--zero); }
  .ramp span { flex: 1; min-width: var(--zero); }
  .problem { color: var(--color-error); }
</style>
