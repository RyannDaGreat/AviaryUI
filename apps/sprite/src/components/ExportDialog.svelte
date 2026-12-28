<!--
  Export: PNG (one frame, or a ZIP of numbered PNGs), sprite sheet (PNG + optional JSON) or animated GIF. Registers as
  refs.dialogs.export. Every row is always present: the rows a kind does not use are dimmed and inert, so the dialog
  never changes size or moves when the kind changes. The Output row shows what the file will be before it is made.
-->
<script module>
  /** Tabs of the dialog: id, label. */
  const KINDS = [{id: "png", label: "PNG"}, {id: "sheet", label: "Sprite sheet"}, {id: "gif", label: "GIF"}];
  const SCALES = [1, 2, 3, 4, 5, 6, 8, 10, 16];
  const LAYOUTS = [{id: "row", label: "Row"}, {id: "column", label: "Column"}, {id: "grid", label: "Grid"}];
  const MS_PER_SECOND = 1000;
  const DEFAULT_BORDER_AND_PADDING = 0;

  /**
   * Pure function. The first problem with the sheet spacing fields, or "" when they are fine.
   *
   * @param {{columns: number|null, padding: number|null, border: number|null}} fields - null is an empty field
   * @returns {string}
   *
   * @example spacingProblem({columns: null, padding: 1, border: 0}) // ""
   * @example spacingProblem({columns: 0, padding: 1, border: 0}) // "Columns must be a whole number from 1"
   * @example spacingProblem({columns: 2, padding: -1, border: 0}) // "Padding must be a whole number from 0"
   */
  export function spacingProblem({columns, padding, border}) {
    if (columns !== null && !(Number.isInteger(columns) && columns >= 1)) return "Columns must be a whole number from 1";
    if (!(Number.isInteger(padding) && padding >= 0)) return "Padding must be a whole number from 0";
    if (!(Number.isInteger(border) && border >= 0)) return "Border must be a whole number from 0";
    return "";
  }

  /**
   * Pure function. The Output row's text.
   *
   * @param {{kind: string, width: number, height: number, frames: number, scale: number, sheet: {width: number, height: number}, seconds: number}} facts
   *   width and height are the sprite's (1x); sheet is the 1x sheet layout size; seconds is the GIF's total time
   * @returns {string}
   *
   * @example outputText({kind: "gif", width: 16, height: 16, frames: 4, scale: 4, sheet: {width: 64, height: 16}, seconds: 0.4}) // "64 x 64 px, 4 frames, 0.40 s"
   * @example outputText({kind: "sheet", width: 16, height: 16, frames: 4, scale: 2, sheet: {width: 64, height: 16}, seconds: 0.4}) // "128 x 32 px, 4 frames"
   * @example outputText({kind: "png", width: 16, height: 16, frames: 3, scale: 1, sheet: {width: 48, height: 16}, seconds: 0.3}) // "16 x 16 px, 3 PNGs in a ZIP"
   */
  export function outputText({kind, width, height, frames, scale, sheet, seconds}) {
    const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
    if (kind === "sheet") return `${sheet.width * scale} x ${sheet.height * scale} px, ${plural(frames, "frame")}`;
    const size = `${width * scale} x ${height * scale} px`;
    if (kind === "gif") return `${size}, ${plural(frames, "frame")}, ${seconds.toFixed(2)} s`;
    return frames === 1 ? size : `${size}, ${frames} PNGs in a ZIP`;
  }
</script>

<script>
  import {tick} from "svelte";
  import Modal from "../aviary/svelte/Modal.svelte";
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import FormRow from "./FormRow.svelte";
  import {ed, refs} from "../lib/app.svelte.js";
  import {exportPng, exportSheet, exportGif, framesFor} from "../lib/project_io.js";
  import {sheetLayout} from "../lib/io/sheet.js";
  import {gifDelay} from "../lib/io/gif.js";

  let modal, form;
  let tab = $state("png"), which = $state("current"), scale = $state(1), layout = $state("row");
  let columns = $state(null), padding = $state(DEFAULT_BORDER_AND_PADDING), border = $state(DEFAULT_BORDER_AND_PADDING);  // columns null: automatic
  let json = $state(true), loop = $state(true);

  const doc = $derived(ed.doc);
  const whichItems = $derived([
    {value: "current", label: `Current frame (${ed.frame + 1})`},
    {value: "all", label: `All frames (${doc.frames.length})`},
    ...doc.tags.map(tag => ({value: String(tag.id), label: `${tag.name} (frames ${tag.from + 1} to ${tag.to + 1})`})),
  ]);
  const chosen = $derived(whichItems.some(item => item.value === which) ? which : "current");  // a deleted tag falls back to the current frame
  const frames = $derived(framesFor(chosen));
  const scaleItems = SCALES.map(value => ({value, label: `${value}x`}));
  const isSheet = $derived(tab === "sheet"), isGif = $derived(tab === "gif");
  const problem = $derived(isSheet ? spacingProblem({columns, padding, border}) : "");
  const output = $derived(problem || outputText({
    kind: tab, width: doc.width, height: doc.height, frames: frames.length, scale,
    sheet: sheetLayout(frames.length, doc.width, doc.height, {layout, columns: columns ?? undefined, padding: isSheet ? padding : 0, border: isSheet ? border : 0}),
    seconds: frames.reduce((total, frame) => total + gifDelay(doc.frames[frame].duration), 0) / MS_PER_SECOND,
  }));

  refs.dialogs.export = {
    /** Command. Show the dialog with the focus on Export (the fields come first in the page, but Enter should export). */
    async open() {
      modal.open();
      await tick();
      form.closest("dialog").querySelector("footer button:last-of-type")?.focus();
    },
  };

  /** Command. Close and export the chosen kind. Errors are reported by the export functions. */
  async function exportNow() {
    if (problem) return;
    modal.close();
    if (tab === "png") await exportPng({which: chosen, scale});
    else if (isSheet) await exportSheet({which: chosen, layout, columns: layout === "grid" ? columns ?? undefined : undefined, padding, border, scale, json});
    else await exportGif({which: chosen, scale, loop});
  }
