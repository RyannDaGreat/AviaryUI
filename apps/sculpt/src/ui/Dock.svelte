<!--
  Dock: the bottom bar, where the hand rests while sculpting. Brush size, strength, falloff and pen response on the left;
  camera and display on the right. Menus here open upward (SearchableDropdown flips), without a search row.
-->
<script>
  import {FALLOFFS} from "../engine/brushes.js";
  import {look, settings, ui} from "../lib/state.svelte.js";
  import {tip} from "../lib/commands.js";
  import SearchableDropdown from "../aviary/svelte/SearchableDropdown.svelte";
  import Slider from "./Slider.svelte";

  let {commands, viewport} = $props();
  const FALLOFF_ITEMS = FALLOFFS.map(f => ({value: f.id, label: f.name}));
  const VIEW_ITEMS = ["front", "back", "left", "right", "top", "bottom"].map(v => ({value: v, label: `${v[0].toUpperCase()}${v.slice(1)}`}));
  const RADIUS_SLIDER_MAX_PX = 240;  // the slider's reach; typing a bigger radius works
  const DETAIL_SLIDER_MAX = 0.6;
  const toggles = $derived([
    {command: "wireframe", icon: "mdi:grid-large", on: look.wireframe}, {command: "floor", icon: "mdi:box-shadow", on: look.floor},
    {command: "turntable", icon: "mdi:rotate-3d-variant", on: look.turntable}, {command: "flat", icon: "mdi:hexagon-outline", on: look.flatShading},
  ]);
  const count = new Intl.NumberFormat("en-US", {notation: "compact", maximumFractionDigits: 1});
</script>

<div class="theme-toolbar dock" role="toolbar" aria-label="Brush and view">
  <!-- Hard limits: radius 1 px is the smallest whole pixel above 0 (a radius of 0 divides by zero in the falloff); strength
       below 0 would run Smooth backwards, which grows noise until the mesh is NaN (Ctrl inverts a brush instead); detail is an
       edge length, squared in dyntopo, so a negative one would act as a positive one -->
  <Slider label="Radius" bind:value={settings.radius} min={4} max={RADIUS_SLIDER_MAX_PX} step={1} hardMin={1} suffix=" px" class="sq-4" />
  <Slider label="Strength" bind:value={settings.strength} min={0} max={1} step={0.01} scale={100} hardMin={0} class="sq-4" />
  <div class="bar-slot sq-3"><SearchableDropdown label="Falloff" search={false} items={FALLOFF_ITEMS} value={settings.falloff} onchange={value => { settings.falloff = value; }} /></div>
  <button class="icon-button theme-control" class:active={settings.pressureSize} type="button" aria-pressed={settings.pressureSize} aria-label="Pen pressure changes size" title="Pen pressure: size" onclick={() => { settings.pressureSize = !settings.pressureSize; }}><iconify-icon icon="mdi:arrow-expand-all"></iconify-icon></button>
  <button class="icon-button theme-control" class:active={settings.pressureStrength} type="button" aria-pressed={settings.pressureStrength} aria-label="Pen pressure changes strength" title="Pen pressure: strength" onclick={() => { settings.pressureStrength = !settings.pressureStrength; }}><iconify-icon icon="mdi:gauge"></iconify-icon></button>
  <Slider label="Detail" bind:value={settings.detail} min={0.03} max={DETAIL_SLIDER_MAX} step={0.01} scale={100} hardMin={0} suffix="%" class="sq-4 {settings.dyntopo ? '' : 'idle'}" />
  <div class="bar-fill"></div>
  <div class="bar-slot sq-3 hide-820"><SearchableDropdown label="Camera view" search={false} items={VIEW_ITEMS} value="" placeholder="View" onchange={name => viewport.axisView(name)} /></div>
  <button class="icon-button theme-control" type="button" aria-label="Frame model" title={tip(commands.get("frame"))} onclick={() => commands.run("frame")}><iconify-icon icon="mdi:fit-to-screen-outline"></iconify-icon></button>
  {#each toggles as t (t.command)}
    <button class="icon-button theme-control hide-1100" class:active={t.on} type="button" aria-pressed={t.on} aria-label={commands.get(t.command).label} title={tip(commands.get(t.command))} onclick={() => commands.run(t.command)}><iconify-icon icon={t.icon}></iconify-icon></button>
  {/each}
  <span class="joined-control bar-readout sq-4 hide-1300" role="status" aria-label="Triangles and frame rate">{count.format(ui.tris)} tris · {ui.fps} fps</span>
</div>

<style>
  .dock :global(.slider.idle) { color: var(--muted); }  /* dynamic detail is off: the slider stays in place but reads as inactive */
</style>
