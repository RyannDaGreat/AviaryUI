<script>
  import { S, DRAG, MENU, live, jacks, selectOnly } from '../lib/store.svelte.js';
  import { MODULES } from '../lib/defs.js';

  const sagNow = {}, sagVel = {}, targets = {};
  let tickN = $state(0);
  let raf = 0;

  function jpos(mid, kind, port) {
    const m = S.modules.find((x) => x.id === mid);
    const j = jacks[mid + '|' + kind + '|' + port];
    return m && j ? { x: m.x + j.x, y: m.y + j.y } : null;
  }
  const sagFor = (a, b) => Math.min(200, 26 + Math.hypot(b.x - a.x, b.y - a.y) * 0.2);

  $effect(() => {
    let need = false;
    const alive = new Set();
    for (const c of S.cables) {
      const a = jpos(c.from[0], 'out', c.from[1]), b = jpos(c.to[0], 'in', c.to[1]);
      if (!a || !b) continue;
      alive.add(c.id);
      const t = sagFor(a, b);
      targets[c.id] = t;
      if (sagNow[c.id] === undefined) { sagNow[c.id] = t; sagVel[c.id] = 0; }
      else if (Math.abs(sagNow[c.id] - t) > 0.15 || Math.abs(sagVel[c.id]) > 0.05) need = true;
    }
    for (const id in sagNow) if (!alive.has(id)) { delete sagNow[id]; delete sagVel[id]; delete targets[id]; }
    if (need && !raf) raf = requestAnimationFrame(loop);
  });

  function loop() {
    raf = 0;
    let again = false;
    for (const id in targets) {
      let v = sagNow[id], vel = sagVel[id];
      vel = (vel + (targets[id] - v) * 0.12) * 0.8;
      v += vel;
      if (Math.abs(targets[id] - v) < 0.1 && Math.abs(vel) < 0.04) { v = targets[id]; vel = 0; } else again = true;
      sagNow[id] = v; sagVel[id] = vel;
    }
    tickN++;
    if (again) raf = requestAnimationFrame(loop);
  }

  function d(a, b, sag) {
    return `M${a.x.toFixed(1)} ${a.y.toFixed(1)} C${a.x.toFixed(1)} ${(a.y + sag).toFixed(1)} ${b.x.toFixed(1)} ${(b.y + sag).toFixed(1)} ${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
  }

  const items = $derived.by(() => {
    tickN;
    const out = [];
    for (const c of S.cables) {
      const a = jpos(c.from[0], 'out', c.from[1]), b = jpos(c.to[0], 'in', c.to[1]);
      if (!a || !b) continue;
      const fm = S.modules.find((m) => m.id === c.from[0]);
      const oi = fm ? MODULES[fm.type].outputs.findIndex((p) => p.id === c.from[1]) : -1;
      const lv = Math.round(Math.min(1, live.levels[c.from[0]]?.[oi] || 0) * 4) / 4;
      out.push({ c, a, b, path: d(a, b, sagNow[c.id] ?? sagFor(a, b)), lv });
    }
    return out;
  });

  const temp = $derived.by(() => {
    if (!DRAG.active || !DRAG.from) return null;
    const f = DRAG.from;
    const a = jpos(f.m, f.k, f.p);
    if (!a) return null;
    let b = { x: DRAG.x, y: DRAG.y };
    if (DRAG.snap) { const s = jpos(DRAG.snap.m, DRAG.snap.k, DRAG.snap.p); if (s) b = s; }
    const p0 = f.k === 'out' ? a : b, p1 = f.k === 'out' ? b : a;
    return { path: d(p0, p1, sagFor(p0, p1) * 0.9), a, b, color: DRAG.color };
  });

  function click(e, c) {
    e.stopPropagation();
    S.selCable = c.id;
    S.selection = [];
    MENU.cable = c.id; MENU.x = e.clientX; MENU.y = e.clientY;
  }
</script>

<svg class="cables" width="1" height="1" style="overflow:visible" aria-hidden="false">
  {#each items as it (it.c.id)}
    <g class={['cable', (S.selCable === it.c.id) && 'sel']} style="--c:{it.c.color}">
      <path d={it.path} class="c-shadow" />
      {#if it.lv > 0.02}<path d={it.path} class="c-glow" style="opacity:{it.lv * 0.55}" />{/if}
      <path d={it.path} class="c-main" style="stroke-opacity:{0.78 + it.lv * 0.22}" />
      <path d={it.path} class="c-hi" />
      <circle cx={it.a.x} cy={it.a.y} r="6.5" class="plug" />
      <circle cx={it.b.x} cy={it.b.y} r="6.5" class="plug" />
      <circle cx={it.a.x} cy={it.a.y} r="2.6" class="plughole" />
      <circle cx={it.b.x} cy={it.b.y} r="2.6" class="plughole" />
      <path d={it.path} class="c-hit" role="button" tabindex="-1" aria-label="cable" onclick={(e) => click(e, it.c)} onkeydown={(e) => { if (e.key === 'Enter') click(e, it.c); }} oncontextmenu={(e) => { e.preventDefault(); click(e, it.c); }} />
    </g>
  {/each}
  {#if temp}
    <g class="cable temp" style="--c:{temp.color}">
      <path d={temp.path} class="c-shadow" />
      <path d={temp.path} class="c-main" />
      <circle cx={temp.a.x} cy={temp.a.y} r="6.5" class="plug" />
      <circle cx={temp.b.x} cy={temp.b.y} r="6.5" class="plug" />
    </g>
  {/if}
</svg>
