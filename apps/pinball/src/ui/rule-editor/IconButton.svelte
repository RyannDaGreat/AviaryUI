<!--
  IconButton: a one-square bar button with an icon. `icon` must be a literal "mdi:..." string at the call site
  (the build bundles only the icons it finds in the source). `label` names it for screen readers; `tip` is its 1-3 word tooltip.
-->
<script>
  let {icon, label, tip, disabled = false, onclick} = $props();
</script>

<button class="icon-button theme-control" type="button" aria-label={label} title={tip} {disabled} {onclick}><iconify-icon {icon}></iconify-icon></button>
