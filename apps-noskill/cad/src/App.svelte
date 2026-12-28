<script>
  import { onMount } from 'svelte';
  import { app } from './lib/app.svelte.js';
  import MenuBar from './components/MenuBar.svelte';
  import Ribbon from './components/Ribbon.svelte';
  import FeatureTree from './components/FeatureTree.svelte';
  import Properties from './components/Properties.svelte';
  import SketchPanel from './components/SketchPanel.svelte';
  import Viewport from './components/Viewport.svelte';
  import SketchEditor from './components/SketchEditor.svelte';
  import StartScreen from './components/StartScreen.svelte';
  import Dialogs from './components/Dialogs.svelte';

  onMount(() => { app.init(); });

  function typing(e) {
    const t = (e.target?.tagName || '').toLowerCase();
    return t === 'input' || t === 'textarea' || t === 'select' || e.target?.isContentEditable;
  }

  function onKey(e) {
    const mod = e.ctrlKey || e.metaKey;
    const k = e.key;
    if (mod && !e.altKey) {
      const lk = k.toLowerCase();
      if (lk === 'z') { if (typing(e) && e.target.type !== 'checkbox' && !e.target.dataset?.global) { /* let fields handle text undo? we prefer project undo */ } e.preventDefault(); e.shiftKey ? app.redo() : app.undo(); return; }
      if (lk === 'y') { e.preventDefault(); app.redo(); return; }
      if (lk === 's') { e.preventDefault(); app.saveProject(e.shiftKey); return; }
      if (lk === 'o') { e.preventDefault(); app.openProject(); return; }
      if (lk === 'n') { e.preventDefault(); app.newProject(); return; }
      if (k === 'Enter' && app.mode === 'sketch') { e.preventDefault(); app.exitSketch(); return; }
      return;
    }
    if (typing(e)) return;
    if (app.showStart) return;
    if (k === 'Escape') {
      if (app.dialog) { app.dialog = null; return; }
      if (app.pick) { app.cancelPick(); app.measure = { pts: [], text: '' }; return; }
      return;
    }
    if (k === '?') { app.dialog = 'shortcuts'; return; }
    if (app.mode === 'sketch') return;
    const lk = k.toLowerCase();
    const views = { 1: 'front', 2: 'back', 3: 'left', 4: 'right', 5: 'top', 6: 'bottom', 7: 'iso' };
    if (views[k]) { app.view(views[k]); return; }
    switch (lk) {
      case 'e': app.addExtrude(); break;
      case 'c': app.addExtrude('cut'); break;
      case 'r': app.addRevolve(); break;
      case 'f': app.addFillet('fillet'); break;
      case 'h': app.addFillet('chamfer'); break;
      case 'p': app.addPattern('linear'); break;
      case 'm': app.toggleMeasure(); break;
      case 'x': app.toggleSection(); break;
      case 'z': app.view('fit'); break;
      case 'o': app.viewOpts.ortho = !app.viewOpts.ortho; break;
      case 'delete': case 'backspace': if (app.selId) app.deleteFeature(app.selId); break;
      case 'enter': { const f = app.selected; if (f && f.type === 'sketch') app.enterSketch(f.id); break; }
      default: return;
    }
    e.preventDefault();
  }

  const secRange = $derived.by(() => {
    const s = app.stats;
    const i = { X: 0, Y: 1, Z: 2 }[app.section.axis];
    if (!s) return [-50, 50];
    return [Math.floor(s.min[i] - 1), Math.ceil(s.max[i] + 1)];
  });
  function setAxis(a) {
    const s = app.stats;
    const i = { X: 0, Y: 1, Z: 2 }[a];
    app.section = { ...app.section, axis: a, offset: s ? +((s.min[i] + s.max[i]) / 2).toFixed(2) : 0 };
  }
  const fmt = (v) => (Math.round(v * 10) / 10).toLocaleString();
  const statusMsg = $derived.by(() => {
    app.resultRev;
    const r = app.result;
    if (!r) return app.kernelError ? 'Kernel failed to load' : 'Loading kernel…';
    const errs = Object.values(r.status).filter((s) => s.state === 'error').length;
    return `${r.bodies.length} bod${r.bodies.length === 1 ? 'y' : 'ies'} · rebuilt in ${Math.round(app.buildMs)} ms${errs ? ` · ${errs} feature error${errs > 1 ? 's' : ''}` : ''}`;
  });
</script>

<svelte:window onkeydown={onKey} />

