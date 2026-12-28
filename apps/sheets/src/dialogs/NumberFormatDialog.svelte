<!--
  Number format dialog: pick a preset or type an Excel format code ("#,##0.00", "0.0%", "yyyy-mm-dd", '0;[Red]-0') and see how
  the active cell's value (or a sample number) looks with it. A code the formatter cannot read is reported under the fields.
-->
<script>
  import Modal from "../aviary/svelte/Modal.svelte";
  import {fromAction} from "svelte/attachments";
  import {squares} from "../aviary/bar/squares.js";
  import {NUMBER_FORMATS, formatValue} from "../lib/numfmt.js";
  import {numberFormat} from "../commands/format.js";

  const SAMPLE = 1234.5678;  // shown when the active cell holds no number
  const LIST_ROWS = 10;  // rows of presets in view

  let {app} = $props();
  let modal;
  let code = $state("General");
  let sample = $state(SAMPLE);

  const preview = $derived(formatValue(sample, code));
  const rows = $derived(NUMBER_FORMATS.map(f => ({...f, text: formatValue(sample, f.code).text})));

  /** Command. Open on the active cell's format. */
  export function open() {
    const {r, c} = app.selection.active, value = app.wb.value(app.sheet, r, c);
    sample = typeof value === "number" ? value : SAMPLE;
    code = app.wb.numFmt(app.sheet, r, c, app.wb.style(app.sheet, r, c), value);
    modal.open();
  }

  /** Command. Set the format on the selection and close. */
  function apply() {
    app.guard(() => numberFormat(app, code));
    modal.close();
  }
</script>

<Modal bind:this={modal} title="Number format" class="fit" onclose={() => app.grid?.focus()}>
  <div class="numfmt-dialog">
    <div class="theme-toolbar framed">
      <span class="bar-label joined-control sq-3">Code</span>
      <label class="joined-control bar-input bar-fill text-input"><input aria-label="Format code" bind:value={code} spellcheck="false" autocomplete="off" /></label>
    </div>
    <div class="theme-toolbar framed">
      <span class="bar-label joined-control sq-3">Preview</span>
      <span class="bar-readout joined-control bar-fill preview" style:color={preview.color ?? undefined}>{preview.text}</span>
    </div>
    <ul class="presets" role="listbox" aria-label="Formats" style:--rows={LIST_ROWS}>
      {#each rows as row (row.id)}
        <li role="option" aria-selected={row.code === code}>
          <button type="button" class={["preset", {selected: row.code === code}]} onclick={() => code = row.code}><span class="name">{row.label}</span><span class="sample">{row.text}</span></button>
        </li>
      {/each}
    </ul>
    <p class="hint" role="status">{preview.error ?? ""}</p>
  </div>
  {#snippet actions()}
    <button class="theme-control primary" type="button" {@attach fromAction(squares, () => ({min: 2}))} disabled={!!preview.error} onclick={apply}>Apply</button>
  {/snippet}
</Modal>

<style>
  .numfmt-dialog { display: flex; flex-direction: column; width: calc(12 * var(--toolbar-step) + var(--line-width)); max-width: var(--full); }  /* twelve squares, like the other form dialogs */
  .numfmt-dialog .theme-toolbar + .theme-toolbar { margin-top: calc(-1 * var(--line-width)); }
  .text-input input { text-align: left; }
  .preview { justify-content: flex-start; color: var(--text); }
  .presets { list-style: none; margin: calc(-1 * var(--line-width)) var(--zero) var(--zero); padding: var(--zero); height: calc(var(--rows) * var(--toolbar-height) / 2 + var(--line-width)); overflow-y: auto; border: var(--line-width) solid var(--line); background: var(--raised); }
  .preset { display: flex; align-items: center; gap: var(--space-small); width: var(--full); height: calc(var(--toolbar-height) / 2); padding: var(--zero) var(--text-inset); border: var(--zero); background: transparent; color: inherit; cursor: pointer; text-align: left; }
  .preset:hover { background: var(--hover); }
  .preset.selected { background: var(--accent); color: var(--accent-contrast); }
  .name { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .sample { font-family: var(--font-code); font-size: var(--font-size-small); opacity: 0.8; }
  .hint { min-height: var(--row-height); margin: var(--space-small) var(--zero) var(--zero); color: var(--color-error); }  /* reserved, so a message never moves the fields */
</style>
