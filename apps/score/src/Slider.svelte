<!--
  Slider: a horizontal value control that fills its box: the filled part is the value. It is a joined control, so in a bar it
  shares its edges like a button. Drag, click, or use the arrow keys. min/max are the track's range; `format` shows the value.
  With `typed`, double-click (or Enter) types an exact value, which may go from `lowest` to `highest` (past the track).
  <Slider label="Volume" value={0.8} min={0} max={1} onchange={...} />
-->
<script>
  let {class: className = '', label, value, min = 0, max = 1, step = 0.05, format = v => `${Math.round(v * 100)}`, onchange, center = false,
    typed = false, lowest = min, highest = max} = $props();
  let node = $state(), editing = $state(false), draft = $state('');
  const fraction = $derived(Math.min(1, Math.max(0, (value - min) / (max - min))));  // a typed value past the track fills it

  /** Command. Set the value from a pointer x position. */
  function setFrom(event) {
    const box = node.getBoundingClientRect();
    const raw = min + Math.min(1, Math.max(0, (event.clientX - box.left) / box.width)) * (max - min);
    onchange(Math.round(raw / step) * step);
  }
  function down(event) {
    if (editing) return;
    node.setPointerCapture(event.pointerId);
    setFrom(event);
  }
  function move(event) { if (node.hasPointerCapture(event.pointerId)) setFrom(event); }
  function key(event) {
    if (editing) return;
    if (event.key === 'Enter' && typed) { event.preventDefault(); startEdit(); return; }
    const delta = {ArrowRight: step, ArrowUp: step, ArrowLeft: -step, ArrowDown: -step}[event.key];
    if (delta === undefined) return;
    event.preventDefault();
    event.stopPropagation();
    onchange(Math.min(highest, Math.max(lowest, value + delta)));
  }
  /** Command. Replace the label and value by a text field to type an exact value. */
  function startEdit() {
    if (!typed) return;
    draft = String(value);
    editing = true;
  }
  /** Command. Accept (or drop) the typed value; it is kept within lowest and highest. */
  function finishEdit(accept) {
    if (!editing) return;
    editing = false;
    const number = parseFloat(draft);
    if (accept && Number.isFinite(number)) onchange(Math.min(highest, Math.max(lowest, number)));
    node?.focus();
  }
  const focusField = input => { input.focus(); input.select(); };
</script>

<div class="slider joined-control {className}" role="slider" tabindex="0" aria-label={label} aria-valuemin={min} aria-valuemax={max} aria-valuenow={value} bind:this={node}
  onpointerdown={down} onpointermove={move} onkeydown={key} ondblclick={startEdit}>
  <div class="fill" class:center style:left={center ? `${Math.min(50, fraction * 100)}%` : '0'} style:width={center ? `${Math.abs(fraction - 0.5) * 100}%` : `${fraction * 100}%`}></div>
  {#if editing}
    <input class="field" use:focusField bind:value={draft} aria-label={label} onblur={() => finishEdit(true)}
      onkeydown={event => { event.stopPropagation(); if (event.key === 'Enter') finishEdit(true); else if (event.key === 'Escape') finishEdit(false); }} />
  {:else}
    <span class="inner"><span class="label">{label}</span><span class="value">{format(value)}</span></span>
  {/if}
</div>

<style>
  .slider { position: relative; display: flex; align-items: center; gap: var(--space-small); padding: var(--zero) var(--text-inset); background: var(--panel);
    cursor: ew-resize; overflow: hidden; font-size: var(--font-size-small); text-transform: uppercase; letter-spacing: var(--letter-spacing); color: var(--muted); user-select: none; touch-action: none; }
  .fill { position: absolute; top: var(--zero); bottom: var(--zero); background: color-mix(in srgb, var(--accent) 28%, var(--panel)); pointer-events: none; }
  .inner { position: relative; display: flex; align-items: center; justify-content: space-between; width: var(--full); pointer-events: none; }
  .value { font-family: var(--font-code); color: var(--text); text-transform: none; }
  .field { position: relative; width: var(--full); padding: var(--zero); border: var(--zero); outline: none; background: transparent; color: var(--text); font: inherit; font-family: var(--font-code); text-transform: none; }
</style>
