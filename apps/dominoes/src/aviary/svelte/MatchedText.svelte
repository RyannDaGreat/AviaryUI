<script>
  let {runs} = $props();
</script>

{#each runs as run}{#if run.matched}<strong class="search-match">{run.text}</strong>{:else}{run.text}{/if}{/each}

<style>
  .search-match { color: inherit; font-weight: var(--weight-bold); text-decoration: underline; text-underline-offset: var(--search-underline-offset); }
</style>
