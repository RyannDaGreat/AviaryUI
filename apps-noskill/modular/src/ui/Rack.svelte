<script>
  import { onMount } from 'svelte';
  import { S, UI, DRAG, MENU, jacks, selectOnly, connect, removeCable, commit, zoomAt, fitView, canConnect } from '../lib/store.svelte.js';
  import Module from './Module.svelte';
  import Cables from './Cables.svelte';
  import Minimap from './Minimap.svelte';
  import { CABLE_COLORS } from '../lib/store.svelte.js';

  let vp;
  let mode = null;
  let pan = null;
  let marq = $state(null);
  let spaceDown = false;

  function toWorld(cx, cy) {
    const r = vp.getBoundingClientRect();
    return { x: (cx - r.left - S.view.x) / S.view.z, y: (cy - r.top - S.view.y) / S.view.z };
  }

  function nearestJack(wx, wy, wantKind) {
    let best = null, bd = 26 * 26;
    for (const key in jacks) {
      const [mid, kind, port] = key.split('|');
      if (kind !== wantKind) continue;
      const m = S.modules.find((x) => x.id === mid);
      if (!m) continue;
      const dx = m.x + jacks[key].x - wx, dy = m.y + jacks[key].y - wy;
      const d = dx * dx + dy * dy;
      if (d < bd) { bd = d; best = { m: mid, p: port, k: kind }; }
    }
    return best;
  }

  // Jack under the pointer by geometry (cables are drawn above the panels, so a cable crossing a jack
  // would otherwise swallow the click)
  function jackAt(wx, wy) {
    let best = null, bd = 13 * 13;
    for (const key in jacks) {
      const [mid, kind, port] = key.split('|');
      const m = S.modules.find((x) => x.id === mid);
      if (!m) continue;
      const dx = m.x + jacks[key].x - wx, dy = m.y + jacks[key].y - wy;
      const d = dx * dx + dy * dy;
      if (d < bd) { bd = d; best = { m: mid, p: port, k: kind }; }
    }
    return best;
  }

  function jackDown(e, j) {
    e.preventDefault(); e.stopPropagation();
    const m = j.m, p = j.p, k = j.k;
    let from = { m, p, k }, color = CABLE_COLORS[S.cables.length % CABLE_COLORS.length];
    if (k === 'in') {
      const cs = S.cables.filter((c) => c.to[0] === m && c.to[1] === p);
      if (cs.length) {
        const c = cs[cs.length - 1];
        removeCable(c.id, false);
        from = { m: c.from[0], p: c.from[1], k: 'out' };
        color = c.color;
      }
    }
    const w = toWorld(e.clientX, e.clientY);
    DRAG.active = true; DRAG.from = from; DRAG.x = w.x; DRAG.y = w.y; DRAG.snap = null; DRAG.color = color;
    mode = 'cable';
    vp.setPointerCapture(e.pointerId);
  }

  function down(e) {
    UI.menu = null; MENU.module = null; MENU.cable = null;
    const jack = e.target.closest && e.target.closest('.jack');
    if (jack && e.button === 0) return jackDown(e, { m: jack.dataset.m, p: jack.dataset.p, k: jack.dataset.k });
    if (e.button === 0 && e.target.closest && e.target.closest('.c-hit')) {
      const w = toWorld(e.clientX, e.clientY);
      const j = jackAt(w.x, w.y);
      if (j) return jackDown(e, j);
      return; // a plain click on a cable is handled by the cable itself
    }
    if (e.target.closest && (e.target.closest('.module') || e.target.closest('.rackui'))) return;
    if (e.button === 2) return;
    vp.focus({ preventScroll: true });
    if (e.shiftKey && e.button === 0) {
      const w = toWorld(e.clientX, e.clientY);
      marq = { x0: w.x, y0: w.y, x1: w.x, y1: w.y, add: true };
      mode = 'marquee';
    } else {
      mode = 'pan';
      pan = { x: e.clientX, y: e.clientY, vx: S.view.x, vy: S.view.y, moved: false };
      vp.classList.add('panning');
    }
    vp.setPointerCapture(e.pointerId);
  }
  function move(e) {
    if (mode === 'cable') {
      const w = toWorld(e.clientX, e.clientY);
      DRAG.x = w.x; DRAG.y = w.y;
      const want = DRAG.from.k === 'out' ? 'in' : 'out';
      DRAG.snap = nearestJack(w.x, w.y, want);
    } else if (mode === 'pan') {
      const dx = e.clientX - pan.x, dy = e.clientY - pan.y;
      if (Math.abs(dx) + Math.abs(dy) > 3) pan.moved = true;
      S.view.x = pan.vx + dx; S.view.y = pan.vy + dy;
    } else if (mode === 'marquee') {
      const w = toWorld(e.clientX, e.clientY);
      marq.x1 = w.x; marq.y1 = w.y;
    }
  }
  function up(e) {
    if (mode === 'cable') {
      const f = DRAG.from, snap = DRAG.snap;
      let done = false;
      if (snap) {
        const a = f.k === 'out' ? f : snap, b = f.k === 'out' ? snap : f;
        if (canConnect(a.m, a.p, b.m, b.p)) { connect(a.m, a.p, b.m, b.p, DRAG.color); done = true; }
      }
      if (!done) commit(); // a picked-up cable dropped on nothing = deleted (one undo step)
      DRAG.active = false; DRAG.from = null; DRAG.snap = null;
    } else if (mode === 'pan') {
      vp.classList.remove('panning');
      if (!pan.moved) { selectOnly([]); }
    } else if (mode === 'marquee') {
      const x0 = Math.min(marq.x0, marq.x1), x1 = Math.max(marq.x0, marq.x1), y0 = Math.min(marq.y0, marq.y1), y1 = Math.max(marq.y0, marq.y1);
      const hit = S.modules.filter((m) => {
        const s = document.getElementById('mod-' + m.id);
        const w = s ? s.offsetWidth : 180, h = s ? s.offsetHeight : 200;
        return m.x < x1 && m.x + w > x0 && m.y < y1 && m.y + h > y0;
      }).map((m) => m.id);
      S.selection = [...new Set([...S.selection, ...hit])];
      S.selCable = null;
      marq = null;
    }
    mode = null;
    try { vp.releasePointerCapture(e.pointerId); } catch (_) {}
  }
  function wheel(e) {
    e.preventDefault();
    const r = vp.getBoundingClientRect();
    if (e.shiftKey || e.altKey) { S.view.x -= e.deltaY + e.deltaX; return; }
    if (!e.ctrlKey && Math.abs(e.deltaX) > Math.abs(e.deltaY)) { S.view.x -= e.deltaX; return; }
    const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
    const f = Math.exp(-dy * (e.ctrlKey ? 0.01 : 0.0016));
    zoomAt(f, e.clientX - r.left, e.clientY - r.top);
  }
  function dbl(e) {
    if (e.target.closest('.module') || e.target.closest('.rackui') || e.target.closest('.cable')) return;
    const w = toWorld(e.clientX, e.clientY);
    UI.paletteAt = { x: w.x, y: w.y };
    UI.palette = true;
  }

  onMount(() => {
    const ro = new ResizeObserver(() => { UI.vw = vp.clientWidth; UI.vh = vp.clientHeight; });
    ro.observe(vp);
    UI.vw = vp.clientWidth; UI.vh = vp.clientHeight;
    return () => ro.disconnect();
  });

  const grid = $derived(Math.max(8, 20 * S.view.z));
