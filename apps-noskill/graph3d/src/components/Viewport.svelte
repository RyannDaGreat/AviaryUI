<script>
  import { onMount, untrack } from 'svelte';
  import * as THREE from 'three';
  import { Scene3D } from '../lib/scene.js';
  import { Engine } from '../lib/engine.js';
  import {
    app, bindEngine, publish, toast, setCameraDoc, DEFAULT_CAM, addPinAsPoint, findRow,
  } from '../lib/store.svelte.js';
  import { toggleTrace, toggleView, toggleClip, resetView, viewPreset, openDialog } from '../lib/commands.js';
  import { fitBounds } from '../lib/store.svelte.js';
  import { fmtNum } from '../lib/expr.js';
  import Icon from './Icon.svelte';

  let canvas = $state(null);
  let host = $state(null);
  let scene = null;
  let engine = null;
  let gizmo = $state([]);
  let camTimer = null;

  function updateGizmo() {
    if (!scene) return;
    const q = scene.camera.quaternion.clone().invert();
    const items = [
      { k: 'x', v: new THREE.Vector3(1, 0, 0), c: '#ff7b7b' },
      { k: 'y', v: new THREE.Vector3(0, 1, 0), c: '#5fe0a0' },
      { k: 'z', v: new THREE.Vector3(0, 0, 1), c: '#62b4ff' },
    ].map((a) => {
      const v = a.v.applyQuaternion(q);
      return { k: a.k, c: a.c, x: 46 + v.x * 32, y: 46 - v.y * 32, d: v.z };
    });
    items.sort((a, b) => a.d - b.d);
    gizmo = items;
  }

  onMount(() => {
    try {
      scene = new Scene3D(canvas);
    } catch (e) {
      console.error(e);
      app.ui.webgl = false;
      app.ui.webglError = String(e && e.message ? e.message : e);
      return undefined;
    }
    scene.canvas.addEventListener('webglcontextlost', (ev) => { ev.preventDefault(); toast('The graphics context was lost. Reload the page if the view stays blank.', 'error', 8000); });
    engine = new Engine(scene, {
      onInfos: publish,
      onStats: (s) => { app.ui.tris = s.tris; },
      toast,
    });
    bindEngine(engine, scene);
    window.__pg3d = { scene, engine, app };
    const ro = new ResizeObserver(() => {
      const r = host.getBoundingClientRect();
      scene.resize(r.width, r.height);
      updateGizmo();
    });
    ro.observe(host);
    scene.on((ev) => {
      if (ev === 'camera') {
        updateGizmo();
        clearTimeout(camTimer);
        camTimer = setTimeout(() => setCameraDoc(scene.getCameraState()), 400);
      }
    });
    scene.setCameraState(app.doc.camera || DEFAULT_CAM);
    updateGizmo();
    engine.setDoc(app.doc);

    // pointer handling for tracing
    let down = null;
    let raf = 0;
    let last = null;
    const hoverAt = () => {
      raf = 0;
      if (!last || !app.ui.trace || app.ui.traceLocked) return;
      const hit = scene.pick(last.x, last.y);
      setHover(hit);
    };
    const onMove = (ev) => {
      if (!app.ui.trace || app.ui.traceLocked || ev.buttons) return;
      last = { x: ev.clientX, y: ev.clientY };
      if (!raf) raf = requestAnimationFrame(hoverAt);
    };
    const onDown = (ev) => { down = { x: ev.clientX, y: ev.clientY, t: performance.now() }; };
    const onUp = (ev) => {
      if (!down) return;
      const moved = Math.hypot(ev.clientX - down.x, ev.clientY - down.y);
      down = null;
      if (moved > 5 || ev.button !== 0 || !app.ui.trace) return;
      const hit = scene.pick(ev.clientX, ev.clientY);
      if (hit) { setHover(hit); app.ui.traceLocked = true; } else { app.ui.traceLocked = false; setHover(null); }
    };
    const onLeave = () => { if (app.ui.trace && !app.ui.traceLocked) setHover(null); };
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointerleave', onLeave);
    return () => {
      ro.disconnect();
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointerleave', onLeave);
      engine.dispose();
      scene.dispose();
    };
  });

  function setHover(hit) {
    if (!hit) { app.ui.hover = null; scene && scene.setTrace(null); return; }
    const row = findRow(hit.rowId);
    app.ui.hover = {
      rowId: hit.rowId, kind: hit.kind, point: hit.point, uv: hit.uv, t: hit.t, index: hit.index,
      label: row ? row.text : '', color: row ? row.color : '#fff',
    };
    scene.setTrace(hit.point);
  }

  // camera reset when a document is (re)loaded
  $effect(() => {
    void app.ui.cameraNonce;
    untrack(() => { if (scene) { scene.tween = null; scene.setCameraState(app.doc.camera || DEFAULT_CAM); updateGizmo(); } });
  });
  // trace stepping along curves (←/→) and pinning (Enter)
  $effect(() => {
    const req = app.ui.stepRequest;
    if (!req) return;
    untrack(() => stepAlong(req));
  });
  $effect(() => {
    const n = app.ui.pinRequest;
    if (!n) return;
    untrack(() => pinHover());
  });
  $effect(() => { if (!app.ui.trace && scene) untrack(() => { scene.setTrace(null); }); });
  $effect(() => {
    const pins = app.ui.pins.map((p) => p.point);
    if (scene) untrack(() => scene.setPinned(pins));
  });

  function stepAlong(req) {
    const h = app.ui.hover;
    if (!scene || !h || h.kind !== 'curve') return;
    const o = scene.objects.get(h.rowId);
    if (!o || !o.pickCurve) return;
    const c = o.pickCurve;
    const stride = Math.max(1, Math.round(c.n / 150)) * (req.big ? 5 : 1);
    let i = Math.round(h.index ?? 0);
    for (let tries = 0; tries < 2000; tries++) {
      i += req.dir * stride;
      if (i < 0 || i > c.n) return;
      if (c.ok[i]) break;
    }
    const p = [c.positions[i * 3], c.positions[i * 3 + 1], c.positions[i * 3 + 2]];
    app.ui.hover = { ...h, point: p, t: c.ts[i], index: i };
    scene.setTrace(p);
    app.ui.traceLocked = true;
  }
  function pinHover() {
    const h = app.ui.hover;
    if (!h) return;
    if (app.ui.pins.length >= 6) app.ui.pins.shift();
    app.ui.pins.push({ point: h.point.slice(), label: h.label, color: h.color });
    toast('Pinned ' + h.point.map((v) => fmtNum(v, 4)).join(', '), 'ok', 1600);
  }

  const tools = $derived([
    { icon: 'trace', label: 'Trace (T)', on: app.ui.trace, act: toggleTrace },
    { icon: 'home', label: 'Reset view (R)', act: resetView },
    { icon: 'fit', label: 'Fit bounds to graphs (F)', act: fitBounds },
    { sep: true },
    { icon: 'grid', label: 'Grid (G)', on: app.doc.view.grid, act: () => toggleView('grid') },
    { icon: 'axes', label: 'Axes (A)', on: app.doc.view.axes, act: () => toggleView('axes') },
    { icon: 'box', label: 'Bounding box (B)', on: app.doc.view.box, act: () => toggleView('box') },
    { icon: 'clip', label: 'Clipping box (C)', on: app.doc.clip.on, act: toggleClip },
    { icon: 'rotate', label: 'Auto-rotate (O)', on: app.doc.view.autoRotate, act: () => toggleView('autoRotate') },
    { sep: true },
    { icon: 'camera', label: 'Export PNG… (P)', act: () => openDialog('png') },
  ]);
  const hv = $derived(app.ui.hover);
