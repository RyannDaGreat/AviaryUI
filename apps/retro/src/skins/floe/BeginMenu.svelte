<!--
  The Floe 95 / 98 Begin menu: a vertical banner with the system's name, rows with 32px icons, and submenus
  (os/ui/PopupMenu) for Programs, Documents, Settings and Find. Opens above the Begin button; keyboard: arrows,
  Right / Enter open a submenu, mnemonic letters, Escape closes. A press anywhere else closes it.
  Props: os, bottom (screen y the menu sits on), button (the Begin button, which toggles the menu itself),
         onclose(refocus), onshutdown (opens the Shut Down dialog)
-->
<script>
  import {tick} from "svelte";
  import PopupMenu from "../../os/ui/PopupMenu.svelte";
  import {mnemonic, nextItem, mnemonicIndex, closeOnOutsidePress} from "../shared/begin.js";
  import {programGroups, documentItems, showHelp, openRun} from "../shared/commands.js";

  let {os, bottom, button, onclose, onshutdown} = $props();

  const SUBMENU_DELAY = 250;  // ms of hover before a submenu opens, as in PopupMenu
  const SUB_OVERLAP = 3;      // px a submenu overlaps its row, as the period drew it (the submenu's own frame)

  const name = $derived(os.def.name.split(" "));
  const items = $derived([
    {label: "&Programs", icon: "folder", items: programGroups(os)},
    {label: "&Documents", icon: "documents", items: documentItems(os)},
    {label: "&Settings", icon: "settings", items: [
      {label: "&Control Panel", icon: "control", action: () => os.launch("control")},
      {label: "&Display", icon: "desktop", action: () => os.launch("control", {page: "display"})},
    ]},
    {label: "&Find", icon: "find", items: [{label: "&Files or Folders...", icon: "find", action: () => os.launch("explorer", {path: "/"})}]},
    {label: "&Help", icon: "help", action: () => showHelp(os)},
    {label: "&Run...", icon: "run", action: () => openRun(os)},
    {sep: true},
    {label: "Sh&ut Down...", icon: "shutdown", action: onshutdown},
  ]);

  let layer = $state(), menu = $state();
  let top = $state(0);
  let active = $state(-1), openSub = $state(-1);
  let subAt = $state({x: 0, y: 0, flipX: 0});
  let hoverTimer = null;

  $effect(() => {  // sit on the taskbar, focused for the keyboard
    tick().then(() => { if (menu) { top = bottom - menu.offsetHeight; menu.focus({preventScroll: true}); } });
  });
  $effect(() => closeOnOutsidePress(os, () => [layer, button], () => onclose(false)));
  $effect(() => () => clearTimeout(hoverTimer));

  /** Command. Opens row i's submenu beside it. */
  function showSub(i) {
    const row = menu.querySelector(`[data-index="${i}"]`);
    subAt = {x: menu.offsetLeft + menu.offsetWidth - SUB_OVERLAP, y: top + row.offsetTop - SUB_OVERLAP, flipX: menu.offsetLeft + SUB_OVERLAP};
    openSub = i;
  }

  /** Command. Runs row i: opens its submenu, or closes the menu and does its action. */
  function pick(i) {
    const item = items[i];
    if (!item || item.sep) return;
    if (item.items) return showSub(i);
    onclose(false);
    item.action();
  }

  /** Command. Hover: highlight the row; open or close a submenu after a short wait. */
  function hover(i) {
    active = i;
    clearTimeout(hoverTimer);
    hoverTimer = setTimeout(() => {
      if (!menu) return;
      if (items[i]?.items) showSub(i);
      else if (openSub >= 0) { openSub = -1; menu.focus({preventScroll: true}); }
    }, SUBMENU_DELAY);
  }

  /** Command. Keys while the Begin menu (not a submenu) has focus. */
  function keydown(event) {
    const keys = {
      ArrowDown: () => active = nextItem(items, active, 1),
      ArrowUp: () => active = nextItem(items, active < 0 ? 0 : active, -1),
      ArrowRight: () => items[active]?.items && showSub(active),
      Enter: () => pick(active),
      " ": () => pick(active),
      Escape: () => onclose(true),
    };
    if (keys[event.key]) { event.preventDefault(); event.stopPropagation(); return keys[event.key](); }
    const i = event.key.length === 1 ? mnemonicIndex(items, event.key) : -1;
    if (i >= 0) { event.preventDefault(); active = i; pick(i); }
  }
</script>

<div class="begin-layer" bind:this={layer}>
  <div class="begin-menu" role="menu" tabindex="-1" aria-label="Begin" bind:this={menu} style="top:{top}px" onkeydown={keydown}>
    <div class="begin-banner" aria-hidden="true"><span><b>{name[0]}</b>{name.slice(1).join(" ")}</span></div>
    <div class="begin-rows">
      {#each items as item, i}
        {#if item.sep}
          <div class="r-menu-sep" role="separator"></div>
        {:else}
          {const label = $derived(mnemonic(item.label))}
          <!-- svelte-ignore a11y_click_events_have_key_events (keys are handled once on the menu: arrows, Enter, letters) -->
          <div class={["begin-row", {active: i === active || i === openSub}]} role="menuitem" tabindex="-1" data-index={i}
            aria-haspopup={item.items ? "menu" : undefined} onpointerenter={() => hover(i)} onclick={() => pick(i)}>
            <img src={os.icon(item.icon, 32)} alt="" />
            <span class="begin-label">{label.before}<u>{label.key}</u>{label.after}</span>
            {#if item.items}<span class="begin-arrow" aria-hidden="true">▸</span>{/if}
          </div>
        {/if}
      {/each}
    </div>
  </div>
  {#if openSub >= 0}
    <PopupMenu {os} items={items[openSub]?.items ?? []} x={subAt.x} y={subAt.y} flipX={subAt.flipX} depth={1}
      onpick={() => onclose(false)} onback={() => { openSub = -1; menu.focus({preventScroll: true}); }} />
  {/if}
</div>

<style>
  .begin-layer { position: absolute; inset: 0; z-index: 70000; pointer-events: none; }
  .begin-layer > :global(*) { pointer-events: auto; }
  .begin-menu { position: absolute; left: var(--begin-x); display: flex; outline: none; }
  .begin-banner { position: relative; flex: none; width: var(--banner-w); overflow: hidden; }
  .begin-banner span { position: absolute; left: 0; bottom: var(--banner-pad); writing-mode: vertical-rl; transform: rotate(180deg); white-space: nowrap; }
  .begin-rows { display: flex; flex-direction: column; }
  .begin-row { display: flex; align-items: center; }
  .begin-row img { width: 32px; height: 32px; flex: none; image-rendering: pixelated; }
  .begin-label { flex: 1; white-space: nowrap; }
</style>
