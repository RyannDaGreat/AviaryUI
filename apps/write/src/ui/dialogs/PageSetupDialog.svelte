<!--
  PageSetupDialog — paper size, orientation, margins, and the text of the header and footer. One Apply is one undo step.
  Header and footer text take {page}, {pages}, {title}, {date} and {author}.
-->
<script>
  import {onMount} from "svelte";
  import Modal from "../../aviary/svelte/Modal.svelte";
  import Dropdown from "../../aviary/svelte/Dropdown.svelte";
  import {squares} from "../../aviary/bar/squares.js";
  import {getEditor} from "../../lib/state.svelte.js";
  import {PAPER_SIZES, MARGIN_PRESETS, paperId, marginId} from "../../lib/doc/page.js";
  import {docAttr} from "../../lib/editor/document.js";
  import {closeDialog} from "./dialog.js";

  const PAPER_ITEMS = [...PAPER_SIZES.map(paper => ({value: paper.id, label: `${paper.label} · ${paper.width} × ${paper.height} in`})), {value: "custom", label: "Custom"}];
  const MARGIN_ITEMS = [...MARGIN_PRESETS.map(preset => ({value: preset.id, label: preset.label})), {value: "custom", label: "Custom"}];
  const editor = getEditor();
  const initial = docAttr(editor, "page");

  let modal;
  let size = $state(paperId(initial));
  let width = $state(initial.width), height = $state(initial.height);
  let orientation = $state(initial.orientation);
  let margins = $state({...initial.margins});
  let headerDistance = $state(initial.header), footerDistance = $state(initial.footer);
  let header = $state({...docAttr(editor, "header")}), footer = $state({...docAttr(editor, "footer")});
  let differentFirst = $state(docAttr(editor, "differentFirst"));

  const marginPreset = $derived(marginId(margins));
  const sheet = $derived(orientation === "landscape" ? {width: height, height: width} : {width, height});
  const problem = $derived.by(() => {
    const text = {width: sheet.width - margins.left - margins.right, height: sheet.height - margins.top - margins.bottom};
    if ([...Object.values(margins), headerDistance, footerDistance, width, height].some(value => !Number.isFinite(value) || value < 0)) return "Every size must be a number, zero or more.";
    if (!(text.width > 0 && text.height > 0)) return "The margins leave no room for text.";  // with no text area the page layout has no line to place; any area works (a line taller than it gets a page of its own)
    return "";
  });

  onMount(() => modal.open());

  /** Command. A paper size sets the page's width and height. */
  function pickPaper(id) {
    const paper = PAPER_SIZES.find(entry => entry.id === id);
    if (paper) { width = paper.width; height = paper.height; }
  }
  /** Command. A margin preset sets all four margins. */
  function pickMargins(id) {
    const preset = MARGIN_PRESETS.find(entry => entry.id === id);
    if (preset) margins = {...preset.margins};
  }
  /** Command. Applies everything in one transaction. */
  function apply() {
    const tr = editor.state.tr;
    tr.setDocAttribute("page", {size: paperId({width, height}), width, height, orientation, margins: {...margins}, header: headerDistance, footer: footerDistance});
    tr.setDocAttribute("header", {...header}).setDocAttribute("footer", {...footer}).setDocAttribute("differentFirst", differentFirst);
    editor.view.dispatch(tr);
    modal.close();
  }
</script>

