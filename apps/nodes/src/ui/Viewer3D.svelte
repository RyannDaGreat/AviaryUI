<!--
  Viewer3D: the graph's Material node on a sphere, cube or plane, lit and shaded from its base colour, normal, roughness,
  metallic, height, ambient occlusion and emissive maps. Drag to orbit, Shift+drag to move the key light, wheel to move
  closer or further, double-click to reset the camera. Without a Material node it shows the viewed node as the base colour.
-->
<script>
  import {onMount} from "svelte";
  import {engine, runtime, cssColor} from "../graph/runtime.svelte.js";
  import {doc, ui} from "../graph/doc.svelte.js";
  import {defOf} from "../engine/registry.js";
  import {MATERIAL_CHANNELS} from "../engine/nodes/output.js";
  import {prefs} from "../state.svelte.js";

  const START_CAMERA = {
    sphere: {yaw: 0.55, pitch: 0.22, distance: 3.5},
    cube: {yaw: 0.7, pitch: 0.45, distance: 4.8},
    plane: {yaw: 0.3, pitch: 0.8, distance: 6},
  };
  const POLE_MARGIN = 0.001;       // radians: the camera's up vector is the world's, so its view turns undefined exactly at straight up or down
  const MAX_PITCH = Math.PI / 2 - POLE_MARGIN;
  const MIN_DISTANCE = 0.5;        // keeps the camera outside the near plane
  const ORBIT_SPEED = 0.008;       // radians per pixel dragged
  const LIGHT_SPEED = 0.6;         // degrees per pixel dragged with Shift
  const SPIN_SPEED = 0.45;         // radians per second of the turntable
  const ZOOM_SPEED = 0.0012;       // wheel pixels to log distance

  let canvas = $state();
  let width = $state(1), height = $state(1);
  let camera = $state({...START_CAMERA[prefs.mesh]});
  let press = null;

  const material = $derived(doc.nodes.find(node => node.type === "material"));

  /** Query. The maps to draw, by material channel: the Material node's, or the viewed output as base colour. */
  function mapsNow() {
    if (!engine) return {};
    if (material) return Object.fromEntries(MATERIAL_CHANNELS.map(({id}) => [id, engine.output(material.id, id)]));
    const viewed = doc.nodes.find(node => node.id === ui.viewed);
    if (!viewed) return {};
    const def = defOf(viewed.type);
    const port = def.outputs.find(p => p.id === ui.viewedPort) ?? def.outputs.find(p => !p.hidden) ?? def.outputs[0];
    return {baseColor: engine.output(viewed.id, port.id)};
  }

  /** Command. Puts the camera back where it starts for the current shape. */
  export function reset() { camera = {...START_CAMERA[prefs.mesh]}; }

  /** Command. Draws the model. */
  function paint() {
    if (!engine || !canvas || width < 2) return;
    const dpr = devicePixelRatio, w = Math.round(width * dpr), h = Math.round(height * dpr);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    const background = cssColor(getComputedStyle(canvas).getPropertyValue("--canvas"));
    engine.paint3D(canvas.getContext("2d"), w, h, mapsNow(), {
      mesh: prefs.mesh, ...camera, lightAngle: prefs.lightAngle, tiling: prefs.tiling, heightScale: prefs.heightScale, revision: runtime.revision, background,
    });
  }
  $effect(() => { runtime.revision; ui.viewed; ui.viewedPort; material; prefs.mesh; prefs.lightAngle; prefs.tiling; prefs.heightScale; prefs.family; prefs.mode; camera.yaw; camera.pitch; camera.distance; width; height; paint(); });
  $effect(() => { camera = {...START_CAMERA[prefs.mesh]}; });

  onMount(() => {
    let frame, last = performance.now();
    const spin = now => {
      frame = requestAnimationFrame(spin);
      if (prefs.autoSpin && !press) camera.yaw += SPIN_SPEED * (now - last) / 1000;
      last = now;
    };
    frame = requestAnimationFrame(spin);
    return () => cancelAnimationFrame(frame);
  });

  function down(event) { if (event.button === 0) { press = {x: event.clientX, y: event.clientY, light: event.shiftKey}; canvas.setPointerCapture(event.pointerId); } }
  function move(event) {
    if (!press) return;
    const dx = event.clientX - press.x, dy = event.clientY - press.y;
    press.x = event.clientX; press.y = event.clientY;
    if (press.light) prefs.lightAngle = (prefs.lightAngle + dx * LIGHT_SPEED) % 360;
    else { camera.yaw -= dx * ORBIT_SPEED; camera.pitch = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, camera.pitch + dy * ORBIT_SPEED)); }
  }
  function up(event) { press = null; if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId); }
  function wheel(event) { event.preventDefault(); camera.distance = Math.max(MIN_DISTANCE, camera.distance * Math.exp(event.deltaY * ZOOM_SPEED)); }
</script>

<div class="viewer" bind:clientWidth={width} bind:clientHeight={height}>
  <canvas bind:this={canvas} aria-label="3D view of the material" onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up} onwheel={wheel} ondblclick={reset}></canvas>
</div>

<style>
  .viewer { position: relative; width: var(--full); height: var(--full); background: var(--canvas); }
  canvas { display: block; width: var(--full); height: var(--full); cursor: grab; touch-action: none; }
  canvas:active { cursor: grabbing; }
</style>
