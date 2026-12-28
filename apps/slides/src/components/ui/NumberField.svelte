<!--
  NumberField — a bar field (kit .bar-input): a short label and a number. Commits on Enter, blur, or the arrow keys
  (Shift for ten steps). Dragging the label left/right scrubs the value. Put it in a .theme-toolbar and give it width
  with a .sq-N class.
  Props: value, onchange(number), label (shown, uppercase), name (accessible name), step, min, max (only where a value
  outside would break something: say why at the call site), unit (shown after the number), decimals, ongesture(start|end).
-->
<script>
  let {value, onchange, label = "", name = label, step = 1, min = -Infinity, max = Infinity, unit = "", decimals = 0, class: kind = "", disabled = false, ongesture = () => {}} = $props();
  let text = $state("");
  let focused = $state(false);
  const SCRUB_PX = 4;  // pointer pixels per step while scrubbing the label: fine control without a long drag
  $effect(() => { if (!focused) text = format(value); });

  /** Pure function. The value as shown. */
  function format(v) {
    return v === null || v === undefined || Number.isNaN(v) ? "" : String(Math.round(v * 10 ** decimals) / 10 ** decimals);
  }

  /** Command. Parse the typed text and commit it (ignored if it is not a number). */
  function commit() {
    const parsed = Number(text);
    if (text.trim() === "" || Number.isNaN(parsed)) { text = format(value); return; }
    const next = Math.min(max, Math.max(min, parsed));
    if (next !== value) onchange(next);
    text = format(next);
  }

  /** Command. Arrow keys step the value. */
  function keydown(event) {
    if (event.key === "Enter") { commit(); event.currentTarget.blur(); return; }
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    event.preventDefault();
    const delta = (event.key === "ArrowUp" ? 1 : -1) * step * (event.shiftKey ? 10 : 1);
    const next = Math.min(max, Math.max(min, (Number(value) || 0) + delta));
    onchange(next);
    text = format(next);
  }

  /** Command. Drag on the label to scrub the value. */
  function scrub(event) {
    if (disabled || event.button !== 0) return;
    event.preventDefault();
    const startX = event.clientX, start = Number(value) || 0;
    ongesture("start");
    const move = e => onchange(Math.min(max, Math.max(min, start + Math.round((e.clientX - startX) / SCRUB_PX) * step * (e.shiftKey ? 10 : 1))));
    const up = () => { removeEventListener("pointermove", move); removeEventListener("pointerup", up); ongesture("end"); };
    addEventListener("pointermove", move);
    addEventListener("pointerup", up);
  }
</script>

<label class="joined-control bar-input number-field {kind}" class:disabled>
  {#if label}<span class="scrub" onpointerdown={scrub} role="presentation">{label}</span>{/if}
  <input type="text" inputmode="decimal" aria-label={name} {disabled} bind:value={text} onfocus={() => focused = true} onblur={() => { focused = false; commit(); }} onkeydown={keydown} />
  {#if unit}<span class="unit">{unit}</span>{/if}
</label>

<style>
  .scrub { cursor: ew-resize; user-select: none; }
  .unit { color: var(--muted); text-transform: none; }
  .disabled { opacity: var(--disabled-ink); }
</style>
