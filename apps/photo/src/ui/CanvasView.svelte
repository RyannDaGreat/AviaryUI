<!--
  CanvasView: the photo, full bleed. One WebGL canvas (the app's shared renderer) draws the active document with zoom, pan,
  marching ants and the pixel grid. PanZoom (SvelteLib) handles wheel, pinch and two-finger pan; this view routes pointer
  events to the current tool, draws the tool's overlay and keeps the editor's view and the viewport size in sync.
-->
<script>
  import {onMount} from "svelte";
  import PanZoom from "../aviary/svelte/PanZoom.svelte";
  import {app, activeEditor, notify} from "../state/app.svelte.js";
  import {getRenderer} from "../state/render.js";
  import {toolById} from "../tools/registry.js";
  import {effectivePressure} from "../engine/brush.js";
  import {hexToRgba} from "../engine/gl/compositor.js";

  const CHECK_LIGHT = [0.8, 0.8, 0.8, 1];  // transparency checkerboard: the two classic greys, readable in every theme
  const CHECK_PAPER = [1, 1, 1, 1];
  const CHECK_CELL = 8;  // CSS pixels per checker square
  const GRID_COLOR = [0.5, 0.5, 0.5, 0.45];
  const PAN_BUTTON = 1;  // the middle mouse button pans
  /* No zoom limits of our own (PanZoom's default top is 1e6). The one bound: a zoom of 0 collapses the view matrix and has
     no inverse, so pointer positions could not be turned back into pixels. */
  const MIN_ZOOM = Number.EPSILON, MAX_ZOOM = Infinity;

  let stage = $state(), panzoom = $state(), size = $state({w: 0, h: 0});
  let renderer = null, failure = $state(null), activeId = null, dirty = true, cursorStyle = $state("default");
  let editor = $derived(activeEditor());
  let tool = $derived(toolById(app.tool));
  let overlay = $derived(tool?.impl?.overlay);

  onMount(() => {
    try { renderer = getRenderer(); } catch (error) { failure = error.message; console.error(error); return; }
    stage.prepend(renderer.canvas);
    let frame = requestAnimationFrame(function loop(now) {
      const e = activeEditor();
      if (e && renderer && size.w > 0 && (dirty || e.doc.selection)) { draw(e, now / 1000); dirty = false; }
      frame = requestAnimationFrame(loop);
    });
    return () => cancelAnimationFrame(frame);
  });

  $effect(() => { app.viewportSize = {w: size.w, h: size.h}; });

  $effect(() => {  // anything that changes the picture
    const e = editor;
    if (!e) return;
    void [e.generation, e.view.zoom, e.view.panX, e.view.panY, app.grid, app.quickMask, app.theme, app.family, size.w, size.h];
    dirty = true;
  });

  $effect(() => {  // a document just opened or switched to: show it whole; a view changed by commands drives PanZoom
    const e = editor;
    if (!e || !panzoom || size.w === 0) return;
    activeId = e.id;
    panzoom.api.setViewport({zoom: e.view.zoom, panX: e.view.panX, panY: e.view.panY});
  });

  /** Command (GPU). Draw one frame of the editor's document onto the shared canvas. */
  function draw(e, time) {
    const {canvas, compositor} = renderer;
    const dpr = devicePixelRatio;
    const w = Math.round(size.w * dpr), h = Math.round(size.h * dpr);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    const style = getComputedStyle(document.documentElement);
    const target = compositor.composite(e, e.doc, e.scene, e.generation);
    compositor.present(e, target, e.doc, e.view, {
      dpr, pasteboard: hexToRgba(style.getPropertyValue("--canvas").trim()), checkA: CHECK_LIGHT, checkB: CHECK_PAPER, checkSize: CHECK_CELL,
      selection: e.doc.selection, time, grid: app.grid, gridColor: GRID_COLOR, quickMask: app.quickMask,
    });
  }

  /** Query. The tool context for a pointer event (see tools/registry.js for its fields). */
  function context(event, points = [event]) {
    const rect = stage.getBoundingClientRect(), view = editor.view;
    const toDoc = (x, y) => ({x: (x - rect.left - view.panX) / view.zoom, y: (y - rect.top - view.panY) / view.zoom});
    return {
      editor, p: toDoc(event.clientX, event.clientY), screen: {x: event.clientX - rect.left, y: event.clientY - rect.top}, pressure: effectivePressure(event), buttons: event.buttons,
      points: points.map(q => ({...toDoc(q.clientX, q.clientY), p: effectivePressure(q)})),
      shift: event.shiftKey, alt: event.altKey, ctrl: event.ctrlKey || event.metaKey, event,
    };
  }

  let pointer = null;  // {id, impl} while a pointer is down

  /** Command. Pointer pressed on the photo: pan when Space or the middle button is held, else start the tool's stroke. */
  function down(event) {
    if (!editor || pointer || (event.pointerType === "mouse" && event.button > PAN_BUTTON)) return;
    const wantsPan = app.spaceHeld || event.button === PAN_BUTTON;
    const impl = wantsPan ? toolById("hand").impl : tool.impl;
    pointer = {id: event.pointerId, impl};
    stage.setPointerCapture(event.pointerId);
    event.preventDefault();
    stage.focus({preventScroll: true});
    run(() => impl.down?.(context(event)));
  }

  /** Command. Pointer moved: pan, or feed the tool its coalesced points (pen pressure included), or just hover. */
  function move(event) {
    if (!editor) return;
    const coalesced = event.getCoalescedEvents?.() ?? [];
    const ctx = context(event, coalesced.length ? coalesced : [event]);
    app.cursor = {x: Math.floor(ctx.p.x), y: Math.floor(ctx.p.y), inside: ctx.p.x >= 0 && ctx.p.y >= 0 && ctx.p.x < editor.doc.width && ctx.p.y < editor.doc.height};
    cursorStyle = (app.spaceHeld ? toolById("hand").impl : tool.impl).cursor?.(ctx) ?? "default";
    if (pointer) { if (event.pointerId === pointer.id) run(() => pointer.impl.move?.(ctx)); }
    else run(() => tool.impl.hover?.(ctx));
  }

  /** Command. Pointer released: finish the pan or the tool's stroke. */
  function up(event) {
    if (!pointer || event.pointerId !== pointer.id) return;
    const impl = pointer.impl;
    pointer = null;
    run(() => impl.up?.(context(event)));
  }

  /** Command. Pointer left the photo: tell the info cluster and the tool. */
  function leave() {
    app.cursor = {...app.cursor, inside: false};
    tool?.impl?.leave?.();
  }

  /** Command. Cancel a drag in progress (a second finger landed: that is a pinch, not a stroke). */
  function cancelDrag() {
    if (!pointer) return;
    pointer.impl.cancel?.(editor);
    pointer = null;
  }

  /** Command. Run a tool handler; a failure is reported in the status line and then thrown again. */
  function run(fn) {
    try { fn(); } catch (error) { notify(`${tool.label} failed: ${error.message}`, "error"); pointer = null; throw error; }
  }

  const TEXT_FIELDS = "input, textarea, select, [contenteditable]";

  /** Command. Space held pans, as in other editors; the other shortcuts live in the command registry. */
  function keydown(event) {
    if (event.code === "Space" && !event.repeat && editor && !event.target.closest?.(`${TEXT_FIELDS}, button`)) {
      app.spaceHeld = true;
      event.preventDefault();
    }
    if (event.defaultPrevented || !editor || event.target.closest?.(TEXT_FIELDS)) return;
    const keyContext = {editor, shift: event.shiftKey, alt: event.altKey, ctrl: event.ctrlKey || event.metaKey};
    if (tool?.impl?.keydown?.(keyContext, event)) event.preventDefault();
  }

  /** Command. Space released: stop panning with the pointer. */
  function keyup(event) {
    if (event.code === "Space") app.spaceHeld = false;
  }
</script>

<svelte:window onkeydown={keydown} onkeyup={keyup} onblur={() => { app.spaceHeld = false; }} />

<div class="canvas-view">
  <PanZoom bind:this={panzoom} minZoom={MIN_ZOOM} maxZoom={MAX_ZOOM} onviewport={vp => { if (editor) Object.assign(editor.view, vp); }}>
    {#snippet children()}
      <div class="stage" bind:this={stage} bind:clientWidth={size.w} bind:clientHeight={size.h} style:cursor={cursorStyle} role="application" aria-label="Image canvas"
        tabindex="-1" onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up} onpointerleave={leave} ontouchstart={event => { if (event.touches.length > 1) cancelDrag(); }}>
        {#if failure}<p class="failure" role="alert">{failure}</p>{/if}
        {#if editor && overlay}{@const Overlay = overlay}<div class="overlay"><Overlay {editor} /></div>{/if}
      </div>
    {/snippet}
  </PanZoom>
</div>

<style>
  .canvas-view { position: absolute; inset: var(--zero); background: var(--canvas); }
  .stage { position: absolute; inset: var(--zero); touch-action: none; outline: none; user-select: none; }
  .stage :global(canvas.gl-view) { position: absolute; inset: var(--zero); width: var(--full); height: var(--full); display: block; }
  .overlay { position: absolute; inset: var(--zero); pointer-events: none; overflow: hidden; }
  .failure { position: absolute; inset: var(--zero); display: grid; place-items: center; margin: var(--zero); padding: var(--space-large); text-align: center; color: var(--color-error); }
</style>
