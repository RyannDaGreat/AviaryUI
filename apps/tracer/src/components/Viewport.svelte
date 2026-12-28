<!--
  Viewport: the path-traced canvas with its tool bar (gizmo mode, add, view tools, denoise, pause, resolution) and its
  status bar (what the tracer is doing, samples, time, size). Owns the render engine.
-->
<script>
  import {onMount} from "svelte";
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import {Engine} from "../lib/render/engine.js";
  import {app, commit, reportError} from "../lib/state.svelte.js";
  import {GENERATORS} from "../lib/scene/geometry.js";

  let {engine = $bindable(), onadd} = $props();
  let canvas = $state();

  const GIZMO_MODES = [
    {value: "translate", label: "Move", icon: "mdi:cursor-move", key: "W"},
    {value: "rotate", label: "Rotate", icon: "mdi:rotate-3d-variant", key: "E"},
    {value: "scale", label: "Scale", icon: "mdi:resize", key: "R"},
  ];
  const ADD_ITEMS = [
    ...["sphere", "box", "plane", "cylinder", "cone", "torus", "capsule", "disk"].map(type => ({value: type, label: type[0].toUpperCase() + type.slice(1)})),
    {value: "light:rect", label: "Area light"}, {value: "light:disk", label: "Disk light"},
    ...Object.values(GENERATORS).filter(generator => !generator.hidden).map(generator => ({value: `generator:${generator.name}`, label: generator.label})),
  ];
  const SCALES = [{value: 0.5, label: "½×"}, {value: 1, label: "1×"}, {value: 2, label: "2×"}];
  const MODE_TEXT = {compiling: "Getting ready", preview: "Rough preview", converging: "Sharpening", converged: "Sharp", paused: "Paused"};  // plain words: the picture sharpens as passes add up

  onMount(() => {
    try {
      engine = new Engine(canvas, {
        onStats: stats => { app.stats = stats; },
        onCamera: (state, final) => { app.doc.camera.position = state.position; app.doc.camera.target = state.target; },
        onTransform: (id, transform, final) => { const object = app.doc.objects.find(entry => entry.id === id); if (!object) return; Object.assign(object, transform); if (final) commit(); },
        onSelect: id => { app.selected = id; app.materialId = null; },
        onFocus: distance => { app.focusMode = false; if (distance === null) return; app.doc.camera.focusDistance = distance; app.doc.camera.dof = true; commit(); },
      });
    } catch (error) {
      reportError(new Error(`This browser cannot run the path tracer (WebGL2 with float render targets is needed). ${error.message}`));
      return;
    }
    window.tracerEngine = engine;  // for puppeteer checks and the console: the engine is the app's one renderer
    return () => engine.dispose();
  });

  $effect(() => { const doc = $state.snapshot(app.doc); engine?.setDoc(doc); });
  $effect(() => { engine?.select(app.selected); });
  $effect(() => { engine?.setGizmoMode(app.gizmo); });
  $effect(() => { if (engine) Object.assign(engine, {denoise: app.denoise, paused: app.paused, focusMode: app.focusMode, viewportSamples: app.viewportSamples, scale: app.scale}); });
  $effect(() => { if (engine) engine.gizmo.enabled = !app.focusMode; });  // picking focus: a click on the gizmo picks focus too, never drags the object
</script>

