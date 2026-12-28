<!--
  Menu [visual, general] — an action menu or popover anchored to its trigger (project addition to the kit).

  The menu's left edge lies on the trigger's left edge (or, when it does not fit, its right edge on the trigger's right
  edge, or it opens above), and it overlaps the trigger by one line. Its width is whole squares (`squares`). Rows are
  half a square. It closes one way: a press outside, Escape, or focus leaving. Same classes as Dropdown (.dd, .dd-trigger,
  .dd-menu), so the kit's checks and theme rules cover it.

  Usage:
    <Menu label="File" squares={7} items={[{label: 'Open…', shortcut: 'Ctrl+O', icon: 'mdi:folder-open-outline', action: open}]} />
    <Menu label="Text colour" icon="mdi:format-color-text" squares={6}>{#snippet content(close)}…{/snippet}</Menu>
  items: {label, action, icon?, shortcut?, disabled?, checked?, group?: true (a line above it)}
  trigger: optional snippet for the trigger's inside; otherwise icon and/or text (`text`), plus a caret when `caret`.
-->
<script>
  import {tick} from "svelte";
  import {autoUpdate, computePosition, flip, offset} from "@floating-ui/dom";

  let {label, text = null, icon = null, caret = false, squares = 6, items = [], content = null, trigger = null, disabled = false,
    class: className = "", triggerClass = "", active = false, onopen = () => {}} = $props();
  let open = $state(false);
  let cursor = $state(-1);
  let root = $state(), menu = $state();
  const enabled = $derived(items.map((item, index) => item.disabled ? -1 : index).filter(index => index >= 0));

  /** Command. Opens the menu and places it on its trigger. */
  async function show() {
    open = true;
    cursor = -1;
    onopen();
    await tick();
    place();
  }
  /** Command. Closes the menu; `refocus` returns focus to the trigger (keyboard close). */
  function hide(refocus = false) {
    open = false;
    if (refocus) root?.querySelector(".dd-trigger")?.focus({preventScroll: true});
  }
  /** Command. Runs an item's action after closing, so a dialog it opens takes focus. */
  function choose(item) {
    if (item.disabled) return;
    hide(true);
    item.action?.();
  }
  let cleanup = null;
  /** Command. Anchors the menu with floating-ui: no shift, flip to edge-aligned placements only. */
  function place() {
    const anchor = root.querySelector(".dd-trigger");
    const line = parseFloat(getComputedStyle(root).getPropertyValue("--line-width")) || 1;
    cleanup?.();
    cleanup = autoUpdate(anchor, menu, async () => {
      if (!menu) return;
      const position = await computePosition(anchor, menu, {placement: "bottom-start", strategy: "fixed",
        middleware: [offset(-line), flip({padding: {top: 0, bottom: 0, left: 0, right: 0}, fallbackPlacements: ["bottom-end", "top-start", "top-end"]})]});
      if (menu) Object.assign(menu.style, {left: `${position.x}px`, top: `${position.y}px`, visibility: "visible"});
    });
  }
  $effect(() => { if (!open) { cleanup?.(); cleanup = null; } });
  $effect(() => {
    if (!open) return;
    const outside = event => { if (!root.contains(event.target)) hide(); };
    document.addEventListener("pointerdown", outside, true);
    return () => document.removeEventListener("pointerdown", outside, true);
  });
  /** Command. Keyboard: arrows move, Enter chooses, Escape closes, Tab leaves. */
  function keydown(event) {
    if (!open) {
      if (["ArrowDown", "Enter", " "].includes(event.key) && event.target.matches(".dd-trigger")) { event.preventDefault(); show(); }
      return;
    }
    if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); hide(true); return; }
    if (event.key === "Tab" && !content) { hide(); return; }
    if (!items.length) return;
    const at = enabled.indexOf(cursor);
    if (event.key === "ArrowDown") { event.preventDefault(); cursor = enabled[(at + 1) % enabled.length]; }
    else if (event.key === "ArrowUp") { event.preventDefault(); cursor = enabled[(at - 1 + enabled.length) % enabled.length]; }
    else if (event.key === "Enter" && cursor >= 0) { event.preventDefault(); choose(items[cursor]); }
  }
  /** Command. Closes when focus leaves the menu and its trigger. */
  function focusout(event) {
    if (open && event.relatedTarget && !root.contains(event.relatedTarget)) hide();
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions (Keys are delegated from the trigger and the menu rows.) -->
<div class="dd menu {className}" bind:this={root} onkeydown={keydown} onfocusout={focusout} style:--menu-squares={squares}>
  <button type="button" class="dd-trigger theme-control {triggerClass}" class:dd-open={open} class:active aria-haspopup={content ? "dialog" : "menu"} aria-expanded={open}
    aria-label={text ? undefined : label} title={text ? undefined : label} {disabled} onclick={() => open ? hide() : show()}>
    {#if trigger}{@render trigger()}{:else}
      {#if icon}<iconify-icon icon={icon}></iconify-icon>{/if}
      {#if text}<span class="menu-text">{text}</span>{/if}
      {#if caret}<iconify-icon class="menu-caret" icon="mdi:chevron-down"></iconify-icon>{/if}
    {/if}
  </button>
  {#if open}
    <div class="dd-menu theme-dialog theme-menu" bind:this={menu} role={content ? "dialog" : "menu"} aria-label={label}>
      {#if content}{@render content(() => hide(true))}{:else}
        {#each items as item, index}
          <button type="button" class="menu-row" class:group={item.group} class:cursor={index === cursor} role={item.checked === undefined ? "menuitem" : "menuitemcheckbox"}
            aria-checked={item.checked === undefined ? undefined : item.checked} disabled={item.disabled} tabindex="-1"
            onpointerenter={() => { if (!item.disabled) cursor = index; }} onclick={() => choose(item)}>
            <span class="menu-icon">{#if item.checked}<iconify-icon icon="mdi:check"></iconify-icon>{:else if item.icon}<iconify-icon icon={item.icon}></iconify-icon>{/if}</span>
            <span class="menu-label">{item.label}</span>
            {#if item.shortcut}<span class="menu-key">{item.shortcut}</span>{/if}
          </button>
        {/each}
      {/if}
    </div>
  {/if}
</div>

<style>
  .menu { position: relative; display: flex; height: var(--full); }
  .menu > .dd-trigger { height: var(--full); justify-content: center; gap: var(--space-small); }
  .menu-caret { width: var(--icon-size); transform: none; }
  .dd-menu { position: fixed; visibility: hidden; z-index: var(--overlay-z-index); width: calc(var(--menu-squares) * var(--toolbar-step) + var(--line-width));
    display: flex; flex-direction: column; background: var(--raised); color: var(--text); border: var(--line-width) solid var(--strong-line); }  /* hidden until floating-ui places it */
  .menu-row { display: flex; align-items: center; gap: var(--space-small); height: var(--menu-row-height); padding: var(--zero) var(--text-inset) var(--zero) var(--zero);
    border: 0; background: none; color: var(--text); font: inherit; font-size: var(--font-size-normal); text-align: left; cursor: pointer; white-space: nowrap; }
  .menu-row.group { box-shadow: inset var(--zero) var(--line-width) var(--line); }  /* a group line inside the row, so the list stays whole rows */
  .menu-row.cursor { background: var(--hover); }
  .menu-row:disabled { color: var(--muted); cursor: default; }
  .menu-icon { flex: none; display: grid; place-items: center; width: var(--menu-row-height); color: var(--muted); }
  .menu-icon iconify-icon { transform: none; }
  .menu-label { flex: 1; overflow: hidden; text-overflow: ellipsis; }
  .menu-key { color: var(--muted); font-size: var(--font-size-small); }
</style>
