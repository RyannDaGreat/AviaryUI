<script>
  /** Star rating: five stars filled to `value` (0..5, fractions shown), with an optional count. */
  let {value, count = null, size = "var(--font-size-normal)"} = $props();
  const STAR = "M10 1.5l2.6 5.6 6.1.7-4.5 4.2 1.2 6L10 15l-5.4 3 1.2-6L1.3 7.8l6.1-.7z";  // a 20-unit star
  const id = $props.id();  // unique gradient ids per instance
</script>

<span class="stars" style:--star={size} role="img" aria-label="{value.toFixed(1)} out of 5 stars{count !== null ? `, ${count} reviews` : ""}">
  {#each [0, 1, 2, 3, 4] as i}
    {@const fill = Math.max(0, Math.min(1, value - i))}
    <svg viewBox="0 0 20 20" aria-hidden="true">
      <defs><linearGradient id="{id}-{i}"><stop offset={fill} stop-color="var(--star-on)" /><stop offset={fill} stop-color="var(--star-off)" /></linearGradient></defs>
      <path d={STAR} fill="url(#{id}-{i})" />
    </svg>
  {/each}
  {#if count !== null}<span class="count">({count})</span>{/if}
</span>

<style>
  .stars { --star-on: var(--warn); --star-off: var(--line); display: inline-flex; align-items: center; gap: var(--star-gap); }
  svg { width: var(--star); height: var(--star); }
  .count { margin-left: var(--space-small); color: var(--muted); font-size: var(--font-size-small); font-family: var(--font-code); letter-spacing: normal; }
</style>
