<script>
  import {
    doc, ui, live, handles, setText, addItem, removeItem, toggleHidden, setSliderValue, togglePlay, setSliderSetting,
    setDomain, moveItem, duplicateItem, addSliderFor, addTangent, addDerivative, addIntegralArea,
  } from '../store.svelte.js';
  import { numText } from '../engine/format.js';
  import Menu from './Menu.svelte';
  import Icon from './Icon.svelte';
  import StylePanel from './StylePanel.svelte';
  import { onDown } from './actions.js';

  let { item, index } = $props();
  const info = $derived(live.info[item.id]);
  let input = $state(null);
  let focused = $state(false);
  let showStyle = $state(false);
  let showCfg = $state(false);
  let errVisible = $state(true);
  let errTimer = 0;

  $effect(() => {
    if (ui.focusId === item.id && input) {
      input.focus();
      const n = input.value.length;
      input.setSelectionRange(n, n);
      ui.focusId = null;
    }
  });

  function onInput(e) {
    errVisible = false;
    clearTimeout(errTimer);
    errTimer = setTimeout(() => { errVisible = true; }, 900);
    setText(item.id, e.target.value);
  }
  function neighbor(d) {
    const i = doc.items.findIndex((x) => x.id === item.id);
    return doc.items[i + d];
  }
  function onKey(e) {
    if (e.key === 'Enter') { e.preventDefault(); addItem('expr', { afterId: item.id }); }
    else if (e.key === 'Backspace' && input.value === '' && doc.items.length > 1) { e.preventDefault(); removeItem(item.id); }
    else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      const n = neighbor(e.key === 'ArrowUp' ? -1 : 1);
      if (n) { e.preventDefault(); ui.focusId = n.id; }
    } else if (e.key === 'Escape') input.blur();
  }
  function onFocus() {
    focused = true;
    ui.selectedId = item.id;
    handles.activeInput = input;
  }
  function onBlur() {
    focused = false;
    errVisible = true;
  }

  const isCurve = $derived(info && (info.kind === 'curve' || info.kind === 'fn'));
  const menuItems = $derived([
    { label: 'Style…', action: () => { showStyle = !showStyle; } },
    ...(isCurve ? [
      { divider: true },
      { heading: 'Calculus' },
      { label: 'Add tangent line + slider', action: () => addTangent(item.id) },
      { label: 'Add derivative curve', action: () => addDerivative(item.id) },
      { label: 'Shade area under curve', action: () => addIntegralArea(item.id) },
    ] : []),
    { divider: true },
    { label: 'Duplicate', action: () => duplicateItem(item.id) },
    { label: 'Move up', action: () => moveItem(item.id, -1), disabled: index === 0 },
    { label: 'Move down', action: () => moveItem(item.id, 1), disabled: index === doc.items.length - 1 },
    { divider: true },
    { label: 'Delete', action: () => removeItem(item.id) },
  ]);

  const err = $derived(info?.error || live.plotErrors[item.id] || null);
  const showErr = $derived(err && (errVisible || !focused));
  const sl = $derived(info?.slider);
  const dom = $derived(info?.domain);
  const rawEmpty = $derived(!item.text);
  const drawable = $derived(info && (info.plotKinds?.length > 0));
</script>

