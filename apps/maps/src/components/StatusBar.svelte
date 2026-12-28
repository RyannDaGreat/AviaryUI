<!--
  StatusBar: under the map. Pointer position, zoom, scale bar, the latest message (or a hint for the active tool), the map credits.
  The tile problem message is here too, so a map that cannot load is never silent.
-->
<script>
  import {app} from "../lib/state.svelte.js";
  import {formatPosition, metresPerPixel, niceScale} from "../lib/geo.js";
  import {squares} from "../aviary/bar/squares.js";

  let {oncredits} = $props();

  const SCALE_MAX_PX = 100;  // the scale bar is at most this wide
  const MESSAGE_SECONDS = 6;  // a message stays this long before the tool hint returns
  const HINTS = {
    select: "Click an item to select it; click empty ground to drop a pin.",
    point: "Click the map to place a point.",
    label: "Click the map to place a label.",
    line: "Click to add points. Double-click or Enter to finish. Backspace removes the last point.",
    polygon: "Click to add corners. Double-click or Enter to finish.",
    route: "Click to add route points: start, stops, end.",
    measure: "Click to measure along a path. Double-click or Enter to finish.",
    area: "Click corners to measure an area. Double-click or Enter to finish.",
  };

  let message = $state("");
  let timer;
  $effect(() => {
    message = app.message;
    clearTimeout(timer);
    if (message) timer = setTimeout(() => { app.message = ""; }, MESSAGE_SECONDS * 1000);
    return () => clearTimeout(timer);
  });

  const scale = $derived(niceScale(metresPerPixel(app.view.center[1], app.view.zoom), SCALE_MAX_PX, app.project.units));
  const shown = $derived(app.tileProblem || message || HINTS[app.mode]);
</script>

<footer class="theme-toolbar" aria-label="Status bar">
  <span class="bar-readout joined-control" use:squares={{min: 5}} title="Pointer position">{app.cursor ? formatPosition(app.cursor) : "—"}</span>
  <span class="bar-readout joined-control" use:squares={{min: 2}} title="Zoom">z {app.view.zoom.toFixed(1)}</span>
  <span class="bar-readout joined-control scale" use:squares={{min: 3}} title="Scale"><span class="scale-line" style:width={`${scale.pixels}px`}></span>{scale.label}</span>
  <span class="bar-text message" class:error-text={Boolean(app.tileProblem)} role="status"><span class="cut" title={shown}>{shown}</span></span>
  <span class="bar-text credit"><span>©</span><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a><span class="contributors">contributors</span></span>
  <button class="icon-button theme-control" type="button" aria-label="Credits" onclick={oncredits}><iconify-icon icon="mdi:information-outline"></iconify-icon></button>
</footer>

<style>
  .scale { gap: var(--space-small); }
  .scale-line { display: inline-block; height: var(--space-small); border: var(--line-width) solid var(--muted); border-top: var(--zero); }
  .credit { gap: var(--space-small); flex: none; }
  .credit a { color: inherit; }
  footer { container-type: inline-size; }
  .message { flex: 1 1 var(--zero); }
  /* container queries take literal widths: below 700px the fixed readouts, scale and credit leave no room for the message, so the credit drops "contributors" (the Credits button has the full text) */
  @container (max-width: 700px) { .contributors { display: none; } }
  .cut { overflow: hidden; text-overflow: ellipsis; }  /* the bar is a flex row, so the ellipsis needs its own block */
</style>
