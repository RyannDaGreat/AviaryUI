<script>
  /**
   * The settings of an effect, a generator or an export format: one bar per parameter, described by EffectParam records
   * (types.js). A number is a label, a slider and a typed field; a choice is a label and a dropdown; a switch is one
   * full-width button. `onchange(key, value)` fires for every edit (a slider drag fires `oninput` live, `onchange` at the end).
   */
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import Slider from "./Slider.svelte";
  import {isLog, decimals} from "./pure.js";
  /** @type {{params: import('../audio/types.js').EffectParam[], values: object, onchange: (key: string, value: any) => void, oninput?: (key: string, value: any) => void}} */
  let {params, values, onchange, oninput = () => {}} = $props();
  /** Pure function. A value as the typed field shows it. @example show(0.25, {step: 0.01}) // "0.25" */
  const show = (value, param) => Number(value).toFixed(decimals(param.step));
  /** Command. Reads a typed number and reports it as typed: the ranges are slider ranges, a typed value may go past them. */
  function typed(param, event) {
    const number = Number(event.currentTarget.value);
    if (Number.isNaN(number)) { event.currentTarget.value = show(values[param.key], param); return; }
    onchange(param.key, number);
  }
</script>

{#each params as param (param.key)}
  <div class="theme-toolbar" role="group" aria-label={param.label}>
    {#if param.type === "bool"}
      <button class="theme-control toggle bar-fill" type="button" aria-pressed={values[param.key]} onclick={() => onchange(param.key, !values[param.key])}>
        <span>{param.label}</span>
        <iconify-icon icon={values[param.key] ? "mdi:checkbox-marked-outline" : "mdi:checkbox-blank-outline"}></iconify-icon>
      </button>
    {:else if param.type === "select"}
      <span class="joined-control bar-label sq-4" title={param.label}>{param.label}</span>
      <div class="bar-slot bar-fill"><Dropdown items={param.options} value={values[param.key]} ariaLabel={param.label} onchange={value => onchange(param.key, value)} /></div>
    {:else}
      <span class="joined-control bar-label sq-4" title={param.label}>{param.label}</span>
      <Slider label={param.label} value={values[param.key]} min={param.min} max={param.max} step={param.step} log={isLog(param)} origin={param.min < 0 ? 0 : param.min} reset={param.default}
        oninput={value => oninput(param.key, value)} onchange={value => onchange(param.key, value)} />
      <label class="joined-control bar-input sq-3"><input type="number" step={param.step} value={show(values[param.key], param)} aria-label="{param.label} value" onchange={event => typed(param, event)} onkeydown={event => event.stopPropagation()} /><span>{param.unit ?? ""}</span></label>
    {/if}
  </div>
{/each}

<style>
  .bar-label { overflow: hidden; text-overflow: ellipsis; justify-content: flex-start; }
  .toggle { justify-content: space-between; }
  .toggle span { overflow: hidden; text-overflow: ellipsis; }
  .toggle iconify-icon { flex: none; color: var(--accent); }
  .bar-input span { min-width: var(--space-large); }
</style>
