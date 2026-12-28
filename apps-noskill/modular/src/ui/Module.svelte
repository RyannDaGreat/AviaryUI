<script>
  import { onMount, tick } from 'svelte';
  import { MODULES, CATS } from '../lib/defs.js';
  import { S, UI, sizes, jacks, MENU, setParam, commit, removeModules, selectOnly, bringToFront, moveSelection } from '../lib/store.svelte.js';
  import Knob from './Knob.svelte';
  import Slider from './Slider.svelte';
  import Choice from './Choice.svelte';
  import Toggle from './Toggle.svelte';
  import Jack from './Jack.svelte';
  import { DISPLAYS } from './displays/index.js';

  let { mod } = $props();
  const def = $derived(MODULES[mod.type]);
  const cat = $derived(CATS[def.cat]);
  const selected = $derived(S.selection.includes(mod.id));
  let el;

  function parse(d, s) {
    if (s === 'sp') return { k: 'sp' };
    if (s[0] === '@') return { k: 'disp', comp: DISPLAYS[s.slice(1)] };
    if (s.startsWith('i.')) return { k: 'jack', kind: 'in', port: d.inputs.find((p) => p.id === s.slice(2)) };
    if (s.startsWith('o.')) return { k: 'jack', kind: 'out', port: d.outputs.find((p) => p.id === s.slice(2)) };
    const [key, j] = s.split(':');
    return { k: 'param', key, pdef: d.params[key], jack: j ? d.inputs.find((p) => p.id === j) : null };
  }
  const rows = $derived.by(() => {
    const used = new Set();
    const rs = def.ui.map((row) => row.map((s) => {
      const it = parse(def, s);
      if (it.k === 'jack') used.add(it.kind + '.' + it.port.id);
      if (it.k === 'param' && it.jack) used.add('in.' + it.jack.id);
      return it;
    }));
    const extraIn = def.inputs.filter((p) => !used.has('in.' + p.id)).map((port) => ({ k: 'jack', kind: 'in', port }));
    const extraOut = def.outputs.filter((p) => !used.has('out.' + p.id)).map((port) => ({ k: 'jack', kind: 'out', port }));
    if (extraIn.length || extraOut.length) rs.push([...extraIn, ...extraOut]);
    return rs;
  });

  // ------------------------------------------------------------- dragging by header
  let drag = null;
  function headDown(e) {
    if (e.button !== 0 || e.target.closest('button')) return;
    e.stopPropagation();
    if (e.shiftKey) {
      S.selection = selected ? S.selection.filter((i) => i !== mod.id) : [...S.selection, mod.id];
    } else if (!selected) selectOnly([mod.id]);
    S.selCable = null;
    bringToFront(mod.id);
    const ids = S.selection.includes(mod.id) ? S.selection : [mod.id];
    drag = { x: e.clientX, y: e.clientY, starts: S.modules.filter((m) => ids.includes(m.id)).map((m) => ({ id: m.id, x: m.x, y: m.y })), moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function headMove(e) {
    if (!drag) return;
    const dx = (e.clientX - drag.x) / S.view.z, dy = (e.clientY - drag.y) / S.view.z;
    if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 2) return;
    drag.moved = true;
    moveSelection(drag.starts, dx, dy);
  }
  function headUp(e) {
    if (!drag) return;
    try { e.currentTarget.releasePointerCapture(e.pointerId); } catch (_) {}
    if (drag.moved) commit();
    drag = null;
  }
  function ctx(e) {
    e.preventDefault(); e.stopPropagation();
    if (!selected) selectOnly([mod.id]);
    MENU.module = { id: mod.id, x: e.clientX, y: e.clientY };
  }

  // ------------------------------------------------------------- measuring (size + jack centres)
  function measure() {
    if (!el) return;
    const z = S.view.z || 1;
    const root = el.getBoundingClientRect();
    sizes[mod.id] = { w: el.offsetWidth, h: el.offsetHeight };
    for (const j of el.querySelectorAll('.jack')) {
      const r = j.getBoundingClientRect();
      const key = mod.id + '|' + j.dataset.k + '|' + j.dataset.p;
      const x = (r.left + r.width / 2 - root.left) / z, y = (r.top + r.height / 2 - root.top) / z;
      const old = jacks[key];
      if (!old || Math.abs(old.x - x) > 0.3 || Math.abs(old.y - y) > 0.3) jacks[key] = { x, y };
    }
  }
  onMount(() => {
    const ro = new ResizeObserver(() => measure());
    ro.observe(el);
    tick().then(() => requestAnimationFrame(measure));
    return () => ro.disconnect();
  });
</script>

<div class={[`module m-${mod.type}`, (selected) && 'selected']}
  bind:this={el}
  id={'mod-' + mod.id}
 
  style="left:{mod.x}px;top:{mod.y}px;z-index:{mod.z || 1};--accent:{cat.color}"
  data-type={mod.type}
  role="group"
  aria-label={def.name}
  oncontextmenu={ctx}
  onpointerdown={(e) => { if (e.button === 0 && !e.target.closest('.jack')) { if (!selected && !e.shiftKey) selectOnly([mod.id]); bringToFront(mod.id); } }}
>
  <div class="mhead" onpointerdown={headDown} onpointermove={headMove} onpointerup={headUp} onpointercancel={headUp} role="presentation" title={def.desc}>
    <span class="mname">{def.name}</span>
    <button class="mx" onclick={() => removeModules([mod.id])} title="Remove module" aria-label="Remove {def.name}">×</button>
  </div>
  <div class="mbody">
    {#each rows as row}
      <div class="mrow">
        {#each row as it}
          {#if it.k === 'sp'}
            <div class="spacer"></div>
          {:else if it.k === 'jack'}
            <Jack mid={mod.id} type={mod.type} port={it.port} kind={it.kind} />
          {:else if it.k === 'disp'}
            <it.comp {mod} {def} />
          {:else}
            <div class="cell">
              {#if it.pdef.type === 'knob'}
                {#if it.pdef.slider}
                  <Slider def={it.pdef} value={mod.params[it.key]} onchange={(v) => setParam(mod.id, it.key, v)} oncommit={commit} />
                {:else}
                  <Knob def={it.pdef} value={mod.params[it.key]} onchange={(v) => setParam(mod.id, it.key, v)} oncommit={commit} />
                {/if}
              {:else if it.pdef.type === 'choice'}
                <Choice def={it.pdef} value={mod.params[it.key]} onchange={(v) => setParam(mod.id, it.key, v)} oncommit={commit} />
              {:else if it.pdef.type === 'toggle'}
                <Toggle def={it.pdef} value={mod.params[it.key]} onchange={(v) => setParam(mod.id, it.key, v)} oncommit={commit} />
              {/if}
              {#if it.jack}
                <Jack mid={mod.id} type={mod.type} port={it.jack} kind="in" />
              {/if}
            </div>
          {/if}
        {/each}
      </div>
    {/each}
  </div>
  <i class="screw tl"></i><i class="screw tr"></i><i class="screw bl"></i><i class="screw br"></i>
</div>
