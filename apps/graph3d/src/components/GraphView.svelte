<!--
  The 3D view pane: its bar (camera presets, display switches, bounds), the WebGL view, and the status bar
  (trace readout, build time, size). Turns rows into render items, rebuilding only rows whose geometry changed.
-->
<script>
  import {onMount} from "svelte";
  import Popover from "../aviary/svelte/Popover.svelte";
  import {createView} from "../lib/scene/View.js";
  import {buildItem, geometryKey, colorRange} from "../lib/build.js";
  import {requestImplicit} from "../lib/geometry/implicitClient.js";
  import {formatNumber} from "../lib/doc/labels.js";
  import {DEFAULT_BOUNDS} from "../lib/doc/model.js";

  let {doc, descs, P, notice, onview, onbounds} = $props();

  const PRESETS = [{id: "iso", label: "Iso", key: "1"}, {id: "top", label: "Top", key: "2"}, {id: "front", label: "Front", key: "3"}, {id: "side", label: "Side", key: "4"}];
  const SWITCHES = [
    {key: "axes", label: "Axes (A)", icon: "mdi:axis-arrow"}, {key: "grid", label: "Floor grid (G)", icon: "mdi:grid"},
    {key: "box", label: "Box (B)", icon: "mdi:cube-outline"}, {key: "labels", label: "Tick labels (L)", icon: "mdi:numeric"},
    {key: "clip", label: "Clip to box (C)", icon: "mdi:box-cutter"}, {key: "trace", label: "Trace (T)", icon: "mdi:crosshairs-gps"},
    {key: "autoRotate", label: "Auto-rotate (R)", icon: "mdi:rotate-3d-variant"},
  ];
  const AXES = ["x", "y", "z"];

  let host, view = null;
  let trace = $state(null), frameMs = $state(0), buildMs = $state(0), triangles = $state(0), errors = $state(0);
  let implicitVersion = $state(0);  // bumps when a worker result arrives, so the items list refreshes
  const cache = new Map();  // row id -> {key, built, version}
  let version = 0;

  /** Query. CSS token values the WebGL view paints with, read from the page (they change with the theme). */
  function themeColors() {
    const style = getComputedStyle(document.documentElement);
    const read = name => style.getPropertyValue(name).trim();
    return {background: read("--canvas"), text: read("--text"), line: read("--line"), accent: read("--accent"), panel: read("--panel"), muted: read("--muted"), strong: read("--strong-line")};
  }

  onMount(() => {
    view = createView(host, {onTrace: info => { trace = info; }, onFrame: ms => { frameMs = ms; }});
    if (import.meta.env.DEV) window.__view = view;  // the audit scripts drive the view directly
    if (doc.camera) view.setCameraState(doc.camera);
    const observer = new MutationObserver(() => view.setOptions({...doc.view, colors: themeColors()}));  // a theme switch restyles the canvas
    observer.observe(document.documentElement, {attributes: true, attributeFilter: ["data-theme", "data-family"]});
    return () => { observer.disconnect(); view.dispose(); view = null; };
  });

  $effect(() => { view?.setBounds(doc.bounds); });
  $effect(() => { view?.setOptions({...doc.view, colors: themeColors()}); });
  $effect(() => { view?.setTraceEnabled?.(doc.view.trace); if (!doc.view.trace) trace = null; });

  $effect(() => {  // rows -> render items
    implicitVersion;
    if (!view) return;
    const started = performance.now();
    const bounds = $state.snapshot(doc.bounds);  // plain data: the implicit worker cannot receive a reactive proxy
    const items = [];
    let failed = 0, tris = 0;
    doc.rows.forEach((row, index) => {
      const desc = descs[index];
      if (!desc || ["empty", "error", "param", "define"].includes(desc.kind)) { cache.delete(row.id); return; }
      const key = geometryKey(row, desc, P, bounds, descs);
      let entry = cache.get(row.id);
      if (!entry || entry.key !== key) {
        entry = {key, bounds, built: buildItem(row, desc, P, bounds, descs), version: ++version, item: entry?.item ?? null};
        cache.set(row.id, entry);
        if (entry.built.job) runImplicit(row.id, entry);
        else entry.item = entry.built.item ?? null;
      }
      if (entry.built.error) failed++;
      if (!entry.item) return;
      const s = row.settings;  // styling fields update without a rebuild
      const item = {...entry.item, id: row.id, version: entry.version, visible: !row.hidden, color: row.color, colorMode: entry.item.type === "points" ? "solid" : s.colorMode, colormap: s.colormap,
        opacity: entry.item.type === "mesh" && ["surface", "implicit"].includes(desc.kind) ? s.opacity : 1};
      if (item.mesh && !row.hidden) tris += item.mesh.indices.length / 3;
      items.push(item);
    });
    for (const id of cache.keys()) if (!doc.rows.some(row => row.id === id)) cache.delete(id);
    view.setObjects(items);
    buildMs = performance.now() - started;
    triangles = tris;
    errors = failed;
  });

  /** Command. Sends an implicit surface to the worker; the result replaces the row's item if it is still current. */
  function runImplicit(id, entry) {
    requestImplicit(id, entry.built.job).then(result => {
      if (result.stale || cache.get(id) !== entry) return;
      if (result.error) { entry.built = {error: result.error}; implicitVersion++; return; }
      const mesh = {positions: result.positions, normals: result.normals, indices: result.indices, values: result.values};
      entry.item = {...entry.built.base, type: "mesh", mesh, valueRange: colorRange(result.values, entry.bounds.z, entry.built.isHeight)};
      entry.version = ++version;
      implicitVersion++;
    });
  }

  /** Command. Moves the camera to a preset. */
  export const setCamera = preset => view.setCamera(preset);
  /** Query. The camera, for saving with the document. */
  export const getCameraState = () => view.getCameraState();
  /** Command. Restores a saved camera, or the default view for none. */
  export const setCameraState = state => (state ? view.setCameraState(state) : view.setCamera("iso"));
  /** Command. A PNG of the view. */
  export const exportPNG = scale => view.exportPNG({scale});
  /** Command. An STL of the visible meshes. */
  export const exportSTL = () => view.exportSTL({binary: true});

  let draft = $state(null);  // the bounds being typed in the popover, as text
  /** Command. Starts editing the bounds from the document's values. */
  const editBounds = () => { draft = Object.fromEntries(AXES.map(axis => [axis, doc.bounds[axis].map(String)])); };
  /** Command. Applies the typed bounds when every one is a number and each low end is below its high end. */
  function applyBounds() {
    const next = Object.fromEntries(AXES.map(axis => [axis, draft[axis].map(Number)]));
    if (AXES.every(axis => next[axis].every(Number.isFinite) && next[axis][0] < next[axis][1])) onbounds(next);
  }
  const boundsValid = $derived(draft && AXES.every(axis => draft[axis].every(text => text.trim() !== "" && Number.isFinite(Number(text))) && Number(draft[axis][0]) < Number(draft[axis][1])));
