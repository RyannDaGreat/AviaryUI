<!--
  GroupBar: a heading bar that names the group of rows below it. Optional `actions` snippet puts buttons at its end.
-->
<script>
  let {title, actions} = $props();
</script>

<div class="theme-toolbar group-bar" role="heading" aria-level="3">
  <span class="bar-label">{title}</span>
  <div class="bar-fill"></div>
  {@render actions?.()}
</div>
