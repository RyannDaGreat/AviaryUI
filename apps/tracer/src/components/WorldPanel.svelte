<!--
  WorldPanel: the procedural HDR environment (preset, power, rotation, sun) and what the camera sees behind the scene.
-->
<script>
  import Prop from "./Prop.svelte";
  import {app} from "../lib/state.svelte.js";
  import {ENVIRONMENT_PRESETS} from "../lib/render/environment.js";

  const BACKGROUNDS = [{value: "environment", label: "Environment"}, {value: "color", label: "Solid colour"}];
  const world = $derived(app.doc.world);
  const hasSun = $derived(world.preset === "sky" || world.preset === "night");
</script>

<section class="panel" aria-label="World">
  <div class="theme-toolbar"><span class="bar-label">Environment</span></div>
  <Prop label="Preset" kind="select" items={ENVIRONMENT_PRESETS} target={world} key="preset" />
  <Prop label="Intensity" target={world} key="intensity" min={0} sliderMin={0} sliderMax={4} step={0.01} />
  <Prop label="Rotation" target={world} key="rotation" sliderMin={-180} sliderMax={180} step={0.5} digits={1} unit="°" />
  {#if hasSun}
    <div class="theme-toolbar"><span class="bar-label">{world.preset === "night" ? "Moon" : "Sun"}</span></div>
    <!-- Elevation past ±90° is the other side of the sky (use the azimuth). A 0° disk has no solid angle: its radiance
         is irradiance / solid angle. -->
    <Prop label="Elevation" target={world} key="sunElevation" min={-90} max={90} sliderMin={-10} sliderMax={90} step={0.1} digits={1} unit="°" />
    <Prop label="Azimuth" target={world} key="sunAzimuth" sliderMin={-180} sliderMax={180} step={0.5} digits={1} unit="°" />
    <Prop label="Disk size" target={world} key="sunSize" min={0.05} sliderMin={0.1} sliderMax={10} step={0.05} unit="°" />
  {/if}
  <div class="theme-toolbar"><span class="bar-label">Background</span></div>
  <Prop label="Background" kind="select" items={BACKGROUNDS} target={world} key="background" />
  {#if world.background === "color"}<Prop label="Colour" kind="color" target={world} key="backgroundColor" />
  {:else}<!-- Blur is a share of the full blur, 0 to 1. --><Prop label="Blur" target={world} key="backgroundBlur" min={0} max={1} sliderMin={0} sliderMax={1} step={0.01} />{/if}
</section>

<style>
  .panel { display: flex; flex-direction: column; }
</style>
