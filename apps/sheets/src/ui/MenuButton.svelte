<!--
  MenuButton: a bar button that opens a list of commands (File, Edit...). The shared Dropdown does the work: the menu hangs
  from the button, its left edge on the button's (or its right edge, align "end"), as many squares wide as `menuSquares`.
  Rows with `heading` are quiet group labels; `hint` is a shortcut shown at the row's end.
-->
<script>
  import Dropdown from "../aviary/svelte/Dropdown.svelte";

  /**
   * label: the button's text and accessible name. squares: how many squares wide the button is (1 to 8). menuSquares: width of the menu.
   * items: [{value, label, icon?, hint?, disabled?, heading?}]. onpick(value): a row was chosen. align: "start" or "end". icon: show this icon instead of the label text (an icon button).
   */
  let {label, squares = 3, menuSquares = 6, items, onpick, align = "start", icon = undefined, bar = true} = $props();
  let chosen = $state(undefined);
  let open = $state(false);
</script>

<div class={["menu-button", `sq-${squares}`, {"bar-slot": bar, end: align === "end"}]} style:--menu-squares={menuSquares}>
  <Dropdown {items} bind:value={chosen} bind:open ariaLabel={label} onchange={value => { onpick(value); chosen = undefined; }}>
    {#snippet trigger()}
      {#if icon}<iconify-icon {icon}></iconify-icon>{:else}<span class="dd-trigger-label name">{label}</span>{/if}
    {/snippet}
    {#snippet item(it)}
      {#if it.heading}
        <span class="heading">{it.label}</span>
      {:else}
        <span class="row">{#if it.icon}<iconify-icon icon={it.icon}></iconify-icon>{/if}<span class="text">{it.label}</span>{#if it.hint}<span class="hint">{it.hint}</span>{/if}</span>
      {/if}
    {/snippet}
  </Dropdown>
</div>

<style>
  .menu-button :global(.dd) { --dd-row-height: calc(var(--toolbar-height) / 2); --dd-menu-max-height: 90vh; --dd-padding: var(--zero) var(--text-inset); }
  .menu-button :global(.dd-trigger) { justify-content: center; }
  .menu-button :global(.dd-menu) { width: calc(var(--menu-squares) * var(--toolbar-step) + var(--line-width)); right: auto; z-index: var(--overlay-z-index); }
  .menu-button.end :global(.dd-menu) { left: auto; right: calc(-1 * var(--line-width)); }
  .menu-button :global(.dd-item) { scroll-snap-align: none; }
  .menu-button :global(.dd-list) { scroll-snap-type: none; }
  .name { flex: none; text-transform: uppercase; font-size: var(--font-size-small); font-family: var(--font-label); letter-spacing: var(--letter-spacing); }
  .row { display: flex; align-items: center; gap: var(--space-small); height: var(--full); }
  .row iconify-icon { flex: none; color: var(--muted); }
  .text { flex: 1; overflow: hidden; text-overflow: ellipsis; }
  .hint { color: var(--muted); font-size: var(--font-size-small); }
  .heading { display: flex; align-items: center; height: var(--full); color: var(--muted); font-size: var(--font-size-small); text-transform: uppercase; letter-spacing: var(--letter-spacing); font-family: var(--font-label); }
  :global(.dd-item.dd-active) .row iconify-icon, :global(.dd-item.dd-active) .hint { color: inherit; }
</style>
