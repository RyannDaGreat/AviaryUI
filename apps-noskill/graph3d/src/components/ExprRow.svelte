<script>
  import { tick } from 'svelte';
  import {
    app, setText, patchRow, removeRow, addRow, duplicateRow, moveRow, toggleOpen, setSlider, patchSlider, togglePlay, toast,
  } from '../lib/store.svelte.js';
  import { KIND_LABEL, SURFACE_KINDS, CURVE_KINDS } from '../lib/analyze.js';
  import { fmtNum } from '../lib/expr.js';
  import { CMAP_NAMES, cmapCss } from '../lib/colors.js';
  import Tex from './Math.svelte';
  import Icon from './Icon.svelte';

  let { row, index } = $props();
  const info = $derived(app.info[row.id] || { kind: 'empty', latex: '' });
  const status = $derived(app.rstatus[row.id]);
  const selected = $derived(app.ui.selected === row.id);
  const kind = $derived(info.kind);
  const isSurface = $derived(SURFACE_KINDS.has(kind));
  const isCurve = $derived(CURVE_KINDS.has(kind));
  const isGraph = $derived(isSurface || isCurve || kind === 'field' || kind === 'points');
  const hasSettings = $derived(isGraph || kind === 'slider');
  let input = $state(null);

  $effect(() => {
    if (app.ui.focusId === row.id) {
      app.ui.focusId = null;
      tick().then(() => { if (input) { input.focus(); const n = input.value.length; input.setSelectionRange(n, n); } });
    }
  });

  function onInput(e) { setText(row.id, e.currentTarget.value); }
  function onKey(e) {
    const rows = app.doc.rows;
    const i = rows.findIndex((r) => r.id === row.id);
    if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      addRow('', {}, row.id);
    } else if (e.key === 'Backspace' && row.text === '' && rows.length > 1) {
      e.preventDefault();
      removeRow(row.id);
    } else if (e.key === 'ArrowUp' && i > 0) {
      e.preventDefault();
      app.ui.focusId = rows[i - 1].id;
    } else if (e.key === 'ArrowDown' && i < rows.length - 1) {
      e.preventDefault();
      app.ui.focusId = rows[i + 1].id;
    }
  }
  function select() { app.ui.selected = row.id; }
  function toggleVis() { patchRow(row.id, { visible: !row.visible }, 'vis:' + row.id); }
  function addSliderFor(name) {
    addRow(`${name} = 1`, { slider: { min: -5, max: 5, step: 0, speed: 0.12, mode: 'loop', playing: false } }, row.id, false);
    toast(`Added a slider for ‘${name}’`, 'ok', 2000);
  }
  function num(e, key, min, max) {
    const v = Number(e.currentTarget.value);
    if (!Number.isFinite(v)) return;
    patchRow(row.id, { [key]: Math.min(Math.max(v, min), max) }, 'n:' + key + row.id);
  }
  function onSlider(e) { setSlider(row.id, Number(e.currentTarget.value)); }
  function sliderMin(e) { const v = Number(e.currentTarget.value); if (Number.isFinite(v) && v < row.slider.max) patchSlider(row.id, { min: v }); }
  function sliderMax(e) { const v = Number(e.currentTarget.value); if (Number.isFinite(v) && v > row.slider.min) patchSlider(row.id, { max: v }); }
  const sliderStep = $derived(row.slider ? (row.slider.step > 0 ? row.slider.step : (row.slider.max - row.slider.min) / 400) : 0.01);
  const sliderVal = $derived(info.kind === 'slider' ? info.value : 0);
  const colorNote = $derived(info.colorError || '');
</script>

