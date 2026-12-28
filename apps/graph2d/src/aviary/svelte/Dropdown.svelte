<!--
  Dropdown [visual, general] — themable single-select.

  Drop-in replacement for native <select>: pass `items` and bind `value`.
  The menu is constrained to the trigger's width so the two pieces share
  the same silhouette and meld via squared seam corners — no SVG, no
  flare math. Items longer than the trigger truncate with ellipsis;
  size your trigger (e.g. `min-width` on the wrapper) to fit.

  Extensibility hooks:
    - `trigger` snippet — override the closed-state button rendering
    - `item`    snippet — override per-row rendering
    - `header`  snippet — content above the list (search box, etc.)
    - `footer`  snippet — content below the list (action buttons, etc.)

  Behavior: click trigger to open, click item to select, click outside or
  ESC to close. ↑/↓ to navigate, Enter to select, Home/End to jump.

  CSS custom properties:
    --dd-bg, --dd-fg, --dd-fg-dim, --dd-border, --dd-radius, --dd-padding,
    --dd-font-size, --dd-hover-bg, --dd-active-bg, --dd-active-fg,
    --dd-menu-shadow, --dd-menu-max-height
-->
<script>
  import {untrack} from 'svelte';
  import {ChevronDown} from 'lucide-svelte';

  /**
   * Pure function. Index of the item whose value === `value`, or -1.
   *
   * @example findIndex([{value:"a"},{value:"b"}], "b") // 1
   * @example findIndex([{value:"a"}], "x") // -1
   */
  function findIndex(items, value) {
    for (let i = 0; i < items.length; i++) if (items[i].value === value) return i;
    return -1;
  }

  /**
   * Pure function. Modulo that wraps negative results into [0, n).
   *
   * @example wrap(-1, 3) // 2
   * @example wrap(4, 3)  // 1
   */
  function wrap(i, n) {
    return ((i % n) + n) % n;
  }

  let {
    /** @type {{value:any,label:string,disabled?:boolean}[]} */
    items = [],
    /** @type {any} */
    value = $bindable(undefined),
    placeholder = "Select…",
    id = undefined,
    ariaLabel = undefined,
    open = $bindable(false),
    /** @type {(value:any)=>void} */
    onchange = undefined,
    // Penguin Graph additions: an action menu (File, Demos) runs a command per row and never shows a selection;
    // menuSquares widens the menu to whole squares from the trigger's left edge (or right edge, when it would leave the
    // window), so long rows are not cut to the trigger's width (Aviary rule 4: edges aligned, whole squares from them).
    action = false,
    menuSquares = 0,

    trigger,
    item: itemSnippet,
    header,
    footer,
  } = $props();

  let activeIndex = $state(-1);
  let rootEl;

  const currentItem = $derived(items[findIndex(items, value)]);

  let alignRight = $state(false);

  /** Command. Open the menu and initialize keyboard navigation; flips the menu to the trigger's right edge if it would leave the window. */
  function openMenu() {
    if (menuSquares && rootEl) {
      const box = rootEl.getBoundingClientRect();
      const style = getComputedStyle(rootEl);
      const width = menuSquares * parseFloat(style.getPropertyValue('--toolbar-height')) - (menuSquares - 1) * parseFloat(style.getPropertyValue('--line-width'));
      alignRight = box.left + width > innerWidth;
    }
    open = true;
    activeIndex = action ? 0 : Math.max(0, findIndex(items, value));
  }

  /** Command. Close the menu and optionally restore trigger focus. */
  function closeMenu(restoreFocus = false) {
    open = false;
    activeIndex = -1;
    if (restoreFocus) rootEl?.querySelector('.dd-trigger').focus({preventScroll: true});
  }

  /** Command. Toggle the menu from its trigger. */
  function toggleMenu() {
    open ? closeMenu() : openMenu();
  }

  /** Command. Select an enabled item, notify the caller, and restore trigger focus. */
  function selectAt(i) {
    const it = items[i];
    if (!it || it.disabled) return;
    if (!action) value = it.value;
    onchange?.(it.value);
    if (!it.keepOpen) closeMenu(true);  // Penguin Graph: a toggle row (a setting) stays open so several can be flipped
  }

  /** Command. Move keyboard navigation to the next enabled option. */
  function moveActive(delta) {
    if (!items.length) return;
    let i = activeIndex < 0 ? 0 : wrap(activeIndex + delta, items.length);
    for (let n = 0; n < items.length; n++) {
      if (!items[i].disabled) {
        activeIndex = i;
        return;
      }
      i = wrap(i + delta, items.length);
    }
  }

  /** Command. Handle delegated menu keys while preserving search-input editing keys. */
  function handleKeydown(e) {
    if (e.target instanceof HTMLInputElement && ['Home', 'End'].includes(e.key)) return;
    if (!open) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        openMenu();
      }
      return;
    }
    switch (e.key) {
      case "Escape":
        e.preventDefault();
        closeMenu(true);
        break;
      case "Tab":
        closeMenu();
        break;
      case "ArrowDown":
        e.preventDefault();
        moveActive(1);
        break;
      case "ArrowUp":
        e.preventDefault();
        moveActive(-1);
        break;
      case "Home":
        e.preventDefault();
        activeIndex = 0;
        moveActive(0);
        break;
      case "End":
        e.preventDefault();
        activeIndex = items.length - 1;
        moveActive(0);
        break;
      case "Enter":
        e.preventDefault();
        if (activeIndex >= 0) selectAt(activeIndex);
        break;
    }
  }

  /** Command. Dismiss the menu when the user clicks elsewhere. */
  function handleDocPointer(e) {
    if (!open) return;
    if (rootEl && !rootEl.contains(e.target)) closeMenu();
  }

  let shown = [];  // the list activeIndex points into
  $effect(() => {  // a new list keeps the highlighted item if it is still there (a live list refreshes under the pointer), else highlights the selected one
    const options = items, kept = untrack(() => shown[activeIndex]);
    shown = options;
    if (open) activeIndex = Math.max(0, findIndex(options, kept && options.some(option => option.value === kept.value) ? kept.value : value));
  });

  $effect(() => {
    if (!open || activeIndex < 0) return;
    const list = rootEl?.querySelector('.dd-list');
    const active = list?.children[activeIndex];
    if (!active) return;
    const itemRect = active.getBoundingClientRect();
    const listRect = list.getBoundingClientRect();
    if (itemRect.top < listRect.top) list.scrollTop -= listRect.top - itemRect.top;
    else if (itemRect.bottom > listRect.bottom) list.scrollTop += itemRect.bottom - listRect.bottom;
  });

  $effect(() => {
    if (!open) return;
    document.addEventListener("pointerdown", handleDocPointer, true);
    return () => document.removeEventListener("pointerdown", handleDocPointer, true);
  });
