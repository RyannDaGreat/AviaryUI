<script>
  import { S, UI, sizes, worldBounds } from '../lib/store.svelte.js';
  import { CATS, MODULES } from '../lib/defs.js';
  import { prep } from './displays/util.js';

  let canvas;
  const W = 176, H = 112;
  let xf = { x0: 0, y0: 0, k: 1 };

  $effect(() => {
    // dependencies
    S.view.x; S.view.y; S.view.z; UI.vw; UI.vh;
    const mods = S.modules.map((m) => ({ m, s: sizes[m.id] }));
    if (!canvas) return;
    const ctx = prep(canvas, W, H);
    const b = worldBounds();
    const vx0 = -S.view.x / S.view.z, vy0 = -S.view.y / S.view.z, vw = UI.vw / S.view.z, vh = UI.vh / S.view.z;
    const x0 = Math.min(b.x, vx0) - 40, y0 = Math.min(b.y, vy0) - 40;
    const x1 = Math.max(b.x + b.w, vx0 + vw) + 40, y1 = Math.max(b.y + b.h, vy0 + vh) + 40;
    const k = Math.min(W / (x1 - x0), H / (y1 - y0));
    const ox = (W - (x1 - x0) * k) / 2, oy = (H - (y1 - y0) * k) / 2;
    xf = { x0, y0, k, ox, oy };
    for (const { m, s } of mods) {
      ctx.fillStyle = CATS[MODULES[m.type].cat].color;
      ctx.globalAlpha = S.selection.includes(m.id) ? 1 : 0.65;
      ctx.fillRect(ox + (m.x - x0) * k, oy + (m.y - y0) * k, Math.max(2, (s ? s.w : 160) * k), Math.max(2, (s ? s.h : 180) * k));
    }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(ox + (vx0 - x0) * k, oy + (vy0 - y0) * k, vw * k, vh * k);
  });

  function go(e) {
    if (!(e.buttons & 1)) return;
    e.stopPropagation();
    const r = canvas.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W, py = ((e.clientY - r.top) / r.height) * H;
    const wx = (px - xf.ox) / xf.k + xf.x0, wy = (py - xf.oy) / xf.k + xf.y0;
    S.view.x = UI.vw / 2 - wx * S.view.z;
    S.view.y = UI.vh / 2 - wy * S.view.z;
  }
</script>

<div class="minimap rackui" role="presentation" onpointerdown={(e) => { e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId); go(e); }} onpointermove={go}>
  <canvas bind:this={canvas} style="width:{W}px;height:{H}px"></canvas>
</div>
