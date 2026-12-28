<script>
  /**
   * An app menu (File, Edit, Effect…): the kit Dropdown in menu mode. Each item runs its command; a row shows an icon,
   * the name and the shortcut. `width` is the trigger's squares (or `fill` takes the free space of the bar), `squares` the menu's.
   */
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  /** @type {{label: string, items: {value: string, label: string, icon?: string, keys?: string, disabled?: boolean, group?: boolean, run: () => void}[], width?: number, squares?: number, icon?: string}} */
  let {label, items, width = 2, squares = 8, icon = undefined, fill = false} = $props();
  let open = $state(false);
</script>

<div class={fill ? "bar-slot bar-fill" : `bar-slot sq-${width}`}>
  <Dropdown {items} menu {squares} bind:open ariaLabel={label} onchange={value => items.find(item => item.value === value)?.run()}>
    {#snippet trigger()}<span class="menu-trigger" class:fill>{#if icon}<iconify-icon {icon}></iconify-icon>{:else}{label}{/if}{#if fill}<iconify-icon icon="mdi:chevron-down"></iconify-icon>{/if}</span>{/snippet}
    {#snippet item(it)}
      <span class="menu-row">
        <iconify-icon class="menu-icon" icon={it.icon ?? "mdi:circle-small"} class:blank={!it.icon}></iconify-icon>
        <span class="menu-name">{it.label}</span>
        {#if it.keys}<kbd>{it.keys}</kbd>{/if}
      </span>
    {/snippet}
  </Dropdown>
</div>

<style>
  .menu-trigger { width: var(--full); text-align: center; font-family: var(--font-label); text-transform: uppercase; font-size: var(--font-size-small); letter-spacing: var(--letter-spacing); display: flex; justify-content: center; }
  .menu-trigger.fill { justify-content: space-between; }
  .menu-trigger iconify-icon { transform: scale(var(--button-icon-scale)); }
  .menu-row { display: flex; align-items: center; gap: var(--space-small); height: var(--full); }
  .menu-icon { flex: none; color: var(--muted); }
  .menu-icon.blank { visibility: hidden; }  /* rows without an icon keep the name column */
  .menu-name { flex: 1; min-width: var(--zero); overflow: hidden; text-overflow: ellipsis; }
  kbd { font-family: var(--font-code); font-size: var(--font-size-small); color: var(--muted); }
  :global(.dd-active) .menu-icon, :global(.dd-active) kbd { color: inherit; }
</style>
