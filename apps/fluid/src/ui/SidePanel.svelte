<!--
  SidePanel — the settings pane: tabs for each parameter group, and a Scene tab with presets and placed sources.
  Usage: <SidePanel {studio} onsavepreset={() => ...} />
-->
<script>
  import ParamRow from "./ParamRow.svelte";
  import {PARAMS, GROUPS} from "../state/params.js";
  import {BUILTIN_PRESETS} from "../state/presets.js";
  import {TOOL, PALETTE} from "../state/brush.js";
  import {squares} from "../aviary/bar/squares.js";
  import {scrollEdges} from "../aviary/javascript/scroll-edges.js";

  let {studio, tab = $bindable("fluid"), userPresets = [], onsavepreset, ondeletepreset} = $props();

  const TABS = [...GROUPS, {id: "scene", label: "Scene"}];
  const BACKDROPS = ["#f4f1ea", "#dcd6c8", "#fbf8f1", "#10131c", "#05060a", "#000000", "#1a1030", "#0b2030", "#2a1c0c", "#ffffff", "#8a93a6", "#4a4c52"];
  const rows = $derived(PARAMS.filter(p => p.group === tab));

  /**
   * Pure function. One line describing a placed source.
   *
   * @param {Object} e - emitter
   * @returns {string}
   *
   * @example sourceText({tool: "ink", size: 3, angle: 0, speed: 1}) // "Ink · 3% · 0° · 1.0 h/s"
   */
  function sourceText(e) {
    const name = e.tool === "stir" ? "Wind" : TOOL[e.tool]?.label ?? e.tool;
    return `${name} · ${+e.size.toFixed(1)}% · ${Math.round(e.angle)}° · ${e.speed.toFixed(1)} h/s`;
  }

  /**
   * Command. Remove one source (undoable).
   *
   * @param {number} index
   */
  function removeSource(index) {
    studio.record("Remove source", {emitters: true});
    studio.emitters.splice(index, 1);
  }
</script>

<section class="side" aria-label="Settings">
  <div class="theme-toolbar scroll-edges" role="tablist" aria-label="Settings tabs" use:scrollEdges>
    {#each TABS as t}
      <button class="theme-control theme-tab" class:active={tab === t.id} type="button" role="tab" aria-selected={tab === t.id} use:squares={{min: 2}} onclick={() => tab = t.id}>{t.label}</button>
    {/each}
  </div>
  <div class="list">
    {#if tab === "scene"}
      <div class="theme-toolbar section" aria-label="Presets bar">
        <span class="bar-label">Presets</span>
        <div class="bar-fill"></div>
        <button class="theme-control icon-button" type="button" aria-label="Keep as preset" onclick={onsavepreset}><iconify-icon icon="mdi:bookmark-plus-outline"></iconify-icon></button>
        <button class="theme-control icon-button" type="button" aria-label="Save preset file" onclick={() => studio.exportPreset("My preset")}><iconify-icon icon="mdi:download-outline"></iconify-icon></button>
        <button class="theme-control icon-button" type="button" aria-label="Open preset file" onclick={() => studio.importPreset()}><iconify-icon icon="mdi:upload-outline"></iconify-icon></button>
      </div>
      {#each BUILTIN_PRESETS as preset}
        <button class="param item" type="button" onclick={() => studio.applyPreset(preset)}><iconify-icon icon="mdi:tune-variant" aria-hidden="true"></iconify-icon><span class="name">{preset.name}</span></button>
      {/each}
      {#each userPresets as preset, i}
        <div class="param item">
          <button class="row-main" type="button" onclick={() => studio.applyPreset(preset)}><iconify-icon icon="mdi:bookmark-outline" aria-hidden="true"></iconify-icon><span class="name">{preset.name}</span></button>
          <button class="row-tool" type="button" aria-label={`Delete preset ${preset.name}`} onclick={() => ondeletepreset(i)}><iconify-icon icon="mdi:close"></iconify-icon></button>
        </div>
      {/each}
      <div class="theme-toolbar section" aria-label="Sources bar">
        <span class="bar-label">Sources</span>
        <span class="bar-readout">{studio.emitters.length}</span>
        <div class="bar-fill"></div>
        <button class="theme-control icon-button" type="button" aria-label="Remove all sources" disabled={!studio.emitters.length} onclick={() => studio.clearSources()}><iconify-icon icon="mdi:delete-sweep-outline"></iconify-icon></button>
      </div>
      {#each studio.emitters as e, i}
        <div class="param item">
          <span class="row-main"><span class="dot" style:background={e.tool === "fire" ? "#ff7a1a" : e.tool === "stir" ? "transparent" : e.color}></span><span class="name">{sourceText(e)}</span></span>
          <button class="row-tool" type="button" aria-label={`Remove source ${i + 1}`} onclick={() => removeSource(i)}><iconify-icon icon="mdi:close"></iconify-icon></button>
        </div>
      {:else}
        <p class="hint">Pick the Source tool (9) and click the canvas to place a fountain; drag to aim it.</p>
      {/each}
    {:else}
      {#each rows as spec (spec.key)}
        <ParamRow {spec} value={studio.params[spec.key]} palette={BACKDROPS} onchange={(value, final) => studio.setParam(spec.key, value, final)} />
      {/each}
      <p class="hint">Drag a row sideways · click to type · double-click for the default</p>
    {/if}
  </div>
</section>

<style>
  .side { position: absolute; inset: var(--zero); display: flex; flex-direction: column; background: var(--background); }
  .list { flex: 1; min-height: var(--zero); overflow-y: auto; overflow-x: hidden; display: flex; flex-direction: column; margin-top: calc(-1 * var(--line-width)); }  /* starts on the tab bar's bottom line, so its first row shares that line inside the scroller (a child's negative margin would be clipped) */
  .section { margin-bottom: calc(-1 * var(--line-width)); }  /* shares its bottom line with the first row below, as rows share theirs */
  .item { cursor: pointer; }
  .item iconify-icon { flex: none; color: var(--muted); }
  .row-main { flex: 1; min-width: var(--zero); display: flex; align-items: center; gap: var(--space-small); height: var(--full); padding: var(--zero); border: var(--zero); background: none; color: inherit; font: inherit; letter-spacing: inherit; cursor: pointer; text-align: left; }
  .row-tool { flex: none; display: grid; place-items: center; height: var(--full); padding: var(--zero); border: var(--zero); background: none; color: var(--muted); cursor: pointer; }
  .row-tool:hover { color: var(--accent); }
  .row-tool iconify-icon { color: inherit; }
  .dot { flex: none; width: var(--icon-size); height: var(--icon-size); border-radius: 50%; box-shadow: inset 0 0 0 var(--line-width) var(--strong-line); }
  .hint { margin: var(--zero); padding: var(--space-medium) var(--text-inset); color: var(--muted); font-size: var(--font-size-small); line-height: 1.5; }
  .side :global(.param.item .name) { color: var(--text); }
</style>
