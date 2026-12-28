<!--
  PickField: one inspector row for references picked in the 3D view (edges, faces): the label, how many are picked,
  a Pick toggle (the view picks into this field while it is on) and Clear.
-->
<script>
  let {label, count, noun, picking, ontoggle, onclear} = $props();
</script>

<div class="theme-toolbar framed field-row">
  <span class="bar-label joined-control sq-4">{label}</span>
  <span class="joined-control bar-readout pick-count" class:empty={!count} role="status">{count} {noun}{count === 1 ? "" : "s"}</span>
  <button class="icon-button theme-control" class:active={picking} type="button" aria-pressed={picking} aria-label={picking ? "Stop picking" : `Pick ${noun}s`} onclick={ontoggle}><iconify-icon icon="mdi:cursor-default-click-outline"></iconify-icon></button>
  <button class="icon-button theme-control" type="button" aria-label={`Clear ${noun}s`} disabled={!count} onclick={onclear}><iconify-icon icon="mdi:close"></iconify-icon></button>
</div>

<style>
  .pick-count { flex: 1; justify-content: flex-start; min-width: var(--zero); }
  .pick-count.empty { color: var(--color-error); }  /* nothing picked: the feature cannot build yet */
</style>
