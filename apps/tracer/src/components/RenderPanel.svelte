<!--
  RenderPanel: how the image is traced (bounces, MIS, glossy filter), how it is displayed (exposure, tone mapping),
  the viewport sample limit, and the size and samples of a final render.
-->
<script>
  import Prop from "./Prop.svelte";
  import {app} from "../lib/state.svelte.js";
  import {TONE_MAPPINGS} from "../lib/render/display.js";

  let {onrender} = $props();
  const render = $derived(app.doc.render);
</script>

<section class="panel" aria-label="Render settings">
  <div class="theme-toolbar"><span class="bar-label">Image</span></div>
  <Prop label="Exposure" target={render} key="exposure" min={0} sliderMin={0} sliderMax={4} step={0.01} />
  <Prop label="Tone mapping" kind="select" items={TONE_MAPPINGS} target={render} key="toneMapping" />
  <div class="theme-toolbar"><span class="bar-label">Light paths</span></div>
  <!-- 0 bounces traces no ray at all (the tracer loops i < bounces): the picture would stay black. -->
  <Prop label="Bounces" target={render} key="bounces" min={1} sliderMin={1} sliderMax={20} step={1} digits={0} />
  <Prop label="Glass bounces" title="Extra bounces through transmissive surfaces" target={render} key="transmissiveBounces" min={0} sliderMin={0} sliderMax={30} step={1} digits={0} />
  <Prop label="MIS" title="Multiple importance sampling" kind="toggle" target={render} key="mis" />
  <Prop label="Show lights" title="Area lights seen by the camera" kind="toggle" target={render} key="lightsVisible" />
  <Prop label="Glass shadows" title="Glass and water block direct light; light through them arrives as caustics" kind="toggle" target={render} key="glassShadows" />
  <Prop label="Glossy filter" title="Blurs glossy bounces to cut fireflies" target={render} key="filterGlossy" min={0} sliderMin={0} sliderMax={1} step={0.01} />
  <div class="theme-toolbar"><span class="bar-label">Viewport</span></div>
  <Prop label="Sample limit" title="The viewport stops here" target={app} key="viewportSamples" min={1} sliderMin={16} sliderMax={8192} step={1} digits={0} onset={value => app.viewportSamples = value} />
  <div class="theme-toolbar"><span class="bar-label">Final render</span></div>
  <Prop label="Width" target={render} key="width" min={1} sliderMin={256} sliderMax={7680} step={1} digits={0} unit=" px" />
  <Prop label="Height" target={render} key="height" min={1} sliderMin={256} sliderMax={4320} step={1} digits={0} unit=" px" />
  <Prop label="Samples" target={render} key="samples" min={1} sliderMin={16} sliderMax={8192} step={1} digits={0} />
  <div class="theme-toolbar">
    <div class="bar-fill"></div>
    <button class="theme-control bar-primary sq-4" type="button" title="Render image (F12)" onclick={onrender}><iconify-icon icon="mdi:camera-iris"></iconify-icon>Render image</button>
  </div>
</section>

<style>
  .panel { display: flex; flex-direction: column; }
</style>
