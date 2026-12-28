<!--
  Menu: a bar button that opens a list of commands (kit Dropdown). Each row is a registry command: label, a check when
  the command is a toggle that is on, and its shortcut. A row with `header` is a muted group heading (not selectable).
  The menu is wider than its trigger but shares the trigger's left edge. <Menu label="File" items={["file.new", {header: "Export"}, ...]} />
-->
<script>
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import {registry, shortcutText, currentContext} from "../commands/registry.js";

  let {label, items, width = 10, squares = 2, icon = null, up = false} = $props();  // icon: an icon-only trigger (one square), up: the list opens above
  let value = $state(), open = $state(false);
  let context = $derived(currentContext());
  let rows = $derived(open ? items.map((item, at) => {
    if (typeof item !== "string") return {value: `header:${at}`, label: item.header, header: true, disabled: true};
    const command = registry.get(item);
    return {value: item, label: command.label, keys: command.keys ?? command.displayKeys, icon: command.icon, on: command.state?.(context) === true, disabled: !registry.available(item, context)};
  }) : []);

  /** Command. Run the chosen command; the menu keeps no selection afterwards. */
  function choose(id) {
    value = undefined;
    registry.run(id, currentContext());
  }
</script>

<div class="menu sq-{squares}" style:--menu-width="calc({width} * var(--toolbar-step) + var(--line-width))">
  <Dropdown {up} items={rows} bind:value bind:open ariaLabel={label} onchange={choose}>
    {#snippet trigger()}{#if icon}<iconify-icon icon={icon}></iconify-icon>{:else}<span class="menu-label">{label}</span>{/if}{/snippet}
    {#snippet item(row)}
      {#if row.header}<span class="heading">{row.label}</span>
      {:else}<span class="row"><iconify-icon class="check" class:shown={row.on} icon="mdi:check"></iconify-icon><span class="text">{row.label}</span><span class="keys">{shortcutText(row.keys)}</span></span>{/if}
    {/snippet}
  </Dropdown>
</div>

<style>
  .menu { display: flex; height: var(--full); }
  .menu :global(.dd) { --dd-menu-max-height: calc(40 * var(--menu-row-height)); width: var(--full); height: var(--full); }
  .menu :global(.dd-trigger) { justify-content: center; font-family: var(--font-label); text-transform: uppercase; font-size: var(--font-size-small); }
  .menu :global(.dd-menu) { right: auto; width: var(--menu-width); }
  .menu :global(.dd-item) { padding: var(--zero); }
  .menu :global(.dd-item.dd-disabled) { opacity: 1; }
  .menu :global(.dd-item.dd-disabled .row) { color: var(--muted); opacity: var(--disabled-ink); }
  .row { display: flex; align-items: center; gap: var(--space-small); height: var(--full); padding: var(--zero) var(--space-small); }
  .check { visibility: hidden; flex: none; width: var(--icon-size); }
  .check.shown { visibility: visible; }
  .text { flex: 1; min-width: var(--zero); overflow: hidden; text-overflow: ellipsis; }
  .keys { flex: none; color: var(--muted); font-size: var(--font-size-small); }
  :global(.dd-item.dd-selected) .keys, :global(.dd-item.dd-active) .keys { color: inherit; }
  .heading { display: block; padding: var(--zero) var(--space-small); color: var(--muted); font-size: var(--font-size-small); text-transform: uppercase; letter-spacing: var(--letter-spacing); }
</style>
