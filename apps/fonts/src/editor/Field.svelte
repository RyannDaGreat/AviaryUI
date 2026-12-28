<!--
  A labelled field in a bar: a whole bordered control (label and input share one frame, like the kit's `.bar-input`).
  Commits on Enter or when the field loses focus; Escape puts the old value back. A number field also steps with the arrow keys
  (Shift: ten times as far). A value that is not a number is refused with a message, never silently dropped.
-->
<script>
  import {say} from "../state.svelte.js";

  let {label, value, onchange, number = true, step = 1, disabled = false, hint = "", placeholder = "", mono = true} = $props();
  const BIG_STEP_FACTOR = 10;
  let text = $state(""), focused = $state(false);
  $effect(() => { if (!focused) text = value === null || value === undefined ? "" : String(value); });

  /** Command. Parses the text and reports a change. Puts the shown value back if it is invalid or unchanged. */
  function commit() {
    const original = value === null || value === undefined ? "" : String(value);
    if (text === original) return;
    if (!number) { onchange(text); return; }
    const parsed = Number(text.trim());
    if (text.trim() === "" || !Number.isFinite(parsed)) { say(`${label}: "${text}" is not a number.`); text = original; return; }
    onchange(parsed);
  }

  /** Command. Enter commits, Escape reverts, arrows step a number field (Shift: ten times as far). */
  function onkeydown(event) {
    if (event.key === "Enter") { event.preventDefault(); commit(); event.currentTarget.blur(); }
    else if (event.key === "Escape") { event.stopPropagation(); text = value === null || value === undefined ? "" : String(value); event.currentTarget.blur(); }
    else if (number && (event.key === "ArrowUp" || event.key === "ArrowDown")) {
      event.preventDefault();
      const direction = event.key === "ArrowUp" ? 1 : -1, current = Number(text);
      if (Number.isFinite(current)) { text = String(current + direction * step * (event.shiftKey ? BIG_STEP_FACTOR : 1)); commit(); }
    }
  }
</script>

<label class="joined-control bar-input field" class:disabled title={hint || undefined}>
  <span>{label}</span>
  <input type="text" inputmode={number ? "decimal" : "text"} bind:value={text} {disabled} {placeholder} class:plain={!mono} aria-label={label} autocomplete="off" spellcheck="false"
    onfocus={event => { focused = true; event.currentTarget.select(); }} onblur={() => { focused = false; commit(); }} {onkeydown} />
</label>

<style>
  .field { flex: 1 1 var(--zero); min-width: var(--zero); }
  .field.disabled { color: var(--muted); }
  .field input.plain { font-family: var(--font-interface); text-align: left; }
</style>
