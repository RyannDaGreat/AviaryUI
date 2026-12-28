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
    /** Penguin Slides: the menu's width in whole squares (default: the trigger's width); it keeps the trigger's left edge, or its right edge with alignRight */
    menuSquares = undefined,
    alignRight = false,
    /** Penguin Slides: open above the trigger (bars at the bottom of the window), sharing its top line */
    up = false,
    /** Penguin Slides: extra class on the trigger (e.g. icon-button) and its title (tooltip) */
    triggerClass = "",
    title = undefined,
    /** Penguin Slides: an action menu marks no row as selected and keeps no value */
    action = false,

    trigger,
    item: itemSnippet,
    header,
    footer,
  } = $props();

  let activeIndex = $state(-1);
  let rootEl;

  /* (slides audit) A menu that would leave the window flips to the other edge-aligned placement (right edges aligned, or
     above the trigger), never sliding off its trigger (Aviary section 4). It flips only when the other side has room. */
  let menuEl = $state();
  let flipX = $state(false), flipY = $state(false);
  const right = $derived(alignRight !== flipX);  // the menu's right edge is on the trigger's right edge
  const above = $derived(up !== flipY);  // the menu opens above the trigger, sharing its top line
  $effect(() => { if (!open) { flipX = false; flipY = false; } });
  $effect(() => {
    if (!menuEl) return;
    pinned;  // measure again once a pinned menu is placed
    const m = menuEl.getBoundingClientRect(), t = rootEl.getBoundingClientRect(), width = document.documentElement.clientWidth;
    if (!flipX && (right ? m.left < 0 && t.left + m.width <= width : m.right > width && t.right - m.width >= 0)) flipX = true;
    if (!flipY && (above ? m.top < 0 && t.bottom + m.height <= innerHeight : m.bottom > innerHeight && t.top - m.height >= 0)) flipY = true;
  });

  const currentItem = $derived(items[findIndex(items, value)]);

  /** Command. Open the menu and initialize keyboard navigation. */
  function openMenu() {
    open = true;
    activeIndex = Math.max(0, findIndex(items, value));
  }

  /* (agent-text) A dropdown inside a sideways-scrolling row (.scroll-edges: overflow auto hidden, e.g. the ribbon) would
     have its menu clipped, so there the menu is fixed to the window at the trigger's edges. It follows the trigger when
     the row scrolls or the window resizes, and closes once the trigger has scrolled out of the row. */
  let pinned = $state(null);  // {top|bottom, left|right, width} in px while open inside a scroll row, else null
  $effect(() => {
    const row = open ? rootEl?.closest(".scroll-edges") : null;
    if (!row) { pinned = null; return; }
    const place = () => {
      const r = rootEl.getBoundingClientRect(), shown = row.getBoundingClientRect();
      if (r.right <= shown.left || r.left >= shown.right) { closeMenu(); return; }
      const line = parseFloat(getComputedStyle(rootEl).getPropertyValue("--line-width"));
      pinned = {
        top: above ? null : r.bottom - line, bottom: above ? innerHeight - r.top - line : null,
        left: right ? null : r.left, right: right ? document.documentElement.clientWidth - r.right : null, width: r.width,
      };
    };
    place();
    row.addEventListener("scroll", place);
    addEventListener("resize", place);
    return () => { row.removeEventListener("scroll", place); removeEventListener("resize", place); };
  });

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

  /**
   * Command. Select an enabled item and notify the caller. A keyboard pick restores trigger focus; a pointer pick lets go
   * of it (slides qa: a trigger that kept focus after a mouse pick swallowed the arrow keys and Enter, so nudging and
   * Enter-to-edit on the canvas did nothing until the user clicked it).
   */
  function selectAt(i, byPointer = false) {
    const it = items[i];
    if (!it || it.disabled) return;
    // (agent-usertest) with onchange the caller owns the value: a choice it refuses (a cancelled picture picker) must not
    // stay on the trigger. bind:value without onchange keeps working.
    if (!action && !onchange) value = it.value;
    onchange?.(it.value);
    closeMenu(!byPointer);
    if (byPointer) rootEl?.querySelector(".dd-trigger").blur();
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
    class="dd-trigger theme-control {triggerClass}"
    class:dd-open={open}
    {title}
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
    <div class="dd-menu theme-dialog theme-menu" class:dd-up={above} bind:this={menuEl}
      style:width={menuSquares ? `calc(${menuSquares} * var(--toolbar-step) + var(--line-width))` : pinned ? `${pinned.width}px` : null}
      style:left={pinned ? (pinned.left === null ? "auto" : `${pinned.left}px`) : menuSquares ? (right ? "auto" : "0") : null}
      style:right={pinned ? (pinned.right === null ? "auto" : `${pinned.right}px`) : menuSquares ? (right ? "0" : "auto") : null}
      style:position={pinned ? "fixed" : null} style:top={pinned ? (pinned.top === null ? "auto" : `${pinned.top}px`) : null}
      style:bottom={pinned ? (pinned.bottom === null ? "auto" : `${pinned.bottom}px`) : null}>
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
            class:dd-separator={it.separator}
            class:dd-disabled={it.disabled}
            role="option"
            tabindex="-1"
            aria-selected={it.value === value}
            aria-disabled={it.disabled || undefined}
            onclick={e => selectAt(i, e.detail > 0)}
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
    gap: var(--space-small);  /* (slides audit) tokens, as button.theme-control */
    width: 100%;
    min-height: var(--toolbar-height);
    background: var(--dd-bg);
    color: inherit;
    border: var(--line-width) solid var(--dd-border);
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

  .dd-trigger :global(.dd-trigger-label) {  /* (slides audit) global: a trigger snippet from the caller also uses this class, and its label must not wrap */
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    min-width: var(--zero);  /* a flex item shrinks below its text only with this, so the ellipsis shows */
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
    top: calc(100% - var(--line-width));
    left: 0;
    right: 0;
    z-index: 1000;
    background: var(--dd-bg);
    color: var(--dd-fg);
    border: var(--line-width) solid var(--dd-border);
    border-radius: 0 0 var(--dd-radius) var(--dd-radius);
    box-shadow: var(--dd-menu-shadow);
    overflow: hidden;
  }

  .dd-menu.dd-up { top: auto; bottom: calc(100% - var(--line-width)); border-radius: var(--dd-radius) var(--dd-radius) 0 0; }  /* Penguin Slides: opens above, sharing the trigger's top line */
  .dd-item.dd-separator { border-top: var(--line-width) solid var(--dd-border); }  /* Penguin Slides: starts a new group of actions */
  .dd-header, .dd-footer { padding: var(--space-small) var(--space-medium); }
  .dd-header { border-bottom: var(--line-width) solid var(--dd-border); }
  .dd-list:not(:empty) + .dd-footer { border-top: var(--line-width) solid var(--dd-border); }  /* with no rows, the line above is the header's divider or the menu's frame */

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
