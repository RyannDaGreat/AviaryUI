<!--
  ToggleRow: a label and one on/off button in a bar row. The button shows the state in words and in aria-pressed.
  <ToggleRow label="Julia mode" bind:value={scene.juliaOn} />
-->
<script>
  import {commit} from "../history.svelte.js";

  let {label, value = $bindable(), on = "On", off = "Off", disabled = false} = $props();

  /** Command. Flips the value and records one undo step. */
  function flip() {
    value = !value;
    commit();
  }
</script>

<div class="theme-toolbar toggle-row">
  <span class="bar-label joined-control sq-4">{label}</span>
  <button class="theme-control bar-fill" class:active={value} type="button" aria-pressed={value} {disabled} onclick={flip}>{value ? on : off}</button>
</div>
