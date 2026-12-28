<!-- DOCUMENT: with nothing selected. The style new shapes get (fill, stroke, stroke width) and the grid size. Swatches follow in their own section. -->
<script>
  import Section from "./Section.svelte";
  import Row from "./Row.svelte";
  import NumberField from "./NumberField.svelte";
  import PaintEditor from "./PaintEditor.svelte";
  import {editor} from "../../editor/store.svelte.js";
  import {DEFAULT_STYLE} from "../../doc/model.js";

  const MIN_GRID = Number.EPSILON;  // snapping divides by the grid size, so it must be above 0 (the grid hides itself when its cells are tiny on screen)

  const NAMES = {fill: "New fill", stroke: "New stroke"};
  /** Query. The colour to start from for a style slot ("fill" or "stroke"): the current solid colour, else the default (reads the editor store). */
  const fallback = slot => (editor.style[slot]?.type === "solid" ? editor.style[slot].color : DEFAULT_STYLE[slot].color);
  /** Command. Sets the style for new objects in a slot ("fill" or "stroke"). */
  const set = (slot, paint) => { editor.style = {...editor.style, [slot]: paint}; };
</script>

<Section id="document" title="Document">
  <Row label="Grid" aria="Grid size">
    <NumberField label="" ariaLabel="Grid size" suffix="px" value={editor.settings.gridSize} min={MIN_GRID} onchange={v => { editor.settings.gridSize = v; }} />
  </Row>
  <Row label="New width" aria="New stroke width">
    <!-- min 0: a stroke cannot be thinner than nothing -->
    <NumberField label="" ariaLabel="New object stroke width" suffix="px" value={editor.style.strokeWidth} min={0} step={0.5} onchange={v => { editor.style = {...editor.style, strokeWidth: v}; }} />
  </Row>
</Section>
{#each ["fill", "stroke"] as slot}
  <Section id={slot === "fill" ? "newFill" : "newStroke"} title={NAMES[slot]}>
    <PaintEditor paint={editor.style[slot]} type={editor.style[slot].type} mixed={false} name={NAMES[slot]} fallback={fallback(slot)} onchange={paint => set(slot, paint)} />
  </Section>
{/each}
