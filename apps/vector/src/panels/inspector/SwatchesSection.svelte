<!-- SWATCHES: the document's colours as chips. Click sets the fill, Shift-click the stroke (of the selection, or of the style new shapes get when
     nothing is selected). "+" adds the current colour; "-" switches to removing: the next chips you click are deleted. -->
<script>
  import {produce} from "immer";
  import Section from "./Section.svelte";
  import {editor} from "../../editor/store.svelte.js";
  import {solid} from "../../doc/model.js";
  import {withAlpha} from "../../doc/color.js";
  import {apply, applyDoc} from "./edit.js";
  import {leaves} from "./values.js";
  import {ui} from "./state.svelte.js";

  const DEFAULT_STROKE_WIDTH = 1;  // a swatch applied as stroke to an object with width 0 (text) must show a line
  const swatches = $derived(editor.doc.swatches ?? []);
  const targets = $derived(leaves(editor.selectedNodes));

  /** Query. The colour "Add" would store: the first solid fill, else stroke, of the selection; else the new-object style. */
  const current = $derived.by(() => {
    for (const n of targets) for (const paint of [n.fill, n.stroke]) if (paint?.type === "solid") return paint.color;
    for (const paint of [editor.style.fill, editor.style.stroke]) if (paint?.type === "solid") return paint.color;
    return null;
  });

  /** Command. Applies a swatch as the fill (or the stroke) of the selection or of the new-object style. */
  function paintWith(color, slot) {
    const paint = solid(color);
    if (targets.length) apply(targets.map(n => n.id), n => ({[slot]: paint, ...(slot === "stroke" && !(n.strokeWidth > 0) ? {strokeWidth: DEFAULT_STROKE_WIDTH} : {})}));
    editor.style = {...editor.style, [slot]: paint};
  }
  /** Command. Applies a swatch as the fill, or as the stroke with Shift held. */
  const pick = (color, e) => paintWith(color, e.shiftKey ? "stroke" : "fill");
  /** Command. Removes a colour from the document's swatches. */
  const remove = color => applyDoc(doc => produce(doc, d => { d.swatches = d.swatches.filter(c => c !== color); }));
  /** Command. Adds the current colour to the document's swatches, unless it is already there (then says so). */
  function add() {
    if (swatches.includes(current)) { editor.say(`${current} is already a swatch.`); return; }
    applyDoc(doc => produce(doc, d => { d.swatches = [...(d.swatches ?? []), current]; }));
  }
  /** Command. A click on a swatch removes it in remove mode, else applies it. */
  const choose = (color, e) => (ui.removeSwatches ? remove(color) : pick(color, e));
  /** Command. Delete and Backspace remove the focused chip, from any mode. */
  function key(e, color) {
    if (e.key !== "Delete" && e.key !== "Backspace") return;
    e.preventDefault();
    remove(color);
  }
</script>

<Section id="swatches" title="Swatches">
  <div class="ins-grid" role="group" aria-label="Swatches">
    {#each swatches as color, i (i)}
      <button class="swatch" class:removing={ui.removeSwatches} type="button" style:--chip={withAlpha(color)} aria-label={ui.removeSwatches ? `Remove ${color}` : color} title={color} onclick={e => choose(color, e)} onkeydown={e => key(e, color)}>
        {#if ui.removeSwatches}<iconify-icon icon="mdi:close"></iconify-icon>{/if}
      </button>
    {/each}
    <button type="button" aria-label="Add swatch" title="Add current colour" disabled={current === null} onclick={add}><iconify-icon icon="mdi:plus"></iconify-icon></button>
    <button type="button" aria-label="Remove swatches" title="Remove mode" aria-pressed={ui.removeSwatches} disabled={!swatches.length} onclick={() => { ui.removeSwatches = !ui.removeSwatches; }}><iconify-icon icon="mdi:minus"></iconify-icon></button>
  </div>
  <p class="ins-note">Click: fill. Shift-click: stroke.</p>
</Section>
