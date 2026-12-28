<!--
  Drawer: the slide-over on the right edge: the viewer (2D or 3D) on top, the inspector below. It lies over the canvas
  (nothing is split), opens and closes with V, and is exactly ten squares wide. Its bars hold the controls of what they
  sit next to: tabs and export above the view, view settings below it.
-->
<script>
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import Viewer2D from "./Viewer2D.svelte";
  import Viewer3D from "./Viewer3D.svelte";
  import Inspector from "./Inspector.svelte";
  import {defOf} from "../engine/registry.js";
  import {doc, ui} from "../graph/doc.svelte.js";
  import {overlays, prefs, persistPrefs, MESHES} from "../state.svelte.js";

  const CHANNEL_ITEMS = ["RGB", "Red", "Green", "Blue", "Alpha"].map((label, value) => ({value, label}));
  const MESH_ITEMS = MESHES.map(value => ({value, label: value[0].toUpperCase() + value.slice(1)}));
  let readout = $state("");
  let viewer2d = $state(), viewer3d = $state();

  const node = $derived(doc.nodes.find(n => n.id === ui.viewed));
  const def = $derived(node ? defOf(node.type) : null);
  const outputItems = $derived(def ? def.outputs.map(port => ({value: port.id, label: port.name})) : []);
  const shownPort = $derived(def ? (def.outputs.find(p => p.id === ui.viewedPort) ?? def.outputs.find(p => !p.hidden) ?? def.outputs[0]).id : "");
  const setTab = tab => { prefs.tab = tab; persistPrefs(); };
  const toggle = key => { prefs[key] = !prefs[key]; persistPrefs(); };
  /** Command. Resets the camera or the pan and zoom of the visible viewer. */
  const resetView = () => (prefs.tab === "2d" ? viewer2d : viewer3d)?.reset();
  /** Command. Sets a mesh and saves the choice. */
  const setMesh = value => { prefs.mesh = value; persistPrefs(); };
</script>

<aside class="drawer" class:closed={!prefs.drawer} aria-label="Viewer and inspector" inert={!prefs.drawer}>
  <div class="theme-toolbar framed" aria-label="Viewer tabs">
    <button class="theme-control theme-tab sq-2" class:active={prefs.tab === "2d"} type="button" aria-pressed={prefs.tab === "2d"} onclick={() => setTab("2d")}>2D</button>
    <button class="theme-control theme-tab sq-2" class:active={prefs.tab === "3d"} type="button" aria-pressed={prefs.tab === "3d"} onclick={() => setTab("3d")}>3D</button>
    <span class="bar-text bar-fill" title={node ? `${def.name}, ${shownPort}` : ""}>{prefs.tab === "2d" ? (node ? (node.label ?? def.name) : "Nothing viewed") : "Material"}</span>
    <button class="icon-button theme-control" type="button" aria-label="Export PNG" title="Export" onclick={() => { overlays.exportViewed = prefs.tab === "2d"; overlays.exportDialog = true; }}><iconify-icon icon="mdi:download"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Reset view" title="Reset view" onclick={resetView}><iconify-icon icon="mdi:crosshairs-gps"></iconify-icon></button>
  </div>
  <div class="view" aria-label={prefs.tab === "2d" ? "2D view" : "3D view"}>
    {#if prefs.tab === "2d"}<Viewer2D bind:this={viewer2d} bind:readout />{:else}<Viewer3D bind:this={viewer3d} />{/if}
  </div>
  <div class="theme-toolbar framed" aria-label="View settings">
    {#if prefs.tab === "2d"}
      <div class="bar-slot sq-4"><Dropdown items={outputItems} value={shownPort} ariaLabel="Output shown" onchange={value => { ui.viewedPort = value; }} /></div>
      <div class="bar-slot sq-2"><Dropdown items={CHANNEL_ITEMS} value={prefs.channel} ariaLabel="Channel shown" onchange={value => { prefs.channel = value; persistPrefs(); }} /></div>
      <button class="icon-button theme-control" class:active={prefs.tile} type="button" aria-label="Repeat 3 by 3" aria-pressed={prefs.tile} title="Repeat" onclick={() => toggle("tile")}><iconify-icon icon="mdi:grid"></iconify-icon></button>
      <span class="joined-control bar-readout bar-fill" role="status" aria-label="Value under the pointer">{readout}</span>
    {:else}
      <div class="bar-slot sq-3"><Dropdown items={MESH_ITEMS} value={prefs.mesh} ariaLabel="Shape" onchange={setMesh} /></div>
      <label class="joined-control bar-input sq-3"><span>Tiles</span><input type="number" min="1" step="1" aria-label="Texture repeats" bind:value={prefs.tiling} onchange={persistPrefs} /></label>
      <label class="joined-control bar-input sq-3"><span>Depth</span><input type="number" min="0" step="0.01" aria-label="Height depth" bind:value={prefs.heightScale} onchange={persistPrefs} /></label>
      <button class="icon-button theme-control" class:active={prefs.autoSpin} type="button" aria-label="Spin" aria-pressed={prefs.autoSpin} title="Spin" onclick={() => toggle("autoSpin")}><iconify-icon icon="mdi:rotate-3d-variant"></iconify-icon></button>
    {/if}
  </div>
  <Inspector />
</aside>

<style>
  .drawer { position: absolute; z-index: calc(var(--raised-bar-layer) - 1);  /* under the corner bars even while one is raised or has a menu open */ top: calc(var(--toolbar-height) - var(--line-width)); right: var(--zero); bottom: var(--zero); width: var(--drawer-width); display: flex; flex-direction: column; background: var(--panel);
    transition: transform var(--drawer-slide) ease-out, visibility var(--zero) linear var(--drawer-slide); }
  .drawer.closed { transform: translateX(var(--full)); visibility: hidden; }
  /* Bars draw their own side lines (framed); the view and the inspector draw theirs the same way, so the drawer has one outer line. */
  .view { flex: none; height: min(calc(10 * var(--toolbar-step) + var(--line-width)), calc(round(down, 42%, var(--toolbar-step)) + var(--line-width))); position: relative; margin: calc(-1 * var(--line-width)) var(--zero); box-shadow: inset var(--line-width) var(--zero) var(--line), inset calc(-1 * var(--line-width)) var(--zero) var(--line); }
  .view > :global(*) { position: absolute; inset: var(--line-width); width: auto; height: auto; }
  .drawer > :global(.inspector) { box-shadow: inset var(--line-width) var(--zero) var(--line), inset calc(-1 * var(--line-width)) var(--zero) var(--line); margin-top: calc(-1 * var(--line-width)); }
</style>
