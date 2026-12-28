<script>
  import { live, setArray, setArrayItem, commit } from '../../lib/store.svelte.js';
  import { noteName } from '../../lib/format.js';
  let { mod } = $props();
  const MIN = -12, MAX = 24, BAR_H = 76, CW = 19;
  const cur = $derived(live.st[mod.id]?.step ?? -1);
  const p = $derived(mod.params);
  let barsEl;
  let painting = false;

  function valueAt(e) {
    const r = barsEl.getBoundingClientRect();
    const k = r.width / (16 * CW);
    const col = Math.min(15, Math.max(0, Math.floor((e.clientX - r.left) / (CW * k))));
    const ty = Math.min(1, Math.max(0, (e.clientY - r.top) / (BAR_H * k)));
    const note = Math.round(MAX - ty * (MAX - MIN));
    return { col, note };
  }
  function down(e) {
    if (e.button !== 0) return;
    e.stopPropagation();
    barsEl.setPointerCapture(e.pointerId);
    painting = true;
    paint(e);
  }
  function paint(e) {
    const { col, note } = valueAt(e);
    if (p.notes[col] !== note) setArrayItem(mod.id, 'notes', col, note);
  }
  function move(e) { if (painting) paint(e); }
  function up(e) { if (!painting) return; painting = false; try { barsEl.releasePointerCapture(e.pointerId); } catch (_) {} commit(); }
  function resetNote(e) { const { col } = valueAt(e); setArrayItem(mod.id, 'notes', col, 0); commit(); }
  function toggle(k, i) { setArrayItem(mod.id, k, i, p[k][i] ? 0 : 1); commit(); }
  function rand() {
    const scale = [0, 3, 5, 7, 10, 12, 15, 19];
    const notes = Array.from({ length: 16 }, () => scale[Math.floor(Math.random() * scale.length)] + (Math.random() < 0.2 ? 12 : 0) - (Math.random() < 0.15 ? 12 : 0));
    setArray(mod.id, 'notes', notes);
    setArray(mod.id, 'on', Array.from({ length: 16 }, (_, i) => (Math.random() < (i % 4 === 0 ? 0.95 : 0.7) ? 1 : 0)));
    setArray(mod.id, 'acc', Array.from({ length: 16 }, () => (Math.random() < 0.22 ? 1 : 0)));
    setArray(mod.id, 'slide', Array.from({ length: 16 }, () => (Math.random() < 0.12 ? 1 : 0)));
    commit();
  }
  function clear() {
    setArray(mod.id, 'notes', new Array(16).fill(0));
    setArray(mod.id, 'on', new Array(16).fill(0));
    setArray(mod.id, 'acc', new Array(16).fill(0));
    setArray(mod.id, 'slide', new Array(16).fill(0));
    commit();
  }
  function rotate(dir) {
    for (const k of ['notes', 'on', 'acc', 'slide']) {
      const a = p[k].slice();
      setArray(mod.id, k, dir > 0 ? [a[15], ...a.slice(0, 15)] : [...a.slice(1), a[0]]);
    }
    commit();
  }
</script>

<div class="seqdisp" style="--cw:{CW}px">
  <div class="seqtools">
    <button onclick={rand} title="Randomise the pattern">Rand</button>
    <button onclick={clear} title="Clear all steps">Clear</button>
    <button onclick={() => rotate(-1)} title="Rotate pattern left">◀</button>
    <button onclick={() => rotate(1)} title="Rotate pattern right">▶</button>
    <span class="hint">drag across bars to draw</span>
  </div>
  <div class="seqgrid">
    <div class="seqlabels">
      <div style="height:{BAR_H}px"></div>
      <span>GATE</span><span>ACC</span><span>SLIDE</span>
    </div>
    <div>
      <div
        class="seqbars"
        bind:this={barsEl}
        style="width:{16 * CW}px;height:{BAR_H}px"
        onpointerdown={down}
        onpointermove={move}
        onpointerup={up}
        onpointercancel={up}
        ondblclick={resetNote}
        role="presentation"
      >
        {#each p.notes as n, i}
          <div class={['scol', (i >= p.steps) && 'off', (i === cur) && 'cur', (!p.on[i]) && 'mute']} style="left:{i * CW}px;width:{CW}px">
            <div class="sbar" style="top:{((MAX - n) / (MAX - MIN)) * BAR_H}px;bottom:0"></div>
            <div class="scap" style="top:{((MAX - n) / (MAX - MIN)) * BAR_H}px"></div>
            <span class="sn" style="top:{Math.min(BAR_H - 10, ((MAX - n) / (MAX - MIN)) * BAR_H + 2)}px">{noteName(n + 12 * p.oct).replace('#', '♯')}</span>
          </div>
        {/each}
      </div>
      {#each [['on', 'g'], ['acc', 'a'], ['slide', 's']] as [k, cls]}
        <div class="seqrow">
          {#each p[k] as v, i}
            <button class={[`sbtn ${cls}`, (!!v) && 'on', (i >= p.steps) && 'off', (i === cur) && 'cur']} style="width:{CW}px" onclick={() => toggle(k, i)} aria-label="{k} step {i + 1}" aria-pressed={!!v}><i></i></button>
          {/each}
        </div>
      {/each}
      <div class="seqnums">{#each p.notes as _, i}<span class={[(i >= p.steps) && 'dim']} style="width:{CW}px">{i + 1}</span>{/each}</div>
    </div>
  </div>
</div>
