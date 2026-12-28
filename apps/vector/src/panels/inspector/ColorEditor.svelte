<!-- One colour: a row with the colour chip (opens the picker below it), the hex text and the opacity in percent. -->
<script>
  import ColorPicker from "./ColorPicker.svelte";
  import HexField from "./HexField.svelte";
  import NumberField from "./NumberField.svelte";
  import {withAlpha} from "../../doc/color.js";

  /** @type {{color: string, alpha: number, mixed?: boolean, noAlpha?: boolean, label: string, onchange: (next: {color: string, alpha: number}, continuous: boolean) => void}} */
  let {color, alpha = 1, mixed = false, noAlpha = false, label, onchange} = $props();
  const PERCENT = 100;
  let open = $state(false);
</script>

<div class="ins-row joined-controls" role="group" aria-label={label}>
  <button class="theme-control ins-cell ins-square ins-chip" class:mixed type="button" aria-expanded={open} aria-label="{label} picker" title="Colour picker" style:--chip={withAlpha(color, alpha)} onclick={() => { open = !open; }}>
    {#if mixed}<iconify-icon icon="mdi:dots-horizontal"></iconify-icon>{/if}
  </button>
  <HexField {color} {mixed} ariaLabel="{label} hex" onchange={next => onchange({color: next.color, alpha: next.alpha ?? alpha}, false)} />
  {#if !noAlpha}
  <!-- Opacity is a fraction of full: 0..100 % is what the field means, not a restriction. -->
  <NumberField label="A" ariaLabel="{label} opacity" suffix="%" value={mixed ? undefined : Math.round(alpha * PERCENT)} min={0} max={PERCENT} onchange={v => onchange({color, alpha: v / PERCENT}, true)} />
  {/if}
</div>
{#if open}
  <ColorPicker {color} {alpha} {noAlpha} onchange={next => onchange(next, true)} />
{/if}