<div class={['row', { selected: ui.selectedId === item.id, off: item.hidden, bad: info?.kind === 'error' }]} data-row={item.id}
  {@attach onDown(() => { ui.selectedId = item.id; })}>
  <div class="gutter">
    <span class="idx">{index + 1}</span>
    <button class={['dot', { hollow: item.hidden, dim: !drawable && info?.kind !== 'slider' }]} style="--c:{item.color}"
      title={item.hidden ? 'Show' : 'Hide'} aria-label={item.hidden ? 'Show this expression' : 'Hide this expression'} aria-pressed={!item.hidden}
      onclick={() => toggleHidden(item.id)}></button>
  </div>

  <div class="body">
    <div class={['field', { focused }]}>
      <input bind:this={input} class="raw" type="text" spellcheck="false" autocomplete="off" autocapitalize="off" autocorrect="off"
        aria-label="Expression {index + 1}" placeholder="Type an expression, e.g. y=x^2" value={item.text}
        oninput={onInput} onkeydown={onKey} onfocus={onFocus} onblur={onBlur} />
      <div class={['pretty', 'math', { err: info?.kind === 'error' && item.text.trim() }]} aria-hidden={focused}>
        {#if rawEmpty}
          <span class="ph">Type an expression…</span>
        {:else if info && info.html && info.kind !== 'error'}
          {@html info.html}
        {:else}
          <span class="rawtxt">{item.text}</span>
        {/if}
      </div>
      {#if focused && !rawEmpty && !info?.undef?.length && info?.kind !== 'slider'}
        <div class="preview math" aria-hidden="true">
          {#if showErr}
            <span class="perr"><Icon name="warn" size={14} /> {err}</span>
          {:else if info && info.html && info.kind !== 'error'}
            {@html info.html}
          {:else if info?.kind === 'error'}
            <span class="perr pending">…</span>
          {/if}
        </div>
      {/if}
    </div>

    {#if info?.kind === 'slider' && sl}
      <div class="slider">
        <input class="num" aria-label="Slider minimum" value={item.slider?.min ?? numText(sl.min)} onchange={(e) => setSliderSetting(item.id, { min: e.target.value })} />
        <input class="range" type="range" aria-label="Slider value for {sl.name}" min={sl.min} max={sl.max} step={sl.step} value={sl.value}
          oninput={(e) => setSliderValue(item.id, +e.target.value)} style="--c:{item.color}" />
        <input class="num" aria-label="Slider maximum" value={item.slider?.max ?? numText(sl.max)} onchange={(e) => setSliderSetting(item.id, { max: e.target.value })} />
        <button class="icon-btn play" title={ui.playing[item.id] ? 'Pause animation' : 'Animate this slider'} aria-label={ui.playing[item.id] ? 'Pause' : 'Play'} onclick={() => togglePlay(item.id)}>
          <Icon name={ui.playing[item.id] ? 'pause' : 'play'} size={16} />
        </button>
        <button class="icon-btn" title="Slider options" aria-label="Slider options" onclick={() => { showCfg = !showCfg; }}><Icon name="gear" size={15} /></button>
      </div>
      {#if showCfg}
        <div class="cfg">
          <label>Step <input class="num" value={item.slider?.step ?? numText(sl.step)} onchange={(e) => setSliderSetting(item.id, { step: e.target.value })} /></label>
          <label>Speed
            <select value={String(item.slider?.speed ?? 1)} onchange={(e) => setSliderSetting(item.id, { speed: +e.target.value })}>
              {#each [0.25, 0.5, 1, 2, 4] as s}<option value={String(s)}>{s}×</option>{/each}
            </select>
          </label>
          <label>Mode
            <select value={item.slider?.mode ?? 'bounce'} onchange={(e) => setSliderSetting(item.id, { mode: e.target.value })}>
              <option value="bounce">Back and forth</option><option value="loop">Loop</option><option value="once">Once</option>
            </select>
          </label>
        </div>
      {/if}
    {/if}

    {#if dom}
      <div class="domain">
        <input class="num" aria-label="Domain minimum" placeholder={dom.defMin} value={item.domain?.min ?? ''} onchange={(e) => setDomain(item.id, { min: e.target.value })} />
        <span>≤ {info.kind === 'polar' ? 'θ' : (dom.varName || 't')} ≤</span>
        <input class="num" aria-label="Domain maximum" placeholder={dom.defMax} value={item.domain?.max ?? ''} onchange={(e) => setDomain(item.id, { max: e.target.value })} />
        {#if dom.err}<span class="errtxt">{dom.err}</span>{/if}
      </div>
    {/if}

    {#if info?.kind === 'regression' && info.reg}
      <div class="reg">
        {#each info.reg.params as p}
          <span class="chip"><i>{p.name.replace('_', '')}</i> = {+p.value.toPrecision(5)}</span>
        {/each}
        <span class="chip strong">R² = {info.reg.r2.toFixed(4)}</span>
        <span class="chip">RMSE = {+info.reg.rmse.toPrecision(4)}</span>
        <span class="chip">n = {info.reg.n}</span>
      </div>
    {/if}

    {#if (info?.kind === 'def' || info?.kind === 'value') && info.valueText && !showErr}
      <div class="val">= {info.valueText}</div>
    {/if}

    {#if showErr && !focused}
      <div class="err-msg" role="alert"><Icon name="warn" size={14} /> {err}</div>
    {/if}
    {#if info?.undef?.length && info.kind !== 'error'}
      <div class="chips">
        {#each info.undef as n (n)}
          <button class="chip add" onclick={() => addSliderFor(n, item.id)} title="Define {n} as a slider">
            <Icon name="slider" size={13} /> Add slider for <i>{n.replace('_', '')}</i>
          </button>
        {/each}
      </div>
    {/if}

    {#if showStyle}<StylePanel {item} />{/if}
  </div>

  <div class="actions">
    <Menu id={'row-' + item.id} icon="more" title="More actions" items={menuItems} align="right" btnClass="icon-btn" caret={false} />
  </div>
</div>

<style>
  .row {
    position: relative; display: grid; grid-template-columns: 38px 1fr 34px; border-bottom: 1px solid var(--line); background: var(--panel);
    transition: background 0.12s;
  }
  .row.selected { background: var(--panel-2); box-shadow: inset 3px 0 0 var(--accent); }
  .row.off .pretty { opacity: 0.45; }
  .gutter { display: flex; flex-direction: column; align-items: center; gap: 6px; padding-top: 10px; background: var(--panel-3); border-right: 1px solid var(--line); }
  .idx { font-size: 11px; color: var(--muted); font-variant-numeric: tabular-nums; }
  .dot { width: 20px; height: 20px; border-radius: 50%; border: 2px solid var(--c); background: var(--c); padding: 0; box-shadow: 0 0 0 2px var(--panel-3), 0 0 0 3px var(--line-2); transition: transform 0.1s; }
  .dot:hover { transform: scale(1.12); }
  .dot.hollow { background: transparent; }
  .dot.dim { opacity: 0.4; }
  .body { padding: 6px 8px 8px 12px; min-width: 0; }
  .field { position: relative; min-height: 38px; }
  .raw {
    position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; border: 1px solid transparent; background: transparent; padding: 0 8px; font-family: var(--mono); font-size: 14px;
    cursor: text; outline: none; border-radius: 7px; z-index: 1;
  }
  .field.focused .raw { opacity: 1; background: var(--panel); border-color: var(--accent); box-shadow: 0 0 0 3px var(--accent-soft); }
  .pretty { padding: 5px 4px; min-height: 36px; overflow-x: auto; overflow-y: hidden; white-space: nowrap; scrollbar-width: thin; scrollbar-color: transparent transparent; }
  .pretty:hover { scrollbar-color: var(--line-2) transparent; }
  .field.focused .pretty { visibility: hidden; }
  .preview {
    position: absolute; left: 0; top: calc(100% + 6px); z-index: 40; max-width: min(560px, 90vw); min-width: 40%; padding: 8px 14px; overflow-x: auto; white-space: nowrap;
    background: var(--panel); border: 1px solid var(--accent); border-radius: 10px; box-shadow: var(--shadow); pointer-events: none;
  }
  .perr { font-family: var(--sans); font-size: 12.5px; color: var(--danger); display: inline-flex; gap: 6px; align-items: center; white-space: normal; }
  .perr.pending { color: var(--muted); }
  .pretty.err .rawtxt { font-family: var(--mono); font-size: 13px; color: var(--danger); }
  .rawtxt { font-family: var(--mono); font-size: 13.5px; }
  .ph { color: var(--muted); font-family: var(--sans); font-size: 14px; font-style: italic; opacity: 0.8; }
  .slider { display: flex; align-items: center; gap: 6px; margin-top: 2px; }
  .range { flex: 1; min-width: 60px; accent-color: var(--c); }
  .num { width: 50px; border: 1px solid transparent; border-radius: 5px; background: transparent; padding: 2px 3px; font-size: 12px; text-align: center; color: var(--muted); font-variant-numeric: tabular-nums; }
  .num:hover, .num:focus { border-color: var(--line-2); background: var(--panel); color: var(--text); }
  .play { width: 28px; height: 28px; border: 1px solid var(--line-2); border-radius: 50%; }
  .cfg { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; font-size: 12px; color: var(--muted); margin: 4px 0 2px; padding: 6px 8px; border-radius: 8px; background: var(--panel-2); border: 1px solid var(--line); }
  .cfg label { display: inline-flex; align-items: center; gap: 5px; }
  .cfg select { background: var(--panel); border: 1px solid var(--line-2); border-radius: 5px; padding: 2px 4px; }
  .domain { display: flex; align-items: center; gap: 6px; margin-top: 4px; font-family: var(--math); color: var(--muted); font-size: 14px; flex-wrap: wrap; }
  .domain .num { width: 64px; border-color: var(--line); background: var(--panel); }
  .errtxt { color: var(--danger); font-family: var(--sans); font-size: 12px; }
  .reg { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 4px; }
  .chip { font-size: 12px; padding: 2px 8px; border-radius: 999px; background: var(--panel-3); border: 1px solid var(--line); font-variant-numeric: tabular-nums; }
  .chip i { font-family: var(--math); font-size: 1.1em; }
  .chip.strong { background: var(--accent-soft); border-color: transparent; color: var(--accent); font-weight: 650; }
  .chip.add { display: inline-flex; align-items: center; gap: 5px; cursor: pointer; background: var(--accent-soft); color: var(--accent); border-color: transparent; }
  .chip.add:hover { filter: brightness(0.96); }
  .chips { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 4px; }
  .val { margin-top: 2px; padding: 2px 4px; color: var(--muted); font-family: var(--math); font-size: 15px; font-variant-numeric: tabular-nums; }
  .err-msg { display: flex; gap: 6px; align-items: flex-start; margin-top: 3px; padding: 4px 8px; border-radius: 7px; background: color-mix(in srgb, var(--danger) 12%, transparent); color: var(--danger); font-size: 12.5px; line-height: 1.35; }
  .actions { display: flex; align-items: flex-start; padding-top: 6px; opacity: 0.55; transition: opacity 0.12s; }
  .row:hover .actions, .row.selected .actions, .actions:focus-within { opacity: 1; }
</style>
