<script module>
  // The chosen scope and its toggles outlive the pane: switching to the Cut page and back keeps them.
  const view = $state({
    scope: "waveform",
    colour: {waveform: false, parade: true, vectorscope: true, histogram: true},  // waveform: luma trace; the others in colour
    boost: false,
  });
</script>

<script>
  // Video scopes of the viewer's picture (Grade page, left pane): waveform, RGB parade, vectorscope and histogram. The
  // frame comes from viewerState.compositor.readScope (rows may be bottom-up from WebGL readPixels: no scope here
  // depends on row order). Maths in scopes/scopeMath.js, painting in scopes/scopeDraw.js.
  import {onMount} from "svelte";
  import {viewerState} from "./viewerState.svelte.js";
  import {registerGroup} from "../commands.svelte.js";
  import {drawScope, readScopeStyle} from "./scopes/scopeDraw.js";
  import {throttleDelay} from "./scopes/scopeMath.js";

  /** Readback size: 16:9 like most projects; 37k pixels read back and binned in about a millisecond, and 256 columns
      give the waveform about one source column per device pixel of a sidebar-wide plot. */
  const SAMPLE = {width: 256, height: 144};
  const MAX_RATE = 15;  // redraws per second: smooth enough to follow playback, light enough to leave the viewer its frames
  const FRAME_INTERVAL = 1000 / MAX_RATE;
  const SCOPES = [
    {id: "waveform", name: "Waveform", icon: "mdi:waveform"},
    {id: "parade", name: "RGB parade", icon: "mdi:view-parallel-outline"},
    {id: "vectorscope", name: "Vectorscope", icon: "mdi:crosshairs"},
    {id: "histogram", name: "Histogram", icon: "mdi:chart-histogram"},
  ];

  let root, box, canvas, probe;
  let picture = $state(false);  // whether the last draw had a frame
  let timer = 0;
  let lastDraw = 0;

  /**
   * Query. The compositor's last frame at the sample size, or null before it has drawn one.
   *
   * @param {{readScope: (width: number, height: number) => Uint8Array|null}} compositor
   * @returns {{rgba: Uint8Array, width: number, height: number}|null} (SAMPLE.height, SAMPLE.width, 4) RGBA bytes
   */
  function readFrame(compositor) {
    const rgba = compositor.readScope(SAMPLE.width, SAMPLE.height);
    if (!rgba) return null;
    if (rgba.length !== SAMPLE.width * SAMPLE.height * 4) throw new Error(`Scopes: readScope returned ${rgba.length} bytes, expected ${SAMPLE.width}x${SAMPLE.height} RGBA`);
    return {rgba, ...SAMPLE};
  }

  /** Command. Draws the chosen scope of the current frame (or its empty graticule) on the canvas. */
  function draw() {
    clearTimeout(timer);
    timer = 0;
    lastDraw = performance.now();
    if (!canvas.width || !canvas.height) return;
    const frame = viewerState.compositor ? readFrame(viewerState.compositor) : null;
    picture = !!frame;
    drawScope(canvas.getContext("2d"), {scope: view.scope, colour: view.colour[view.scope], boost: view.boost}, frame, readScopeStyle(root, probe));
  }

  /** Command. Draws soon, at most MAX_RATE times a second however often frames arrive. */
  function schedule() {
    if (!timer) timer = setTimeout(draw, throttleDelay(lastDraw, performance.now(), FRAME_INTERVAL));
  }

  $effect(() => {
    // Redraw on a new frame, another compositor, another scope or toggle.
    [viewerState.frameVersion, viewerState.compositor, view.scope, view.colour[view.scope], view.boost];
    schedule();
  });

  onMount(() => registerGroup("Scopes", [
    ...SCOPES.map(scope => ({id: `scope-${scope.id}`, label: scope.name, icon: scope.icon, state: () => view.scope === scope.id ? "Active" : undefined, run: () => { view.scope = scope.id; }})),
    {id: "scope-colour", label: "Colour trace", icon: "mdi:palette-outline", state: () => view.colour[view.scope], run: () => { view.colour[view.scope] = !view.colour[view.scope]; }},
    {id: "scope-boost", label: "Boost trace or log scale", icon: "mdi:brightness-6", state: () => view.boost, run: () => { view.boost = !view.boost; }},
  ]));

  onMount(() => {
    const resize = new ResizeObserver(([entry]) => {
      canvas.width = Math.round(entry.contentRect.width * devicePixelRatio);
      canvas.height = Math.round(entry.contentRect.height * devicePixelRatio);
      draw();  // resizing cleared the canvas: draw now, not after the throttle
    });
    resize.observe(box);
    const theme = new MutationObserver(schedule);  // the graticule and trace colours follow the theme
    theme.observe(document.documentElement, {attributes: true, attributeFilter: ["data-theme", "data-family"]});
    return () => { resize.disconnect(); theme.disconnect(); clearTimeout(timer); };
  });
