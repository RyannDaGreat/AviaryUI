<script>
  let { value = 0, size = 15 } = $props();
  const id = Math.random().toString(36).slice(2, 7);
</script>

<span class="stars" role="img" aria-label="{value.toFixed(1)} out of 5 stars">
  {#each [0, 1, 2, 3, 4] as i}
    {const f = $derived(Math.max(0, Math.min(1, value - i)))}
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <defs>
        <linearGradient id="{id}{i}"><stop offset="{f * 100}%" stop-color="#f5a623" /><stop offset="{f * 100}%" stop-color="#c9d3da" /></linearGradient>
      </defs>
      <path fill="url(#{id}{i})" d="M12 2.800l2.900 5.900 6.500.9-4.700 4.600 1.100 6.500L12 17.600 6.200 20.700l1.100-6.500L2.600 9.600l6.500-.9z" />
    </svg>
  {/each}
</span>
