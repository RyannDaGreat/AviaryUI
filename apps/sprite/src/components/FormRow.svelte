<!--
  One row of a dialog form: a framed bar holding a label of whole squares and then the row's controls (dropdowns,
  number fields, buttons), which the caller sizes in whole squares too (bar.css: .sq-1 ... .sq-8).
  Props: label (text), squares (label width in squares, default 3), children (the controls).
  Rows stack with shared lines (the kit overlaps stacked bars by one line).
-->
<script>
  let {label, squares = 3, children} = $props();
</script>

<div class="theme-toolbar framed" role="group" aria-label={label}>
  <span class="bar-label joined-control sq-{squares}">{label}</span>
  {@render children?.()}
  <div class="bar-fill"></div>
</div>
