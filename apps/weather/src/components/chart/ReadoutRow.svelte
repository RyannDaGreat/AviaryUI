<script>
  /**
   * One readout or legend entry: a key that mirrors the mark (a line, a thin line, a bar, a band, or nothing), the value
   * (leading, strong) and the series name (secondary). The value and name wear text tokens; only the key wears the colour.
   */
  let {value = null, name, key = "line", color = null} = $props();
</script>

<span class="entry">
  <span class="key {key}" style:--key-color={color} aria-hidden="true"></span>
  {#if value != null}<span class="value">{value}</span>{/if}
  <span class="name">{name}</span>
</span>

<style>
  .entry { display: inline-flex; align-items: center; gap: var(--space-small); white-space: nowrap; line-height: var(--chart-readout-row); }
  .key { flex: none; width: var(--chart-key-width); }
  .key.line { height: var(--chart-line-data); background: var(--key-color); }
  .key.thin { height: var(--chart-line-thin); background: var(--key-color); }
  .key.bar { height: var(--chart-key-height); background: var(--key-color); }
  .key.band { height: var(--chart-key-height); background: color-mix(in srgb, var(--key-color) calc(var(--chart-wash-strong) * 100%), transparent); border-top: var(--chart-line-thin) solid var(--key-color); }
  .value { color: var(--text); font-variant-numeric: tabular-nums; letter-spacing: normal; }
  .name { color: var(--muted); font-size: var(--font-size-small); letter-spacing: normal; }
</style>
