<script>
  import Slider from './Slider.svelte';
  import Icon from './Icon.svelte';
  import {
    app, TOOLS, QUALITY, commitParams, setQuality, applyResolution, applyRenderScale, applyPreset, BUILTIN_PRESETS,
    saveUserPreset, deleteUserPreset, exportPresetFile, importPresetFile, clearEmitters, canEmit, getSim,
  } from './app.svelte.js';

  const tabs = [
    ['brush', 'Brush'], ['fluid', 'Fluid'], ['look', 'Look'], ['quality', 'Quality'], ['presets', 'Presets'],
  ];
  const P = $derived(app.params);
  const tool = $derived(TOOLS.find((t) => t.id === app.brush.tool));
  const SWATCHES = ['#ff6a3d', '#ffb13b', '#ffe45e', '#7dff9a', '#12e3ff', '#3a6bff', '#9b5cff', '#ff2fb0', '#f4f7ff', '#10131f'];
  const BGS = [
    ['Deep sea', '#0a1226', '#1c3158'], ['Midnight', '#02030a', '#070a1c'], ['Paper', '#efe9dc', '#fbf8f1'],
    ['Water', '#d4e6ee', '#f0f7f9'], ['Dusk', '#2a1038', '#101a3a'], ['Ember', '#1a0a08', '#0a0608'],
  ];
  let presetName = $state('');
  const pct = (v) => `${Math.round(v * 100)}%`;
  const setBg = (b) => { app.params.look.bg0 = b[1]; app.params.look.bg1 = b[2]; commitParams('Change background'); };
  const colorTool = $derived(['ink', 'dye', 'glow'].includes(app.brush.tool));
</script>