<div class="app" data-mode={app.mode}>
  <MenuBar />
  <Ribbon />
  <div class="main">
    <aside class="left">
      <FeatureTree />
    </aside>
    <section class="center" data-testid="center">
      <Viewport />
      {#if app.mode === 'sketch'}<SketchEditor />{/if}
      {#if app.section.on && app.mode !== 'sketch'}
        <div class="section" data-testid="section-panel">
          <b>Section plane</b>
          <div class="axes">
            {#each ['X', 'Y', 'Z'] as a}<button class={[{ 'on': app.section.axis === a }]} onclick={() => setAxis(a)}>{a}</button>{/each}
            <button class={[{ 'on': app.section.flip }]} onclick={() => (app.section = { ...app.section, flip: !app.section.flip })} title="Flip the kept side">Flip</button>
          </div>
          <input type="range" aria-label="Section offset" min={secRange[0]} max={secRange[1]} step="0.1" value={app.section.offset} oninput={(e) => (app.section = { ...app.section, offset: +e.currentTarget.value })} />
          <span class="val">{app.section.axis} = {fmt(app.section.offset)} mm</span>
          <button class="x" aria-label="Close section" onclick={() => (app.section = { ...app.section, on: false })}>✕</button>
        </div>
      {/if}
      {#if app.building}<div class="busy">rebuilding…</div>{/if}
      {#if app.mode === 'sketch'}<div class="modebadge">Sketch mode · {app.sketch?.name}</div>{/if}
    </section>
    <aside class="right">
      {#if app.mode === 'sketch'}<SketchPanel />{:else}<Properties />{/if}
    </aside>
  </div>
  <footer class="status">
    <span>{statusMsg}</span>
    {#if app.stats && app.mode !== 'sketch'}<span>V {fmt(app.stats.vol / 1000)} cm³ · A {fmt(app.stats.area / 100)} cm²</span>{/if}
    {#if app.fileName}<span>📄 {app.fileName}</span>{/if}
    <span class="grow"></span>
    {#if !app.fsa.ok}<span class="fsa" title={app.fsa.reason}>files: download mode</span>{:else}<span class="fsa ok">files: direct save</span>{/if}
    <span>Undo {app.undoN} · Redo {app.redoN}</span>
  </footer>
</div>

{#if app.showStart}<StartScreen />{/if}
<Dialogs />

<div class="toasts" aria-live="polite" data-testid="toasts">
  {#each app.toasts as t (t.id)}<div class="toast {t.kind}" role="status">{t.msg}</div>{/each}
</div>

<style>
  .app { display: flex; flex-direction: column; height: 100vh; }
  .main { flex: 1; display: grid; grid-template-columns: 264px 1fr 310px; min-height: 0; }
  .left, .right { background: var(--panel); display: flex; flex-direction: column; min-height: 0; border-right: 1px solid var(--line); overflow: hidden; }
  .right { border-right: 0; border-left: 1px solid var(--line); }
  .center { position: relative; min-width: 0; min-height: 0; overflow: hidden; }
  .section { position: absolute; left: 12px; top: 12px; background: #0f1a24ee; border: 1px solid #ff9f1c88; border-radius: 8px; padding: 8px 12px; display: flex; flex-direction: column; gap: 6px; z-index: 6; min-width: 230px; }
  .section b { font-size: 12px; color: #ffcf8a; letter-spacing: .06em; text-transform: uppercase; }
  .axes { display: flex; gap: 4px; }
  .axes button { background: var(--field); color: var(--text); border: 1px solid var(--line); border-radius: 4px; padding: 3px 10px; cursor: pointer; }
  .axes button.on { background: #ff9f1c; color: #1b1000; border-color: #ff9f1c; }
  .section input[type='range'] { width: 100%; accent-color: #ff9f1c; }
  .val { font: 12px ui-monospace, monospace; color: #ffe0b2; }
  .section .x { position: absolute; top: 6px; right: 8px; background: none; border: 0; color: var(--muted); cursor: pointer; }
  .busy { position: absolute; right: 14px; bottom: 12px; background: #0f1a24dd; color: var(--accent2); padding: 3px 9px; border-radius: 4px; font-size: 12px; z-index: 5; }
  .modebadge { position: absolute; right: 14px; top: 12px; background: #2f8f5b; color: #fff; padding: 4px 10px; border-radius: 12px; font-size: 12px; font-weight: 700; z-index: 5; pointer-events: none; }
  .status { display: flex; gap: 18px; align-items: center; padding: 0 12px; height: 26px; font-size: 12px; color: var(--muted); background: #0a131c; border-top: 1px solid var(--line); white-space: nowrap; overflow: hidden; }
  .grow { flex: 1; }
  .fsa { color: #ffcc80; }
  .fsa.ok { color: var(--ok); }
  .toasts { position: fixed; bottom: 40px; left: 50%; transform: translateX(-50%); display: flex; flex-direction: column; gap: 8px; z-index: 300; align-items: center; pointer-events: none; }
  .toast { background: #0f1a24f2; border: 1px solid var(--line); border-left: 4px solid var(--accent); padding: 9px 16px; border-radius: 8px; font-size: 13px; box-shadow: 0 10px 30px #000a; max-width: min(680px, 90vw); }
  .toast.error { border-left-color: var(--bad); color: #ffd7d7; }
  @media (max-width: 1100px) { .main { grid-template-columns: 220px 1fr 260px; } }
</style>
