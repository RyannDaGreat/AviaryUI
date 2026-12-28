<!--
  FormatPane — the Format side pane. Shows the sections that apply to the selection; with nothing selected, the
  slide's own (background, layout). Each section is a stack of bars: a .pane-title bar, then rows of label + controls.
  Sections are owned by different modules; add a section here when a new element type needs one.
-->
<script>
  import {app, selectedElements} from "../lib/state/app.svelte.js";
  import GeometrySection from "./format/GeometrySection.svelte";
  import StyleSection from "./format/StyleSection.svelte";
  import TextSection from "./format/TextSection.svelte";
  import ImageSection from "./format/ImageSection.svelte";
  import TableSection from "./format/TableSection.svelte";
  import ChartSection from "./format/ChartSection.svelte";
  import SlideSection from "./format/SlideSection.svelte";

  const selected = $derived(selectedElements());
  const types = $derived(new Set(selected.map(el => el.type)));
</script>

<div class="format-pane">
  {#if selected.length === 0}
    <SlideSection />
  {:else}
    <GeometrySection elements={selected} />
    {#if types.has("shape") || types.has("connector") || types.has("image")}<StyleSection elements={selected} />{/if}
    {#if selected.some(el => el.text)}<TextSection elements={selected} />{/if}
    {#if types.has("image") && selected.length === 1}<ImageSection element={selected[0]} />{/if}
    {#if types.has("table") && selected.length === 1}<TableSection element={selected[0]} />{/if}
    {#if types.has("chart") && selected.length === 1}<ChartSection element={selected[0]} />{/if}
  {/if}
</div>