</script>

<section class="pane" aria-label="Graph">
  <div class="theme-toolbar" aria-label="View bar">
    {#each PRESETS as preset (preset.id)}
      <button class="theme-control sq-2" type="button" title="{preset.label} view ({preset.key})" onclick={() => setCamera(preset.id)}>{preset.label}</button>
    {/each}
    {#each SWITCHES as s (s.key)}
      <button class="theme-control icon-button" type="button" aria-label={s.label} aria-pressed={doc.view[s.key]} class:active={doc.view[s.key]} onclick={() => onview(s.key, !doc.view[s.key])}><iconify-icon icon={s.icon}></iconify-icon></button>
    {/each}
    <button class="theme-control icon-button" type="button" aria-label={doc.view.projection === "perspective" ? "Orthographic" : "Perspective"}
      onclick={() => onview("projection", doc.view.projection === "perspective" ? "orthographic" : "perspective")}><iconify-icon icon={doc.view.projection === "perspective" ? "mdi:perspective-less" : "mdi:perspective-more"}></iconify-icon></button>
    <div class="bar-fill"></div>
    <Popover label="Bounds" class="sq-3" align="end" bind:open={() => draft !== null, open => (open ? editBounds() : (draft = null))}>
      {#snippet trigger()}<iconify-icon icon="mdi:resize"></iconify-icon>Bounds{/snippet}
      {#snippet children(close)}
        <form class="bounds" onsubmit={event => { event.preventDefault(); applyBounds(); close(true); }}>
          {#each AXES as axis (axis)}
            <div class="theme-toolbar framed" aria-label="{axis} range">
              <span class="bar-label joined-control sq-1 var">{axis}</span>
              <label class="joined-control bar-input fill"><input type="text" aria-label="{axis} min" bind:value={draft[axis][0]} /></label>
              <span class="bar-label joined-control sq-1">to</span>
              <label class="joined-control bar-input fill"><input type="text" aria-label="{axis} max" bind:value={draft[axis][1]} /></label>
            </div>
          {/each}
          <div class="theme-toolbar framed" aria-label="Aspect">
            <button class="theme-control sq-3" type="button" class:active={doc.view.aspect === "cube"} aria-pressed={doc.view.aspect === "cube"} onclick={() => onview("aspect", "cube")}>Cube</button>
            <button class="theme-control sq-3" type="button" class:active={doc.view.aspect === "equal"} aria-pressed={doc.view.aspect === "equal"} onclick={() => onview("aspect", "equal")}>Equal</button>
            <div class="bar-fill"></div>
          </div>
          <div class="theme-toolbar framed" aria-label="Bounds actions">
            <button class="theme-control sq-3" type="button" onclick={() => { draft = Object.fromEntries(AXES.map(axis => [axis, DEFAULT_BOUNDS[axis].map(String)])); }}>Default</button>
            <div class="bar-fill"></div>
            <button class="theme-control bar-primary sq-3" type="submit" disabled={!boundsValid}>Apply</button>
          </div>
        </form>
      {/snippet}
    </Popover>
  </div>
  <div class="canvas theme-canvas" bind:this={host}></div>
  <div class="theme-toolbar status-bar" aria-label="Status bar">
    {#each AXES as axis, i (axis)}
      <span class="joined-control bar-readout sq-3 coord" role="status" aria-label="Trace {axis}"><span class="var">{axis}</span>{trace ? formatNumber(trace.point[i]) : "—"}</span>
    {/each}
    <span class="bar-text grow" role="status">{errors ? `${errors} row${errors > 1 ? "s" : ""} with errors` : notice || (trace ? `Row ${doc.rows.findIndex(r => r.id === trace.id) + 1}` : "Drag orbit · right-drag pan · wheel zoom")}</span>
    <span class="joined-control bar-readout sq-4" title="Triangles">{triangles.toLocaleString()} tris</span>
    <span class="joined-control bar-readout sq-3" title="Build time">{Math.round(buildMs)} ms</span>
    <span class="joined-control bar-readout sq-3" title="Frame time">{frameMs ? `${Math.round(frameMs)} ms/f` : "idle"}</span>
  </div>
</section>

<style>
  .pane { position: absolute; inset: var(--zero); display: flex; flex-direction: column; background: var(--background); overflow: hidden; }
  .canvas { flex: 1; min-height: var(--zero); position: relative; margin-top: calc(-1 * var(--line-width)); margin-bottom: calc(-1 * var(--line-width)); }  /* under the bars' lines on both sides */
  .status-bar { position: relative; }
  .coord { justify-content: space-between; }
  .var { font-family: var(--font-code); color: var(--muted); text-transform: none; }
  .coord .var { margin-right: var(--space-small); }
  .grow { flex: 1; }
  .bounds { width: calc(var(--panel-width) - 2 * var(--line-width)); padding: var(--space-medium); display: flex; flex-direction: column; }  /* the panel's outer edge spans eight squares; framed bars sit inside its padding, like a small dialog, so no line doubles at the panel's border */
  .bounds > :global(.theme-toolbar + .theme-toolbar) { margin-top: calc(-1 * var(--line-width)); }
  .fill { flex: 1; min-width: var(--zero); }
</style>
