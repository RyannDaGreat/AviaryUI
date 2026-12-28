<!--
  NumberField: a whole-square bar field — a short label and a number input in one joined control. Enter or leaving the
  field commits; Up/Down step by 1 (Shift: 10) and commit at once; Escape restores. The value stays in [min, max], the
  range the machine accepts. Text that is not a number restores the last value. `radix` 16 shows and reads hex digits.
-->
<script>
  let {label, value, min, max, title, squares = 2, radix = 10, onchange} = $props();
  // onchange(next): called once per committed change, with a whole number in [min, max]
  const BIG_STEP = 10;  // Shift+Up / Shift+Down
  let text = $state("");
  let editing = $state(false);
  let input;

  /** Pure function. A value as field text in the field's radix. @example format(11) // "B" when radix is 16 */
  const format = number => number.toString(radix).toUpperCase();

  $effect(() => { if (!editing) text = format(value); });

  /** Command. Commits a typed (text in `radix`) or stepped (number) value. @param {number|string} next */
  function commit(next) {
    const number = typeof next === "number" ? next : radix === 10 ? Math.round(Number(next)) : parseInt(next, radix);
    if (String(next).trim() === "" || !Number.isFinite(number)) { text = format(value); return; }
    const clamped = Math.max(min, Math.min(max, number));
    text = format(clamped);
    if (clamped !== value) onchange(clamped);
  }

  /** Command. Keys: Enter commits, Escape restores, Up/Down step. */
  function keydown(event) {
    const steps = {ArrowUp: 1, ArrowDown: -1}[event.key];
    if (steps) { event.preventDefault(); commit(Number(value) + steps * (event.shiftKey ? BIG_STEP : 1)); input.select(); }
    else if (event.key === "Enter") { commit(text); input.select(); }
    else if (event.key === "Escape") { text = format(value); input.blur(); }
  }
</script>

<label class="joined-control bar-input sq-{squares}" {title}>{label}<input bind:this={input} type="text" inputmode={radix === 10 ? "numeric" : "text"} bind:value={text} aria-label={title ?? label}
  onfocus={() => { editing = true; input.select(); }} onblur={() => { editing = false; commit(text); }} onkeydown={keydown} /></label>
