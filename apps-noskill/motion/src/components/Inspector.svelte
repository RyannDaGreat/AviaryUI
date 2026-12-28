<script>
  import { S, edit, undo, redo, selClip, removeEffect, moveEffect, toggleEffect, addEffect, setTransition, clipById, updateProjectSettings, detachAudio } from '../lib/store.svelte.js';
  import { PARAMS, BLEND_MODES, TRANSITIONS, CLIP_COLORS, clipEnd } from '../lib/project.js';
  import { EFFECTS, EFFECT_CATS } from '../lib/effects.js';
  import { SCENES } from '../lib/gen/scenes.js';
  import { FONTS, TITLE_ANIMS, TITLE_PRESETS, defaultTitle } from '../lib/titles.js';
  import { deepClone } from '../lib/util.js';
  import ParamRow from './ParamRow.svelte';
  import ColorWheel from './ColorWheel.svelte';
  import CurveEditor from './CurveEditor.svelte';
  import GraphEditor from './GraphEditor.svelte';
  import Icon from './Icon.svelte';

  const clip = $derived(S.selection.length ? S.project.clips.find((c) => c.id === S.selection[S.selection.length - 1]) : null);
  const visual = $derived(clip && clip.type !== 'audio');
  const hasAudioProp = $derived(clip && (clip.type === 'audio' || (clip.type === 'video' && (S.project.media.find((m) => m.id === clip.media) || {}).hasAudio)));
  const hasSpeed = $derived(clip && (clip.type === 'video' || clip.type === 'audio' || clip.type === 'gen'));
  const tab = $derived(S.rightTab);
  let addFx = $state('');
  let openAdv = $state(false);

  function setField(field, v, label) {
    edit(label || 'Edit ' + field, (p) => { const c = p.clips.find((x) => x.id === clip.id); if (c) c[field] = v; }, { coalesce: 'f:' + clip.id + field });
  }
  function setTiming(field, raw, el) {
    const v = parseFloat(raw);
    if (raw === '' || isNaN(v)) { if (el) el.value = { start: clip.start, dur: clip.dur, in: clip.in }[field].toFixed(2); return; }
    const m = S.project.media.find((x) => x.id === clip.media);
    const limited = m && m.dur && (clip.type === 'video' || clip.type === 'audio');
    edit('Edit timing', (p) => {
      const c = p.clips.find((x) => x.id === clip.id);
      if (field === 'start') c.start = Math.max(0, v);
      else if (field === 'in') c.in = limited ? Math.min(Math.max(0, v), Math.max(0, m.dur - 0.05)) : Math.max(0, v);
      if (field === 'dur' || field === 'in') {
        let d = field === 'dur' ? v : c.dur;
        d = Math.max(0.05, d);
        if (limited) d = Math.min(d, (m.dur - c.in) / (c.speed || 1));
        c.dur = Math.max(0.05, d);
      }
    }, { coalesce: 't:' + clip.id + field });
    if (el) { const cc = S.project.clips.find((x) => x.id === clip.id); if (cc) el.value = { start: cc.start, dur: cc.dur, in: cc.in }[field].toFixed(2); }
  }
  function setSpeed(v) {
    if (isNaN(v) || v < 0.05 || v > 16) return;
    edit('Change speed', (p) => {
      const c = p.clips.find((x) => x.id === clip.id);
      const srcLen = c.dur * c.speed;
      c.speed = v;
      c.dur = Math.max(0.05, srcLen / v);
    }, { coalesce: 'sp:' + clip.id });
  }
  function setTitle(field, v) {
    edit('Edit title', (p) => { const c = p.clips.find((x) => x.id === clip.id); c.title[field] = v; }, { coalesce: 'ti:' + clip.id + field });
  }
  function setGen(key, v) {
    edit('Edit scene', (p) => { const c = p.clips.find((x) => x.id === clip.id); c.gen.params[key] = v; }, { coalesce: 'gen:' + clip.id + key });
  }
  function applyTitlePreset(id) {
    const pr = TITLE_PRESETS[id];
    if (!pr) return;
    edit('Title preset', (p) => {
      const c = p.clips.find((x) => x.id === clip.id);
      const keepText = c.title.text;
      c.title = { ...defaultTitle(), ...deepClone(pr.t), text: keepText };
    });
  }
  function tt(field, v, lbl) { return { field, v, lbl }; }

  const sceneDef = $derived(clip && clip.type === 'gen' ? SCENES[clip.gen.scene] : null);
  const T = $derived(clip && clip.type === 'title' ? clip.title : null);
  const projW = $derived(S.project.width);

  function addFxFromSelect() {
    if (addFx && clip) { addEffect(clip.id, addFx); addFx = ''; }
  }
  $effect(() => { if (S.rightTab === 'title' && !T) S.rightTab = 'clip'; });
  const fxByCat = EFFECT_CATS.map((c) => [c, Object.entries(EFFECTS).filter(([, d]) => d.cat === c)]);
