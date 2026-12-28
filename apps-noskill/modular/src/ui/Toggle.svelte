<script>
  let { def, value, onchange, oncommit = () => {} } = $props();
  function toggle() { onchange(value ? 0 : 1); oncommit(); }
</script>

<button class={['toggle', (!!value) && 'on']} onclick={toggle} aria-pressed={!!value} title={def.label}>
  <span class="led"></span><span class="tl">{def.label}</span>
</button>
