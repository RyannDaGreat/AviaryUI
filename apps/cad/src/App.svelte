<!--
  Penguin CAD. The shell: five bars (application, features or sketch tools, view or constraints, status, shortcuts), the feature
  tree and parameters on the left, the 3D view (with the sketch editor on top while sketching) in the middle and the
  inspector on the right. The GL view is mounted once and never inside a conditional, so panel changes never recreate it.
  URL parameters (used by the audit scripts): demo, edit, pick, view, section, measure, theme, family.
-->
<script>
  import {onMount} from "svelte";
  import SplitPane from "./aviary/svelte/SplitPane.svelte";
  import Ask from "./aviary/svelte/Ask.svelte";
  import TopBar from "./ui/TopBar.svelte";
  import FeatureBar from "./ui/FeatureBar.svelte";
  import ViewBar from "./ui/ViewBar.svelte";
  import ConstraintBar from "./ui/ConstraintBar.svelte";
  import StatusBar from "./ui/StatusBar.svelte";
  import ShortcutBar from "./aviary/svelte/ShortcutBar.svelte";
  import CommandPalette from "./aviary/svelte/CommandPalette.svelte";
  import FeatureTree from "./ui/FeatureTree.svelte";
  import ParamsPanel from "./ui/ParamsPanel.svelte";
  import Inspector from "./ui/Inspector.svelte";
  import ShortcutsDialog from "./ui/ShortcutsDialog.svelte";
  import Viewport from "./ui/viewport/Viewport.svelte";
  import SketchCanvas from "./ui/sketch/SketchCanvas.svelte";
  import {cad} from "./ui/store.svelte.js";
  import {ui} from "./ui/ui.svelte.js";
  import {commands, context, palette, installCommands} from "./ui/registry.svelte.js";
  import "./ui/commandlist.js";  // registers every command
  import {startFeature, sketchOn, movePlane, finishSketch, cancelSketch, constrain, faceSketchPlane, views} from "./ui/actions.js";
  import {frameOfPlane, stdPlane, planeQuads, visibleOverlays, featureSelection} from "./ui/scene-data.js";
  import {edgeRef, distance, dot, modelSize} from "./cad/refs.js";
  import {DEMOS, cloneDemo} from "./cad/demos/index.js";

  const START_DEMO = DEMOS[0].id;
  const SIDE_SPLIT = 0.2, INSPECTOR_SPLIT = 0.78, TREE_SPLIT = 0.62;  // first layout: left pane 8 squares, right pane 9, tree above parameters
  const SAME_REF = 1e-3, PARALLEL = 0.999;  // a picked edge or face is the one already in a list when this close (relative to the model size) and parallel
  const QUERY = new URLSearchParams(location.search);

  let viewport = $state(), sketchCanvas = $state();
  let hoveredPlane = $state(null);

  const editing = $derived(cad.editFeature);
  const result = $derived(cad.result);
  const sketchFrame = $derived.by(() => {
    if (editing?.type !== "sketch") return null;
    try { return frameOfPlane(editing.plane, cad.params.scope); } catch { return null; }  // a bad plane offset shows as an error in the inspector's field
  });
  const lockedView = $derived(cad.mode === "sketch" && sketchFrame && ui.sketchView ? {frame: sketchFrame, zoom: ui.sketchView.zoom, panX: ui.sketchView.panX, panY: ui.sketchView.panY} : null);
  const sketchResult = $derived(result?.sketches.find(sketch => sketch.featureId === cad.editing) ?? null);
  const shownSketchId = $derived(editing?.sketch ?? (cad.doc.features.find(feature => feature.id === cad.selected)?.type === "sketch" ? cad.selected : null));
  const overlays = $derived(visibleOverlays(cad.doc.features, result?.sketches ?? [], {all: ui.showAllSketches, selectedId: shownSketchId, editingId: cad.mode === "sketch" ? cad.editing : null}));
  const planes = $derived(cad.mode === "pickPlane" ? planeQuads(result, hoveredPlane) : []);
  const bodyStyle = $derived(Object.fromEntries(Object.entries(cad.doc.bodies ?? {}).map(([id, meta]) => [id, {color: meta.color, hidden: meta.hidden}])));
  const pickMode = $derived(cad.mode === "pickPlane" ? "plane" : cad.mode === "sketch" ? "none" : ui.measuring ? "measure" : ui.pick === "edges" ? "edge" : ui.pick === "faces" ? "face" : "face+edge");
  const selection = $derived.by(() => {
    const feature = editing ?? cad.doc.features.find(entry => entry.id === cad.selected);
    const fromFeature = featureSelection(feature, result);
    return {faces: [...fromFeature.faces, ...ui.modelSelection.faces], edges: [...fromFeature.edges, ...ui.modelSelection.edges], bodies: ui.modelSelection.bodies};
  });
  const empty = $derived(cad.kernelState === "ready" && cad.doc.features.length === 0 && cad.mode === "part");

  $effect(() => { views.viewport = viewport; views.sketchCanvas = sketchCanvas; });  // the commands reach both canvases through these
  $effect(() => { if (import.meta.env.DEV) window.__cad = {viewport, sketchCanvas, cad, ui}; });  // dev only: the audit scripts read and drive the app through it
  $effect(() => { document.title = `${cad.doc.name} - Penguin CAD`; });
  $effect(() => { if (cad.mode !== "sketch") { ui.sketchStatus = null; ui.sketchView = null; ui.tool = "select"; } });
  $effect(() => { if (!editing) ui.pick = null; });
  $effect(() => { void cad.mode; cad.notice = null; });  // a notice belongs to what the user was doing: entering or leaving a sketch or plane pick clears it

  /**
   * Query. Whether a picked edge or face is the same place as a stored reference (point and parallel direction).
   *
   * @param {number[]} p - stored point
   * @param {number[]} d - stored direction (edge tangent or face normal)
   * @param {number[]} point
   * @param {number[]} direction
   * @returns {boolean}
   */
  function sameRef(p, d, point, direction) {
    return distance(p, point) <= SAME_REF * modelSize(result) && Math.abs(dot(d, direction)) >= PARALLEL;
  }

  // ---------- picking in the 3D view ----------

  /** Command. A click in the 3D view: choose a plane, fill the open feature's edge or face list, or select on the model. */
  function onpick(pick) {
    if (cad.mode === "pickPlane") {
      if (pick.kind === "plane") sketchOn(stdPlane(pick.planeId));
      else if (pick.kind === "face" && pick.info?.kind === "plane") sketchOn(faceSketchPlane(pick.info));
      return;
    }
    if (ui.pick && editing) { togglePicked(pick); return; }
    const picked = {bodyId: pick.bodyId, faceId: pick.faceId, edgeId: pick.edgeId};
    const same = (list, key) => list.some(item => item.bodyId === picked.bodyId && item[key] === picked[key]);
    if (pick.kind === "face") ui.modelSelection = {faces: same(ui.modelSelection.faces, "faceId") && !pick.shiftKey ? [] : [...(pick.shiftKey ? ui.modelSelection.faces : []), picked], edges: [], bodies: []};
    else if (pick.kind === "edge") ui.modelSelection = {faces: [], edges: same(ui.modelSelection.edges, "edgeId") && !pick.shiftKey ? [] : [...(pick.shiftKey ? ui.modelSelection.edges : []), picked], bodies: []};
    else ui.modelSelection = {faces: [], edges: [], bodies: []};
  }

  /** Command. Adds a picked edge or face to the open feature, or removes it when it is already there. */
  function togglePicked(pick) {
    if (ui.pick === "edges" && pick.kind === "edge") {
      const ref = edgeRef(pick.info);
      cad.editField(draft => {
        const at = draft.edges.findIndex(entry => sameRef(entry.p, entry.t, ref.p, ref.t));
        if (at >= 0) draft.edges.splice(at, 1); else draft.edges.push(ref);
      });
    } else if (ui.pick === "faces" && pick.kind === "face") {
      const ref = {p: [...(pick.info?.center ?? pick.point)], n: [...(pick.info?.normal ?? pick.normal)]};
      cad.editField(draft => {
        const at = draft.faces.findIndex(entry => sameRef(entry.p, entry.n, ref.p, ref.n));
        if (at >= 0) draft.faces.splice(at, 1); else draft.faces.push(ref);
      });
    }
  }

  /** Command. Hover in the 3D view: highlights a plane quad while choosing one, and feeds the status bar. */
  function onhover(pick) {
    ui.hover = pick;
    hoveredPlane = pick?.kind === "plane" ? pick.planeId : null;
  }

  // ---------- the sketcher ----------

  /** Command. The sketcher changed the sketch: a drag updates it live, a finished step records an undo step and rebuilds. */
  function onsketchchange(next, {commit}) {
    cad.editField(draft => { draft.entities = next.entities; draft.constraints = next.constraints; }, {commit, rebuild: commit});
  }

  // ---------- the window ----------

  /** Command. Warns before the window closes with unsaved changes. */
  function onbeforeunload(event) {
    if (cad.dirty) event.preventDefault();
  }

  onMount(() => {
    const removeKeys = installCommands();
    cad.load(cloneDemo(QUERY.get("demo") ?? START_DEMO));
    cad.startKernel();
    const edit = QUERY.get("edit");
    if (edit) cad.editExisting(edit);
    if (QUERY.get("pick") === "plane") { ui.planeTarget = "new"; cad.mode = "pickPlane"; }
    if (QUERY.has("measure")) ui.measuring = true;
    if (QUERY.has("section")) Object.assign(ui.section, {enabled: true, axis: QUERY.get("section") || "Y"});
    const view = QUERY.get("view");
    if (view) viewport.setView(view);
    return removeKeys;
  });
