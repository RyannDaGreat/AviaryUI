<!--
  ColorRangeDialog: select every pixel near a colour (the foreground colour; set it with the eyedropper first). Tolerance is
  how far a pixel may differ and still be fully selected; fuzziness is the soft edge beyond it. The outline previews live.
-->
<script>
  import {untrack} from "svelte";
  import Dialog from "./Dialog.svelte";
  import Slider from "../Slider.svelte";
  import {app, activeEditor} from "../../state/app.svelte.js";
  import {compositeImage} from "../../state/render.js";
  import {hexToRgb} from "../../engine/color.js";
  import {colorRangeMask} from "../../engine/selection.js";
  import {setSelection} from "../../commands/select.js";

  const editor = activeEditor(), before = editor.doc, image = compositeImage(editor), color = hexToRgb(app.fg);
  let dialog, applied = false;
  let tolerance = $state(32), fuzziness = $state(32);

  $effect(() => { const selection = colorRangeMask(image, color, tolerance, fuzziness); untrack(() => editor.set({...before, selection})); });  // set() bumps the editor's generation: only the sliders may re-run this

  /** Command. Put the document back unless the selection was applied. */
  function onclose() { if (!applied) editor.set(before); }
  /** Command. Make the selection permanent as one history step and close. */
  function apply() {
    applied = true;
    editor.set(before);
    setSelection(editor, colorRangeMask(image, color, tolerance, fuzziness), "Select colour range", "mdi:eyedropper-variant");
    dialog.done();
  }
</script>

<Dialog bind:this={dialog} title="Colour range" {onclose}>
  <div class="fields">
    <div class="theme-toolbar framed"><span class="bar-label joined-control sq-3">Colour</span><span class="chip joined-control bar-fill" style:--chip={app.fg}><span class="bar-text">{app.fg}</span></span></div>
    <!-- Tolerance 255 is the largest difference two 8-bit channels can have: it selects every colour -->
    <div class="theme-toolbar framed"><Slider label="Tolerance" bind:value={tolerance} min={0} max={255} step={1} class="bar-fill" /></div>
    <div class="theme-toolbar framed"><Slider label="Fuzziness" bind:value={fuzziness} min={0} max={255} step={1} class="bar-fill" beyond /></div>
  </div>
  <p class="note">The foreground colour is the one it looks for.</p>
  {#snippet actions()}<button class="theme-control primary" type="button" onclick={apply}>OK</button>{/snippet}
</Dialog>

<style>
  .chip { display: flex; align-items: center; background: linear-gradient(to right, var(--chip) var(--toolbar-height), var(--panel) var(--toolbar-height)); padding-left: var(--toolbar-height); }
</style>
