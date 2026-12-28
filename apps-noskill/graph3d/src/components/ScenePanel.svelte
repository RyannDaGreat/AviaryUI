<script>
  import {
    app, setBound, setAllBounds, scaleBounds, setEqual, setView, setClip, setClipValue, resetClip, fitBounds, setTheme,
  } from '../lib/store.svelte.js';
  import { viewPreset, resetView, toggleClip } from '../lib/commands.js';

  const axes = ['x', 'y', 'z'];
  const tog = [
    ['grid', 'Grid'], ['axes', 'Axes'], ['box', 'Bounding box'], ['labels', 'Tick labels'], ['walls', 'Wall grids'], ['autoRotate', 'Auto-rotate'],
  ];
  function setAll() {
    const v = Number(prompt_value);
    if (Number.isFinite(v) && v > 0) setAllBounds(-v, v);
  }
  let prompt_value = $state('5');
</script>

<section class="group" aria-labelledby="h-bounds">
  <h3 id="h-bounds">Bounds</h3>
  <div class="bounds-grid">
    {#each axes as a (a)}
      <span class="ax" style="color: {a === 'x' ? '#ff7b7b' : a === 'y' ? '#5fe0a0' : '#62b4ff'}">{a}</span>
      <input type="number" step="any" aria-label={a + ' minimum'} value={app.doc.bounds[a][0]} onchange={(e) => setBound(a, 0, e.currentTarget.value)} />
      <span class="sub">→</span>
      <input type="number" step="any" aria-label={a + ' maximum'} value={app.doc.bounds[a][1]} onchange={(e) => setBound(a, 1, e.currentTarget.value)} />
    {/each}
  </div>
  <div class="btnrow">
    <button class="btn sm" onclick={fitBounds} title="Fit bounds to the graphs (F)">Fit to graphs</button>
    <button class="btn sm" onclick={() => scaleBounds(0.8)}>Zoom in</button>
    <button class="btn sm" onclick={() => scaleBounds(1.25)}>Zoom out</button>
  </div>
  <div class="btnrow" style="align-items:center">
    <span class="sub">Cube ±</span>
    <input class="mini" type="number" min="0.001" step="any" aria-label="Cube half-size" bind:value={prompt_value} />
    <button class="btn sm" onclick={setAll}>Apply</button>
  </div>
  <div class="toggles" style="margin-top:10px">
    <label><input type="checkbox" checked={app.doc.equal} onchange={(e) => setEqual(e.currentTarget.checked)} /> Equal axis scale</label>
  </div>
</section>

<section class="group" aria-labelledby="h-clip">
  <h3 id="h-clip">Clipping box
    <label style="text-transform:none;letter-spacing:0;display:flex;align-items:center;gap:6px;color:var(--text)">
      <input type="checkbox" checked={app.doc.clip.on} onchange={toggleClip} /> enabled
    </label>
  </h3>
  <p class="hint" style="margin:0 0 8px">Cuts away everything outside the box so you can look inside surfaces.</p>
  {#each axes as a, k (a)}
    <div class="field" style="grid-template-columns: 22px 1fr; margin-bottom: 8px">
      <span style="font-family:var(--mono);font-weight:700">{a}</span>
      <span class="ctl" style="flex-wrap:nowrap">
        <input type="range" aria-label={a + ' clip minimum'} min={app.doc.bounds[a][0]} max={app.doc.bounds[a][1]} step={(app.doc.bounds[a][1] - app.doc.bounds[a][0]) / 200} value={app.doc.clip.min[k]} disabled={!app.doc.clip.on} oninput={(e) => setClipValue('min', k, e.currentTarget.value)} style="flex:1;min-width:0" />
        <input type="range" aria-label={a + ' clip maximum'} min={app.doc.bounds[a][0]} max={app.doc.bounds[a][1]} step={(app.doc.bounds[a][1] - app.doc.bounds[a][0]) / 200} value={app.doc.clip.max[k]} disabled={!app.doc.clip.on} oninput={(e) => setClipValue('max', k, e.currentTarget.value)} style="flex:1;min-width:0" />
      </span>
    </div>
  {/each}
  <div class="btnrow"><button class="btn sm" onclick={resetClip} disabled={!app.doc.clip.on}>Reset box</button></div>
</section>

<section class="group" aria-labelledby="h-disp">
  <h3 id="h-disp">Display</h3>
  <div class="toggles">
    {#each tog as [key, label] (key)}
      <label><input type="checkbox" checked={app.doc.view[key]} onchange={(e) => setView({ [key]: e.currentTarget.checked })} /> {label}</label>
    {/each}
  </div>
  <div class="field" style="margin-top:12px"><span>Theme</span><span class="ctl">
    <select aria-label="Theme" value={app.doc.theme} onchange={(e) => setTheme(e.currentTarget.value)}>
      <option value="dark">Arctic night (dark)</option><option value="light">Snowfield (light)</option>
    </select>
  </span></div>
</section>

<section class="group" aria-labelledby="h-cam">
  <h3 id="h-cam">Camera</h3>
  <div class="btnrow" style="margin-top:0">
    <button class="btn sm" onclick={() => viewPreset('iso')}>Isometric</button>
    <button class="btn sm" onclick={() => viewPreset('top')}>Top</button>
    <button class="btn sm" onclick={() => viewPreset('front')}>Front</button>
    <button class="btn sm" onclick={() => viewPreset('right')}>Side</button>
    <button class="btn sm" onclick={resetView}>Reset</button>
  </div>
  <p class="hint" style="margin-bottom:0">Drag to orbit, right-drag or Shift-drag to pan, scroll or pinch to zoom.</p>
</section>
