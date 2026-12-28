<!--
  CameraPanel: lens (focal length), depth of field (aperture, focus distance, focus pick, blade count) and placement.
-->
<script>
  import Prop from "./Prop.svelte";
  import {app} from "../lib/state.svelte.js";

  const BLADES = [{value: 0, label: "Round"}, ...[5, 6, 7, 8, 9].map(value => ({value, label: `${value} blades`}))];
  const camera = $derived(app.doc.camera);
</script>

<section class="panel" aria-label="Camera">
  <div class="theme-toolbar"><span class="bar-label">Lens</span></div>
  <!-- Hard mins: the smallest step above 0. A 0 mm lens is a 180° view (the projection is undefined), f-number 0 is an
       infinite aperture, and focus at 0 m divides by zero. -->
  <Prop label="Focal length" target={camera} key="focalLength" min={0.5} sliderMin={12} sliderMax={200} step={0.5} digits={1} unit=" mm" />
  <div class="theme-toolbar"><span class="bar-label">Depth of field</span></div>
  <Prop label="Depth of field" kind="toggle" target={camera} key="dof" />
  <Prop label="Aperture" title="f-number" target={camera} key="fStop" min={0.1} sliderMin={0.7} sliderMax={22} step={0.1} digits={1} />
  <div class="theme-toolbar prop" aria-label="Focus">
    <span class="bar-label joined-control sq-4">Focus</span>
    <button class="theme-control focus-pick" class:active={app.focusMode} type="button" aria-pressed={app.focusMode} title="Then click the scene (P)" onclick={() => app.focusMode = !app.focusMode}>
      <iconify-icon icon="mdi:target"></iconify-icon>{app.focusMode ? "Click the scene" : "Pick focus"}
    </button>
  </div>
  <Prop label="Focus distance" target={camera} key="focusDistance" min={0.001} sliderMin={0} sliderMax={20} step={0.001} digits={3} unit=" m" />
  <Prop label="Bokeh shape" kind="select" items={BLADES} target={camera} key="apertureBlades" />
  <div class="theme-toolbar"><span class="bar-label">Placement</span></div>
  <Prop label="Position" kind="vector" target={camera} key="position" step={0.001} digits={2} dragScale={0.01} />
  <Prop label="Target" kind="vector" target={camera} key="target" step={0.001} digits={2} dragScale={0.01} />
</section>

<style>
  .panel { display: flex; flex-direction: column; }
  .focus-pick { flex: 1; min-width: var(--zero); justify-content: flex-start; padding: var(--zero) var(--text-inset); }
</style>