</script>

<svelte:window {onbeforeunload} />

<main class="app" aria-label="Penguin CAD">
  <TopBar onscreenshot={() => viewport.screenshot()} />
  <FeatureBar onstart={startFeature} onfinish={finishSketch} oncancel={cancelSketch} />
  {#if cad.mode === "sketch"}
    <ConstraintBar onconstrain={constrain} onconstruction={() => sketchCanvas.toggleConstruction()} ondelete={() => sketchCanvas.deleteSelection()} />
  {:else}
    <ViewBar onview={name => viewport.setView(name)} onfit={() => viewport.fit()} />
  {/if}
  <div class="main">
    <SplitPane orientation="horizontal" splits={[SIDE_SPLIT]}>
      {#snippet children(side)}
        {#if side === 0}
          <SplitPane orientation="vertical" splits={[TREE_SPLIT]}>
            {#snippet children(part)}
              {#if part === 0}<FeatureTree onsketchon={name => { ui.planeTarget = "new"; sketchOn(stdPlane(name)); }} />{:else}<ParamsPanel />{/if}
            {/snippet}
          </SplitPane>
        {:else}
          <SplitPane orientation="horizontal" splits={[(INSPECTOR_SPLIT - SIDE_SPLIT) / (1 - SIDE_SPLIT)]} snapFrom="end">
            {#snippet children(inner)}
              {#if inner === 0}
                <div class="stage">
                  <Viewport bind:this={viewport} bodies={result?.bodies ?? []} {bodyStyle} {overlays} {planes} {pickMode} {selection} displayMode={ui.displayMode}
                    projection={ui.projection} section={ui.section.enabled ? ui.section : null} {lockedView} showGrid={ui.showGrid} {onpick} {onhover} onmeasure={measure => ui.measure = measure} />
                  {#if cad.mode === "sketch" && editing && sketchFrame}
                    <SketchCanvas bind:this={sketchCanvas} sketch={editing} scope={cad.params.scope} tool={ui.tool} frameLabel={`Sketch on ${editing.plane.kind === "std" ? editing.plane.name : "face"}`}
                      regions={sketchResult?.regions} onchange={onsketchchange} onselection={ids => ui.sketchSelection = ids} onstatus={status => ui.sketchStatus = {...status, empty: !editing?.entities.length}}
                      onview={view => ui.sketchView = view} ontool={name => ui.tool = name} />
                  {/if}
                  {#if cad.kernelState !== "ready"}
                    <div class="overlay" role="status">
                      <p class="title">{cad.kernelState === "error" ? "The geometry kernel did not load" : "Starting the geometry kernel"}</p>
                      <p class="line">{cad.kernelState === "error" ? cad.kernelError : "OpenCascade is downloading and compiling once, in a background thread."}</p>
                      <div class="progress" aria-hidden="true"><span style:width={`${Math.round((cad.kernelFraction ?? 0) * 100)}%`}></span></div>
                    </div>
                  {:else if empty}
                    <div class="overlay empty">
                      <p class="title">An empty part</p>
                      <p class="line">Press S to sketch on a plane, or open a ready-made model from Demos.</p>
                    </div>
                  {/if}
                </div>
              {:else}
                <Inspector onsketchplane={movePlane} />
              {/if}
            {/snippet}
          </SplitPane>
        {/if}
      {/snippet}
    </SplitPane>
  </div>
  <StatusBar />
  <ShortcutBar {commands} {context} first={["command-palette"]} />
</main>

<ShortcutsDialog />
<CommandPalette {commands} {context} bind:open={palette.open} enabled={() => !context.dialog} />
<Ask />

<style>
  .app { position: fixed; inset: var(--zero); display: flex; flex-direction: column; background: var(--background); }
  .main { flex: 1; min-height: var(--zero); position: relative; margin-top: calc(-1 * var(--line-width)); margin-bottom: calc(-1 * var(--line-width)); }  /* shares the bars' lines above and below */
  .stage { position: absolute; inset: var(--zero); overflow: hidden; background: var(--canvas); --overlay-width: calc(9 * var(--toolbar-step) + var(--line-width)); }
  .overlay { position: absolute; left: 50%; top: 50%; translate: -50% -50%; width: var(--overlay-width); padding: var(--space-large); background: var(--panel); border: var(--line-width) solid var(--strong-line); pointer-events: none; }
  .overlay.empty { background: transparent; border-color: var(--line); }
  .title { margin: var(--zero); font-family: var(--font-label); font-size: var(--font-size-small); letter-spacing: var(--letter-spacing); text-transform: uppercase; color: var(--text); }
  .line { margin: var(--space-small) var(--zero) var(--zero); color: var(--muted); font-size: var(--font-size-small); line-height: 1.5; overflow-wrap: anywhere; }
  .progress { margin-top: var(--space-medium); height: var(--line-width); background: var(--line); }
  .progress span { display: block; height: var(--full); background: var(--accent); }
</style>
