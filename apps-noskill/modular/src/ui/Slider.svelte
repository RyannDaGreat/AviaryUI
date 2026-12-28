<script>
  import { fmtParam, toNorm, fromNorm, parseParam } from '../lib/format.js';

  let { def, value, onchange, oncommit = () => {}, height = 92 } = $props();
  let dragging = $state(false);
  let editing = $state(false);
  let editText = $state('');
  let inputEl = $state(null);
  let trackEl;
  let tt = 0, lastY = 0;
  const t = $derived(toNorm(def, value));
  const TH = $derived(height - 14);

  function apply(v) { if (v !== value) onchange(v); }
  function down(e) {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragging = true; lastY = e.clientY;
    if (!e.shiftKey) {
      const r = trackEl.getBoundingClientRect();
      const k = r.height / TH; // current zoom
      tt = Math.min(1, Math.max(0, 1 - (e.clientY - r.top - 7 * k) / (TH * k)));
      apply(fromNorm(def, tt));
    } else tt = t;
    e.currentTarget.focus({ preventScroll: true });
  }
  function move(e) {
    if (!dragging) return;
    const dy = e.clientY - lastY; lastY = e.clientY;
    const r = trackEl.getBoundingClientRect();
    const k = r.height / TH;
    tt = Math.min(1, Math.max(0, tt - (dy / (TH * k)) * (e.shiftKey ? 0.1 : 1)));
    apply(fromNorm(def, tt));
  }
  function up(e) { if (!dragging) return; dragging = false; try { e.currentTarget.releasePointerCapture(e.pointerId); } catch (_) {} oncommit(); }
  function reset(e) { e.stopPropagation(); apply(def.def); oncommit(); }
  function wheel(e) {
    e.preventDefault(); e.stopPropagation();
    apply(fromNorm(def, t + (e.deltaY < 0 ? 1 : -1) * (e.shiftKey ? 0.004 : 0.03))); oncommit();
  }
  function key(e) {
    const d = e.key === 'ArrowUp' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowDown' || e.key === 'ArrowLeft' ? -1 : 0;
    if (!d) return;
    e.preventDefault(); e.stopPropagation();
    apply(fromNorm(def, t + d * (e.shiftKey ? 0.004 : 0.03))); oncommit();
  }
  function startEdit(e) {
    e.stopPropagation();
    editText = fmtParam(def, value).replace(/ ?(Hz|kHz|ms|s|%|dB)$/, '');
    editing = true;
    queueMicrotask(() => inputEl && (inputEl.focus(), inputEl.select()));
  }
  function finishEdit(ok) {
    if (!editing) return;
    editing = false;
    if (ok) { const v = parseParam(def, editText); if (!Number.isNaN(v)) { apply(v); oncommit(); } }
  }
</script>

<div class={['slider', (dragging) && 'dragging']}>
  {#if editing}
    <input class="kedit" bind:this={inputEl} bind:value={editText} onkeydown={(e) => { e.stopPropagation(); if (e.key === 'Enter') finishEdit(true); else if (e.key === 'Escape') finishEdit(false); }} onblur={() => finishEdit(true)} />
  {:else}
    <button class={['readout', (dragging) && 'active']} onclick={startEdit} ondblclick={reset} title="Click to type a value">{fmtParam(def, value)}</button>
  {/if}
  <div
    class="strack"
    style="height:{height}px"
    role="slider"
    tabindex="0"
    aria-label={def.label}
    aria-valuemin={def.min}
    aria-valuemax={def.max}
    aria-valuenow={value}
    title="{def.label}: drag · Shift = fine · double-click = reset"
    bind:this={trackEl}
    onpointerdown={down}
    onpointermove={move}
    onpointerup={up}
    onpointercancel={up}
    ondblclick={reset}
    onwheel={wheel}
    onkeydown={key}
  >
    <div class="srail"></div>
    <div class="sfill" style="height:{t * TH}px"></div>
    <div class="sthumb" style="bottom:{t * TH}px"></div>
  </div>
  <div class="lbl">{def.label}</div>
</div>
