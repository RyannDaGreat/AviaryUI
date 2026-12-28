<script>
  import { fmtParam, toNorm, fromNorm, parseParam } from '../lib/format.js';

  let { def, value, onchange, oncommit = () => {}, size = 40 } = $props();

  let dragging = $state(false);
  let editing = $state(false);
  let editText = $state('');
  let tt = 0, lastY = 0, lastX = 0;

  const t = $derived(toNorm(def, value));
  const R = 17;
  const A0 = (-135 * Math.PI) / 180, SWEEP = (270 * Math.PI) / 180;
  const pt = (a, r = R) => [20 + r * Math.sin(a), 20 - r * Math.cos(a)];
  function arc(t0, t1, r = R) {
    if (Math.abs(t1 - t0) < 0.002) return '';
    const a0 = A0 + SWEEP * Math.min(t0, t1), a1 = A0 + SWEEP * Math.max(t0, t1);
    const [x0, y0] = pt(a0, r), [x1, y1] = pt(a1, r);
    const large = a1 - a0 > Math.PI ? 1 : 0;
    return `M${x0.toFixed(2)} ${y0.toFixed(2)} A${r} ${r} 0 ${large} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
  }
  const zeroT = $derived(def.bipolar ? toNorm(def, 0) : 0);
  const valuePath = $derived(arc(zeroT, t));
  const trackPath = arc(0, 1);
  const needle = $derived.by(() => { const a = A0 + SWEEP * t; const [x0, y0] = pt(a, 5), [x1, y1] = pt(a, 14); return { x0, y0, x1, y1 }; });

  function apply(v) { if (v !== value) onchange(v); }

  function down(e) {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragging = true; lastY = e.clientY; lastX = e.clientX; tt = t;
    e.currentTarget.focus({ preventScroll: true });
  }
  function move(e) {
    if (!dragging) return;
    const dy = e.clientY - lastY, dx = e.clientX - lastX;
    lastY = e.clientY; lastX = e.clientX;
    const sens = e.shiftKey ? 0.0004 : 0.005;
    tt = Math.min(1, Math.max(0, tt - (dy - dx * 0.5) * sens));
    apply(fromNorm(def, tt));
  }
  function up(e) {
    if (!dragging) return;
    dragging = false;
    try { e.currentTarget.releasePointerCapture(e.pointerId); } catch (_) {}
    oncommit();
  }
  function reset(e) { e.stopPropagation(); apply(def.def); oncommit(); }
  function wheel(e) {
    e.preventDefault(); e.stopPropagation();
    const dir = e.deltaY < 0 ? 1 : -1;
    const step = e.shiftKey ? 0.003 : 0.025;
    let v = fromNorm(def, t + dir * step);
    if (def.step && v === value) v = Math.min(def.max, Math.max(def.min, value + dir * def.step));
    apply(v); oncommit();
  }
  function key(e) {
    let dir = 0;
    if (e.key === 'ArrowUp' || e.key === 'ArrowRight') dir = 1;
    else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') dir = -1;
    else if (e.key === 'Home') { apply(def.min); oncommit(); e.preventDefault(); return; }
    else if (e.key === 'End') { apply(def.max); oncommit(); e.preventDefault(); return; }
    else if (e.key === 'Enter') { startEdit(e); return; }
    else return;
    e.preventDefault(); e.stopPropagation();
    const step = e.shiftKey ? 0.002 : 0.02;
    let v = fromNorm(def, t + dir * step);
    if (def.step && v === value) v = Math.min(def.max, Math.max(def.min, value + dir * def.step));
    apply(v); oncommit();
  }
  function startEdit(e) {
    e.stopPropagation();
    editText = fmtParam(def, value).replace(/ ?(Hz|kHz|ms|s|%|dB|st|¢|oct|bpm|×)$/, '');
    editing = true;
    queueMicrotask(() => inputEl && (inputEl.focus(), inputEl.select()));
  }
  let inputEl = $state(null);
  function finishEdit(ok) {
    if (!editing) return;
    editing = false;
    if (ok) { const v = parseParam(def, editText); if (!Number.isNaN(v)) { apply(v); oncommit(); } }
  }
</script>

<div class={['knob', (dragging) && 'dragging']}>
  <div class="lbl">{def.label}</div>
  <div
    class="knobface"
    style="width:{size}px;height:{size}px"
    role="slider"
    tabindex="0"
    aria-label={def.label}
    aria-valuemin={def.min}
    aria-valuemax={def.max}
    aria-valuenow={value}
    aria-valuetext={fmtParam(def, value)}
    title="{def.label}: drag to change · Shift = fine · double-click = reset ({fmtParam(def, def.def)})"
    onpointerdown={down}
    onpointermove={move}
    onpointerup={up}
    onpointercancel={up}
    ondblclick={reset}
    onwheel={wheel}
    onkeydown={key}
  >
    <svg viewBox="0 0 40 40" width={size} height={size}>
      <path d={trackPath} class="ktrack" />
      <path d={valuePath} class="kval" />
      <circle cx="20" cy="20" r="11.5" class="kcap" />
      <circle cx="20" cy="20" r="11.5" class="kcap2" />
      <line x1={needle.x0} y1={needle.y0} x2={needle.x1} y2={needle.y1} class="kneedle" />
    </svg>
  </div>
  {#if editing}
    <input class="kedit" bind:this={inputEl} bind:value={editText} onkeydown={(e) => { e.stopPropagation(); if (e.key === 'Enter') finishEdit(true); else if (e.key === 'Escape') finishEdit(false); }} onblur={() => finishEdit(true)} />
  {:else}
    <button class={['readout', (dragging) && 'active']} onclick={startEdit} title="Click to type a value" ondblclick={reset}>{fmtParam(def, value)}</button>
  {/if}
</div>
