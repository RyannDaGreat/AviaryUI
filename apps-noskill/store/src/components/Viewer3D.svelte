<script>
  import { untrack } from 'svelte';
  import * as THREE from 'three';
  import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
  import Icon from './Icon.svelte';
  import { makeModel, lightStudio, placeCamera, webglSupported } from '../lib/render.js';
  import { backdropURL } from '../lib/art.js';
  import { saveFile } from '../lib/files.js';
  import { toast, toastError } from '../lib/state.svelte.js';

  let { product, store, colour, rotate = $bindable(true) } = $props();

  let host = $state(null);
  let error = $state('');
  let loaded = $state(false);
  let wire = $state(false);
  let ctx = null;

  const col = $derived((colour && product.colours.find((c) => c.name === colour)) || product.colours[0]);
  const bg = $derived(product.bg || store.theme.bg);
  const backdrop = $derived(backdropURL(store.motif, bg, 'hero', product.id, store.theme.accent, store.theme.deep));

  function disposeObj(o) {
    o.traverse((n) => {
      if (n.geometry) n.geometry.dispose();
      if (n.material) [].concat(n.material).forEach((m) => (m.map && m.map.dispose(), m.dispose()));
    });
  }

  $effect(() => {
    const h = host;
    if (!h) return;
    return untrack(() => setup(h));
  });

  function setup(host) {
    if (!webglSupported()) {
      error = 'This browser or device cannot run WebGL, so the interactive 3D view is unavailable. Use the photo gallery instead.';
      return;
    }
    let renderer, raf = 0, ro, dead = false;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFShadowMap;
      renderer.domElement.className = 'gl';
      renderer.domElement.setAttribute('aria-label', '3D view of ' + product.name + '. Drag to rotate, scroll to zoom.');
      host.appendChild(renderer.domElement);
      const scene = new THREE.Scene();
      const lights = lightStudio(renderer, scene, { shadowSize: 1024 });
      const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60);
      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;
      controls.dampingFactor = 0.08;
      controls.minDistance = 1.6;
      controls.maxDistance = 9;
      controls.maxPolarAngle = Math.PI * 0.495;
      controls.autoRotateSpeed = 1.6;
      ctx = { renderer, scene, camera, controls, lights, holder: null, size: null };
      const size = () => {
        const w = host.clientWidth, h = host.clientHeight;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
      };
      ro = new ResizeObserver(size);
      ro.observe(host);
      size();
      const loop = () => {
        if (dead) return;
        raf = requestAnimationFrame(loop);
        controls.autoRotate = ctx.rotate;
        controls.update();
        renderer.render(scene, camera);
      };
      ctx.rotate = rotate;
      ctx.reset = true;
      loop();
      loaded = true;
    } catch (e) {
      console.warn(e);
      error = 'Could not start the 3D view: ' + (e && e.message ? e.message : e);
    }
    return () => {
      dead = true;
      cancelAnimationFrame(raf);
      ro && ro.disconnect();
      if (ctx) {
        ctx.controls.dispose();
        ctx.holder && disposeObj(ctx.holder);
        renderer.dispose();
        renderer.domElement.remove();
        ctx = null;
      }
      loaded = false;
    };
  }

  $effect(() => {
    if (ctx) ctx.rotate = rotate;
  });

  // (re)build the model when product or colour changes
  $effect(() => {
    if (!loaded || !ctx) return;
    const kind = product.model.kind, hex = col.hex, accent = product.model.accent, name = product.name;
    const first = !ctx.holder;
    if (ctx.holder) {
      ctx.scene.remove(ctx.holder);
      disposeObj(ctx.holder);
    }
    const { object, size } = makeModel(kind, hex, accent, name);
    object.traverse((n) => {
      if (n.isMesh && n.material) [].concat(n.material).forEach((m) => (m.wireframe = wire));
    });
    ctx.scene.add(object);
    ctx.holder = object;
    const blob = Math.max(size.x, size.z) * 1.15;
    ctx.lights.blob.scale.set(blob, blob, 1);
    if (first || ctx.sizeKey !== kind) {
      placeCamera(ctx.camera, size, 'hero');
      ctx.controls.target.set(0, size.y * 0.5, 0);
      ctx.camera.position.y += 0;
      ctx.controls.update();
      ctx.home = { pos: ctx.camera.position.clone(), target: ctx.controls.target.clone() };
      ctx.sizeKey = kind;
    }
  });

  $effect(() => {
    const w = wire;
    if (ctx && ctx.holder) ctx.holder.traverse((n) => n.isMesh && [].concat(n.material).forEach((m) => (m.wireframe = w)));
  });

  function reset() {
    if (!ctx || !ctx.home) return;
    ctx.camera.position.copy(ctx.home.pos);
    ctx.controls.target.copy(ctx.home.target);
    ctx.controls.update();
    toast('3D view reset.');
  }
  async function snap() {
    if (!ctx) return;
    try {
      ctx.renderer.render(ctx.scene, ctx.camera);
      const blob = await new Promise((r) => ctx.renderer.domElement.toBlob(r, 'image/png'));
      if (!blob) throw new Error('The browser could not capture the canvas.');
      const res = await saveFile({ name: `${product.id}-3d.png`, data: blob, mime: 'image/png', description: 'PNG image', ext: '.png' });
      if (res) toast(res.method === 'picker' ? `Saved ${res.name}` : `Snapshot downloaded as ${res.name}.`, { kind: 'ok', link: res.url ? { label: 'Download again', href: res.url, download: res.name } : null });
    } catch (e) {
      toastError('Snapshot failed: ' + (e && e.message ? e.message : e));
    }
  }
