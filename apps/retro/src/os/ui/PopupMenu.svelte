<!--
  A period popup menu (context menus, menu-bar menus, Begin-menu submenus). Items follow menus.js.
  Placed at (x, y) in screen pixels; if it would leave the screen it opens to the left of / above that point instead,
  as the period systems did. Submenus open on hover or the Right key. "&" in a label underlines the next letter
  (taskbar skins only).
  Props: os, items, x, y, minWidth, onpick (called after an item's action), depth (submenu level), onback (Left key in a submenu)
-->
<script>
  import {tick, onDestroy, untrack} from "svelte";
  import {shortcutLabel} from "../menus.js";
  import Self from "./PopupMenu.svelte";

  let {os, items, x, y, minWidth = 0, onpick, depth = 0, onback = null, flipX = 0} = $props();

  const SUBMENU_DELAY = 250;  // ms of hover before a submenu opens, so passing over an item does not flash it

  let menu = $state();
  let pos = $state({x: 0, y: 0});
  let active = $state(-1);
  let openSub = $state(-1);
  let subAt = $state({x: 0, y: 0, flipX: 0});
  let hoverTimer = null;

  /**
   * Pure function. Splits a label at its "&" mnemonic.
   *
   * Examples:
   *   mnemonic("&File")   // {before: "", key: "F", after: "ile"}
   *   mnemonic("Save &As") // {before: "Save ", key: "A", after: "s"}
   *   mnemonic("Plain")   // {before: "Plain", key: "", after: ""}
   */
  function mnemonic(label) {
    const at = label.indexOf("&");
    if (at < 0) return {before: label, key: "", after: ""};
    return {before: label.slice(0, at), key: label[at + 1] ?? "", after: label.slice(at + 2)};
  }

  $effect(() => {  // place inside the screen: flip left / up instead of running off the edge
    x; y; items;
    tick().then(() => {
      if (!menu) return;
      const {w, h} = os.screenSize, mw = menu.offsetWidth, mh = menu.offsetHeight;
      pos = {x: x + mw > w ? Math.max(0, (flipX || x) - mw) : x, y: y + mh > h ? Math.max(0, h - mh) : y};
      menu.focus({preventScroll: true});
    });
  });

  /** Command. Opens the submenu of item i beside it. */
  function showSub(i) {
    const row = menu.querySelectorAll(":scope > .r-menu-item")[rowIndex(i)];
    subAt = {x: pos.x + menu.offsetWidth - 3, y: pos.y + row.offsetTop - 3, flipX: pos.x + 3};
    openSub = i;
  }

  /** Pure function. Index among rendered rows (separators are not rows) of item i. */
  function rowIndex(i) { return items.slice(0, i).filter(item => !item.sep).length; }

  /** Command. Runs an item: opens its submenu, or does its action and closes the menu. */
  function pick(i) {
    const item = items[i];
    if (!item || item.sep || item.disabled) return;
    if (item.items) return showSub(i);
    const action = item.action;  // read before closing: closing destroys this menu and its props
    clearTimeout(hoverTimer);
    onpick?.();
    action?.();
  }

  onDestroy(() => clearTimeout(hoverTimer));  // a late hover timer must not touch a closed menu

  $effect.pre(() => {  // new items (a Begin menu reuses this menu for another row): drop the old highlight and submenu
    items;
    untrack(() => { clearTimeout(hoverTimer); active = -1; openSub = -1; });
  });

  /** Command. Hover: highlight, and open (or close) a submenu after a short wait. */
  function hover(i) {
    active = i;
    clearTimeout(hoverTimer);
    hoverTimer = setTimeout(() => {
      if (items[i]?.items && !items[i].disabled) showSub(i);
      else if (openSub >= 0) { openSub = -1; menu.focus({preventScroll: true}); }
    }, SUBMENU_DELAY);
  }

  /** Pure function. Next selectable index from `from` in direction `step`, wrapping; -1 if none. */
  function nextIndex(from, step) {
    for (let n = 1; n <= items.length; n++) {
      const i = ((from + step * n) % items.length + items.length) % items.length;
      if (!items[i].sep && !items[i].disabled) return i;
    }
    return -1;
  }

  /** Command. Keyboard: arrows move, Right/Enter open, Left/Escape go back. */
  function keydown(event) {
    if (openSub >= 0) return;  // the submenu has focus and handles keys
    const keys = {
      ArrowDown: () => active = nextIndex(active, 1),
      ArrowUp: () => active = nextIndex(active < 0 ? 0 : active, -1),
      ArrowRight: () => items[active]?.items && showSub(active),
      ArrowLeft: () => onback?.(),
      Enter: () => pick(active),
      " ": () => pick(active),
      Escape: () => depth ? onback?.() : os.closeMenu(),
    };
    if (keys[event.key]) { event.preventDefault(); event.stopPropagation(); keys[event.key](); }
  }
</script>

<div class={["r-menu", {sub: depth > 0}]} role="menu" tabindex="-1" bind:this={menu} onkeydown={keydown}
  style="left:{pos.x}px;top:{pos.y}px;min-width:{minWidth}px" onpointerleave={() => { if (openSub < 0) active = -1; }}>
  {#each items as item, i}
    {#if item.sep}
      <div class="r-menu-sep" role="separator"></div>
    {:else}
      {const label = $derived(mnemonic(item.label))}
      <!-- svelte-ignore a11y_click_events_have_key_events (keys are handled once on the menu: arrows, Enter, Escape) -->
      <div class={["r-menu-item", {active: i === active || i === openSub, disabled: item.disabled, "has-sub": !!item.items}]}
        role={item.checked === undefined ? "menuitem" : item.radio ? "menuitemradio" : "menuitemcheckbox"} tabindex="-1" aria-disabled={item.disabled || undefined} aria-haspopup={item.items ? "menu" : undefined}
        aria-checked={item.checked ?? undefined} onpointerenter={() => hover(i)} onclick={() => pick(i)}>
        <span class="r-menu-check">{item.checked ? (item.radio ? "●" : "✓") : ""}</span>
        {#if item.icon}<img class="r-menu-icon" src={os.icon(item.icon, 16)} alt="" />{/if}
        <span class="r-menu-label">{label.before}{#if label.key}{#if os.skin === "pebble"}{label.key}{:else}<u>{label.key}</u>{/if}{/if}{label.after}</span>
        <span class="r-menu-shortcut">{item.shortcut ? shortcutLabel(item.shortcut, os.skin) : ""}</span>
        <span class="r-menu-arrow">{item.items ? "▸" : ""}</span>
      </div>
    {/if}
  {/each}
</div>
{#if openSub >= 0 && items[openSub]?.items}
  <Self {os} items={items[openSub].items} x={subAt.x} y={subAt.y} flipX={subAt.flipX} {onpick} depth={depth + 1}
    onback={() => { openSub = -1; menu.focus({preventScroll: true}); }} />
{/if}
