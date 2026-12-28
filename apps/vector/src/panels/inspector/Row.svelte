<!-- One row of cells. With `label`, the first cell names the row (two squares wide). `tall` makes the row a whole square high. -->
<script>
  /** @type {{label?: string, aria?: string, tall?: boolean, area?: boolean, children: import('svelte').Snippet}} */
  let {label = undefined, aria = label, tall = false, area = false, children} = $props();
</script>

<div class="ins-row joined-controls" class:tall class:area role="group" aria-label={aria}>
  {#if label}<span class="joined-control ins-cell ins-label">{label}</span>{/if}
  {@render children()}
</div>