<section class="viewport" aria-label="Viewport">
  <div class="theme-toolbar" aria-label="Viewport tools">
    {#each GIZMO_MODES as mode (mode.value)}
      <button class="theme-control icon-button" class:active={app.gizmo === mode.value} type="button" aria-label={mode.label} aria-pressed={app.gizmo === mode.value} title="{mode.label} ({mode.key})" onclick={() => app.gizmo = mode.value}><iconify-icon icon={mode.icon}></iconify-icon></button>
    {/each}
    <div class="bar-slot sq-4">
      <Dropdown items={ADD_ITEMS} value={null} ariaLabel="Add object" onchange={onadd}>
        {#snippet trigger()}<iconify-icon icon="mdi:plus"></iconify-icon><span class="dd-trigger-label">Add</span>{/snippet}
      </Dropdown>
    </div>
    <div class="bar-fill"></div>
    <button class="theme-control icon-button" type="button" aria-label="Frame selection" title="Frame selection (F)" disabled={!app.selected} onclick={() => engine?.frameObject(app.selected)}><iconify-icon icon="mdi:fit-to-screen-outline"></iconify-icon></button>
    <button class="theme-control icon-button" class:active={app.focusMode} type="button" aria-label="Pick focus" aria-pressed={app.focusMode} title="Pick focus (P)" onclick={() => app.focusMode = !app.focusMode}><iconify-icon icon="mdi:target"></iconify-icon></button>
    <button class="theme-control icon-button" class:active={app.denoise} type="button" aria-label="Denoise" aria-pressed={app.denoise} title="Denoise (D)" onclick={() => app.denoise = !app.denoise}><iconify-icon icon="mdi:auto-fix"></iconify-icon></button>
    <button class="theme-control icon-button" class:active={app.paused} type="button" aria-label={app.paused ? "Resume" : "Pause"} aria-pressed={app.paused} title={app.paused ? "Resume tracing (Space)" : "Pause tracing (Space)"} onclick={() => app.paused = !app.paused}><iconify-icon icon={app.paused ? "mdi:play" : "mdi:pause"}></iconify-icon></button>
    <div class="bar-slot sq-2"><Dropdown items={SCALES} value={app.scale} ariaLabel="Resolution scale" onchange={value => app.scale = value} /></div>
  </div>
  <div class="stage" class:picking={app.focusMode}>
    <canvas bind:this={canvas} tabindex="-1" aria-label="Path traced view"></canvas>
    {#if app.focusMode}<div class="hint">Click the point to focus on</div>{/if}
  </div>
  <div class="theme-toolbar status" aria-label="Render status">
    <span class="bar-readout mode sq-5" class:live={app.stats.mode === "converging" || app.stats.mode === "preview"} role="status">{MODE_TEXT[app.stats.mode]}</span>
    <span class="bar-readout sq-5" title="Each pass adds light detail: more passes, less grain">{app.stats.samples} of {app.stats.target} passes</span>
    <span class="bar-readout sq-2">{app.stats.seconds.toFixed(1)} s</span>
    <span class="bar-readout sq-3">{app.stats.width} × {app.stats.height}</span>
    <div class="bar-fill"></div>
    <span class="bar-text help"><span>Drag orbit · Wheel zoom</span></span>
  </div>
</section>

<style>
  .viewport { position: absolute; inset: var(--zero); display: flex; flex-direction: column; background: var(--canvas); }
  .stage { position: relative; flex: 1; min-height: var(--zero); margin-top: calc(-1 * var(--line-width)); overflow: hidden; }  /* shares the tool bar's bottom line */
  .stage canvas { position: absolute; inset: var(--zero); width: var(--full); height: var(--full); display: block; outline: none; touch-action: none; }
  .stage.picking canvas { cursor: crosshair; }
  .hint { position: absolute; left: 50%; top: var(--space-large); transform: translateX(-50%); padding: var(--space-small) var(--space-medium); background: var(--raised); border: var(--line-width) solid var(--strong-line); font-size: var(--font-size-small); text-transform: uppercase; letter-spacing: var(--letter-spacing); pointer-events: none; }
  .status { margin-top: calc(-1 * var(--line-width)); }
  .status .bar-readout { justify-content: flex-start; }  /* fixed squares: the longest text of each fits, so nothing after it moves as numbers change */
  .mode.live { color: var(--accent); }
  .help > span { min-width: var(--zero); overflow: hidden; text-overflow: ellipsis; }  /* ellipsis does not apply to the text of a flex bar-text, only to an element inside it */
</style>
