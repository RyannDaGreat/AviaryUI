<!--
  Prop: one inspector row (one bar): a four-square label, then the control filling the rest of the pane.
  Edits target[key] directly and records an undo step when the edit is final.
  kind: "number" (NumberField), "vector" (three NumberFields, x y z), "color", "toggle", "select" (items), "text".
-->
<script>
  import NumberField from "./NumberField.svelte";
  import ColorField from "./ColorField.svelte";
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import {commit} from "../lib/state.svelte.js";

  let {label, target, key, kind = "number", items = [], onset = null, title = undefined, ...field} = $props();

  /** Command. Writes the value (or hands it to onset) and records an undo step when final. */
  function set(value, final = true) {
    if (onset) onset(value, final);
    else target[key] = value;
    if (final) commit();
  }
</script>

<div class="theme-toolbar prop" aria-label={label}>
  <span class="bar-label joined-control sq-4" {title}>{label}</span>
  {#if kind === "number"}
    <NumberField value={target[key]} {label} onchange={set} {...field} />
  {:else if kind === "vector"}
    {#each ["X", "Y", "Z"] as axis, i (axis)}
      <NumberField value={target[key][i]} label="{label} {axis}" onchange={(value, final) => { const next = [...target[key]]; next[i] = value; set(next, final); }} {...field} />
    {/each}
  {:else if kind === "color"}
    <ColorField value={target[key]} {label} onchange={set} />
  {:else if kind === "toggle"}
    <button class="theme-control toggle" class:active={target[key]} type="button" aria-pressed={target[key]} aria-label={label} onclick={() => set(!target[key])}>
      <iconify-icon icon={target[key] ? "mdi:toggle-switch" : "mdi:toggle-switch-off-outline"}></iconify-icon>{target[key] ? "On" : "Off"}
    </button>
  {:else if kind === "select"}
    <div class="bar-slot fill"><Dropdown {items} value={target[key]} ariaLabel={label} onchange={value => set(value)} /></div>
  {:else if kind === "text"}
    <label class="joined-control bar-input fill text"><input aria-label={label} value={target[key]} onchange={event => set(event.currentTarget.value)} spellcheck="false" /></label>
  {/if}
</div>

<style>
  .fill { flex: 1; min-width: var(--zero); }
  .toggle { flex: 1; min-width: var(--zero); justify-content: flex-start; padding: var(--zero) var(--text-inset); }
  .text input { text-align: left; font-family: var(--font-interface); }
</style>