</script>

<div class="v3d" style:background-image={backdrop} style:background-color={bg[0]}>
  <div class="host" bind:this={host}></div>
  {#if error}
    <div class="err notice"><b>3D view unavailable.</b> {error}</div>
  {:else}
    <div class="bar">
      <button class="btn sm" onclick={() => (rotate = !rotate)} aria-pressed={rotate} title="Toggle auto-rotate (R)"><Icon name={rotate ? 'pause' : 'play'} size={15} /> {rotate ? 'Pause' : 'Rotate'}</button>
      <button class="btn sm" onclick={reset}><Icon name="rotate" size={15} /> Reset view</button>
      <button class="btn sm" onclick={() => (wire = !wire)} aria-pressed={wire}><Icon name="cube" size={15} /> {wire ? 'Solid' : 'Wireframe'}</button>
      <button class="btn sm" onclick={snap}><Icon name="camera" size={15} /> Snapshot</button>
    </div>
    <div class="hint">Drag to rotate · scroll or pinch to zoom · right-drag to pan</div>
  {/if}
</div>

<style>
  .v3d {
    position: relative;
    aspect-ratio: 1;
    background-size: cover;
    background-position: center;
    overflow: hidden;
    touch-action: none;
  }
  .host {
    position: absolute;
    inset: 0;
  }
  .host :global(canvas) {
    width: 100%;
    height: 100%;
    display: block;
    cursor: grab;
    outline: none;
  }
  .host :global(canvas:active) {
    cursor: grabbing;
  }
  .bar {
    position: absolute;
    left: 10px;
    bottom: 10px;
    display: flex;
    gap: 6px;
    flex-wrap: wrap;
  }
  .bar :global(.btn) {
    background: rgba(255, 255, 255, 0.88);
    color: #14222e;
    backdrop-filter: blur(4px);
  }
  .hint {
    position: absolute;
    right: 12px;
    top: 10px;
    font-size: 0.74rem;
    background: rgba(10, 24, 36, 0.6);
    color: #fff;
    padding: 3px 10px;
    border-radius: 999px;
    pointer-events: none;
  }
  .err {
    position: absolute;
    inset: 20% 10%;
    display: grid;
    align-content: center;
  }
</style>
