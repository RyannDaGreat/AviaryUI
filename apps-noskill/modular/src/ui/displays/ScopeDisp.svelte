<script>
  import { live, S } from '../../lib/store.svelte.js';
  import { prep } from './util.js';
  let { mod } = $props();
  let canvas;
  const W = 250, H = 132;
  const TIMES = [0.001, 0.002, 0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 4];

  function trace(ctx, y0, gain, color, raw, slow, T, sr, startIdx, win) {
    const h = H - 8, mid = H / 2;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    if (raw) {
      const n = win;
      for (let x = 0; x < W; x++) {
        const i0 = startIdx + Math.floor((x / W) * n), i1 = Math.max(i0 + 1, startIdx + Math.floor(((x + 1) / W) * n));
        let lo = Infinity, hi = -Infinity;
        for (let i = i0; i < i1 && i < raw.length; i++) { const v = raw[i]; if (v < lo) lo = v; if (v > hi) hi = v; }
        if (lo === Infinity) continue;
        const ylo = mid - lo * gain * h * 0.45, yhi = mid - hi * gain * h * 0.45;
        if (n < W * 2) { if (x === 0) ctx.moveTo(x, ylo); else ctx.lineTo(x, ylo); }
        else { ctx.moveTo(x, ylo); ctx.lineTo(x, yhi); }
      }
    } else if (slow) {
      const cols = slow.length / 2;
      for (let x = 0; x < W; x++) {
        const c0 = Math.floor((x / W) * cols), c1 = Math.max(c0 + 1, Math.floor(((x + 1) / W) * cols));
        let lo = Infinity, hi = -Infinity;
        for (let c = c0; c < c1; c++) { if (slow[c * 2] < lo) lo = slow[c * 2]; if (slow[c * 2 + 1] > hi) hi = slow[c * 2 + 1]; }
        const ylo = mid - lo * gain * h * 0.45, yhi = mid - hi * gain * h * 0.45;
        ctx.moveTo(x, ylo); ctx.lineTo(x, Math.abs(yhi - ylo) < 1 ? ylo - 1 : yhi);
      }
    }
    ctx.stroke();
  }

  $effect(() => {
    const st = live.st[mod.id];
    const p = mod.params;
    const conn = [S.cables.some((c) => c.to[0] === mod.id && c.to[1] === 'a'), S.cables.some((c) => c.to[0] === mod.id && c.to[1] === 'b')];
    if (!canvas) return;
    const ctx = prep(canvas, W, H);
    ctx.fillStyle = '#071018';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(77,225,232,0.13)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i <= 10; i++) { const x = Math.round((i / 10) * W) + 0.5; ctx.moveTo(x, 0); ctx.lineTo(x, H); }
    for (let i = 0; i <= 8; i++) { const y = Math.round((i / 8) * H) + 0.5; ctx.moveTo(0, y); ctx.lineTo(W, y); }
    ctx.stroke();
    ctx.strokeStyle = 'rgba(77,225,232,0.3)';
    ctx.beginPath(); ctx.moveTo(0, H / 2 + 0.5); ctx.lineTo(W, H / 2 + 0.5); ctx.stroke();
    const T = TIMES[p.time | 0];
    if (!st || (!conn[0] && !conn[1])) {
      ctx.fillStyle = 'rgba(160,190,220,0.45)'; ctx.font = '11px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(st ? 'patch a signal into A or B' : 'waiting for audio…', W / 2, H / 2 - 8);
    } else {
      const sr = st.sr || 48000;
      if (T <= 0.05) {
        const win = Math.max(16, Math.min(4096, Math.round(T * sr)));
        const len = st.a.length;
        let start = len - win;
        // trigger: rising crossing of `level` on A (or B), or external
        const src = conn[0] ? st.a : st.b;
        const gain = conn[0] ? p.ga : p.gb;
        if (st.trigAt >= 0 && st.trigAt + win <= len) start = st.trigAt;
        else {
          const lvl = p.level / Math.max(gain, 0.001) ;
          for (let i = len - win - 1; i > 1; i--) {
            if (src[i - 1] < lvl && src[i] >= lvl) { start = i; break; }
          }
        }
        if (conn[1]) trace(ctx, 0, p.gb, '#ff9a3c', st.b, null, T, sr, start, win);
        if (conn[0]) trace(ctx, 0, p.ga, '#4de1e8', st.a, null, T, sr, start, win);
      } else {
        if (conn[1]) trace(ctx, 0, p.gb, '#ff9a3c', null, st.slowB, T, sr, 0, 0);
        if (conn[0]) trace(ctx, 0, p.ga, '#4de1e8', null, st.slowA, T, sr, 0, 0);
      }
    }
    ctx.fillStyle = 'rgba(190,215,240,0.7)';
    ctx.font = '600 9px ui-monospace, Menlo, Consolas, monospace';
    ctx.textAlign = 'left';
    ctx.fillText((T < 1 ? T * 100 + ' ms' : T + ' s') + ' / screen', 4, H - 4);
    ctx.fillStyle = '#4de1e8'; ctx.fillText('A', W - 24, 11);
    ctx.fillStyle = '#ff9a3c'; ctx.fillText('B', W - 12, 11);
  });
</script>

<canvas bind:this={canvas} class="disp scopecv" style="width:{W}px;height:{H}px"></canvas>
