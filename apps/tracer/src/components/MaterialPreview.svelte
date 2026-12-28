<!--
  MaterialPreview: the edited material on a sphere over a checker floor in the studio world, path traced live in its own
  small canvas. It restarts on every change and stops at PREVIEW_SAMPLES, so it costs nothing once converged.
  One preview renderer lives for the whole session (module scope): switching inspector tabs moves its canvas instead of
  creating a WebGL context and compiling the path tracing shader again.
-->
<script module>
  import * as THREE from "three";
  import {WebGLPathTracer} from "three-gpu-pathtracer";
  import {applyMaterial} from "../lib/scene/build.js";
  import {environmentTexture} from "../lib/render/environment.js";
  import {material as makeMaterial} from "../lib/scene/doc.js";

  const PREVIEW_SAMPLES = 256;  // enough for a clean preview at this size; past it the image no longer changes visibly
  const WORLD = {preset: "studio", intensity: 1, rotation: 0, sunElevation: 35, sunAzimuth: 40, sunSize: 1.5};
  let preview = null;

  /**
   * Command. Creates the session's preview renderer on first use: canvas, scene, camera, tracer and its render loop.
   *
   * Returns:
   *   {canvas, setMaterial(material), resize()}
   */
  function getPreview() {
    if (preview) return preview;
    const canvas = Object.assign(document.createElement("canvas"), {className: "material-preview-canvas"});
    canvas.setAttribute("aria-label", "Material preview");
    const renderer = new THREE.WebGLRenderer({canvas, antialias: false});
    renderer.toneMapping = THREE.AgXToneMapping;
    renderer.setPixelRatio(1);
    const scene = new THREE.Scene();
    scene.environment = scene.background = environmentTexture(WORLD);
    scene.backgroundBlurriness = 0.3;
    const ballMaterial = new THREE.MeshPhysicalMaterial();
    const ball = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), ballMaterial);
    ball.position.y = 1;
    const floorMaterial = new THREE.MeshPhysicalMaterial();
    applyMaterial(floorMaterial, makeMaterial({color: "#8a8a8a", roughness: 0.7, pattern: {name: "checker", scale: 6, color2: "#3a3a3a"}}));
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), floorMaterial);
    floor.rotation.x = -Math.PI / 2;
    scene.add(ball, floor);
    const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
    camera.position.set(0, 2.3, 5.6);
    camera.lookAt(0, 0.95, 0);
    const tracer = new WebGLPathTracer(renderer);
    Object.assign(tracer, {renderDelay: 0, minSamples: 1, fadeDuration: 0, dynamicLowRes: true, lowResScale: 0.5, bounces: 6, transmissiveBounces: 10});
    let ready = false;
    const loop = () => { requestAnimationFrame(loop); if (ready && canvas.isConnected && tracer.samples < PREVIEW_SAMPLES) tracer.renderSample(); };
    loop();
    preview = {
      canvas,
      setMaterial(source) {
        applyMaterial(ballMaterial, source);
        if (!ready) { tracer.setScene(scene, camera); ready = true; } else tracer.updateMaterials();
      },
      resize() {
        const width = canvas.clientWidth, height = canvas.clientHeight;
        if (!width || !height || (canvas.width === width && canvas.height === height)) return;
        renderer.setSize(width, height, false);
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
        tracer.updateCamera();
      },
    };
    return preview;
  }
</script>

<script>
  import {onMount} from "svelte";

  let {material} = $props();
  let holder = $state();

  onMount(() => {
    const view = getPreview();
    holder.append(view.canvas);
    const observer = new ResizeObserver(() => view.resize());
    observer.observe(view.canvas);
    return () => { observer.disconnect(); view.canvas.remove(); };
  });

  $effect(() => { const snapshot = $state.snapshot(material); getPreview().setMaterial(snapshot); });
</script>

<div class="holder" bind:this={holder}></div>

<style>
  .holder { height: var(--preview-height); }
  .holder :global(.material-preview-canvas) { display: block; width: var(--full); height: var(--full); }
</style>