</script>

<Modal bind:this={modal} title="Export" class="fit">
  <form bind:this={form} onsubmit={event => { event.preventDefault(); exportNow(); }}>
    <button type="submit" hidden aria-hidden="true" tabindex="-1">Export</button>  <!-- Enter in a field submits the form -->
    <div class="theme-toolbar framed" role="tablist" aria-label="Export kind">
      {#each KINDS as kind (kind.id)}
        <button class="theme-control theme-tab sq-4" class:active={tab === kind.id} type="button" role="tab" aria-selected={tab === kind.id} onclick={() => (tab = kind.id)}>{kind.label}</button>
      {/each}
    </div>
    <FormRow label="Frames">
      <div class="bar-slot fill"><Dropdown items={whichItems} value={chosen} onchange={value => (which = value)} ariaLabel="Frames to export" /></div>
    </FormRow>
    <FormRow label="Scale">
      <div class="bar-slot fill"><Dropdown items={scaleItems} bind:value={scale} ariaLabel="Scale" /></div>
    </FormRow>
    <FormRow label="Layout">
      {#each LAYOUTS as option (option.id)}
        <button class="theme-control sq-3" class:active={isSheet && layout === option.id} type="button" aria-pressed={isSheet && layout === option.id} disabled={!isSheet} onclick={() => (layout = option.id)}>{option.label}</button>
      {/each}
    </FormRow>
    <FormRow label="Spacing">
      <label class="joined-control bar-input sq-3" class:off={!isSheet || layout !== "grid"} inert={!isSheet || layout !== "grid"}><span>Cols</span><input type="number" min="1" placeholder="auto" aria-label="Columns (grid layout)" bind:value={columns} disabled={!isSheet || layout !== "grid"} /></label>
      <label class="joined-control bar-input sq-3" class:off={!isSheet} inert={!isSheet}><span>Padding</span><input type="number" min="0" aria-label="Padding in pixels" bind:value={padding} disabled={!isSheet} /></label>
      <label class="joined-control bar-input sq-3" class:off={!isSheet} inert={!isSheet}><span>Border</span><input type="number" min="0" aria-label="Border in pixels" bind:value={border} disabled={!isSheet} /></label>
    </FormRow>
    <FormRow label="Options">
      <button class="theme-control sq-3" class:active={isSheet && json} type="button" aria-pressed={isSheet && json} aria-label="Write JSON file" disabled={!isSheet} onclick={() => (json = !json)}>JSON file</button>
      <button class="theme-control sq-3" class:active={isGif && loop} type="button" aria-pressed={isGif && loop} aria-label="Loop the GIF" disabled={!isGif} onclick={() => (loop = !loop)}>Loop</button>
    </FormRow>
    <FormRow label="Output">
      <span class="joined-control bar-readout fill" class:problem={!!problem} role="status" aria-live="polite">{output}</span>
    </FormRow>
  </form>
  {#snippet actions()}<button class="theme-control primary" type="button" use:squares={{min: 2}} disabled={!!problem} onclick={exportNow}>Export</button>{/snippet}
</Modal>

<style>
  form { width: calc(12 * var(--toolbar-step) + var(--line-width)); max-width: var(--full); }  /* 12 squares: a 3-square label and 9 squares of controls */
  .fill { flex: 1; min-width: var(--zero); }  /* the row's last control takes what is left of the 12 squares: a whole number of squares by construction */
  .fill + :global(.bar-fill) { display: none; }
  .off > :global(*) { opacity: var(--disabled-ink); }
  .problem { color: var(--color-error); }
</style>
