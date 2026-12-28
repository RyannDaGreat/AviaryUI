<script>
  /** Quantity: minus, the number, plus, as joined bar controls (1 + 2 + 1 squares). max: units available (null: no cap). */
  let {value, onchange, max = null, min = 1, label = "Quantity"} = $props();
  /** Command. Report a new quantity within min..max; returns the quantity reported. */
  // The typed field is rewritten with the clamped number: when the quantity itself does not change, Svelte would leave the typed text in the box.
  const set = next => { const clamped = Math.max(min, max === null ? next : Math.min(max, next)); onchange(clamped); return clamped; };
</script>

<div class="stepper" role="group" aria-label={label}>
  <button class="theme-control icon-button" type="button" aria-label="Fewer" disabled={value <= min} onclick={() => set(value - 1)}><iconify-icon icon="mdi:minus"></iconify-icon></button>
  <input class="theme-control sq-2 mono" type="number" inputmode="numeric" {min} max={max ?? undefined} aria-label={label} value={value}
    onchange={event => { const next = Math.round(Number(event.currentTarget.value)); event.currentTarget.value = Number.isFinite(next) ? set(next) : value;  }} />
  <button class="theme-control icon-button" type="button" aria-label="More" disabled={max !== null && value >= max} onclick={() => set(value + 1)}><iconify-icon icon="mdi:plus"></iconify-icon></button>
</div>

<style>
  .stepper { display: flex; height: var(--full); }
  input { text-align: center; background: var(--panel); color: var(--text); padding: var(--zero); -moz-appearance: textfield; appearance: textfield; }
  input::-webkit-inner-spin-button, input::-webkit-outer-spin-button { -webkit-appearance: none; margin: var(--zero); }
</style>
