<script>
  import { onMount } from 'svelte';
  import { Engine } from '../engine/engine.js';
  import { buildScene } from '../engine/scene.js';
  import { drawPrims, THEMES } from '../engine/draw.js';
  import { makeView } from '../engine/plot.js';

  let { demo, theme = 'light', delay = 0 } = $props();
  let cv = $state(null);
  let ready = $state(false);
  const W = 360, H = 210;

  onMount(() => {
    const t = setTimeout(() => {
      try {
        const made = demo.make();
        const items = made.items.map((it, i) => ({ id: 't' + i, color: '#2d70b3', style: {}, hidden: false, ...it }));
        const eng = new Engine();
        eng.update(items);
        // show the same framing as the full app (900 x 640 reference window)
        const k = W / 900;
        const th = THEMES[theme] || THEMES.light;
        const view = makeView(made.view.cx, made.view.cy, made.view.sx * k, made.view.sy * k, W, H);
        const settings = { showGrid: true, showMinor: true, showAxes: true, showNumbers: false, ...(made.settings || {}) };
        const scene = buildScene(eng, items.filter((i) => i.type !== 'note'), view, settings, th, 1);
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        cv.width = W * dpr; cv.height = H * dpr;
        const ctx = cv.getContext('2d');
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.fillStyle = th.bg; ctx.fillRect(0, 0, W, H);
        drawPrims(ctx, scene.prims.filter((p) => p.k !== 'text'), th, view);
        ready = true;
      } catch (e) { console.error('thumbnail failed', e); }
    }, delay);
    return () => clearTimeout(t);
  });
</script>

<canvas bind:this={cv} class={{ ready }} style="width:100%; aspect-ratio:{W}/{H}" aria-hidden="true"></canvas>

<style>
  canvas { display: block; background: var(--panel-3); opacity: 0; transition: opacity 0.3s; }
  canvas.ready { opacity: 1; }
</style>
