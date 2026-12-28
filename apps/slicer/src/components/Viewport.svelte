<!--
  Viewport: the WebGL canvas, floating exactly over an anchor element in the centre pane (the canvas lives outside SplitPane:
  a pane that re-renders must never recreate the GL context). Owns the SceneView and keeps it in step with the store.
-->
<script>
  import {onMount, tick, untrack} from "svelte";
  import {SceneView} from "../viewport/scene.js";
  import {store} from "../store/store.svelte.js";
  import {fitWarnings, dropToBed} from "../lib/placement.js";
  import {layFlatOnFace, startSlice} from "../lib/actions.js";
  import StartCard from "./StartCard.svelte";

  let {anchor, scene = $bindable(null)} = $props();
  let canvas, root, box = $state({left: 0, top: 0, width: 0, height: 0});
  const DEG = Math.PI / 180;

  /** Command. Copies the anchor's rectangle (relative to the float's offset parent). */
  function track() {
    if (!anchor || !root) return;
    const a = anchor.getBoundingClientRect(), parent = root.offsetParent.getBoundingClientRect();
    box = {left: a.left - parent.left, top: a.top - parent.top, width: a.width, height: a.height};
  }

  onMount(() => {
    const live = (id, change) => store.setModels(store.models.map(model => model.id === id ? change(model) : model));
    scene = new SceneView(canvas, {
      onPick: (id, face) => {
        if (id !== null && store.layFlatMode && face !== null) layFlatOnFace(id, face);
        else store.selected = id;
      },
      onMoveStart: () => store.checkpoint(),
      onMove: (id, x, y) => live(id, model => ({...model, pos: [x, y, model.pos[2]]})),
      onMoveEnd: () => {},
      onGizmoStart: () => store.checkpoint(),
      onGizmo: (id, t) => live(id, model => ({...model, pos: t.pos, quat: t.quat, scale: t.scale})),
      onGizmoEnd: id => live(id, dropToBed),
    });
    const observer = new ResizeObserver(() => { track(); });
    observer.observe(anchor);
    observer.observe(document.body);
    window.addEventListener("resize", track);
    track();
    return () => { observer.disconnect(); window.removeEventListener("resize", track); scene.dispose(); scene = null; };
  });

  $effect(() => { void anchor; tick().then(track); });
  $effect(() => { scene?.resize(box.width, box.height); });
  $effect(() => { const v = store.values; scene?.setBed(v.bedX, v.bedY, v.maxZ); });
  $effect(() => {
    if (!scene) return;
    const {bedX, bedY, maxZ, supportAngle} = store.values;
    const outside = new Set(store.models.filter(model => fitWarnings(model, bedX, bedY, maxZ).some(w => !w.startsWith("Floats"))).map(model => model.id));
    scene.setModels(store.models, store.selected, outside, store.showOverhangs ? Math.sin(supportAngle * DEG) : null);
  });
  $effect(() => { scene?.setTool(store.tool); });
  $effect(() => { scene?.setLayFlat(store.layFlatMode); });
  let framed = null;  // the toolpath the camera was last fitted to
  $effect(() => {
    const view = store.view, parsed = store.slice.parsed;
    scene?.setToolpath(parsed);
    scene?.setMode(view);
    if (view === "preview") untrack(() => {
      applyPreview();
      if (parsed && parsed !== framed) { framed = parsed; scene?.setView("iso"); }  // a new print: fit the camera to it once
    });
  });
  $effect(() => { const p = store.preview; void [p.head, p.colorBy, p.showTravel, p.singleLayer, p.hidden]; applyPreview(); });
  $effect(() => { void [store.theme, store.family]; tick().then(() => scene?.applyTheme()); });

  /** Command. Pushes the preview state to the scene and publishes the colour range. */
  function applyPreview() {
    if (!scene?.toolpath) return;
    const p = store.preview;
    scene.setPreview({head: Math.min(p.head, scene.toolpath.parsed.n), colorBy: p.colorBy, showTravel: p.showTravel, singleLayer: p.singleLayer, hidden: p.hidden});
    const range = scene.toolpath.ranges[p.colorBy] ?? [0, 1];
    if (range[0] !== p.range[0] || range[1] !== p.range[1]) p.range = range;
  }
</script>

<div class="float" bind:this={root} style:left="{box.left}px" style:top="{box.top}px" style:width="{box.width}px" style:height="{box.height}px">
  <canvas bind:this={canvas} aria-label="3D view" tabindex="-1"></canvas>
  <div class="plate-info" aria-label="Build volume">{store.activeProfile("printer").name}: {store.values.bedX} × {store.values.bedY} × {store.values.maxZ} mm</div>
  {#if store.view === "prepare" && !store.models.length}
    <StartCard />
  {:else if store.view === "preview" && !store.slice.parsed}
    <div class="hint" role="status">
      <p>Nothing sliced yet.</p>
      <button class="theme-control" type="button" onclick={startSlice}>Slice now</button>
    </div>
  {/if}
</div>

<style>
  .float { position: absolute; z-index: 1; overflow: hidden; }
  canvas { display: block; width: var(--full); height: var(--full); outline: none; }
  .plate-info { position: absolute; left: var(--space-medium); bottom: var(--space-small); color: var(--muted); font-family: var(--font-code); font-size: var(--font-size-small); pointer-events: none; }
  .hint { position: absolute; inset: var(--zero); display: grid; place-content: center; justify-items: center; gap: var(--space-medium); pointer-events: none; color: var(--muted); }
  .hint p { margin: var(--zero); }
  .hint button { pointer-events: auto; padding: var(--zero) var(--space-large); height: var(--toolbar-height); border: var(--line-width) solid var(--line); }
</style>