</script>

<div
  class="viewport"
  bind:this={vp}
  tabindex="-1"
  role="application"
  aria-label="Modular rack"
  style="background-size:{grid * 5}px {grid * 5}px, {grid}px {grid}px;background-position:{S.view.x}px {S.view.y}px, {S.view.x}px {S.view.y}px"
  onpointerdown={down}
  onpointermove={move}
  onpointerup={up}
  onpointercancel={up}
  onwheel={wheel}
  ondblclick={dbl}
  oncontextmenu={(e) => { if (!e.target.closest('.module') && !e.target.closest('.cable')) e.preventDefault(); }}
>
  <div class={['world', (DRAG.active) && 'dragging']}
   
    style="transform:translate({S.view.x}px,{S.view.y}px) scale({S.view.z});{S.arranging ? 'visibility:hidden' : ''}"
  >
    {#each S.modules as m (m.id)}
      <Module mod={m} />
    {/each}
    <Cables />
    {#if marq}
      <div class="marquee" style="left:{Math.min(marq.x0, marq.x1)}px;top:{Math.min(marq.y0, marq.y1)}px;width:{Math.abs(marq.x1 - marq.x0)}px;height:{Math.abs(marq.y1 - marq.y0)}px"></div>
    {/if}
  </div>

  {#if S.modules.length <= 1 && !UI.start}
    <div class="emptyhint">Double-click the rack (or press <kbd>/</kbd>) to add a module · drag from a jack to patch</div>
  {/if}

  <div class="zoombar rackui">
    <button onclick={() => zoomAt(1 / 1.25)} title="Zoom out (-)" aria-label="Zoom out">−</button>
    <button class="zval" onclick={() => { S.view.z = 1; }} title="Reset zoom to 100% (0)">{Math.round(S.view.z * 100)}%</button>
    <button onclick={() => zoomAt(1.25)} title="Zoom in (+)" aria-label="Zoom in">+</button>
    <button onclick={() => fitView()} title="Fit all modules (Home)">Fit</button>
    <button class={[(UI.minimap) && 'on']} onclick={() => (UI.minimap = !UI.minimap)} title="Toggle minimap">Map</button>
  </div>
  {#if UI.minimap}<Minimap />{/if}
</div>