</script>

<div class="viewport" bind:this={host} data-testid="viewport">
  <canvas bind:this={canvas} aria-label="3D graph view. Drag to orbit, scroll to zoom." data-testid="canvas"></canvas>

  {#if !app.ui.webgl}
    <div class="vp-msg">
      <div>
        <h2>3D view unavailable</h2>
        <p class="hint">Your browser could not start WebGL, which draws the graphs. Expressions are still parsed and shown on the left.</p>
        <p class="hint">Try enabling hardware acceleration, updating your graphics driver, or using a recent Chrome, Firefox, Edge or Safari.</p>
        <p class="hint"><code>{app.ui.webglError}</code></p>
      </div>
    </div>
  {/if}

  <div class="vp-views" role="group" aria-label="Camera views">
    <button class="btn sm" onclick={() => viewPreset('iso')}>Iso</button>
    <button class="btn sm" onclick={() => viewPreset('top')}>Top</button>
    <button class="btn sm" onclick={() => viewPreset('front')}>Front</button>
    <button class="btn sm" onclick={() => viewPreset('right')}>Side</button>
  </div>

  <div class="vp-tools" role="toolbar" aria-label="Viewport tools">
    {#each tools as t, i (i)}
      {#if t.sep}<div class="sep"></div>{:else}
        <button class="btn icon {t.on ? 'on' : ''}" aria-label={t.label} aria-pressed={t.on === undefined ? undefined : !!t.on} title={t.label} onclick={t.act}><Icon name={t.icon} /></button>
      {/if}
    {/each}
  </div>

  <div class="gizmo" aria-hidden="false">
    <svg viewBox="0 0 92 92" role="group" aria-label="Axis orientation. Click a letter to look along that axis.">
      {#each gizmo as g (g.k)}
        <line x1="46" y1="46" x2={g.x} y2={g.y} stroke={g.c} stroke-width="2.4" stroke-linecap="round" opacity={g.d < -0.2 ? 0.45 : 1} />
        <g role="button" tabindex="0" aria-label={'Look along ' + g.k} onclick={() => viewPreset(g.k === 'x' ? 'right' : g.k === 'y' ? 'back' : 'top')} onkeydown={(e) => { if (e.key === 'Enter') viewPreset(g.k === 'x' ? 'right' : g.k === 'y' ? 'back' : 'top'); }}>
          <circle cx={g.x} cy={g.y} r="9" fill={g.c} opacity="0.92" />
          <text x={g.x} y={g.y + 4} text-anchor="middle" fill="#0a1226">{g.k}</text>
        </g>
      {/each}
    </svg>
  </div>

  {#if app.ui.trace}
    <div class="hud" aria-live="polite" data-testid="trace-hud">
      <h4><Icon name="trace" size={14} /> Trace {#if app.ui.traceLocked}<span class="chip">locked</span>{/if}</h4>
      {#if hv}
        <div style="display:flex;align-items:center;gap:6px;margin-bottom:6px;overflow:hidden">
          <span class="dotc" style="background:{hv.color}"></span>
          <span style="font-family:var(--mono);font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title={hv.label}>{hv.label}</span>
        </div>
        <div class="coords">
          <span>x</span><span data-testid="trace-x">{fmtNum(hv.point[0], 6)}</span>
          <span>y</span><span data-testid="trace-y">{fmtNum(hv.point[1], 6)}</span>
          <span>z</span><span data-testid="trace-z">{fmtNum(hv.point[2], 6)}</span>
          {#if hv.uv}<span>u, v</span><span>{fmtNum(hv.uv[0], 4)}, {fmtNum(hv.uv[1], 4)}</span>{/if}
          {#if hv.t !== undefined && hv.t !== null}<span>t</span><span>{fmtNum(hv.t, 5)}</span>{/if}
          <span>|p|</span><span>{fmtNum(Math.hypot(...hv.point), 5)}</span>
        </div>
        <div class="btnrow">
          <button class="btn sm" onclick={() => (app.ui.pinRequest = (app.ui.pinRequest || 0) + 1)}><Icon name="pin" size={14} /> Pin <kbd>Enter</kbd></button>
          <button class="btn sm" onclick={() => addPinAsPoint(hv)}>Add as point</button>
        </div>
      {:else}
        <div class="hint">Move over a surface, curve or point.</div>
      {/if}
      {#each app.ui.pins as p, i (i)}
        <div class="pin"><span style="color:{p.color}">●</span><span>({p.point.map((v) => fmtNum(v, 4)).join(', ')})</span>
          <button class="btn icon sm ghost" aria-label="Add pinned point as expression" title="Add as expression" onclick={() => addPinAsPoint(p)}><Icon name="plus" size={14} /></button>
          <button class="btn icon sm ghost" aria-label="Remove pin" onclick={() => app.ui.pins.splice(i, 1)}><Icon name="close" size={14} /></button>
        </div>
      {/each}
      <div class="note">Click locks the point · ←/→ steps along a curve · Esc unlocks</div>
    </div>
  {/if}

  {#if app.ui.busy}<div class="busy-pill">{app.ui.busy}</div>{/if}
</div>
