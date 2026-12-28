<!--
  The settings drawer of one row: colour, shading, ranges, resolution, lines and the kind's own options.
  Every bar starts with a three-square label, so the fields line up in one column down the drawer.
-->
<script>
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import {PALETTE} from "../lib/doc/model.js";
  import {COLORMAPS, colormapGradientCSS} from "../lib/geometry/colormap.js";
  import {formatNumber} from "../lib/doc/labels.js";

  let {row, desc, onsettings, onslider} = $props();
  const s = $derived(row.settings);
  const kind = $derived(desc.kind);
  const shaded = $derived(["surface", "implicit", "curve", "ode", "field", "points", "point"].includes(kind));
  const mapped = $derived(["surface", "implicit", "curve", "ode", "field"].includes(kind));
  const meshy = $derived(kind === "surface" || kind === "implicit");
  const rangeNames = $derived(kind === "surface" ? desc.params : kind === "curve" ? [desc.param ?? "t"] : []);
  const defaultRanges = $derived(kind === "surface" ? desc.ranges : kind === "curve" ? [desc.range] : []);
  const mapItems = COLORMAPS.map(name => ({value: name, label: name}));
  const RESOLUTIONS = {surface: [32, 64, 96, 128, 160, 192, 256], implicit: [32, 48, 64, 80, 96, 128, 160]};  // grid cells per side; implicit costs grow with the cube, so its steps are smaller
  const MAP_DEFAULT = {surface: "z", implicit: "z", curve: "t", ode: "t", field: "|F|"};
  // Slider ends. Opacity 0..1 is the alpha range. Thickness, point size and arrows per side start at the smallest value that
  // still draws something (0 is no tube, no dot, no arrows; one arrow per side sits in the box centre). Their tops are only
  // where the slider stops (a range needs two ends); see the limits report.
  const OPACITY = {min: 0, max: 1, step: 0.01}, THICKNESS = {min: 0.1, max: 4, step: 0.1}, POINT_SIZE = {min: 0.1, max: 4, step: 0.1}, DENSITY = {min: 1, max: 16, step: 1};
  const SLIDER_MODES = [{value: "loop", label: "Loop"}, {value: "bounce", label: "Bounce"}, {value: "once", label: "Once"}];

  /** Command. Sets one range bound of the row, starting from the kind's defaults. */
  function setRange(which, end, text) {
    const ranges = $state.snapshot(s.ranges ?? defaultRanges).map(pair => [...pair]);  // a snapshot: the stored ranges are a reactive proxy that structuredClone cannot copy
    ranges[which][end] = text;
    onsettings({ranges});
  }
  /** Command. Sets a numeric setting when the text parses to a finite number; anything else waits for more typing. */
  function setNumber(key, text) {
    const value = Number(text);
    if (text.trim() !== "" && Number.isFinite(value)) onsettings({[key]: value});
  }
  /** Command. Sets one coordinate of the ODE start point. */
  function setStart(axis, text) {
    const start = [...s.start];
    start[axis] = text;
    onsettings({start});
  }
</script>

