<!--
  WaterfallTab: one line of text at a ladder of sizes, in one chosen style. Props: entry.
-->
<script>
  import Dropdown from "../../aviary/svelte/Dropdown.svelte";
  import {cssStack, effectiveWeight, ensureKey} from "../../lib/fontload.js";
  import {parseKey, styleName} from "../../lib/catalogue.js";
  import {specimenText} from "../../lib/specimen.js";

  let {entry} = $props();
  const SIZES = [9, 10, 11, 12, 14, 16, 18, 21, 24, 30, 36, 48, 60, 72, 96, 120];  // the classic type-specimen ladder
  const keys = $derived(Object.keys(entry.files));
  let key = $state(null), text = $state("");
  const active = $derived(key ?? keys.find(each => each === "400" || each === "var") ?? keys[0]);
  const italic = $derived(parseKey(active).italic);
  const weightOf = $derived(parseKey(active).weight ?? effectiveWeight(entry, 400, italic));
  const sample = $derived(specimenText(entry, "sentence", text));
  $effect(() => { ensureKey(entry, active); });
</script>

<div class="waterfall">
  <div class="theme-toolbar framed" aria-label="Waterfall bar">
    <div class="bar-slot sq-5"><Dropdown items={keys.map(value => ({value, label: styleName(value)}))} value={active} ariaLabel="Style" onchange={value => { key = value; }} /></div>
    <label class="bar-field"><iconify-icon icon="mdi:format-text"></iconify-icon><input bind:value={text} placeholder="Type your own text" aria-label="Waterfall text" autocomplete="off" /></label>
  </div>
  <div class="lines" style:font-family={cssStack(entry)} style:font-weight={weightOf} style:font-style={italic ? "italic" : "normal"}>
    {#each SIZES as size}
      <div class="line"><span class="size">{size}</span><span class="text" style:font-size="{size}px">{sample}</span></div>
    {/each}
  </div>
</div>

<style>
  .waterfall { display: flex; flex-direction: column; height: var(--full); }
  .lines { flex: 1; overflow: auto; }
  .line { display: flex; align-items: baseline; gap: var(--space-medium); padding: var(--space-small) var(--text-inset); border-bottom: var(--line-width) solid var(--line); }
  .size { flex: none; width: 3ch; text-align: right; color: var(--muted); font: var(--font-size-small) var(--font-code); }
  .text { white-space: nowrap; overflow: hidden; text-overflow: clip; line-height: 1.2; }
</style>
