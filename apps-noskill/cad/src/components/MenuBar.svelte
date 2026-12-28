<script>
  import { app } from '../lib/app.svelte.js';
  import Icon from './Icon.svelte';
  import Logo from './Logo.svelte';

  let open = $state(null);

  const noSketch = () => app.mode === 'sketch';
  const menus = $derived([
    ['File', [
      { l: 'New project', k: 'Ctrl+N', a: () => app.newProject() },
      { l: 'Open…', k: 'Ctrl+O', a: () => app.openProject() },
      { l: 'Save', k: 'Ctrl+S', a: () => app.saveProject(false) },
      { l: 'Save as…', k: 'Ctrl+Shift+S', a: () => app.saveProject(true) },
      { sep: 1 },
      { l: 'Export STL (binary)…', a: () => app.exportModel('stl') },
      { l: 'Export OBJ…', a: () => app.exportModel('obj') },
      { l: 'Export STEP (faceted)…', a: () => app.exportModel('step') },
      { l: 'Export sketch as SVG…', a: () => app.exportSketch('svg') },
      { l: 'Export sketch as DXF…', a: () => app.exportSketch('dxf') },
      { sep: 1 },
      { l: 'Start screen', a: () => (app.showStart = true) },
    ]],
    ['Edit', [
      { l: 'Undo', k: 'Ctrl+Z', a: () => app.undo(), d: app.undoN === 0 },
      { l: 'Redo', k: 'Ctrl+Shift+Z', a: () => app.redo(), d: app.redoN === 0 },
      { sep: 1 },
      { l: 'Delete selected feature', k: 'Del', a: () => app.selId && app.deleteFeature(app.selId), d: !app.selId || noSketch() },
      { l: 'Duplicate feature', a: () => app.selId && app.duplicateFeature(app.selId), d: !app.selId || noSketch() },
      { l: 'Add parameter', a: () => { app.leftTab = 'params'; app.addParam(); } },
    ]],
    ['Insert', [
      { l: 'Sketch on Top plane (XY)', a: () => app.addSketchOnStd('XY'), d: noSketch() },
      { l: 'Sketch on Front plane (XZ)', a: () => app.addSketchOnStd('XZ'), d: noSketch() },
      { l: 'Sketch on Right plane (YZ)', a: () => app.addSketchOnStd('YZ'), d: noSketch() },
      { l: 'Sketch on a model face…', a: () => app.startSketchOnFace(), d: noSketch() },
      { sep: 1 },
      { l: 'Extrude', k: 'E', a: () => app.addExtrude(), d: noSketch() },
      { l: 'Cut-extrude', k: 'C', a: () => app.addExtrude('cut'), d: noSketch() },
      { l: 'Revolve', k: 'R', a: () => app.addRevolve(), d: noSketch() },
      { l: 'Fillet', k: 'F', a: () => app.addFillet('fillet'), d: noSketch() },
      { l: 'Chamfer', k: 'H', a: () => app.addFillet('chamfer'), d: noSketch() },
      { sep: 1 },
      { l: 'Linear pattern', k: 'P', a: () => app.addPattern('linear'), d: noSketch() },
      { l: 'Circular pattern', a: () => app.addPattern('circular'), d: noSketch() },
      { l: 'Mirror', a: () => app.addMirror(), d: noSketch() },
      { l: 'Move body', a: () => app.addMove(), d: noSketch() },
    ]],
    ['View', [
      { l: 'Isometric', k: '7', a: () => app.view('iso') },
      { l: 'Front', k: '1', a: () => app.view('front') },
      { l: 'Back', k: '2', a: () => app.view('back') },
      { l: 'Left', k: '3', a: () => app.view('left') },
      { l: 'Right', k: '4', a: () => app.view('right') },
      { l: 'Top', k: '5', a: () => app.view('top') },
      { l: 'Bottom', k: '6', a: () => app.view('bottom') },
      { l: 'Fit all', k: 'Z', a: () => app.view('fit') },
      { sep: 1 },
      { l: 'Orthographic camera', k: 'O', c: app.viewOpts.ortho, a: () => (app.viewOpts.ortho = !app.viewOpts.ortho) },
      { l: 'Show edges', c: app.viewOpts.edges, a: () => (app.viewOpts.edges = !app.viewOpts.edges) },
      { l: 'Wireframe', c: app.viewOpts.wire, a: () => (app.viewOpts.wire = !app.viewOpts.wire) },
      { l: 'Ground grid', c: app.viewOpts.grid, a: () => (app.viewOpts.grid = !app.viewOpts.grid) },
      { l: 'Show sketches', c: app.viewOpts.sketches, a: () => (app.viewOpts.sketches = !app.viewOpts.sketches) },
    ]],
    ['Demos', app.demos.map((d) => ({ l: d.title, a: () => app.loadDemo(d.id) }))],
    ['Help', [
      { l: 'Keyboard shortcuts', k: '?', a: () => (app.dialog = 'shortcuts') },
      { l: 'About & file storage', a: () => (app.dialog = 'about') },
    ]],
  ]);

  function run(it) { if (it.d) return; open = null; it.a(); }
