<script>
  import { S, setParam, toggleKeyframe, jumpKeyframe, clearKeyframes } from '../lib/store.svelte.js';
  import { paramAt, isAnimated, kfIndexAt } from '../lib/project.js';

  // key: parameter key (supports fx.<id>.<name>)
  let { clip, pkey, label, min = 0, max = 100, step = 1, def = 0, unit = '', type = 'range', options = [], noKf = false, extra = null, mirror = null } = $props();

  const local = $derived(S.time - clip.start);
  const val = $derived(paramAt(clip, pkey, local));
  const animated = $derived(isAnimated(clip, pkey));
  const onKey = $derived(animated && kfIndexAt(clip, pkey, Math.max(0, Math.min(clip.dur, local)), 0.5 / S.project.fps) >= 0);
  const decimals = $derived(step >= 1 ? 0 : step >= 0.1 ? 1 : step >= 0.01 ? 2 : 3);

  function set(v) {
    if (type === 'range' || type === 'number') {
      if (isNaN(v)) return;
      v = Math.max(min, Math.min(max, v));
    }
    setParam(clip.id, pkey, v);
    if (mirror) setParam(clip.id, mirror, v);
  }
  function reset() { setParam(clip.id, pkey, def); if (mirror) setParam(clip.id, mirror, def); }
</script>

<div class={['prow', { animated: animated }]}>
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <span class="lbl" title="Double-click to reset" ondblclick={reset}>{label}</span>
  <div class="ctl">
    {#if type === 'range'}
      <input type="range" {min} {max} {step} value={val} aria-label={label} oninput={(e) => set(+e.target.value)} />
      <input type="number" class="num" {step} value={Number(val).toFixed(decimals)} aria-label="{label} value" onchange={(e) => set(+e.target.value)} onkeydown={(e) => e.stopPropagation()} />
      {#if unit}<span class="unit">{unit}</span>{/if}
    {:else if type === 'color'}
      <input type="color" value={val} aria-label={label} oninput={(e) => set(e.target.value)} />
      <input type="text" class="hex mono" value={val} onchange={(e) => /^#[0-9a-f]{6}$/i.test(e.target.value) && set(e.target.value)} onkeydown={(e) => e.stopPropagation()} />
    {:else if type === 'bool'}
      <input type="checkbox" checked={!!val} aria-label={label} onchange={(e) => set(e.target.checked)} />
    {:else if type === 'select'}
      <select value={val} aria-label={label} onchange={(e) => set(e.target.value)}>
        {#each options as o}<option value={o[0]}>{o[1]}</option>{/each}
      </select>
    {/if}
    {#if extra}{@render extra()}{/if}
  </div>
  {#if !noKf && (type === 'range')}
    <div class="kf">
      <button class="ic" title="Previous keyframe" aria-label="Previous keyframe" disabled={!animated} onclick={() => jumpKeyframe(clip.id, pkey, -1)}>◂</button>
      <button class={['dia', { on: onKey, anim: animated && !onKey }]} title={onKey ? 'Remove keyframe here' : 'Add keyframe at playhead'} aria-label="Toggle keyframe" onclick={() => { toggleKeyframe(clip.id, pkey); if (mirror) toggleKeyframe(clip.id, mirror); S.graphKey = pkey; }}></button>
      <button class="ic" title="Next keyframe" aria-label="Next keyframe" disabled={!animated} onclick={() => jumpKeyframe(clip.id, pkey, 1)}>▸</button>
    </div>
  {/if}
</div>

<style>
  .prow { display: grid; grid-template-columns: 82px 1fr auto; align-items: center; gap: 4px; padding: 1px 0; min-height: 24px; }
  .lbl { color: var(--dim); font-size: 11.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; cursor: default; }
  .animated .lbl { color: #ffd23f; }
  .ctl { display: flex; align-items: center; gap: 5px; min-width: 0; }
  .ctl input[type='range'] { flex: 1; }
  .num { width: 56px; text-align: right; font: 11px var(--mono); padding: 2px 4px; }
  .hex { width: 76px; font-size: 11px; }
  .unit { color: var(--faint); font-size: 10px; width: 14px; }
  .ctl select { flex: 1; }
  .kf { display: flex; align-items: center; gap: 0; }
  .ic { padding: 0; width: 14px; height: 18px; border: none; background: none; color: var(--dim); justify-content: center; font-size: 11px; }
  .ic:hover:not(:disabled) { color: var(--accent); background: none; }
  .dia { width: 11px; height: 11px; padding: 0; margin: 0 2px; transform: rotate(45deg); border: 1.5px solid #8795b3; background: transparent; border-radius: 1px; }
  .dia:hover { border-color: #ffd23f; background: #ffd23f33 !important; }
  .dia.on { background: #ffd23f; border-color: #ffd23f; }
  .dia.anim { border-color: #ffd23f; }
</style>