</script>

<!-- svelte-ignore a11y_no_static_element_interactions (Delegates keys from the trigger and search input.) -->
<div class="dd" bind:this={rootEl} onkeydown={handleKeydown}>
  <button
    type="button"
    {id}
    aria-label={ariaLabel}
    class="dd-trigger theme-control"
    class:dd-open={open}
    aria-haspopup="listbox"
    aria-expanded={open}
    aria-controls={open && id ? `${id}-options` : undefined}
    onclick={toggleMenu}
  >
    {#if trigger}
      {@render trigger(currentItem)}
    {:else}
      <span class="dd-trigger-label" class:dd-placeholder={!currentItem}>
        {currentItem?.label ?? placeholder}
      </span>
      <ChevronDown class="dd-caret" size={14} aria-hidden="true" />
    {/if}
  </button>

  {#if open}
    <div class="dd-menu theme-dialog theme-menu" class:dd-wide={menuSquares > 0} class:dd-right={alignRight} style:--dd-menu-squares={menuSquares || null}>
      {#if header}
        <div class="dd-header">{@render header()}</div>
      {/if}

      <ul class="dd-list" role="listbox" id={id ? `${id}-options` : undefined} aria-label={ariaLabel}>
        {#each items as it, i}
          <!-- svelte-ignore a11y_click_events_have_key_events (Keyboard navigation and selection are delegated to the Dropdown root.) -->
          <li
            class="dd-item"
            class:dd-active={i === activeIndex}
            class:dd-selected={!action && it.value === value}
            class:dd-disabled={it.disabled}
            role="option"
            tabindex="-1"
            aria-selected={!action && it.value === value}
            aria-disabled={it.disabled || undefined}
            onclick={() => selectAt(i)}
            onpointerenter={() => !it.disabled && (activeIndex = i)}
          >
            {#if itemSnippet}
              {@render itemSnippet(it, i === activeIndex)}
            {:else}
              {it.label}
            {/if}
          </li>
        {/each}
      </ul>

      {#if footer}
        <div class="dd-footer">{@render footer()}</div>
      {/if}
    </div>
  {/if}
</div>

<style>
  .dd {
    /* The theme tokens; themes restyle these, never the geometry. */
    --dd-bg: var(--raised);
    --dd-fg: var(--text);
    --dd-fg-dim: var(--muted);
    --dd-border: var(--line);
    --dd-radius: var(--zero);
    --dd-padding: var(--menu-padding);
    --dd-font-size: var(--font-size-normal);
    --dd-hover-bg: var(--hover);
    --dd-active-bg: var(--accent);
    --dd-active-fg: var(--accent-contrast);
    --dd-menu-shadow: none;
    --dd-menu-max-height: 240px;
    --dd-row-height: var(--menu-row-height);

    position: relative;
    display: inline-block;
    font-size: var(--dd-font-size);
    color: var(--dd-fg);
  }

  .dd-trigger {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    width: 100%;
    min-height: var(--toolbar-height);
    background: var(--dd-bg);
    color: inherit;
    border: 1px solid var(--dd-border);
    border-radius: var(--dd-radius);
    padding: var(--dd-padding);
    font: inherit;
    cursor: pointer;
  }
  .dd-trigger:hover {
    background: var(--dd-hover-bg);
  }
  /* Open state: square the bottom corners; the bottom border stays as the one seam between trigger and menu. A
     transparent border would notch the side borders' corner pixels. */
  .dd-trigger.dd-open {
    background: var(--dd-hover-bg);
    border-bottom-left-radius: 0;
    border-bottom-right-radius: 0;
  }

  .dd-trigger-label {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .dd-trigger-label.dd-placeholder {
    color: var(--dd-fg-dim);
  }
  .dd-trigger :global(.dd-caret) {
    flex-shrink: 0;
    margin-left: auto;
  }

  /* Menu spans exactly the trigger's width via `right: 0`, so no width
     mismatch and no flare needed. Its top edge lies on the trigger's bottom
     edge, so a theme that frames the menu draws that seam once. */
  .dd-menu {
    position: absolute;
    top: calc(100% - 1px);
    left: 0;
    right: 0;
    z-index: 1000;
    background: var(--dd-bg);
    color: var(--dd-fg);
    border: 1px solid var(--dd-border);
    border-radius: 0 0 var(--dd-radius) var(--dd-radius);
    box-shadow: var(--dd-menu-shadow);
    overflow: hidden;
  }

  .dd-menu.dd-wide { right: auto; width: calc(var(--dd-menu-squares) * var(--toolbar-step) + var(--line-width)); }  /* whole squares from the trigger's left edge */
  .dd-menu.dd-wide.dd-right { left: auto; right: 0; }  /* flipped: whole squares from the trigger's right edge */
  .dd-header, .dd-footer { padding: 6px 8px; }
  .dd-header { border-bottom: 1px solid var(--dd-border); }
  .dd-list:not(:empty) + .dd-footer { border-top: 1px solid var(--dd-border); }  /* with no rows, the line above is the header's divider or the menu's frame */

  .dd-list {
    list-style: none;
    padding: 0;
    margin: 0;
    max-height: var(--dd-menu-max-height);
    overflow-y: auto;
    scroll-snap-type: y mandatory;
  }
  @supports (max-height: round(down, 1px, 1px)) {
    .dd-list { max-height: round(down, var(--dd-menu-max-height), var(--dd-row-height)); }  /* whole rows, so no row is cut at the bottom */
  }

  .dd-item {
    scroll-snap-align: start;
    height: var(--dd-row-height);
    line-height: var(--dd-row-height);
    padding: var(--dd-padding);
    padding-block: 0;
    cursor: pointer;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .dd-item.dd-active {
    background: var(--dd-hover-bg);
  }
  .dd-item.dd-selected {
    background: var(--dd-active-bg);
    color: var(--dd-active-fg);
  }
  .dd-item.dd-disabled {
    color: var(--dd-fg-dim);
    cursor: default;
  }
</style>