</script>

<svelte:window onclick={(e) => { if (open && !e.target.closest?.('.mb')) open = null; }} onkeydown={(e) => { if (e.key === 'Escape') open = null; }} />

<header class="top">
  <a class="brand" href="./" title="Penguin CAD"><Logo size={26} /><b>Penguin CAD</b></a>
  <nav class="mb" aria-label="Main menu">
    {#each menus as [name, items]}
      <div class="m">
        <button class={['mt', { 'open': open === name }]} aria-haspopup="menu" aria-expanded={open === name}
          onclick={() => (open = open === name ? null : name)} onmouseenter={() => { if (open) open = name; }}>{name}</button>
        {#if open === name}
          <div class="dd" role="menu">
            {#each items as it}
              {#if it.sep}<div class="sp"></div>
              {:else}
                <button role="menuitem" disabled={it.d} onclick={() => run(it)}>
                  <span class="ck">{it.c ? '✓' : ''}</span><span class="lb">{it.l}</span><span class="kb">{it.k || ''}</span>
                </button>
              {/if}
            {/each}
          </div>
        {/if}
      </div>
    {/each}
  </nav>
  <div class="title">
    <input aria-label="Project name" value={app.project.name} oninput={(e) => app.edit('pname', (p) => { p.name = e.currentTarget.value; })} spellcheck="false" />
    {#if app.dirty}<span class="dot" title="Unsaved changes">●</span>{/if}
  </div>
  <div class="right">
    <button class="ib" title="Undo (Ctrl+Z)" aria-label="Undo" disabled={app.undoN === 0} onclick={() => app.undo()}><Icon name="undo" size={17} /></button>
    <button class="ib" title="Redo (Ctrl+Shift+Z)" aria-label="Redo" disabled={app.redoN === 0} onclick={() => app.redo()}><Icon name="redo" size={17} /></button>
    <button class="ib" title="Save (Ctrl+S)" aria-label="Save" onclick={() => app.saveProject(false)}><Icon name="save" size={17} /></button>
    <button class="ib" title="Open (Ctrl+O)" aria-label="Open" onclick={() => app.openProject()}><Icon name="folder" size={17} /></button>
    <button class="ib" title="Keyboard shortcuts (?)" aria-label="Help" onclick={() => (app.dialog = 'shortcuts')}><Icon name="help" size={17} /></button>
    <a class="suite" href="../../" title="Back to the Penguin Suite hub"><Icon name="link" size={14} /> Penguin Suite</a>
  </div>
</header>

<style>
  .top { display: flex; align-items: center; gap: 10px; padding: 0 12px; height: 44px; background: #0c1620; border-bottom: 1px solid var(--line); position: relative; z-index: 30; }
  .brand { display: flex; align-items: center; gap: 8px; color: var(--text); text-decoration: none; font-size: 15px; letter-spacing: .02em; }
  .brand b { font-weight: 700; }
  .mb { display: flex; gap: 2px; margin-left: 8px; }
  .m { position: relative; }
  .mt { background: none; border: 0; color: var(--text); padding: 6px 10px; border-radius: 6px; cursor: pointer; font-size: 13px; }
  .mt:hover, .mt.open { background: #ffffff14; }
  .dd { position: absolute; top: 100%; left: 0; min-width: 250px; background: #0f1a24; border: 1px solid var(--line); border-radius: 8px; padding: 4px; box-shadow: 0 14px 40px #000b; z-index: 60; }
  .dd button { display: grid; grid-template-columns: 18px 1fr auto; width: 100%; background: none; border: 0; color: var(--text); padding: 7px 8px; border-radius: 5px; cursor: pointer; font-size: 13px; text-align: left; gap: 6px; }
  .dd button:hover:not(:disabled) { background: #4fc3f726; }
  .dd button:disabled { opacity: .35; cursor: default; }
  .kb { color: var(--muted); font-size: 11.5px; }
  .ck { color: var(--accent); }
  .sp { height: 1px; background: var(--line); margin: 4px 2px; }
  .title { flex: 1; display: flex; justify-content: center; align-items: center; gap: 6px; }
  .title input { background: transparent; border: 1px solid transparent; color: var(--text); text-align: center; font-size: 13.5px; padding: 4px 8px; border-radius: 5px; width: min(320px, 40vw); }
  .title input:hover, .title input:focus { border-color: var(--line); background: var(--field); outline: none; }
  .dot { color: var(--accent2); font-size: 11px; }
  .right { display: flex; align-items: center; gap: 4px; }
  .ib { background: none; border: 0; color: var(--text); padding: 6px; border-radius: 6px; cursor: pointer; display: grid; }
  .ib:hover:not(:disabled) { background: #ffffff14; }
  .ib:disabled { opacity: .3; }
  .suite { margin-left: 8px; color: #0c1620; background: var(--accent2); text-decoration: none; padding: 5px 11px; border-radius: 16px; font-size: 12.5px; font-weight: 700; display: flex; gap: 5px; align-items: center; }
  .suite:hover { filter: brightness(1.1); }
</style>
