<!-- AmountDialog: feather, grow, shrink or border the selection by an amount, with a live preview of the outline. -->
<script>
  import {untrack} from "svelte";
  import Dialog from "./Dialog.svelte";
  import Slider from "../Slider.svelte";
  import {activeEditor} from "../../state/app.svelte.js";
  import {AMOUNT_OPERATIONS, setSelection} from "../../commands/select.js";

  let {kind} = $props();
  const operation = untrack(() => AMOUNT_OPERATIONS[kind]), editor = activeEditor(), before = editor.doc;
  let dialog, applied = false;
  let value = $state(operation.default);

  $effect(() => { const selection = operation.run(before.selection, value); untrack(() => editor.set({...before, selection})); });  // set() bumps the editor's generation: only the value may re-run this

  /** Command. Put the document back unless the result was applied. */
  function onclose() { if (!applied) editor.set(before); }
  /** Command. Apply the amount to the selection as one history step and close. */
  function apply() {
    applied = true;
    editor.set(before);
    setSelection(editor, operation.run(before.selection, value), operation.history, "mdi:selection-ellipse");
    dialog.done();
  }
</script>

<Dialog bind:this={dialog} title={operation.title} {onclose}>
  <div class="fields"><div class="theme-toolbar framed"><Slider label={operation.label} bind:value min={operation.min} max={operation.max} step={operation.step} unit={operation.unit} class="bar-fill" beyond /></div></div>
  <p class="note">Type an exact value by double-clicking the slider.</p>
  {#snippet actions()}<button class="theme-control primary" type="button" onclick={apply}>OK</button>{/snippet}
</Dialog>
