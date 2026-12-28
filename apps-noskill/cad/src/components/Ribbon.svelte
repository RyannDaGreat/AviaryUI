<script>
  import { app } from '../lib/app.svelte.js';
  import { applyToSelection } from '../lib/sketchops.js';
  import Icon from './Icon.svelte';

  let planeMenu = $state(false);

  const tools = [
    ['select', 'Select', 'V', 'select'], ['line', 'Line', 'L', 'line'], ['rect', 'Rectangle', 'R', 'rect'], ['rectc', 'Centre rect', '', 'rectc'],
    ['rrect', 'Rounded rect', '', 'rrect'], ['circle', 'Circle', 'C', 'circle'], ['arc', '3-pt arc', 'A', 'arc'], ['spline', 'Spline', 'S', 'spline'],
    ['slot', 'Slot', 'O', 'slot'], ['polygon', 'Polygon', 'G', 'polygon'], ['point', 'Point', 'P', 'point'], ['fillet', 'Corner fillet', 'F', 'fillet'],
  ];
  const cons = [
    ['coincident', 'Coincident', 'coincident'], ['horizontal', 'Horizontal', 'horizontal'], ['vertical', 'Vertical', 'vertical'], ['parallel', 'Parallel', 'parallel'],
    ['perpendicular', 'Perpendicular', 'perpendicular'], ['tangent', 'Tangent', 'tangent'], ['equal', 'Equal', 'equal'], ['symmetric', 'Symmetric', 'symmetric'],
    ['midpoint', 'Midpoint', 'midpoint'], ['pointOn', 'Point on curve', 'pointon'], ['concentric', 'Concentric', 'concentric'], ['fixed', 'Fix', 'fix'],
  ];

  function applyCons(type) {
    let res;
    app.sketchApply((s) => { res = applyToSelection(s, app.sketchSel, type); });
    if (!res.ok) { app.toast(res.msg, 'info', 3500); app.undo(); }
    else {
      const st = app.solveInfo;
      app.toast(res.msg + (st?.status === 'conflict' ? ' — but it conflicts with existing constraints; undo with Ctrl+Z.' : ''), st?.status === 'conflict' ? 'error' : 'info', 2200);
    }
  }
  function startPlane(name) { planeMenu = false; app.addSketchOnStd(name); }
  function toggleSection() { app.section = { ...app.section, on: !app.section.on }; if (app.section.on) initSection(); }
  function initSection() {
    const s = app.stats;
    if (!s) return;
    const i = { X: 0, Y: 1, Z: 2 }[app.section.axis];
    app.section = { ...app.section, offset: +((s.min[i] + s.max[i]) / 2).toFixed(2) };
  }
  function startMeasure() {
    if (app.pick?.kind === 'measure') { app.cancelPick(); app.measure = { pts: [], text: '' }; return; }
    app.measure = { pts: [], text: '' };
    app.pick = { kind: 'measure', mode: 'point', hint: 'Click two points (vertices snap) to measure' };
  }
</script>

<svelte:window onclick={(e) => { if (planeMenu && !e.target.closest?.('.planewrap')) planeMenu = false; }} />