</script>

<section class="pane scopes" aria-label="Scopes" bind:this={root}>
  <div class="theme-toolbar" aria-label="Scopes bar">
    {#each SCOPES as scope}
      <button class="icon-button theme-control theme-tab" class:active={view.scope === scope.id} type="button" aria-pressed={view.scope === scope.id}
        aria-label={scope.name} title={scope.name} onclick={() => view.scope = scope.id}><iconify-icon icon={scope.icon}></iconify-icon></button>
    {/each}
    <div class="bar-fill"></div>
    <button class="icon-button theme-control" class:on={view.colour[view.scope]} type="button" aria-pressed={view.colour[view.scope]}
      aria-label="Colour trace" title="Colour trace" onclick={() => view.colour[view.scope] = !view.colour[view.scope]}><iconify-icon icon="mdi:palette-outline"></iconify-icon></button>
    <button class="icon-button theme-control" class:on={view.boost} type="button" aria-pressed={view.boost}
      aria-label={view.scope === "histogram" ? "Log scale" : "Boost trace"} title={view.scope === "histogram" ? "Log scale" : "Boost trace"}
      onclick={() => view.boost = !view.boost}><iconify-icon icon="mdi:brightness-6"></iconify-icon></button>
  </div>
  <div class="plot" bind:this={box}>
    <canvas bind:this={canvas} aria-label="{SCOPES.find(scope => scope.id === view.scope).name} of the viewer picture"></canvas>
    {#if !picture}<p class="hint">No picture</p>{/if}
    <span class="probe" bind:this={probe} aria-hidden="true"></span>
  </div>
</section>

<style>
  .scopes {
    --scope-background: var(--canvas);
    --scope-grid: var(--strong-line);  /* --line nearly matches --canvas in light modes; the graticule must read in both */
    --scope-label: var(--muted);
    --scope-target: var(--muted);
    --scope-outline: var(--text);  /* the histogram's luma outline */
    --scope-trace: var(--accent);  /* single-colour traces: luma waveform, mono parade and vectorscope */
    --scope-red: #ff5a50; --scope-green: #4ee07c; --scope-blue: #4a8cff;  /* bright channel colours that add up to white on a dark scope */
    --scope-skin: #d99a6c;  /* the skin-tone line, in a skin colour */
    --scope-blend: lighter;  /* dark scopes add light, like a phosphor screen */
    --scope-gutter: calc(var(--toolbar-height) * 2 / 3);  /* room for the "100" level labels left of the waveform */
    --scope-inset: var(--space-small);  /* keeps the plot and its labels off the pane edges */
  }
  :global(:root[data-theme="light"]) .scopes {
    --scope-red: #d8322c; --scope-green: #1f9447; --scope-blue: #2459d6;  /* inks: on a light scope traces darken, so overlaps read */
    --scope-skin: #a8603a;
    --scope-blend: multiply;  /* light scopes darken like ink, so traces stay visible on the light canvas */
  }
  .plot { position: relative; flex: 1; min-height: var(--zero); background: var(--scope-background); }
  canvas { position: absolute; inset: var(--zero); width: var(--full); height: var(--full); display: block; }
  .hint { position: absolute; inset: var(--zero); margin: var(--zero); display: grid; place-items: center; color: var(--muted); font-size: var(--font-size-small); letter-spacing: var(--letter-spacing); text-transform: uppercase; pointer-events: none; }
  .probe { position: absolute; visibility: hidden; pointer-events: none; width: var(--scope-gutter); height: var(--scope-inset); font-family: var(--font-code); font-size: var(--font-size-small); }
</style>