<div class="row {selected ? 'sel' : ''} {kind === 'error' ? 'err' : ''} {kind === 'note' ? 'note' : ''}" style="--rowc: {isGraph ? row.color : 'var(--line2)'}" data-row={row.id} data-kind={kind}>
  <div class="row-main">
    {#if isGraph}
      <button class="dot {row.visible ? '' : 'off'}" style="--c: {row.color}" aria-label={row.visible ? 'Hide this graph' : 'Show this graph'} aria-pressed={row.visible} title={row.visible ? 'Hide' : 'Show'} onclick={toggleVis}></button>
    {:else}
      <span class="dot kind" aria-hidden="true">{kind === 'slider' ? '◐' : kind === 'func' ? 'ƒ' : kind === 'const' || kind === 'value' ? '=' : kind === 'note' ? '#' : kind === 'error' ? '!' : index + 1}</span>
    {/if}
    <div class="row-body">
      <!-- one input for every kind, so typing '#' (turning the row into a note) never steals focus -->
      <input class="expr" style={kind === 'note' ? 'font-family: var(--sans); font-style: italic' : ''} bind:this={input} value={row.text} oninput={onInput} onkeydown={onKey} onfocus={select} spellcheck="false" autocomplete="off" autocapitalize="off" placeholder="z = sin(x)*cos(y)   or   (cos t, sin t, t)" aria-label={(kind === 'note' ? 'Note ' : 'Expression ') + (index + 1)} />

      {#if kind === 'error'}
        <div class="errmsg">
          <span>{info.error}</span>
          {#if info.unknown}
            <button class="btn sm" onclick={() => addSliderFor(info.unknown)}>Add slider ‘{info.unknown}’</button>
          {/if}
        </div>
      {:else if kind !== 'empty' && kind !== 'note'}
        <div class="preview">
          {#if info.latex}<Tex tex={info.latex} />{/if}
          {#if (kind === 'value' || kind === 'const') && info.value !== undefined}
            <span class="value">= {fmtNum(info.value, 8)}</span>
          {/if}
          {#if KIND_LABEL[kind]}<span class="badge">{KIND_LABEL[kind]}</span>{/if}
        </div>
        {#if status && status.msg}<div class="warnmsg" style={status.level === 'error' ? 'color:var(--danger)' : ''}>{status.msg}</div>{/if}
        {#if status && status.busy}<div class="busymsg">meshing…</div>{/if}
        {#if colorNote}<div class="errmsg">Colour expression: {colorNote}</div>{/if}
      {/if}
    </div>
    <div class="row-actions">
      {#if hasSettings}
        <button class="btn icon sm ghost {row.open ? 'on' : ''}" aria-label="Settings for this row" aria-expanded={row.open} title="Style & settings" onclick={() => toggleOpen(row.id)}><Icon name="gear" /></button>
      {/if}
      <button class="btn icon sm ghost" aria-label="Delete this row" title="Delete row" onclick={() => removeRow(row.id, false)}><Icon name="close" /></button>
    </div>
  </div>

  {#if kind === 'slider' && row.slider}
    <div class="slider-ctl">
      <button class="btn icon sm {row.slider.playing ? 'on' : ''}" aria-label={row.slider.playing ? 'Pause animation' : 'Play animation'} title="Animate this slider" onclick={() => togglePlay(row.id)}><Icon name={row.slider.playing ? 'pause' : 'play'} size={14} /></button>
      <input class="mini" type="number" aria-label="Slider minimum" value={row.slider.min} onchange={sliderMin} />
      <input type="range" aria-label={'Value of ' + info.name} min={row.slider.min} max={row.slider.max} step={sliderStep} value={sliderVal} oninput={onSlider} />
      <input class="mini" type="number" aria-label="Slider maximum" value={row.slider.max} onchange={sliderMax} />
    </div>
  {/if}

  {#if row.open && hasSettings}
    <div class="settings">
      {#if kind === 'slider' && row.slider}
        <div class="field"><span>Step</span><span class="ctl"><input type="number" min="0" step="any" aria-label="Slider step" value={row.slider.step} onchange={(e) => patchSlider(row.id, { step: Math.max(0, Number(e.currentTarget.value) || 0) })} /><span class="sub">0 = smooth</span></span></div>
        <div class="field"><span>Animation</span><span class="ctl">
          <select aria-label="Animation mode" value={row.slider.mode} onchange={(e) => patchSlider(row.id, { mode: e.currentTarget.value })}>
            <option value="loop">Loop</option><option value="bounce">Ping-pong</option><option value="once">Once</option>
          </select>
          <label>speed <input type="range" min="0.01" max="1" step="0.01" aria-label="Animation speed" value={row.slider.speed} oninput={(e) => patchSlider(row.id, { speed: Number(e.currentTarget.value) })} /></label>
        </span></div>
        <div class="sub">Speed is the fraction of the range covered per second.</div>
      {:else}
        <div class="field"><span>Colour</span><span class="ctl">
          <input type="color" aria-label="Colour" value={row.color} oninput={(e) => patchRow(row.id, { color: e.currentTarget.value }, 'color:' + row.id)} />
          <label>opacity <input type="range" min="0.05" max="1" step="0.05" aria-label="Opacity" value={row.opacity} oninput={(e) => patchRow(row.id, { opacity: Number(e.currentTarget.value) }, 'op:' + row.id)} /></label>
        </span></div>

        {#if isSurface}
          <div class="field"><span>Style</span><span class="ctl">
            <select aria-label="Surface style" value={row.style} onchange={(e) => patchRow(row.id, { style: e.currentTarget.value })}>
              <option value="surface">Solid surface</option><option value="mesh">Surface + mesh lines</option><option value="wire">Wireframe only</option>
            </select>
          </span></div>
        {/if}

        {#if isSurface || isCurve || kind === 'field'}
          <div class="field"><span>{kind === 'field' ? 'Colour by' : 'Colour mode'}</span><span class="ctl">
            <select aria-label="Colour mode" value={row.cmode} onchange={(e) => patchRow(row.id, { cmode: e.currentTarget.value })}>
              <option value="solid">Solid colour</option>
              <option value="height">{kind === 'field' ? 'Magnitude' : 'Height (z)'}</option>
              {#if kind !== 'field'}<option value="custom">Expression…</option>{/if}
            </select>
            {#if row.cmode !== 'solid'}
              <select aria-label="Colour map" value={row.cmap} onchange={(e) => patchRow(row.id, { cmap: e.currentTarget.value })}>
                {#each CMAP_NAMES as c (c)}<option value={c}>{c}</option>{/each}
              </select>
              <span class="cmap-strip" style="background: {cmapCss(row.cmap)}"></span>
            {/if}
          </span></div>
          {#if row.cmode === 'custom' && kind !== 'field'}
            <div class="field"><span>Expression</span><span class="ctl">
              <input type="text" aria-label="Colour expression" value={row.cexpr} spellcheck="false" placeholder="e.g. sin(x*y)  — uses x y z u v t" oninput={(e) => patchRow(row.id, { cexpr: e.currentTarget.value }, 'cexpr:' + row.id)} />
            </span></div>
          {/if}
          {#if row.cmode !== 'solid' && kind !== 'field'}
            <div class="field"><span>Range</span><span class="ctl">
              <input type="text" style="flex:0 0 74px" aria-label="Colour range minimum" placeholder="auto" value={row.cmin} onchange={(e) => patchRow(row.id, { cmin: e.currentTarget.value.trim() })} />
              <span>to</span>
              <input type="text" style="flex:0 0 74px" aria-label="Colour range maximum" placeholder="auto" value={row.cmax} onchange={(e) => patchRow(row.id, { cmax: e.currentTarget.value.trim() })} />
            </span></div>
          {/if}
        {/if}

        {#if isSurface}
          <div class="field"><span>Contours</span><span class="ctl">
            <input type="number" min="0" max="60" aria-label="Number of contour lines" value={row.contours} onchange={(e) => num(e, 'contours', 0, 60)} />
            <label><input type="checkbox" checked={row.contourProj} onchange={(e) => patchRow(row.id, { contourProj: e.currentTarget.checked })} /> also on floor</label>
          </span></div>
        {/if}
        {#if isSurface || isCurve}
          <div class="field"><span>Projections</span><span class="ctl">
            <label><input type="checkbox" checked={row.projZ} onchange={(e) => patchRow(row.id, { projZ: e.currentTarget.checked })} /> floor</label>
            <label><input type="checkbox" checked={row.projX} onchange={(e) => patchRow(row.id, { projX: e.currentTarget.checked })} /> wall X</label>
            <label><input type="checkbox" checked={row.projY} onchange={(e) => patchRow(row.id, { projY: e.currentTarget.checked })} /> wall Y</label>
          </span></div>
        {/if}
        {#if isCurve}
          <div class="field"><span>Line width</span><span class="ctl"><input type="range" min="1" max="12" step="0.5" aria-label="Line width" value={row.width} oninput={(e) => patchRow(row.id, { width: Number(e.currentTarget.value) }, 'w:' + row.id)} /> <span class="sub">{row.width}px</span></span></div>
        {/if}
        {#if kind === 'points'}
          <div class="field"><span>Size</span><span class="ctl"><input type="range" min="1" max="20" step="0.5" aria-label="Point size" value={row.size} oninput={(e) => patchRow(row.id, { size: Number(e.currentTarget.value) }, 's:' + row.id)} />
            <label><input type="checkbox" checked={row.label} onchange={(e) => patchRow(row.id, { label: e.currentTarget.checked })} /> show coordinates</label></span></div>
        {/if}
        {#if kind === 'field'}
          <div class="field"><span>Density</span><span class="ctl"><input type="range" min="3" max="16" step="1" aria-label="Arrows per axis" value={row.density} oninput={(e) => patchRow(row.id, { density: Number(e.currentTarget.value) }, 'd:' + row.id)} /> <span class="sub">{row.density}³</span></span></div>
          <div class="field"><span>Arrow size</span><span class="ctl"><input type="range" min="0.4" max="1.6" step="0.05" aria-label="Arrow scale" value={row.vscale} oninput={(e) => patchRow(row.id, { vscale: Number(e.currentTarget.value) }, 'v:' + row.id)} />
            <label><input type="checkbox" checked={row.vnorm} onchange={(e) => patchRow(row.id, { vnorm: e.currentTarget.checked })} /> equal length</label></span></div>
        {/if}
        {#if kind !== 'points' && kind !== 'field' && kind !== 'line' && kind !== 'arrow'}
          <div class="field"><span>Quality</span><span class="ctl">
            <select aria-label="Resolution" value={row.res} onchange={(e) => patchRow(row.id, { res: Number(e.currentTarget.value) })}>
              <option value={0}>Low (fast)</option><option value={1}>Medium</option><option value={2}>High</option><option value={3}>Ultra (slow)</option>
            </select>
          </span></div>
        {/if}
      {/if}
      <div class="btnrow" style="margin:0">
        <button class="btn sm" onclick={() => duplicateRow(row.id)}>Duplicate</button>
        <button class="btn sm" disabled={index === 0} onclick={() => moveRow(row.id, -1)}>Move up</button>
        <button class="btn sm" disabled={index === app.doc.rows.length - 1} onclick={() => moveRow(row.id, 1)}>Move down</button>
      </div>
    </div>
  {/if}
</div>
