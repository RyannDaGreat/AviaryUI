<!-- FILL or STROKE of the selection. A group has no paint of its own, so the edit reaches the shapes inside it. Also remembers the
     colour as the style new shapes get (editor.style), as most editors do. -->
<script>
  import Section from "./Section.svelte";
  import PaintEditor from "./PaintEditor.svelte";
  import {editor} from "../../editor/store.svelte.js";
  import {DEFAULT_STYLE, NONE} from "../../doc/model.js";
  import {apply} from "./edit.js";
  import {common, leaves, MIXED} from "./values.js";

  /** @type {{which: "fill" | "stroke"}} */
  let {which: slot} = $props();

  const NAMES = {fill: "Fill", stroke: "Stroke"};
  const DEFAULT_STROKE_WIDTH = 1;  // switching a stroke on for an object with width 0 (text) must show a line
  const targets = $derived(leaves(editor.selectedNodes));
  const paints = $derived(targets.map(n => n[slot] ?? NONE));
  const type = $derived(common(paints, p => p.type));
  const same = $derived(common(paints, p => p) !== MIXED);
  const fallback = $derived(editor.style[slot]?.type === "solid" ? editor.style[slot].color : DEFAULT_STYLE[slot].color);
  const groups = $derived(editor.selectedNodes.filter(n => n.type === "group").length);

  /** Command. Writes the paint to every target; continuous edits (drags, typing) merge into one undo step. */
  function change(next, continuous) {
    const strokeOn = slot === "stroke" && next.type !== "none";
    apply(targets.map(n => n.id), n => ({[slot]: next, ...(strokeOn && !(n.strokeWidth > 0) ? {strokeWidth: DEFAULT_STROKE_WIDTH} : {})}), continuous ? slot : null);
    editor.style = {...editor.style, [slot]: next, ...(strokeOn && !(editor.style.strokeWidth > 0) ? {strokeWidth: DEFAULT_STROKE_WIDTH} : {})};
  }
</script>

{#if paints.length}
  <Section id={slot} title={NAMES[slot]}>
    {#if groups}<p class="ins-note">{groups === 1 ? "A group: edits reach the shapes inside" : "Groups: edits reach the shapes inside"}</p>{/if}
    <PaintEditor paint={paints[0]} type={type === MIXED ? null : type} mixed={!same} name={NAMES[slot]} {fallback} onchange={change} />
  </Section>
{/if}
