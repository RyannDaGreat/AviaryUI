<!-- The context bar: the active tool's name and options on the left; align, distribute, combine and group commands on the right. -->
<script>
  import ActionButton from "./ActionButton.svelte";
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import {editor, TOOLS} from "../editor/store.svelte.js";
  import {FAMILY_NAMES, MIN_TEXT_SIZE} from "../doc/fonts.js";
  import {scrollEdges} from "../aviary/javascript/scroll-edges.js";

  const GROUPS = [
    ["align-left", "align-hcenter", "align-right", "align-top", "align-vcenter", "align-bottom", "distribute-hspace", "distribute-vspace"],
    ["unite", "subtract", "intersect", "exclude"],
    ["group", "ungroup", "clip", "outline"],
  ];
  const MIN_SIDES = 3;  // a polygon needs three sides to enclose an area
  const MIN_POINTS = 2;  // a star needs two outer points to enclose an area (one is a line); starSubpaths draws from two
  const FONT_ITEMS = FAMILY_NAMES.map(value => ({value, label: value}));
  const tool = $derived(TOOLS.find(t => t.id === editor.tool));
  const options = editor.options;
  const FIELDS = {rect: [["Radius", "cornerRadius", 0]], polygon: [["Sides", "sides", MIN_SIDES]], star: [["Points", "points", MIN_POINTS], ["Inner %", "inner", 0]], pencil: [["Smooth", "smoothing", 0]]};
  /** Pure function. Percent display for the star's inner radius (stored as a fraction). Examples: >>> shown("inner", 0.5) → 50 */
  const shown = (key, v) => (key === "inner" ? Math.round(v * 100) : v);
  /** Command. Stores a field's value, converting the star's percent back to a fraction. */
  function set(key, min, text) {
    const v = Number(text);
    if (Number.isNaN(v)) return;
    options[key] = key === "inner" ? Math.max(min, Math.min(100, v)) / 100 : Math.max(min, v);
  }
</script>

<div class="theme-toolbar" role="toolbar" aria-label="Context bar">
  <span class="bar-label joined-control sq-3">{tool.label}</span>
  {#each FIELDS[editor.tool] ?? [] as [label, key, min]}
    <label class="joined-control bar-input sq-3"><span>{label}</span><input type="number" {min} step={key === "inner" ? 5 : 1} aria-label={label} value={shown(key, options[key])} oninput={e => set(key, min, e.target.value)} /></label>
  {/each}
  {#if editor.tool === "text"}
    <div class="bar-slot sq-4"><Dropdown items={FONT_ITEMS} value={options.font} ariaLabel="Font" onchange={value => { options.font = value; }} /></div>
    <label class="joined-control bar-input sq-3"><span>Size</span><input type="number" min={MIN_TEXT_SIZE} step="any" aria-label="Size" value={options.size} oninput={e => { options.size = Math.max(MIN_TEXT_SIZE, Number(e.target.value) || options.size); }} /></label>
  {/if}
  <div class="bar-fill"></div>
  <div class="actions scroll-edges" use:scrollEdges>
    {#each GROUPS as group}{#each group as id}<ActionButton {id} />{/each}{/each}
  </div>
</div>

<style>
  .actions { display: flex; min-width: var(--zero); flex: 0 1 auto; }
  /* the group scrolls, so its first button's overlap margin would push its left edge out of view and clip the hover outline */
  :global(:root body) .actions > :global(button:first-child) { margin-left: var(--zero); }
</style>
