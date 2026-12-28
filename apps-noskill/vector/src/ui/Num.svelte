<script>
  let { value = 0, label = '', onchange, step = 1, min = -Infinity, max = Infinity, unit = '', width = 64, id = '', digits = 2, disabled = false } = $props();
  const shown = $derived(value === '' || value == null || Number.isNaN(value) ? '' : Math.round(value * Math.pow(10, digits)) / Math.pow(10, digits));
  function commit(e) {
    const t = e.currentTarget;
    if (t.value === '') return;
    let v = parseFloat(t.value);
    if (Number.isNaN(v)) { t.value = shown; return; }
    v = Math.min(max, Math.max(min, v));
    onchange(v);
  }
  // drag on label to scrub
  function scrub(e) {
    if (disabled) return;
    e.preventDefault();
    const start = e.clientX, v0 = Number(shown) || 0;
    const move = (ev) => { const v = Math.min(max, Math.max(min, v0 + Math.round((ev.clientX - start) / 2) * step)); onchange(v, true); };
    const up = (ev) => { move(ev); window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); onchange(Math.min(max, Math.max(min, v0 + Math.round((ev.clientX - start) / 2) * step)), false); };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }
</script>

<label class="num" style:width="{width}px">
  {#if label}<span class="l" onpointerdown={scrub} role="presentation">{label}</span>{/if}
  <input type="number" {id} value={shown} {step} {min} {max} {disabled} onchange={commit} onkeydown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); e.stopPropagation(); }} />
  {#if unit}<span class="u">{unit}</span>{/if}
</label>

<style>
  .num { display: flex; align-items: center; gap: 4px; background: #0a131d; border: 1px solid #25394d; border-radius: 6px; padding: 0 6px; height: 26px; box-sizing: border-box; }
  .num:focus-within { border-color: #4aa3ff; }
  .l { font: 600 10px Inter, sans-serif; color: #7f97ad; cursor: ew-resize; user-select: none; min-width: 10px; }
  input { width: 100%; min-width: 0; background: none; border: 0; color: #e2eefa; font: 500 12px Inter, sans-serif; outline: none; padding: 0; text-align: right; -moz-appearance: textfield; appearance: textfield; }
  input::-webkit-inner-spin-button { display: none; }
  .u { font: 500 10px Inter, sans-serif; color: #6f879c; }
</style>