</script>

<div class="insp">
  <div class="tabs" role="tablist">
    <button role="tab" aria-selected={tab === 'clip'} onclick={() => (S.rightTab = 'clip')} class={[{ on: tab === 'clip' }]}>Clip</button>
    <button role="tab" aria-selected={tab === 'fx'} onclick={() => (S.rightTab = 'fx')} class={[{ on: tab === 'fx' }]}>Effects{#if clip && clip.fx.length}<span class="cnt">{clip.fx.length}</span>{/if}</button>
    <button role="tab" aria-selected={tab === 'title'} disabled={!T} onclick={() => (S.rightTab = 'title')} class={[{ on: tab === 'title' }]}>Title</button>
    <button role="tab" aria-selected={tab === 'curves'} onclick={() => (S.rightTab = 'curves')} class={[{ on: tab === 'curves' }]}>Keyframes</button>
  </div>

  <div class="body">
    {#if tab === 'curves'}
      {#if clip}
        <div class="sec"><div class="panel-title">Keyframe curves — {clip.name}</div><GraphEditor {clip} /></div>
      {:else}
        <p class="empty dim">Select a clip to edit its keyframes and easing curves.</p>
      {/if}
    {:else if !clip}
      <div class="sec">
        <div class="panel-title">Project</div>
        <label class="f"><span>Name</span><input type="text" value={S.project.name} onchange={(e) => updateProjectSettings({ name: e.target.value })} onkeydown={(e) => e.stopPropagation()} /></label>
        <label class="f"><span>Resolution</span>
          <select value={S.project.width + 'x' + S.project.height} onchange={(e) => { const [w, h] = e.target.value.split('x').map(Number); updateProjectSettings({ width: w, height: h }); }}>
            {#each [[1280, 720], [1920, 1080], [1080, 1920], [1080, 1080], [854, 480], [3840, 2160], [960, 540]] as [w, h]}<option value="{w}x{h}">{w} × {h}</option>{/each}
            {#if ![[1280, 720], [1920, 1080], [1080, 1920], [1080, 1080], [854, 480], [3840, 2160], [960, 540]].some(([w, h]) => w === S.project.width && h === S.project.height)}<option value="{S.project.width}x{S.project.height}">{S.project.width} × {S.project.height}</option>{/if}
          </select></label>
        <label class="f"><span>Frame rate</span>
          <select value={S.project.fps} onchange={(e) => updateProjectSettings({ fps: +e.target.value })}>
            {#each [24, 25, 30, 50, 60] as f}<option value={f}>{f} fps</option>{/each}
          </select></label>
        <label class="f"><span>Background</span><input type="color" value={S.project.bg} onchange={(e) => updateProjectSettings({ bg: e.target.value })} /></label>
        <p class="dim tip">Select a clip on the timeline to edit its transform, effects and keyframes. Drag items from the left panel onto the timeline to build your edit.</p>
      </div>
    {:else if tab === 'clip'}
      <div class="sec">
        <div class="hdr"><span class="tbadge" style="background:{CLIP_COLORS[clip.type]}">{clip.type}</span>
          <input type="text" class="nm" value={clip.name} aria-label="Clip name" onchange={(e) => setField('name', e.target.value, 'Rename clip')} onkeydown={(e) => e.stopPropagation()} /></div>
        <div class="grid3">
          <label class="mini"><span>Start</span><input type="number" step="0.01" value={clip.start.toFixed(2)} onchange={(e) => setTiming('start', e.target.value, e.target)} onkeydown={(e) => e.stopPropagation()} /></label>
          <label class="mini"><span>Duration</span><input type="number" step="0.01" value={clip.dur.toFixed(2)} onchange={(e) => setTiming('dur', e.target.value, e.target)} onkeydown={(e) => e.stopPropagation()} /></label>
          <label class="mini"><span>Source in</span><input type="number" step="0.01" value={clip.in.toFixed(2)} onchange={(e) => setTiming('in', e.target.value, e.target)} onkeydown={(e) => e.stopPropagation()} disabled={!hasSpeed} /></label>
        </div>
        {#if clip.type === 'solid'}
          <label class="f"><span>Colour</span><input type="color" value={clip.color || '#202020'} oninput={(e) => setField('color', e.target.value, 'Solid colour')} /></label>
        {/if}
      </div>

      {#if sceneDef}
        <div class="sec">
          <div class="panel-title">{sceneDef.name}</div>
          {#each sceneDef.params as pr}
            {#if pr.type === 'color'}
              <label class="f"><span>{pr.label}</span><input type="color" value={clip.gen.params[pr.key] ?? pr.default} oninput={(e) => setGen(pr.key, e.target.value)} /></label>
            {:else}
              <label class="f"><span>{pr.label}</span>
                <input type="range" min={pr.min ?? 0} max={pr.max ?? 1} step={pr.step ?? 0.01} value={clip.gen.params[pr.key] ?? pr.default} oninput={(e) => setGen(pr.key, +e.target.value)} /></label>
            {/if}
          {/each}
        </div>
      {/if}

      {#if visual && clip.type !== 'adjust'}
        <div class="sec">
          <div class="panel-title">Transform</div>
          <ParamRow {clip} pkey="x" label="Position X" min={-2400} max={2400} step={1} def={0} unit="px" />
          <ParamRow {clip} pkey="y" label="Position Y" min={-1400} max={1400} step={1} def={0} unit="px" />
          <ParamRow {clip} pkey="scaleX" mirror="scaleY" label="Scale" min={0} max={400} step={0.5} def={100} unit="%" />
          <ParamRow {clip} pkey="rotation" label="Rotation" min={-360} max={360} step={0.1} def={0} unit="°" />
          <ParamRow {clip} pkey="opacity" label="Opacity" min={0} max={100} step={0.5} def={100} unit="%" />
          <button class="link" onclick={() => (openAdv = !openAdv)}><Icon name={openAdv ? 'chevronDown' : 'chevronRight'} size={12} /> More: stretch, anchor, crop</button>
          {#if openAdv}
            <ParamRow {clip} pkey="scaleX" label="Scale X" min={0} max={400} step={0.5} def={100} unit="%" />
            <ParamRow {clip} pkey="scaleY" label="Scale Y" min={0} max={400} step={0.5} def={100} unit="%" />
            <ParamRow {clip} pkey="anchorX" label="Anchor X" min={-1000} max={1000} step={1} def={0} unit="px" />
            <ParamRow {clip} pkey="anchorY" label="Anchor Y" min={-1000} max={1000} step={1} def={0} unit="px" />
            <ParamRow {clip} pkey="cropL" label="Crop left" min={0} max={100} step={0.1} def={0} unit="%" />
            <ParamRow {clip} pkey="cropR" label="Crop right" min={0} max={100} step={0.1} def={0} unit="%" />
            <ParamRow {clip} pkey="cropT" label="Crop top" min={0} max={100} step={0.1} def={0} unit="%" />
            <ParamRow {clip} pkey="cropB" label="Crop bottom" min={0} max={100} step={0.1} def={0} unit="%" />
          {/if}
          <label class="f"><span>Blend mode</span>
            <select value={clip.blend} onchange={(e) => setField('blend', e.target.value, 'Blend mode')}>{#each BLEND_MODES as b}<option value={b[0]}>{b[1]}</option>{/each}</select></label>
          {#if clip.type === 'video' || clip.type === 'image'}
            <label class="f"><span>Fit</span>
              <select value={clip.fit} onchange={(e) => setField('fit', e.target.value, 'Fit mode')}>
                <option value="contain">Fit (letterbox)</option><option value="cover">Fill (crop)</option><option value="stretch">Stretch</option><option value="native">Native size</option>
              </select></label>
          {/if}
        </div>
      {:else if clip.type === 'adjust'}
        <div class="sec"><p class="dim tip">Adjustment layers apply their effects to <b>everything beneath them</b>. Add colour grading, vignette or grain in the Effects tab to grade the whole edit at once.</p>
          <ParamRow {clip} pkey="opacity" label="Opacity" min={0} max={100} step={0.5} def={100} unit="%" /></div>
      {/if}

      {#if hasSpeed}
        <div class="sec">
          <div class="panel-title">Time</div>
          <label class="f"><span>Speed</span><input type="range" min="0.1" max="4" step="0.05" value={clip.speed} oninput={(e) => setSpeed(+e.target.value)} /><span class="mono v">{clip.speed.toFixed(2)}×</span></label>
        </div>
      {/if}

      {#if hasAudioProp}
        <div class="sec">
          <div class="panel-title">Audio</div>
          <ParamRow {clip} pkey="volume" label="Volume" min={0} max={2} step={0.01} def={1} />
          <label class="f"><span>Fade in</span><input type="range" min="0" max={Math.max(0.1, clip.dur / 2)} step="0.05" value={clip.fadeIn} oninput={(e) => setField('fadeIn', +e.target.value, 'Audio fade in')} /><span class="mono v">{clip.fadeIn.toFixed(2)}s</span></label>
          <label class="f"><span>Fade out</span><input type="range" min="0" max={Math.max(0.1, clip.dur / 2)} step="0.05" value={clip.fadeOut} oninput={(e) => setField('fadeOut', +e.target.value, 'Audio fade out')} /><span class="mono v">{clip.fadeOut.toFixed(2)}s</span></label>
          {#if clip.type === 'video'}
            <label class="f"><span>Mute clip</span><input type="checkbox" checked={clip.mute} onchange={(e) => setField('mute', e.target.checked, 'Mute clip')} />
              <button class="ghost" onclick={detachAudio}>Detach audio</button></label>
          {/if}
          <p class="dim tip">Tip: double-click on an audio clip in the timeline to add a volume-envelope point; drag the points to shape it.</p>
        </div>
      {/if}

      {#if visual}
        <div class="sec">
          <div class="panel-title">Transitions</div>
          {#each [['in', clip.tin, 'In'], ['out', clip.tout, 'Out']] as [side, tr, lb]}
            <div class="f tr">
              <span>{lb}</span>
              <select value={tr.type} aria-label="{lb} transition" onchange={(e) => setTransition(clip.id, side, e.target.value, tr.dur || 0.6)}>
                {#each TRANSITIONS as t}<option value={t[0]}>{t[1]}</option>{/each}
              </select>
              <input type="number" step="0.1" min="0.05" value={tr.dur.toFixed(2)} disabled={tr.type === 'none'} onchange={(e) => setTransition(clip.id, side, undefined, +e.target.value)} onkeydown={(e) => e.stopPropagation()} /><span class="unit">s</span>
            </div>
          {/each}
        </div>
      {/if}
    {:else if tab === 'fx'}
      <div class="sec">
        <div class="addfx">
          <select bind:value={addFx} aria-label="Add effect" onchange={addFxFromSelect}>
            <option value="">+ Add effect…</option>
            {#each fxByCat as [cat, list]}
              <optgroup label={cat}>{#each list as [id, d]}<option value={id}>{d.name}</option>{/each}</optgroup>
            {/each}
          </select>
        </div>
        {#if clip.type === 'audio'}
          <p class="dim tip">Audio clips have no visual effects.</p>
        {:else if !clip.fx.length}
          <p class="dim tip">No effects yet. Add one above, drag an effect from the Effects bin onto a clip, or apply a colour <b>Look</b> from the left panel.</p>
        {/if}
      </div>
      {#each clip.fx as fx, i (fx.id)}
        <div class={['fxcard', { off: !fx.on }]}>
          <div class="fxh">
            <input type="checkbox" checked={fx.on} title="Enable / disable" aria-label="Enable {EFFECTS[fx.type].name}" onchange={() => toggleEffect(clip.id, fx.id)} />
            <span class="fxn">{EFFECTS[fx.type].name}</span>
            <span class="grow"></span>
            <button class="icon ghost mini" title="Move up" aria-label="Move effect up" disabled={i === 0} onclick={() => moveEffect(clip.id, fx.id, -1)}><Icon name="up" size={12} /></button>
            <button class="icon ghost mini" title="Move down" aria-label="Move effect down" disabled={i === clip.fx.length - 1} onclick={() => moveEffect(clip.id, fx.id, 1)}><Icon name="down" size={12} /></button>
            <button class="icon ghost mini danger" title="Remove effect" aria-label="Remove effect" onclick={() => removeEffect(clip.id, fx.id)}><Icon name="close" size={12} /></button>
          </div>
          <div class="fxb">
            {#if EFFECTS[fx.type].ui === 'wheels'}
              <div class="wheels">
                <ColorWheel {clip} {fx} prefix="lift" label="Lift" />
                <ColorWheel {clip} {fx} prefix="gamma" label="Gamma" />
                <ColorWheel {clip} {fx} prefix="gain" label="Gain" />
              </div>
            {:else if EFFECTS[fx.type].ui === 'curves'}
              <CurveEditor {clip} {fx} />
            {/if}
            {#each EFFECTS[fx.type].params.filter((p) => !p.hidden) as pr (pr.k)}
              <ParamRow {clip} pkey={'fx.' + fx.id + '.' + pr.k} label={pr.l} min={pr.min} max={pr.max} step={pr.step} def={pr.def} unit={pr.unit || ''} type={pr.type} noKf={pr.type !== 'range'} />
            {/each}
          </div>
        </div>
      {/each}
    {:else if tab === 'title' && T}
      <div class="sec">
        <div class="panel-title">Text</div>
        <textarea rows="3" value={T.text} aria-label="Title text" oninput={(e) => setTitle('text', e.target.value)} onkeydown={(e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); } e.stopPropagation(); }}></textarea>
        <label class="f"><span>Preset</span>
          <select onchange={(e) => { applyTitlePreset(e.target.value); e.target.value = ''; }}>
            <option value="">Apply style preset…</option>
            {#each Object.entries(TITLE_PRESETS) as [id, pr]}<option value={id}>{pr.name}</option>{/each}
          </select></label>
        <label class="f"><span>Font</span><select value={T.font} onchange={(e) => setTitle('font', e.target.value)}>{#each Object.entries(FONTS) as [id, f]}<option value={id}>{f[0]}</option>{/each}</select></label>
        <label class="f"><span>Size</span><input type="range" min="1" max="40" step="0.1" value={T.size} oninput={(e) => setTitle('size', +e.target.value)} /><span class="mono v">{T.size.toFixed(1)}</span></label>
        <label class="f"><span>Weight</span><select value={T.weight} onchange={(e) => setTitle('weight', +e.target.value)}>{#each [300, 400, 500, 600, 700, 800, 900] as w}<option value={w}>{w}</option>{/each}</select>
          <label class="chk"><input type="checkbox" checked={T.italic} onchange={(e) => setTitle('italic', e.target.checked)} /> Italic</label></label>
        <label class="f"><span>Colour</span><input type="color" value={T.color} oninput={(e) => setTitle('color', e.target.value)} />
          <label class="chk"><input type="checkbox" checked={T.upper} onchange={(e) => setTitle('upper', e.target.checked)} /> CAPS</label></label>
        <label class="f"><span>Align</span><select value={T.align} onchange={(e) => setTitle('align', e.target.value)}><option value="left">Left</option><option value="center">Centre</option><option value="right">Right</option></select></label>
        <label class="f"><span>Spacing</span><input type="range" min="-5" max="60" step="0.5" value={T.spacing} oninput={(e) => setTitle('spacing', +e.target.value)} /></label>
        <label class="f"><span>Line height</span><input type="range" min="0.8" max="2" step="0.01" value={T.lineH} oninput={(e) => setTitle('lineH', +e.target.value)} /></label>
        <label class="f"><span>Pos X %</span><input type="range" min="0" max="100" step="0.5" value={T.posX} oninput={(e) => setTitle('posX', +e.target.value)} /></label>
        <label class="f"><span>Pos Y %</span><input type="range" min="0" max="100" step="0.5" value={T.posY} oninput={(e) => setTitle('posY', +e.target.value)} /></label>
      </div>
      <div class="sec">
        <div class="panel-title">Style</div>
        <label class="f"><span>Outline</span><input type="color" value={T.stroke} oninput={(e) => setTitle('stroke', e.target.value)} /><input type="range" min="0" max="20" step="0.5" value={T.strokeW} oninput={(e) => setTitle('strokeW', +e.target.value)} /></label>
        <label class="f"><span>Shadow</span><input type="checkbox" checked={T.shadow} onchange={(e) => setTitle('shadow', e.target.checked)} /><input type="range" min="0" max="60" step="1" value={T.shadowBlur} oninput={(e) => setTitle('shadowBlur', +e.target.value)} /></label>
        <label class="f"><span>Glow</span><input type="checkbox" checked={T.glow} onchange={(e) => setTitle('glow', e.target.checked)} /><input type="color" value={T.glowColor} oninput={(e) => setTitle('glowColor', e.target.value)} /><input type="range" min="0" max="80" step="1" value={T.glowBlur} oninput={(e) => setTitle('glowBlur', +e.target.value)} /></label>
        <label class="f"><span>Box</span><input type="checkbox" checked={T.box} onchange={(e) => setTitle('box', e.target.checked)} /><input type="color" value={T.boxColor} oninput={(e) => setTitle('boxColor', e.target.value)} /><input type="range" min="0" max="100" step="1" value={T.boxOpacity} oninput={(e) => setTitle('boxOpacity', +e.target.value)} /></label>
        <label class="f"><span>Box padding</span><input type="range" min="0" max="120" step="1" value={T.boxPad} oninput={(e) => setTitle('boxPad', +e.target.value)} /></label>
        <label class="f"><span>Box radius</span><input type="range" min="0" max="40" step="1" value={T.boxRadius} oninput={(e) => setTitle('boxRadius', +e.target.value)} /></label>
      </div>
      <div class="sec">
        <div class="panel-title">Animation</div>
        <div class="f tr"><span>In</span>
          <select value={T.inAnim} aria-label="Intro animation" onchange={(e) => setTitle('inAnim', e.target.value)}>{#each TITLE_ANIMS as a}<option value={a[0]}>{a[1]}</option>{/each}</select>
          <input type="number" step="0.1" min="0" value={T.inDur} onchange={(e) => setTitle('inDur', +e.target.value)} onkeydown={(e) => e.stopPropagation()} /><span class="unit">s</span></div>
        <div class="f tr"><span>Out</span>
          <select value={T.outAnim} aria-label="Outro animation" onchange={(e) => setTitle('outAnim', e.target.value)}>{#each TITLE_ANIMS as a}<option value={a[0]}>{a[1]}</option>{/each}</select>
          <input type="number" step="0.1" min="0" value={T.outDur} onchange={(e) => setTitle('outDur', +e.target.value)} onkeydown={(e) => e.stopPropagation()} /><span class="unit">s</span></div>
        <p class="dim tip">Titles are normal layers: also animate Position, Scale, Rotation and Opacity with keyframes in the Clip tab, and add Glow or Blur in Effects.</p>
      </div>
    {:else}
      <p class="empty dim">Nothing to edit here.</p>
    {/if}
  </div>
</div>

<style>
  .insp { display: flex; flex-direction: column; height: 100%; min-height: 0; background: var(--bg1); }
  .tabs { display: flex; border-bottom: 1px solid var(--line); background: var(--bg2); }
  .tabs button { flex: 1; border: none; border-radius: 0; background: transparent; justify-content: center; padding: 8px 4px; border-bottom: 2px solid transparent; color: var(--dim); font-weight: 600; }
  .tabs button.on { color: var(--accent); border-bottom-color: var(--accent); background: var(--bg1); }
  .cnt { background: var(--accent-d); color: #fff; border-radius: 8px; padding: 0 5px; font-size: 10px; }
  .body { flex: 1; overflow-y: auto; min-height: 0; padding-bottom: 20px; }
  .sec { padding: 9px 11px; border-bottom: 1px solid var(--line); display: flex; flex-direction: column; gap: 3px; }
  .sec .panel-title { margin-bottom: 3px; }
  .hdr { display: flex; gap: 6px; align-items: center; margin-bottom: 4px; }
  .tbadge { font-size: 10px; text-transform: uppercase; letter-spacing: 0.06em; font-weight: 700; padding: 2px 6px; border-radius: 4px; color: #fff; }
  .nm { flex: 1; font-weight: 600; }
  .grid3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 5px; }
  .mini { display: flex; flex-direction: column; gap: 1px; color: var(--dim); font-size: 10.5px; }
  .mini input { width: 100%; font: 11.5px var(--mono); }
  .f { display: flex; align-items: center; gap: 6px; min-height: 24px; }
  .f > span:first-child { width: 82px; color: var(--dim); font-size: 11.5px; flex: none; }
  .f input[type='range'] { flex: 1; }
  .f select { flex: 1; min-width: 0; }
  .v { font-size: 10.5px; color: var(--dim); width: 44px; text-align: right; }
  .tr input[type='number'] { width: 54px; }
  .unit { color: var(--faint); font-size: 10px; }
  .chk { display: flex; align-items: center; gap: 4px; color: var(--dim); }
  .link { background: none; border: none; color: var(--dim); padding: 2px 0; font-size: 11px; }
  .link:hover:not(:disabled) { background: none; color: var(--accent); }
  .tip { font-size: 11px; line-height: 1.45; margin: 5px 0 0; }
  .empty { padding: 20px; text-align: center; }
  textarea { width: 100%; resize: vertical; font: 12px var(--font); }
  .addfx select { width: 100%; padding: 5px; border-color: var(--accent-d); }
  .fxcard { margin: 8px 8px 0; border: 1px solid var(--line2); border-radius: 7px; background: var(--bg2); overflow: hidden; }
  .fxcard.off { opacity: 0.55; }
  .fxh { display: flex; align-items: center; gap: 4px; padding: 4px 6px; background: var(--bg3); }
  .fxn { font-weight: 600; }
  .grow { flex: 1; }
  .mini.icon, .icon.mini { width: 20px; height: 20px; padding: 2px; }
  .fxb { padding: 7px 9px 8px; }
  .wheels { display: flex; justify-content: space-between; margin-bottom: 8px; }
</style>