<Modal bind:this={modal} title="Page setup" onclose={closeDialog}>
  <div class="theme-toolbar framed">
    <span class="bar-label joined-control sq-3">Paper</span>
    <div class="bar-slot fill"><Dropdown items={PAPER_ITEMS} bind:value={size} ariaLabel="Paper size" onchange={pickPaper} /></div>
  </div>
  <div class="theme-toolbar framed">
    <span class="bar-label joined-control sq-3">Direction</span>
    <button class="theme-control theme-tab fill" type="button" class:active={orientation === "portrait"} aria-pressed={orientation === "portrait"} onclick={() => orientation = "portrait"}>Portrait</button>
    <button class="theme-control theme-tab fill" type="button" class:active={orientation === "landscape"} aria-pressed={orientation === "landscape"} onclick={() => orientation = "landscape"}>Landscape</button>
  </div>
  <div class="theme-toolbar framed">
    <span class="bar-label joined-control sq-3">Margins</span>
    <div class="bar-slot fill"><Dropdown items={MARGIN_ITEMS} value={marginPreset} ariaLabel="Margin preset" onchange={pickMargins} /></div>
  </div>
  <div class="theme-toolbar framed">
    <span class="bar-label joined-control sq-3">Vertical</span>
    <span class="bar-label joined-control sq-2">Top</span>
    <label class="joined-control bar-input sq-3"><input type="number" min="0" step="0.05" aria-label="Top margin in inches" bind:value={margins.top} /><span>in</span></label>
    <span class="bar-label joined-control sq-2">Bottom</span>
    <label class="joined-control bar-input fill"><input type="number" min="0" step="0.05" aria-label="Bottom margin in inches" bind:value={margins.bottom} /><span>in</span></label>
  </div>
  <div class="theme-toolbar framed">
    <span class="bar-label joined-control sq-3">Sides</span>
    <span class="bar-label joined-control sq-2">Left</span>
    <label class="joined-control bar-input sq-3"><input type="number" min="0" step="0.05" aria-label="Left margin in inches" bind:value={margins.left} /><span>in</span></label>
    <span class="bar-label joined-control sq-2">Right</span>
    <label class="joined-control bar-input fill"><input type="number" min="0" step="0.05" aria-label="Right margin in inches" bind:value={margins.right} /><span>in</span></label>
  </div>
  <div class="theme-toolbar framed">
    <span class="bar-label joined-control sq-3">From edge</span>
    <span class="bar-label joined-control sq-2">Head</span>
    <label class="joined-control bar-input sq-3"><input type="number" min="0" step="0.05" aria-label="Header distance in inches" bind:value={headerDistance} /><span>in</span></label>
    <span class="bar-label joined-control sq-2">Foot</span>
    <label class="joined-control bar-input fill"><input type="number" min="0" step="0.05" aria-label="Footer distance in inches" bind:value={footerDistance} /><span>in</span></label>
  </div>
  <div class="theme-toolbar framed">
    <span class="bar-label joined-control sq-3">Header</span>
    <label class="bar-field"><input bind:value={header.left} placeholder="left" aria-label="Header left" /></label>
    <label class="bar-field"><input bind:value={header.center} placeholder="centre" aria-label="Header centre" /></label>
    <label class="bar-field"><input bind:value={header.right} placeholder="right" aria-label="Header right" /></label>
  </div>
  <div class="theme-toolbar framed">
    <span class="bar-label joined-control sq-3">Footer</span>
    <label class="bar-field"><input bind:value={footer.left} placeholder="left" aria-label="Footer left" /></label>
    <label class="bar-field"><input bind:value={footer.center} placeholder="centre" aria-label="Footer centre" /></label>
    <label class="bar-field"><input bind:value={footer.right} placeholder="right" aria-label="Footer right" /></label>
  </div>
  <div class="theme-toolbar framed">
    <button class="theme-control sq-6" type="button" class:active={differentFirst} aria-pressed={differentFirst} onclick={() => differentFirst = !differentFirst}>No header on page 1</button>
    <span class="bar-text hint" class:problem={Boolean(problem)}>{problem || "Fields: {page} {pages} {title} {date} {author}"}</span>
  </div>
  {#snippet actions()}<button class="theme-control primary" type="button" use:squares={{min: 2}} disabled={Boolean(problem)} onclick={apply}>Apply</button>{/snippet}
</Modal>

<style>
  .fill { flex: 1; min-width: var(--zero); }  /* the row's last control takes what is left, so every row ends on the frame */
  .hint { flex: 1; }
  .hint.problem { color: var(--color-error); }
  .theme-toolbar :global(.bar-field + .bar-field) { box-shadow: inset var(--line-width) var(--zero) var(--line); }  /* a line between the left, centre and right fields */
</style>
