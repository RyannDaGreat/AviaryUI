<!--
  The Floe XB Begin menu: a top band with the user's picture and name, a white left column (pinned programs, then
  more programs, then All Programs ▸ with the group submenus), a light-blue right column (places, Control Panel,
  Help, Run...) and a bottom band with Log Off and Turn Off Computer. Keyboard: arrows walk both columns, Right /
  Enter open All Programs, Escape closes. A press anywhere else closes it.
  Props: os, bottom (screen y the menu sits on), button (the Begin button), onclose(refocus), onlogoff, onturnoff
-->
<script>
  import {tick} from "svelte";
  import PopupMenu from "../../os/ui/PopupMenu.svelte";
  import {nextItem, closeOnOutsidePress} from "../shared/begin.js";
  import {programGroups, showHelp, openRun} from "../shared/commands.js";

  let {os, bottom, button, onclose, onlogoff, onturnoff} = $props();

  const SUBMENU_DELAY = 250;  // ms of hover before All Programs opens, as in PopupMenu
  const SUB_OVERLAP = 2;      // px the All Programs menu overlaps its row
  const PINNED = [["navigator", "Browse the Web"], ["jotter", "Write notes and letters"]];
  const MORE = ["calc", "doodle", "player", "toboggan", "patience", "prompt"];

  /** Query. A left-column program row. */
  function programRow(id, sub = null) {
    return {col: "left", label: os.appName(id), sub, icon: os.apps.find(app => app.id === id)?.icon, bold: !!sub, action: () => os.launch(id)};
  }

  /** Query. A right-column place row (opens Explorer at a folder). */
  function placeRow(label, icon, path) {
    return {col: "right", label, icon, bold: true, action: () => os.launch("explorer", {path})};
  }

  const items = $derived([
    ...PINNED.filter(([id]) => os.apps.some(app => app.id === id)).map(([id, sub]) => programRow(id, sub)),
    {col: "left", sep: true},
    ...MORE.filter(id => os.apps.some(app => app.id === id)).map(id => programRow(id)),
    {col: "left", sep: true, spacer: true},
    {col: "left", label: "All Programs", icon: null, bold: true, all: true, items: programGroups(os)},
    placeRow("My Documents", "documents", "/Documents"),
    placeRow("My Pictures", "doc-image", "/Pictures"),
    placeRow("My Music", "doc-tune", "/Music"),
    placeRow("My Machine", "computer", "/"),
    {col: "right", sep: true},
    {col: "right", label: "Control Panel", icon: "control", action: () => os.launch("control")},
    {col: "right", sep: true},
    {col: "right", label: "Help and Support", icon: "help", action: () => showHelp(os)},
    {col: "right", label: "Run...", icon: "run", action: () => openRun(os)},
  ]);
  const indexed = $derived(items.map((item, i) => ({...item, i})));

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

  /** Command. Opens the All Programs menu beside its row. */
  function showSub(i) {
    const row = menu.querySelector(`[data-index="${i}"]`), box = os.rectOf(row);
    subAt = {x: box.x + box.w - SUB_OVERLAP, y: box.y, flipX: box.x};
    openSub = i;
  }

  /** Command. Runs item i: opens All Programs, or closes the menu and does its action. */
  function pick(i) {
    const item = items[i];
    if (!item || item.sep) return;
    if (item.items) return showSub(i);
    onclose(false);
    item.action();
  }

  /** Command. Hover: highlight the row; open or close All Programs after a short wait. */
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
      ArrowRight: () => items[active]?.items ? showSub(active) : (active = items.findIndex(item => item.col === "right" && !item.sep)),
      ArrowLeft: () => (active = items.findIndex(item => item.col === "left" && !item.sep)),
      Enter: () => pick(active),
      " ": () => pick(active),
      Escape: () => onclose(true),
    };
    if (keys[event.key]) { event.preventDefault(); event.stopPropagation(); keys[event.key](); }
  }

  /** Command. A bottom-band button: closes the menu, then asks. */
  function band(then) { onclose(false); then(); }
</script>

{#snippet row(item)}
  {#if item.sep}
    <div class={["xb-sep", {spacer: item.spacer}]} role="separator"></div>
  {:else}
    <!-- svelte-ignore a11y_click_events_have_key_events (keys are handled once on the menu: arrows, Enter) -->
    <div class={["xb-row", {active: item.i === active || item.i === openSub, bold: item.bold, all: item.all, big: item.col === "left" && !item.all}]}
      role="menuitem" tabindex="-1" data-index={item.i} aria-haspopup={item.items ? "menu" : undefined}
      onpointerenter={() => hover(item.i)} onclick={() => pick(item.i)}>
      {#if item.icon}<img src={os.icon(item.icon, 32)} alt="" />{/if}
      <span class="xb-text"><span>{item.label}</span>{#if item.sub}<small>{item.sub}</small>{/if}</span>
      {#if item.all}<span class="xb-all-arrow" aria-hidden="true"></span>{/if}
    </div>
  {/if}
{/snippet}

<div class="begin-layer" bind:this={layer}>
  <div class="xb-begin" role="menu" tabindex="-1" aria-label="Begin" bind:this={menu} style="top:{top}px" onkeydown={keydown}>
    <div class="xb-top">
      <span class="xb-pic"><img src={os.icon("user", 48)} alt="" /></span>
      <b>{os.settings.user}</b>
    </div>
    <div class="xb-cols">
      <div class="xb-left">{#each indexed.filter(item => item.col === "left") as item}{@render row(item)}{/each}</div>
      <div class="xb-right">{#each indexed.filter(item => item.col === "right") as item}{@render row(item)}{/each}</div>
    </div>
    <div class="xb-bottom">
      <button type="button" class="xb-band-btn" onclick={() => band(onlogoff)}><img src={os.icon("logoff", 32)} alt="" />Log Off</button>
      <button type="button" class="xb-band-btn" onclick={() => band(onturnoff)}><img src={os.icon("shutdown", 32)} alt="" />Turn Off Computer</button>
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
  .xb-begin { position: absolute; left: 0; display: flex; flex-direction: column; outline: none; }
  .xb-top, .xb-bottom { display: flex; align-items: center; }
  .xb-top b { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }  /* a long user name ends in "..." */
  .xb-cols { display: flex; }
  .xb-left, .xb-right { display: flex; flex-direction: column; }
  .xb-row { display: flex; align-items: center; }
  .xb-text { display: flex; flex-direction: column; min-width: 0; white-space: nowrap; }
  .xb-band-btn { display: flex; align-items: center; }
</style>