<div class="drawer" aria-label="Settings of row">
  {#if shaded}
    <div class="theme-toolbar" aria-label="Colour">
      <span class="bar-label joined-control sq-3">Colour</span>
      {#each PALETTE as color (color)}
        <button class="theme-control icon-button chip" type="button" aria-label="Colour {color}" aria-pressed={row.color === color} class:active={row.color === color} style="--chip: {color}" onclick={() => onsettings({}, {color})}><span></span></button>
      {/each}
      <label class="joined-control sq-1 picker" title="Custom colour"><input type="color" value={row.color} aria-label="Custom colour" oninput={event => onsettings({}, {color: event.currentTarget.value})} /><span style="--chip: {row.color}"></span></label>
      <div class="bar-fill"></div>
    </div>
  {/if}
  {#if mapped}
    <div class="theme-toolbar" aria-label="Shading">
      <span class="bar-label joined-control sq-3">Shading</span>
      <button class="theme-control sq-2" type="button" class:active={s.colorMode === "solid"} aria-pressed={s.colorMode === "solid"} onclick={() => onsettings({colorMode: "solid"})}>Solid</button>
      <button class="theme-control sq-2" type="button" class:active={s.colorMode === "value"} aria-pressed={s.colorMode === "value"} onclick={() => onsettings({colorMode: "value"})}>Map</button>
      <div class="bar-slot bar-fill map-slot">
        <Dropdown items={mapItems} value={s.colormap} ariaLabel="Colour map" onchange={value => onsettings({colormap: value, colorMode: "value"})}>
          {#snippet item(it)}<span class="map-item"><span class="ramp" style="background: {colormapGradientCSS(it.value, 8)}"></span>{it.label}</span>{/snippet}
          {#snippet trigger(current)}<span class="map-item"><span class="ramp" style="background: {colormapGradientCSS(current?.value ?? 'viridis', 8)}"></span>{current?.label}</span>{/snippet}
        </Dropdown>
      </div>
    </div>
    <div class="theme-toolbar" aria-label="Map by">
      <span class="bar-label joined-control sq-3">Map by</span>
      <label class="bar-field"><input type="text" spellcheck="false" aria-label="Colour expression" placeholder={MAP_DEFAULT[kind]} value={s.colorExpr} oninput={event => onsettings({colorExpr: event.currentTarget.value, colorMode: "value"})} /></label>
    </div>
  {/if}
  {#each rangeNames as name, which (name)}
    <div class="theme-toolbar" aria-label="Range of {name}">
      <span class="bar-label joined-control sq-3"><span class="var">{name}</span> range</span>
      <label class="joined-control bar-input fill"><input type="text" aria-label="{name} from" value={(s.ranges ?? defaultRanges)[which][0]} oninput={event => setRange(which, 0, event.currentTarget.value)} /></label>
      <span class="bar-label joined-control sq-1">to</span>
      <label class="joined-control bar-input fill"><input type="text" aria-label="{name} to" value={(s.ranges ?? defaultRanges)[which][1]} oninput={event => setRange(which, 1, event.currentTarget.value)} /></label>
    </div>
  {/each}
  {#if meshy}
    <div class="theme-toolbar" aria-label="Resolution">
      <span class="bar-label joined-control sq-3">Detail</span>
      <div class="bar-slot sq-3"><Dropdown items={RESOLUTIONS[kind].map(n => ({value: n, label: `${n} cells`}))} value={kind === "surface" ? s.resolution : s.implicitRes} ariaLabel="Resolution"
        onchange={value => onsettings(kind === "surface" ? {resolution: value} : {implicitRes: value})} /></div>
      <span class="bar-label joined-control sq-3">Opacity</span>
      <input class="g3d-slider" type="range" {...OPACITY} value={s.opacity} aria-label="Opacity" oninput={event => onsettings({opacity: Number(event.currentTarget.value)})} />
      <span class="joined-control bar-readout sq-2">{Math.round(s.opacity * 100)}%</span>
    </div>
    <div class="theme-toolbar" aria-label="Lines">
      <span class="bar-label joined-control sq-3">Lines</span>
      {#if kind === "surface"}<button class="theme-control sq-2" type="button" class:active={s.gridLines} aria-pressed={s.gridLines} onclick={() => onsettings({gridLines: !s.gridLines})}>Grid</button>{/if}
      <button class="theme-control sq-3" type="button" class:active={s.contours} aria-pressed={s.contours} onclick={() => onsettings({contours: !s.contours})}>Contours</button>
      <button class="theme-control sq-2" type="button" class:active={s.project} aria-pressed={s.project} onclick={() => onsettings({project: !s.project, contours: s.contours || !s.project})}>Floor</button>
      <label class="joined-control bar-input sq-3">Levels<input type="text" aria-label="Contour levels" value={s.contourCount} oninput={event => setNumber("contourCount", event.currentTarget.value)} /></label>
      <div class="bar-fill"></div>
    </div>
  {/if}
  {#if kind === "curve" || kind === "ode"}
    <div class="theme-toolbar" aria-label="Tube">
      <span class="bar-label joined-control sq-3">Thickness</span>
      <input class="g3d-slider" type="range" {...THICKNESS} value={s.radius} aria-label="Thickness" oninput={event => onsettings({radius: Number(event.currentTarget.value)})} />
      <span class="joined-control bar-readout sq-2">{formatNumber(s.radius)}×</span>
    </div>
  {/if}
  {#if kind === "curve"}
    <div class="theme-toolbar" aria-label="Samples">
      <span class="bar-label joined-control sq-3">Samples</span>
      <label class="joined-control bar-input sq-3"><input type="text" aria-label="Samples" value={s.samples} oninput={event => setNumber("samples", event.currentTarget.value)} /></label>
      <div class="bar-fill"></div>
    </div>
  {/if}
  {#if kind === "ode"}
    <div class="theme-toolbar" aria-label="Start point">
      <span class="bar-label joined-control sq-3">Start</span>
      {#each ["x", "y", "z"] as axis, i (axis)}<label class="joined-control bar-input fill"><span class="var">{axis}</span><input type="text" aria-label="Start {axis}" value={s.start[i]} oninput={event => setStart(i, event.currentTarget.value)} /></label>{/each}
    </div>
    <div class="theme-toolbar" aria-label="Integration">
      <span class="bar-label joined-control sq-3">Time step</span>
      <label class="joined-control bar-input fill"><input type="text" aria-label="Time step" value={s.dt} oninput={event => onsettings({dt: event.currentTarget.value})} /></label>
      <span class="bar-label joined-control sq-2">Steps</span>
      <label class="joined-control bar-input fill"><input type="text" aria-label="Steps" value={s.steps} oninput={event => setNumber("steps", event.currentTarget.value)} /></label>
    </div>
  {/if}
  {#if kind === "field"}
    <div class="theme-toolbar" aria-label="Density">
      <span class="bar-label joined-control sq-3">Density</span>
      <input class="g3d-slider" type="range" {...DENSITY} value={s.density} aria-label="Arrows per side" oninput={event => onsettings({density: Number(event.currentTarget.value)})} />
      <span class="joined-control bar-readout sq-2">{s.density}³</span>
    </div>
  {/if}
  {#if kind === "point" || kind === "points"}
    <div class="theme-toolbar" aria-label="Points">
      <span class="bar-label joined-control sq-3">Size</span>
      <input class="g3d-slider" type="range" {...POINT_SIZE} value={s.pointSize} aria-label="Point size" oninput={event => onsettings({pointSize: Number(event.currentTarget.value)})} />
      <span class="joined-control bar-readout sq-2">{formatNumber(s.pointSize)}×</span>
      {#if kind === "points"}<button class="theme-control sq-3" type="button" class:active={s.connect} aria-pressed={s.connect} onclick={() => onsettings({connect: !s.connect})}>Connect</button>{/if}
    </div>
  {/if}
  {#if kind === "param"}
    <div class="theme-toolbar" aria-label="Slider options">
      <span class="bar-label joined-control sq-3">Step</span>
      <label class="joined-control bar-input fill"><input type="text" aria-label="Slider step" value={row.slider.step} oninput={event => onslider({step: event.currentTarget.value})} /></label>
      <span class="bar-label joined-control sq-2">Speed</span>
      <label class="joined-control bar-input fill"><input type="text" aria-label="Animation speed" value={row.slider.speed} oninput={event => { const v = Number(event.currentTarget.value); if (Number.isFinite(v) && v > 0) onslider({speed: v}); }} /></label>
      <div class="bar-slot sq-3"><Dropdown items={SLIDER_MODES} value={row.slider.mode} ariaLabel="Animation mode" onchange={value => onslider({mode: value})} /></div>
    </div>
  {/if}
</div>

<style>
  .drawer { display: flex; flex-direction: column; background: var(--background); }
  .drawer > :global(.theme-toolbar) { margin-top: calc(-1 * var(--line-width)); }
  .drawer > :global(.theme-toolbar:first-child) { margin-top: var(--zero); }
  .chip span, .picker span { width: var(--swatch-dot); height: var(--swatch-dot); border-radius: var(--full); background: var(--chip); }
  .picker { position: relative; display: grid; place-items: center; cursor: pointer; }
  .picker input { position: absolute; inset: var(--zero); opacity: 0; cursor: pointer; width: var(--full); height: var(--full); }
  .fill { flex: 1; min-width: var(--zero); }
  .var { font-family: var(--font-code); text-transform: none; }
  .map-slot { min-width: var(--zero); }
  .map-item { display: flex; align-items: center; gap: var(--space-small); min-width: var(--zero); }
  .ramp { width: calc(var(--toolbar-height) * 2); height: var(--legend-height); flex: none; }
</style>
