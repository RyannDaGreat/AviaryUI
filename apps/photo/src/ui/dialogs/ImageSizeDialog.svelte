<!-- ImageSizeDialog: scale the whole picture. The link keeps the proportions while one side is typed. -->
<script>
  import {sizeProblem} from "../../state/render.js";
  import Dialog from "./Dialog.svelte";
  import {activeEditor} from "../../state/app.svelte.js";
  import {scaleDocument, replaceDocument} from "../../commands/image.js";

  const editor = activeEditor();
  const ratio = editor.doc.width / editor.doc.height;
  let dialog;
  let width = $state(editor.doc.width), height = $state(editor.doc.height), linked = $state(true);
  let valid = $derived(Number.isInteger(width) && Number.isInteger(height) && width >= 1 && height >= 1);  // a 0 px side has no pixels
  let problem = $derived(valid ? sizeProblem(width, height) : null);  // a size the graphics card cannot hold

  /** Command. Typing the width sets the height too while the link is on. */
  function widthChanged() { if (linked && width >= 1) height = Math.max(1, Math.round(width / ratio)); }
  /** Command. Typing the height sets the width too while the link is on. */
  function heightChanged() { if (linked && height >= 1) width = Math.max(1, Math.round(height * ratio)); }

  /** Command. Resample the image as one history step and close. */
  function apply() {
    replaceDocument(editor, "Image size", scaleDocument(editor.doc, width, height), "mdi:image-size-select-large");
    dialog.done();
  }
</script>

<Dialog bind:this={dialog} title="Image size">
  <div class="fields">
    <div class="theme-toolbar framed"><span class="bar-label joined-control sq-3">Size</span>
      <label class="joined-control bar-input bar-fill"><input type="number" min="1" step="1" bind:value={width} oninput={widthChanged} aria-label="Width" /><span>W px</span></label>
      <button class="icon-button theme-control" class:active={linked} type="button" aria-pressed={linked} aria-label="Keep proportions" title="Keep proportions" onclick={() => { linked = !linked; }}><iconify-icon icon={linked ? "mdi:link-variant" : "mdi:link-variant-off"}></iconify-icon></button>
      <label class="joined-control bar-input bar-fill"><input type="number" min="1" step="1" bind:value={height} oninput={heightChanged} aria-label="Height" /><span>H px</span></label></div>
  </div>
  <p class="note">Now {editor.doc.width} × {editor.doc.height} px. Text layers stay text when the scale is even; otherwise they become pixels.</p>
  {#if problem}<p class="note">{problem}</p>{/if}
  {#snippet actions()}<button class="theme-control primary" type="button" disabled={!valid || Boolean(problem)} onclick={apply}>Resize</button>{/snippet}
</Dialog>
