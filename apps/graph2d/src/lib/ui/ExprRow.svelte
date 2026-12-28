<!--
  ExprRow — one expression row: the colour dot (shows or hides its curves), the editable maths, its computed result or error,
  an "add slider" offer for undefined letters, and for a slider the strip with its track.
-->
<script>
  import {graph} from "../state/doc.svelte.js";
  import {reorder} from "../../aviary/javascript/reorder.js";
  import {inkForMode} from "../state/palette.js";
  import {prefs} from "../state/prefs.svelte.js";
  import MathField from "./MathField.svelte";
  import SliderStrip from "./SliderStrip.svelte";

  let {item, info, tick, index, selected, onselect, onenter, onmove, onremove, onstyle, onaddslider, grip} = $props();
  const PLACEHOLDER = "\\text{Type an expression}";  // MathLive reads placeholders as LaTeX; \\text keeps the spaces
  let field;

  const display = $derived.by(() => { tick; return info.display; });
  const ink = $derived(inkForMode(item.color, prefs.mode === "dark", "var(--text)"));
  const hasDot = $derived(info.plotted);
  const slider = $derived(info.kind === "slider");

  /** Command. Focuses this row's maths field. */
  export function focus(atStart) { field?.focus(atStart); }
  /** Command. Inserts LaTeX at the caret (Insert menu). */
  export function insert(latex) { field?.insert(latex); }

  /** Command. Stores a new LaTeX text (one undo step per burst of typing). */
  function change(latex) {
    graph.update(item.id, {latex}, `latex:${item.id}`);
  }
  /** Command. Shows or hides this row's curves. */
  function toggleVisible() {
    graph.update(item.id, {hidden: !item.hidden});
  }
</script>

<article class="row" class:selected class:hidden={item.hidden} data-row={item.id} aria-label="Expression {index + 1}">
  <div class="gutter" use:reorder={grip}>
    {#if hasDot}
      <button class="dot" type="button" style:--ink={ink} aria-pressed={!item.hidden} aria-label={item.hidden ? "Show curve" : "Hide curve"} onclick={toggleVisible}></button>
    {:else}
      <span class="number" aria-hidden="true">{index + 1}</span>
    {/if}
  </div>
  <div class="body">
    <div class="line">
      <div class="field">
        <MathField
          bind:this={field}
          value={item.latex}
          label="Expression {index + 1}"
          placeholder={PLACEHOLDER}
          onchange={change}
          onenter={onenter}
          onmove={onmove}
          onbackspaceempty={() => onremove(true)}
          onfocus={onselect}
        />
      </div>
      <button class="tool" type="button" aria-label="Style" onclick={onstyle}><iconify-icon icon="mdi:palette-outline"></iconify-icon></button>
      <button class="tool" type="button" aria-label="Delete row" onclick={() => onremove(false)}><iconify-icon icon="mdi:close"></iconify-icon></button>
    </div>
    {#if slider}
      <SliderStrip {item} {info} {tick} onoptions={onstyle} />
    {/if}
    {#if info.error}
      <p class="info error" role="alert">{info.error}</p>
      {#if info.missing.length}
        <p class="info"><button class="offer" type="button" onclick={() => onaddslider(info.missing)}><iconify-icon icon="mdi:plus"></iconify-icon>Add slider {info.missing.join(", ")}</button></p>
      {/if}
    {:else if display && !slider}
      <p class="info" class:result={info.kind !== "regression"}>{info.kind === "regression" ? "" : "= "}{display}</p>
    {/if}
  </div>
</article>

<style>
  .row { display: flex; background: var(--panel); border-bottom: var(--line-width) solid var(--line); position: relative; }
  .row.selected { background: var(--selection); }
  .gutter { width: var(--gutter-width); flex: none; display: flex; justify-content: center; align-items: flex-start; padding-top: calc((var(--math-min-height) - var(--dot-size)) / 2); }
  .number { color: var(--muted); font-family: var(--font-code); font-size: var(--font-size-small); line-height: var(--dot-size); }
  .dot { width: var(--dot-size); height: var(--dot-size); border-radius: var(--full); border: var(--dot-ring) solid var(--ink); background: var(--ink); padding: var(--zero); cursor: pointer; }
  .dot[aria-pressed="false"] { background: transparent; }
  .dot:hover { box-shadow: 0 0 0 var(--dot-ring) color-mix(in srgb, var(--ink) 35%, transparent); }
  .body { flex: 1; min-width: var(--zero); }
  .line { display: flex; align-items: flex-start; }
  .field { flex: 1; min-width: var(--zero); }
  .tool { width: var(--row-tool-size); height: var(--row-tool-size); margin-top: calc((var(--math-min-height) - var(--row-tool-size)) / 2); flex: none; display: grid; place-items: center; background: transparent; border: var(--zero); color: var(--muted); cursor: pointer; opacity: var(--opacity-idle); }
  .tool:hover { background: var(--hover); color: var(--text); opacity: 1; }
  .row.selected .tool, .row:hover .tool { opacity: 1; }
  .tool iconify-icon { width: var(--row-tool-icon); height: var(--row-tool-icon); font-size: var(--row-tool-icon); transform: none; }
  .info { margin: var(--zero); padding: var(--row-info-padding); font-family: var(--font-code); font-size: var(--row-note-size); color: var(--muted); overflow-wrap: anywhere; }
  .info.result { color: var(--text); }
  .info.error { color: var(--color-error); font-family: var(--font-interface); }
  .offer { display: inline-flex; align-items: center; gap: var(--space-small); background: transparent; border: var(--line-width) solid var(--line); color: var(--accent); cursor: pointer; padding: var(--poi-pill-padding); height: var(--row-tool-size); font-size: var(--font-size-small); }
  .offer:hover { background: var(--hover); border-color: var(--strong-line); }
  .row.hidden .field { opacity: var(--opacity-faint); }
</style>