<div class="ribbon" data-testid="ribbon">
  {#if app.mode === 'sketch'}
    <div class="grp">
      <div class="btnrow">
        <button class="rb" title="Fit sketch to window" aria-label="Fit" onclick={() => (app.sketchTool = 'fit')}><Icon name="fit" size={20} /><span>Fit</span></button>
        <button class="rb finish" title="Finish sketch (Ctrl+Enter)" aria-label="Finish sketch" data-testid="finish-sketch" onclick={() => app.exitSketch()}><Icon name="finish" size={20} /><span>Finish sketch</span></button>
      </div>
      <div class="gl">Sketch</div>
    </div>
    <div class="sep"></div>
    <div class="grp">
      <div class="btnrow">
        {#each tools as [id, label, key, icon]}
          <button class={['rb', { 'on': app.sketchTool === id }]} title={label + (key ? ` (${key})` : '')} aria-label={label} data-tool={id} onclick={() => (app.sketchTool = id)}>
            <Icon name={icon} size={20} /><span>{label}</span>
          </button>
        {/each}
      </div>
      <div class="gl">Draw</div>
    </div>
    <div class="sep"></div>
    <div class="grp">
      <div class="btnrow">
        <button class={['rb', { 'on': app.sketchTool === 'dim' }]} title="Dimension (D)" aria-label="Dimension" data-tool="dim" onclick={() => (app.sketchTool = 'dim')}><Icon name="dim" size={20} /><span>Dimension</span></button>
        {#if app.sketchTool === 'dim'}
          <select class="mini" aria-label="Dimension mode" bind:value={app.dimMode} title="Dimension type for the next dimension">
            <option value="auto">Auto</option><option value="h">Horizontal</option><option value="v">Vertical</option><option value="r">Radius</option><option value="d">Diameter</option>
          </select>
        {/if}
        {#if app.sketchTool === 'polygon'}<label class="num">sides <input type="number" min="3" max="32" bind:value={app.polySides} /></label>{/if}
        {#if app.sketchTool === 'fillet'}<label class="num">radius <input type="number" min="0.1" step="0.5" bind:value={app.filletR} /></label>{/if}
        {#if app.sketchTool === 'rrect'}<label class="num">radius <input type="number" min="0.1" step="0.5" bind:value={app.cornerR} /></label>{/if}
      </div>
      <div class="gl">Dimension</div>
    </div>
    <div class="sep"></div>
    <div class="grp wide">
      <div class="btnrow">
        {#each cons as [id, label, icon]}
          <button class="rb ic" title={label + ' — select geometry first'} aria-label={label} data-constraint={id} onclick={() => applyCons(id)}><Icon name={icon} size={20} /></button>
        {/each}
      </div>
      <div class="gl">Constraints <small>(select geometry, shift-click for several)</small></div>
    </div>
  {:else}
    <div class="grp">
      <div class="btnrow">
        <div class="planewrap">
          <button class="rb" title="New sketch on a plane or face" aria-label="New sketch" data-testid="new-sketch" onclick={() => (planeMenu = !planeMenu)}><Icon name="sketch" size={22} /><span>Sketch ▾</span></button>
          {#if planeMenu}
            <div class="pm" role="menu">
              <button role="menuitem" onclick={() => startPlane('XY')}>Top plane (XY)</button>
              <button role="menuitem" onclick={() => startPlane('XZ')}>Front plane (XZ)</button>
              <button role="menuitem" onclick={() => startPlane('YZ')}>Right plane (YZ)</button>
              <button role="menuitem" onclick={() => { planeMenu = false; app.startSketchOnFace(); }}>On a model face…</button>
            </div>
          {/if}
        </div>
        <button class="rb" title="Edit the selected sketch" aria-label="Edit sketch" disabled={app.selected?.type !== 'sketch'} onclick={() => app.enterSketch(app.selId)}><Icon name="select" size={22} /><span>Edit sketch</span></button>
      </div>
      <div class="gl">Sketch</div>
    </div>
    <div class="sep"></div>
    <div class="grp">
      <div class="btnrow">
        <button class="rb" title="Extrude (E)" aria-label="Extrude" onclick={() => app.addExtrude()}><Icon name="extrude" size={22} /><span>Extrude</span></button>
        <button class="rb" title="Cut-extrude (C)" aria-label="Cut" onclick={() => app.addExtrude('cut')}><Icon name="cut" size={22} /><span>Cut</span></button>
        <button class="rb" title="Revolve (R)" aria-label="Revolve" onclick={() => app.addRevolve()}><Icon name="revolve" size={22} /><span>Revolve</span></button>
        <button class="rb" title="Fillet edges (F)" aria-label="Fillet" onclick={() => app.addFillet('fillet')}><Icon name="fillet" size={22} /><span>Fillet</span></button>
        <button class="rb" title="Chamfer edges (H)" aria-label="Chamfer" onclick={() => app.addFillet('chamfer')}><Icon name="chamfer" size={22} /><span>Chamfer</span></button>
      </div>
      <div class="gl">Solid</div>
    </div>
    <div class="sep"></div>
    <div class="grp">
      <div class="btnrow">
        <button class="rb" title="Linear pattern (P)" aria-label="Linear pattern" onclick={() => app.addPattern('linear')}><Icon name="patternL" size={22} /><span>Linear</span></button>
        <button class="rb" title="Circular pattern" aria-label="Circular pattern" onclick={() => app.addPattern('circular')}><Icon name="patternC" size={22} /><span>Circular</span></button>
        <button class="rb" title="Mirror" aria-label="Mirror" onclick={() => app.addMirror()}><Icon name="mirror" size={22} /><span>Mirror</span></button>
        <button class="rb" title="Move / rotate a body" aria-label="Move body" onclick={() => app.addMove()}><Icon name="move" size={22} /><span>Move</span></button>
      </div>
      <div class="gl">Pattern</div>
    </div>
    <div class="sep"></div>
    <div class="grp">
      <div class="btnrow">
        <button class={['rb', { 'on': app.section.on }]} title="Section plane (X)" aria-label="Section" onclick={() => app.toggleSection()}><Icon name="section" size={22} /><span>Section</span></button>
        <button class={['rb', { 'on': app.pick?.kind === 'measure' }]} title="Measure (M)" aria-label="Measure" onclick={() => app.toggleMeasure()}><Icon name="measure" size={22} /><span>Measure</span></button>
      </div>
      <div class="gl">Inspect</div>
    </div>
    <div class="spacer"></div>
    <div class="grp">
      <div class="btnrow">
        <button class="rb sm" title="Isometric (7)" aria-label="Isometric view" onclick={() => app.view('iso')}><Icon name="iso" size={18} /><span>Iso</span></button>
        <button class="rb sm" title="Front (1)" aria-label="Front view" onclick={() => app.view('front')}><span class="big">F</span><span>Front</span></button>
        <button class="rb sm" title="Top (5)" aria-label="Top view" onclick={() => app.view('top')}><span class="big">T</span><span>Top</span></button>
        <button class="rb sm" title="Right (4)" aria-label="Right view" onclick={() => app.view('right')}><span class="big">R</span><span>Right</span></button>
        <button class="rb sm" title="Fit all (Z)" aria-label="Fit" onclick={() => app.view('fit')}><Icon name="fit" size={18} /><span>Fit</span></button>
        <button class={['rb sm', { 'on': app.viewOpts.ortho }]} title="Orthographic / perspective (O)" aria-label="Orthographic" onclick={() => (app.viewOpts.ortho = !app.viewOpts.ortho)}><Icon name="ortho" size={18} /><span>Ortho</span></button>
        <button class={['rb sm', { 'on': app.viewOpts.wire }]} title="Wireframe" aria-label="Wireframe" onclick={() => (app.viewOpts.wire = !app.viewOpts.wire)}><Icon name="wire" size={18} /><span>Wire</span></button>
      </div>
      <div class="gl">View</div>
    </div>
  {/if}
</div>

<style>
  .ribbon { display: flex; align-items: stretch; gap: 4px; padding: 5px 10px 0; background: linear-gradient(#17283a, #132130); border-bottom: 1px solid var(--line); min-height: 66px; overflow-x: auto; overflow-y: visible; }
  .grp { display: flex; flex-direction: column; justify-content: space-between; }
  .btnrow { display: flex; gap: 2px; align-items: center; flex: 1; }
  .btnrow.col { flex-direction: column; align-items: flex-start; justify-content: center; gap: 1px; }
  .gl { font-size: 10px; color: var(--muted); text-align: center; letter-spacing: .08em; text-transform: uppercase; padding: 2px 0 3px; white-space: nowrap; }
  .gl small { text-transform: none; letter-spacing: 0; opacity: .8; }
  .sep { width: 1px; background: var(--line); margin: 4px 6px 6px; }
  .spacer { flex: 1; }
  .rb { background: transparent; border: 1px solid transparent; color: var(--text); border-radius: 6px; padding: 4px 7px; display: flex; flex-direction: column; align-items: center; gap: 2px; cursor: pointer; font-size: 11px; min-width: 46px; }
  .rb.ic { min-width: 32px; padding: 7px 6px; }
  .rb.sm { min-width: 40px; padding: 4px 5px; }
  .rb:hover:not(:disabled) { background: #ffffff10; border-color: #ffffff22; }
  .rb:disabled { opacity: .35; cursor: default; }
  .rb.on { background: #4fc3f726; border-color: var(--accent); color: #fff; }
  .rb :global(svg) { color: var(--accent); }
  .rb.on :global(svg) { color: #fff; }
  .rb span { white-space: nowrap; }
  .big { font-weight: 800; font-size: 14px; line-height: 18px; color: var(--accent); }
  .rb.finish { background: #2f8f5b; border-color: #46c27d; min-width: 70px; }
  .rb.finish :global(svg) { color: #fff; }
  .rb.finish:hover { background: #38a56a !important; }
  .planewrap { position: relative; }
  .pm { position: absolute; top: 100%; left: 0; background: #0f1a24; border: 1px solid var(--line); border-radius: 8px; padding: 4px; z-index: 50; min-width: 190px; box-shadow: 0 10px 30px #000a; }
  .pm button { display: block; width: 100%; text-align: left; background: none; border: 0; color: var(--text); padding: 8px 10px; border-radius: 5px; cursor: pointer; font-size: 13px; }
  .pm button:hover { background: #4fc3f722; }
  .chk { font-size: 12px; color: var(--text); display: flex; gap: 6px; align-items: center; white-space: nowrap; }
  .mini { background: var(--field); color: var(--text); border: 1px solid var(--line); border-radius: 5px; padding: 4px; font-size: 12px; }
  .num { font-size: 12px; color: var(--muted); display: flex; gap: 4px; align-items: center; margin-left: 6px; }
  .num input { width: 54px; background: var(--field); border: 1px solid var(--line); border-radius: 5px; color: var(--text); padding: 3px 5px; }
  .grp.wide .btnrow { flex-wrap: nowrap; }
</style>
