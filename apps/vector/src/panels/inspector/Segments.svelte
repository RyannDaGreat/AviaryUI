<!-- A strip of toggle buttons, one pressed: text segments share the row, icon segments are squares. Renders cells for a Row. -->
<script>
  /**
   * @type {{items: {value: any, label?: string, icon?: string, name?: string}[], value: any, onpick: (value: any) => void, disabled?: boolean}}
   * An item with an `icon` and no `label` is an icon square; `name` is its tooltip and accessible name (one to three words).
   */
  let {items, value, onpick, disabled = false} = $props();
</script>

{#each items as item (item.value)}
  <button class="theme-control ins-cell" class:ins-square={item.icon && !item.label} type="button" {disabled} aria-pressed={value === item.value}
    aria-label={item.name ?? item.label} title={item.icon && !item.label ? item.name : undefined} onclick={() => onpick(item.value)}>
    {#if item.icon}<iconify-icon icon={item.icon}></iconify-icon>{/if}{#if item.label}<span>{item.label}</span>{/if}
  </button>
{/each}