<aside class="panel glass" aria-label="Settings" data-testid="side-panel">
  <div class="tabs" role="tablist">
    {#each tabs as [id, label]}
      <button class={['tab', { on: app.ui.tab === id }]} role="tab" aria-selected={app.ui.tab === id} onclick={() => (app.ui.tab = id)} data-testid={`tab-${id}`}>{label}</button>
    {/each}
  </div>

  <div class="body">
    {#if app.ui.tab === 'brush'}
      <h3><Icon name={app.brush.tool} size={18} /> {tool.name}</h3>
      <p class="hint">{tool.hint}.</p>
      <Slider obj={app.brush} key="size" label="Size" min={2} max={100} step={1} commit={false} />
      <Slider obj={app.brush} key="flow" label="Strength" min={0.05} max={2} step={0.01} commit={false} />
      {#if tool.id !== 'stir'}
        <Slider obj={app.brush} key="hard" label="Edge hardness" min={0} max={1} step={0.01} commit={false} fmt={pct} />
      {/if}
      {#if colorTool}
        <div class="row"><span class="lab">Colour</span>
          <input type="color" bind:value={app.brush.color} aria-label="Colour" />
          <label class="chk"><input type="checkbox" bind:checked={app.brush.rainbow} data-testid="rainbow" /> Rainbow cycle</label>
        </div>
        <div class="swatches">
          {#each SWATCHES as c}
            <button class="sw" style="background:{c}" aria-label={`Colour ${c}`} onclick={() => { app.brush.color = c; app.brush.rainbow = false; }}></button>
          {/each}
        </div>
        {#if tool.id === 'dye'}<p class="hint">Mix dye blends towards its colour like paint; pigments combine subtractively (yellow + cyan → green).</p>{/if}
        {#if tool.id === 'ink'}<p class="hint">Ink absorbs light, so layers get darker and colours multiply. Try it on the “Paper” background.</p>{/if}
      {/if}
      {#if tool.id === 'eraser'}
        <div class="row"><span class="lab">Erase</span>
          <select bind:value={app.brush.eraseMode} aria-label="Eraser mode" data-testid="erase-mode">
            <option value="dye">Dye, smoke & fire</option><option value="walls">Walls only</option><option value="both">Everything</option>
          </select>
        </div>
      {/if}
      <div class="sub">Pen &amp; touch</div>
      <label class="chk"><input type="checkbox" bind:checked={app.brush.pressureSize} /> Pen pressure changes size</label>
      <label class="chk"><input type="checkbox" bind:checked={app.brush.pressureFlow} /> Pen pressure changes strength</label>
      <p class="hint">Multi-touch: use several fingers at once. Mouse wheel changes the brush size.</p>
      {#if canEmit(tool.id)}
        <div class="sub">Emitters</div>
        <label class="chk"><input type="checkbox" bind:checked={app.brush.emitter} data-testid="emitter-toggle" /> Place a permanent emitter on click (X)</label>
        <div class="row">
          <span class="hint" style="margin:0">{app.emitterCount} emitter{app.emitterCount === 1 ? '' : 's'} in scene · right-click to remove one</span>
          <button class="btn small" onclick={clearEmitters} disabled={!app.emitterCount}>Remove all</button>
        </div>
      {/if}

    {:else if app.ui.tab === 'fluid'}
      <div class="sub first">Motion</div>
      <Slider obj={P.sim} key="speed" label="Simulation speed" min={0.1} max={3} step={0.05} />
      <Slider obj={P.sim} key="viscosity" label="Viscosity (thickness)" min={0} max={1} step={0.01} hint="0 = water-thin, 1 = syrup" />
      <Slider obj={P.sim} key="velDiss" label="Velocity damping" min={0} max={4} step={0.01} hint="How quickly motion dies away" />
      <Slider obj={P.sim} key="vorticity" label="Vorticity (swirl)" min={0} max={80} step={1} hint="Vorticity confinement keeps small eddies alive" />
      <Slider obj={P.sim} key="pressureIters" label="Pressure iterations" min={4} max={60} step={1} hint="Accuracy of the incompressibility solve" />
      <div class="sub">Dissipation</div>
      <Slider obj={P.sim} key="inkDiss" label="Ink fade" min={0} max={1} step={0.005} />
      <Slider obj={P.sim} key="smokeDiss" label="Smoke fade" min={0} max={2} step={0.01} />
      <Slider obj={P.sim} key="glowDiss" label="Glow fade" min={0} max={2} step={0.01} />
      <Slider obj={P.sim} key="cooling" label="Heat cooling" min={0} max={6} step={0.05} hint="Cooling flames turn into smoke" />
      <Slider obj={P.sim} key="smokeYield" label="Smoke from fire" min={0} max={2} step={0.01} />
      <div class="sub">Gravity &amp; buoyancy</div>
      <Slider obj={P.sim} key="gravity" label="Gravity (pulls ink)" min={-2} max={3} step={0.05} data-testid="gravity" />
      <Slider obj={P.sim} key="gravityAngle" label="Gravity direction" min={0} max={360} step={5} fmt={(v) => `${Math.round(v)}°`} hint="270° = down" />
      <Slider obj={P.sim} key="inkWeight" label="Ink weight" min={0} max={4} step={0.05} />
      <Slider obj={P.sim} key="buoyancy" label="Heat buoyancy" min={0} max={6} step={0.05} />
      <Slider obj={P.sim} key="smokeLift" label="Smoke lift" min={0} max={4} step={0.05} />
      <div class="sub">Thermal sources (lava-lamp style)</div>
      <Slider obj={P.sim} key="heater" label="Heater at the bottom" min={0} max={6} step={0.05} />
      <Slider obj={P.sim} key="cooler" label="Cooler at the top" min={0} max={6} step={0.05} />
      <Slider obj={P.sim} key="phase" label="Wax sharpening" min={0} max={20} step={0.5} hint="Keeps smoke density in crisp blobs" />
      <div class="sub">Boundaries &amp; numerics</div>
      <label class="chk"><input type="checkbox" bind:checked={P.sim.open} onchange={() => commitParams('Toggle open edges')} data-testid="open-edges" /> Open edges (fluid can leave the screen)</label>
      <label class="chk"><input type="checkbox" bind:checked={P.sim.sharp} onchange={() => commitParams('Toggle sharp advection')} /> Sharp (MacCormack) advection</label>

    {:else if app.ui.tab === 'look'}
      <div class="sub first">Background</div>
      <div class="bgs">
        {#each BGS as b}
          <button class="bg" style="background:linear-gradient({b[1]}, {b[2]})" title={b[0]} aria-label={`Background ${b[0]}`} onclick={() => setBg(b)}></button>
        {/each}
      </div>
      <div class="row"><span class="lab">Bottom</span><input type="color" bind:value={P.look.bg0} onchange={() => commitParams('Change background')} aria-label="Background bottom colour" />
        <span class="lab">Top</span><input type="color" bind:value={P.look.bg1} onchange={() => commitParams('Change background')} aria-label="Background top colour" /></div>
      <Slider obj={P.look} key="bgGlow" label="Warm underglow" min={0} max={2} step={0.02} />
      <div class="sub">Tone</div>
      <Slider obj={P.look} key="exposure" label="Exposure" min={0.4} max={2.5} step={0.01} />
      <Slider obj={P.look} key="bloom" label="Bloom" min={0} max={2.5} step={0.01} />
      <Slider obj={P.look} key="bloomThreshold" label="Bloom threshold" min={0.1} max={2} step={0.01} />
      <Slider obj={P.look} key="vignette" label="Vignette" min={0} max={2} step={0.01} />
      <div class="sub">Lighting</div>
      <Slider obj={P.look} key="lightAngle" label="Light direction" min={0} max={360} step={5} fmt={(v) => `${Math.round(v)}°`} />
      <Slider obj={P.look} key="spec" label="Gloss / specular" min={0} max={2} step={0.01} />
      <Slider obj={P.look} key="bump" label="Surface relief" min={0} max={40} step={0.5} />
      <Slider obj={P.look} key="shadow" label="Smoke shadows" min={0} max={2} step={0.01} />
      <div class="sub">Materials</div>
      <Slider obj={P.look} key="inkDensity" label="Ink density" min={0.2} max={4} step={0.01} />
      <Slider obj={P.look} key="opaque" label="Ink look: transparent ↔ paint" min={0} max={1} step={0.01} hint="0 = pure subtractive pigment (needs a light background)" />
      <Slider obj={P.look} key="smokeDensity" label="Smoke density" min={0.2} max={6} step={0.05} />
      <Slider obj={P.look} key="fire" label="Fire intensity" min={0} max={3} step={0.01} />
      <Slider obj={P.look} key="glow" label="Glow intensity" min={0} max={3} step={0.01} />
      <div class="row"><span class="lab">Smoke</span><input type="color" bind:value={P.look.smokeColor} onchange={() => commitParams('Change smoke colour')} aria-label="Smoke colour" />
        <span class="lab">Walls</span><input type="color" bind:value={P.look.wall} onchange={() => commitParams('Change wall colour')} aria-label="Wall colour" /></div>
      <label class="chk"><input type="checkbox" checked={P.look.tempStyle > 0.5} onchange={(e) => { P.look.tempStyle = e.currentTarget.checked ? 1 : 0; commitParams('Toggle wax style'); }} /> Wax style (lava lamp): smoke = wax, heat = colour</label>
      {#if P.look.tempStyle > 0.5}
        <div class="row"><span class="lab">Cold wax</span><input type="color" bind:value={P.look.waxA} onchange={() => commitParams('Change wax colour')} aria-label="Cold wax colour" />
          <span class="lab">Hot wax</span><input type="color" bind:value={P.look.waxB} onchange={() => commitParams('Change wax colour')} aria-label="Hot wax colour" /></div>
      {/if}

    {:else if app.ui.tab === 'quality'}
      <div class="sub first">Quality preset</div>
      <div class="qrow">
        {#each Object.keys(QUALITY) as q}
          <button class={['btn small', { primary: P.res.sim === QUALITY[q].sim && P.res.dye === QUALITY[q].dye }]} onclick={() => setQuality(q)} data-testid={`quality-${q}`}>{q}</button>
        {/each}
      </div>
      <Slider obj={P.res} key="sim" label="Fluid grid (long side)" min={64} max={512} step={16} onchange={(v, done) => done && applyResolution()} hint="Resolution of velocity and pressure" />
      <Slider obj={P.res} key="dye" label="Dye texture (long side)" min={256} max={2048} step={64} onchange={(v, done) => done && applyResolution()} hint="Resolution of the ink, smoke and glow" />
      <Slider obj={P.res} key="scale" label="Render scale" min={0.5} max={1.5} step={0.05} onchange={(v, done) => done && applyRenderScale()} />
      <label class="chk"><input type="checkbox" bind:checked={app.ui.showStats} /> Show statistics</label>
      <div class="info">
        <div><b>Now:</b> {app.simInfo}</div>
        <div><b>GPU:</b> {app.renderer}</div>
        <div><b>Context:</b> {app.secure ? 'secure (https/localhost)' : 'insecure http — downloads only'}</div>
      </div>

    {:else if app.ui.tab === 'presets'}
      <div class="sub first">Materials</div>
      <div class="plist">
        {#each BUILTIN_PRESETS as p}
          <button class="btn small" onclick={() => applyPreset(p)} title={p.desc}>{p.name}</button>
        {/each}
      </div>
      <div class="sub">Your presets (stored in this browser)</div>
      {#each app.userPresets as p (p.name)}
        <div class="urow">
          <button class="btn small grow" onclick={() => applyPreset(p)} data-testid="user-preset">{p.name}</button>
          <button class="iconbtn" onclick={() => deleteUserPreset(p.name)} aria-label={`Delete preset ${p.name}`}><Icon name="close" size={16} /></button>
        </div>
      {:else}
        <p class="hint">None yet. Save the current fluid &amp; look settings below.</p>
      {/each}
      <div class="row">
        <input type="text" placeholder="Preset name" bind:value={presetName} maxlength="40" aria-label="Preset name" data-testid="preset-name" onkeydown={(e) => e.key === 'Enter' && (saveUserPreset(presetName), (presetName = ''))} />
        <button class="btn small primary" onclick={() => { saveUserPreset(presetName); presetName = ''; }} data-testid="preset-save">Save</button>
      </div>
      <div class="sub">Files</div>
      <div class="row">
        <button class="btn small" onclick={exportPresetFile} data-testid="preset-export">Export preset…</button>
        <button class="btn small" onclick={importPresetFile} data-testid="preset-import">Import preset…</button>
      </div>
      <p class="hint">Presets hold fluid and look settings. To keep the painted fluid itself, use File ▸ Save scene.</p>
    {/if}
  </div>
</aside>

<style>
  .panel { position: absolute; top: 74px; right: 10px; bottom: 82px; width: 300px; z-index: 20; display: flex; flex-direction: column; overflow: hidden; }
  .tabs { display: flex; padding: 5px; gap: 2px; border-bottom: 1px solid var(--line); }
  .tab { flex: 1; padding: 8px 2px; font-size: 12.5px; background: none; border: none; border-radius: 9px; color: var(--dim); }
  .tab:hover { color: var(--text); background: rgba(255, 255, 255, 0.06); }
  .tab.on { color: #fff; background: rgba(127, 227, 255, 0.16); box-shadow: inset 0 -2px 0 var(--accent); }
  .body { padding: 6px 14px 16px; overflow-y: auto; flex: 1; }
  h3 { display: flex; align-items: center; gap: 8px; margin: 12px 0 2px; font-size: 16px; }
  .hint { font-size: 11.5px; color: var(--dim); margin: 4px 0 8px; line-height: 1.4; }
  .sub { font-size: 10.5px; text-transform: uppercase; letter-spacing: 1.4px; color: var(--accent); opacity: 0.85; margin: 16px 0 2px; border-top: 1px solid var(--line); padding-top: 10px; }
  .sub.first { border-top: none; margin-top: 8px; padding-top: 0; }
  .row { display: flex; align-items: center; gap: 8px; margin: 10px 0; flex-wrap: wrap; }
  .row .lab { font-size: 12px; color: var(--dim); }
  .row input[type='text'] { flex: 1; min-width: 0; }
  .chk { display: flex; align-items: center; gap: 8px; font-size: 12.5px; margin: 8px 0; color: var(--text); line-height: 1.3; }
  .swatches { display: flex; gap: 6px; flex-wrap: wrap; margin: 4px 0 8px; }
  .sw { width: 22px; height: 22px; border-radius: 50%; border: 2px solid rgba(255, 255, 255, 0.35); padding: 0; }
  .sw:hover { transform: scale(1.18); border-color: #fff; }
  .bgs { display: grid; grid-template-columns: repeat(6, 1fr); gap: 6px; margin: 8px 0; }
  .bg { height: 30px; border-radius: 8px; border: 1px solid var(--line); }
  .bg:hover { border-color: var(--accent); }
  .qrow, .plist { display: flex; gap: 6px; flex-wrap: wrap; margin: 8px 0; }
  .urow { display: flex; gap: 4px; margin: 4px 0; }
  .grow { flex: 1; justify-content: flex-start; }
  .info { margin-top: 14px; padding: 10px; border-radius: 10px; background: rgba(255, 255, 255, 0.05); font-size: 11.5px; color: var(--dim); display: grid; gap: 4px; word-break: break-word; }
  .info b { color: var(--text); font-weight: 600; }
  @media (max-width: 900px) { .panel { width: 270px; } }
  @media (max-width: 640px) { .panel { top: auto; left: 8px; right: 8px; bottom: 136px; width: auto; max-height: 46vh; } }
</style>
