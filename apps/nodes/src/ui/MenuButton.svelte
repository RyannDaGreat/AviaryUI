<!--
  MenuButton: a bar button that opens a list of actions (File, Edit, Demos). Built on the kit Dropdown, so the menu is
  attached to its trigger, closes one way and works from the keyboard. The menu is as wide as the trigger plus `extra`
  whole squares (to the right, or to the left with side="left"), so long labels and key caps fit. Picking a row calls
  onpick(value); the button never keeps a selected row.
-->
<script>
  import {ChevronDown} from "lucide-svelte";
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import KeyCombo from "../aviary/svelte/KeyCombo.svelte";

  /** @type {{label?: string, icon?: string, items: Array<{value: string, label: string, keys?: string[], disabled?: boolean, icon?: string}>, onpick: (value: string) => void, extra?: number, side?: "left"|"right", ariaLabel: string}} */
  let {label = "", icon = "", items, onpick, extra = 0, side = "right", ariaLabel} = $props();
  let chosen = $state();
</script>

<div class="menu-button" class:left={side === "left"} style:--extra={extra}>
  <Dropdown {items} bind:value={chosen} {ariaLabel} onchange={value => { onpick(value); chosen = undefined; }}>
    {#snippet trigger()}
      {#if icon}<iconify-icon {icon}></iconify-icon>{/if}
      {#if label}<span class="menu-label">{label}</span><ChevronDown class="dd-caret" size={14} aria-hidden="true" />{/if}
    {/snippet}
    {#snippet item(it)}
      <span class="menu-row">
        <span class="menu-icon">{#if it.icon}<iconify-icon icon={it.icon}></iconify-icon>{/if}</span>
        <span class="menu-text">{it.label}</span>
        {#if it.keys}<KeyCombo keys={it.keys} />{/if}
      </span>
    {/snippet}
  </Dropdown>
</div>

<style>
  .menu-button { display: contents; }
  .menu-button :global(.dd-trigger) { justify-content: center; }
  .menu-button :global(.dd-trigger:has(.menu-label)) { justify-content: space-between; }
  .menu-label { font-family: var(--font-label); font-size: var(--font-size-small); text-transform: uppercase; letter-spacing: var(--letter-spacing); }
  :global(:root body) .menu-button :global(.dd-menu) { right: calc(-1 * var(--extra) * var(--toolbar-step)); }
  :global(:root body) .menu-button.left :global(.dd-menu) { right: var(--zero); left: calc(-1 * var(--extra) * var(--toolbar-step)); }
  .menu-row { display: flex; align-items: center; height: var(--full); gap: var(--space-small); }
  .menu-icon { flex: none; width: var(--icon-size); display: grid; place-items: center; color: var(--muted); }
  .menu-text { flex: 1; min-width: var(--zero); overflow: hidden; text-overflow: ellipsis; }
</style>
