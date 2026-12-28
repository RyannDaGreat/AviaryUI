<!--
  NameDialog [visual, general]: a small dialog that renames something and picks its colour from PALETTE.
  Call `open({name, color}, apply)`; `apply({name, color})` runs when the user confirms. Used for patterns and channels.
-->
<script>
  import Modal from "../aviary/svelte/Modal.svelte";
  import {PALETTE} from "../model/project.js";

  let {title, field = "Name"} = $props();

  let modal;
  let draftName = $state(""), draftColor = $state(PALETTE[0]);
  let onapply = () => {};
  const formId = `name-form-${Math.random().toString(36).slice(2, 8)}`;

  /**
   * Command. Show the dialog with the current values.
   *
   * @param {{name: string, color: string}} current
   * @param {(result: {name: string, color: string}) => void} apply - runs on confirm
   */
  export function open(current, apply) {
    draftName = current.name; draftColor = current.color; onapply = apply;
    modal.open();
  }

  /** Command. Confirm: apply the name (kept when left empty) and colour, close. */
  function confirm(event) {
    event.preventDefault();
    onapply({name: draftName.trim() || draftName, color: draftColor});
    modal.close();
  }
</script>

<Modal bind:this={modal} {title} class="fit">
  <form class="form" id={formId} onsubmit={confirm}>
    <label class="theme-toolbar framed name"><span class="bar-label joined-control sq-2">{field}</span><span class="bar-field"><input aria-label={`${title} name`} bind:value={draftName} /></span></label>
    <div class="swatches" role="radiogroup" aria-label="Colour">
      {#each PALETTE as color}
        <button class="swatch" type="button" role="radio" aria-checked={draftColor === color} aria-label={`Colour ${color}`} style:--swatch={color} onclick={() => { draftColor = color; }}></button>
      {/each}
    </div>
  </form>
  {#snippet actions()}<button class="theme-control primary" type="submit" form={formId}>Apply</button>{/snippet}
</Modal>

<style>
  .form { display: flex; flex-direction: column; gap: var(--space-large); }
  .name { width: calc(10 * var(--toolbar-step) + var(--line-width)); }
  .swatches { display: flex; }
  .swatch { width: var(--toolbar-height); height: var(--toolbar-height); border: var(--line-width) solid var(--line); margin-left: calc(-1 * var(--line-width)); background: var(--swatch); padding: var(--zero); cursor: pointer; position: relative; }
  .swatch:first-child { margin-left: var(--zero); }
  .swatch:hover, .swatch:focus { z-index: var(--sticky-layer); border-color: var(--strong-line); outline: none; }
  .swatch[aria-checked="true"] { box-shadow: inset var(--zero) var(--zero) var(--zero) calc(3 * var(--line-width)) var(--panel); }  /* the chosen colour: a ring of the dialog surface inside its frame */
</style>
