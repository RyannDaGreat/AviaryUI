<!--
  Options bar: the same controls for every tool, always in the same places. Colour, pattern, size, spacing and snap
  apply to what you place; the picture and the two tool numbers are disabled (not hidden) when the tool has none.
-->
<script>
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import {studio} from "../studio-instance.js";
  import {PALETTES, PATTERNS} from "../app/colors.js";
  import {SIZES, SNAPS} from "../app/constants.js";

  const LOAD_IMAGE = "__load";
  const paletteItems = Object.entries(PALETTES).map(([value, p]) => ({value, label: p.label}));
  const patternItems = Object.entries(PATTERNS).map(([value, p]) => ({value, label: p.label}));
  const editing = $derived(studio.phase === "edit" && studio.mode === "build");
  const pictureItems = $derived([...studio.pictures.map(p => ({value: p.id, label: p.name})), {value: LOAD_IMAGE, label: "Load image..."}]);
  const hex = value => `#${value.toString(16).padStart(6, "0")}`;
  const isWall = $derived(studio.tool === "wall");

  /** Command. Stores a tool number typed into the bar (an unfinished entry such as "-" is ignored until it parses). */
  function setNumber(name, event) {
    if (event.currentTarget.value !== "" && !Number.isNaN(event.currentTarget.valueAsNumber)) studio.options[name] = event.currentTarget.valueAsNumber;
  }

  /** Command. Picks a picture, or asks for an image file. */
  function pickPicture(value) {
    if (value === LOAD_IMAGE) studio.loadPicture(); else studio.options.picture = value;
  }
</script>

{#snippet paletteRow(entry)}
  <span class="row"><span class="row-label">{entry.label}</span><span class="strip">{#each PALETTES[entry.value].colors.slice(0, 5) as color}<i style:background={hex(color)}></i>{/each}</span></span>
{/snippet}

<div class="theme-toolbar" aria-label="Options bar">
  <div class="bar-slot sq-3"><Dropdown disabled={!editing} items={paletteItems} item={paletteRow} bind:value={studio.options.palette} ariaLabel="Palette" /></div>
  <div class="bar-slot sq-3"><Dropdown disabled={!editing} items={patternItems} bind:value={studio.options.pattern} ariaLabel="Pattern" /></div>
  <div class="bar-slot sq-3"><Dropdown disabled={!editing} items={SIZES.map(s => ({value: s.value, label: s.label}))} bind:value={studio.options.size} ariaLabel="Tile size" /></div>
  <label class="joined-control bar-input sq-4"><span>Space</span><input type="number" step="0.05" aria-label="Tile spacing" disabled={!editing} bind:value={studio.options.spacing} /></label>
  <div class="bar-slot sq-3"><Dropdown disabled={!editing} items={SNAPS.map(s => ({value: s.value, label: `Snap ${s.label}`}))} bind:value={studio.options.snap} ariaLabel="Snap grid" /></div>
  <div class="bar-slot sq-4" class:off={!isWall}><Dropdown disabled={!editing || !isWall} items={pictureItems} value={studio.options.picture} ariaLabel="Picture" onchange={pickPicture} /></div>
  <label class="joined-control bar-input sq-4" class:off={!studio.params.p1}><span>{studio.params.p1?.label ?? "Option"}</span><input type="number" step="any" aria-label="First number" disabled={!editing || !studio.params.p1} value={studio.params.p1 ? studio.options.p1 : ""} oninput={event => setNumber("p1", event)} /></label>
  <label class="joined-control bar-input sq-4" class:off={!studio.params.p2}><span>{studio.params.p2?.label ?? "Option"}</span><input type="number" step="any" aria-label="Second number" disabled={!editing || !studio.params.p2} value={studio.params.p2 ? studio.options.p2 : ""} oninput={event => setNumber("p2", event)} /></label>
  <div class="bar-fill"></div>
</div>

<style>
  .row { display: flex; align-items: center; gap: var(--space-small); width: 100%; }
  .row-label { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; }
  .strip { display: flex; flex: none; }
  .strip i { display: block; width: calc(var(--menu-row-height) / 3); height: calc(var(--menu-row-height) / 2); }
  .bar-input.off span, .bar-input.off input { opacity: var(--disabled-ink); }
</style>
