<!--
  NumberRow: a label and a typed number (no track), for exact values such as the camera position.
  <NumberRow label="Position X" bind:value={scene.camera.pos[0]} />
-->
<script>
  import {commit} from "../history.svelte.js";
  import {parseNumber} from "./format.js";

  let {label, value = $bindable(), digits = 10} = $props();
  let draft = $state(""), editing = $state(false), invalid = $state(false);

  /** Command. Accepts the typed number, or marks the field invalid and keeps the old value. */
  function finish() {
    if (!editing) return;
    editing = false;
    const parsed = parseNumber(draft);
    if (parsed === null) { invalid = true; return; }
    invalid = false;
    value = parsed;
    commit();
  }
</script>

<div class="theme-toolbar number-row">
  <span class="bar-label joined-control sq-4">{label}</span>
  <label class="joined-control bar-input bar-fill" class:invalid>
    <input value={editing ? draft : invalid ? "Not a number" : String(Number(value.toPrecision(digits)))} inputmode="decimal" aria-label={label} aria-invalid={invalid}
      onfocus={event => { editing = true; draft = String(Number(value.toPrecision(digits))); queueMicrotask(() => event.target.select()); }}
      oninput={event => { draft = event.target.value; }} onblur={finish}
      onkeydown={event => { event.stopPropagation(); if (event.key === "Enter") event.target.blur(); if (event.key === "Escape") { editing = false; invalid = false; event.target.blur(); } }} />
  </label>
</div>
