<!--
  ActionMenu — an app menu (File, Edit, Demos): a labelled trigger of whole squares and a list of commands below it.
  Same classes, attachment and closing as Dropdown (.dd, .dd-trigger, .dd-menu), so the checks and theme treat it alike;
  unlike Dropdown it holds commands, not a value, and its menu may be wider than its trigger (`menuSquares`), left edge
  on the trigger's left edge, flipping to right-aligned when it would leave the window.
  Usage: <ActionMenu label="File" squares={2} menuSquares={7} items={[{label: "Open…", hint: "Ctrl+O", run: open}, {separator: true}]} />
  Item: {label, hint?, icon?, run, disabled?, checked?} or {separator: true}.
-->
<script>
  let {label, icon = null, squares = 2, menuSquares = 7, items = [], ariaLabel = undefined, triggerClass = ""} = $props();

  let open = $state(false), activeIndex = $state(-1), alignRight = $state(false), rootEl, menuEl = $state();
  const actionable = $derived(items.map((item, index) => ({item, index})).filter(({item}) => !item.separator && !item.disabled).map(({index}) => index));

  /** Command. Opens the menu, choosing left or right alignment so it stays in the window (it never shifts by pixels). */
  function openMenu(fromKey = false) {
    open = true;
    activeIndex = fromKey ? (actionable[0] ?? -1) : -1;
    requestAnimationFrame(() => {
      if (!menuEl) return;
      const trigger = rootEl.getBoundingClientRect();
      alignRight = trigger.left + menuEl.offsetWidth > innerWidth;
    });
  }

  /** Command. Closes the menu, optionally returning focus to the trigger. */
  function closeMenu(restoreFocus = false) {
    open = false;
    activeIndex = -1;
    if (restoreFocus) rootEl?.querySelector(".dd-trigger").focus({preventScroll: true});
  }

  /** Command. Runs an item's command after closing the menu. */
  function choose(index) {
    const item = items[index];
    if (!item || item.separator || item.disabled) return;
    closeMenu(true);
    item.run();
  }

  /** Command. Moves the highlight to the next actionable row. */
  function move(delta) {
    if (!actionable.length) return;
    const at = actionable.indexOf(activeIndex);
    activeIndex = actionable[(at + delta + actionable.length) % actionable.length] ?? actionable[0];
  }

  /** Command. Keyboard: arrows, Home, End, Enter, Escape, Tab. */
  function keydown(event) {
    if (!open) {
      if (["ArrowDown", "Enter", " "].includes(event.key)) { event.preventDefault(); openMenu(true); }
      return;
    }
    const keys = {ArrowDown: () => move(1), ArrowUp: () => move(-1), Home: () => { activeIndex = actionable[0]; }, End: () => { activeIndex = actionable.at(-1); },
      Enter: () => choose(activeIndex), Escape: () => closeMenu(true), Tab: () => closeMenu()};
    if (!keys[event.key]) return;
    if (event.key !== "Tab") event.preventDefault();
    event.stopPropagation();  // the app's shortcuts must not also see a key the menu used
    keys[event.key]();
  }

  $effect(() => {
    if (!open) return;
    const outside = event => { if (!rootEl.contains(event.target)) closeMenu(); };
    const leave = event => { if (!rootEl.contains(event.relatedTarget)) closeMenu(); };
    document.addEventListener("pointerdown", outside, true);
    rootEl.addEventListener("focusout", leave);
    return () => { document.removeEventListener("pointerdown", outside, true); rootEl.removeEventListener("focusout", leave); };
  });
</script>

<!-- svelte-ignore a11y_no_static_element_interactions (keys are delegated from the trigger and the rows) -->
<div class="dd action-menu" style:--menu-squares={menuSquares} style:--trigger-squares={squares} bind:this={rootEl} onkeydown={keydown}>
  <button type="button" class="dd-trigger theme-control {triggerClass}" class:dd-open={open} class:icon-button={icon && !label} aria-haspopup="menu" aria-expanded={open} aria-label={ariaLabel} onclick={() => open ? closeMenu() : openMenu()}>
    {#if icon}<iconify-icon {icon}></iconify-icon>{/if}{#if label}<span>{label}</span>{/if}
  </button>
  {#if open}
    <div class="dd-menu theme-dialog theme-menu" class:right={alignRight} role="menu" aria-label={ariaLabel ?? label} bind:this={menuEl}>
      {#each items as item, index}
        {#if item.separator}
          <div class="separator" role="separator"></div>
        {:else}
          <button type="button" class="row" class:active={index === activeIndex} role={item.checked === undefined ? "menuitem" : "menuitemcheckbox"} aria-checked={item.checked} disabled={item.disabled} tabindex="-1"
            onclick={() => choose(index)} onpointerenter={() => { if (!item.disabled) activeIndex = index; }}>
            <span class="mark">{#if item.checked}<iconify-icon icon="mdi:check"></iconify-icon>{:else if item.icon}<iconify-icon icon={item.icon}></iconify-icon>{/if}</span>
            <span class="name">{item.label}</span>
            {#if item.hint}<span class="hint">{item.hint}</span>{/if}
          </button>
        {/if}
      {/each}
    </div>
  {/if}
</div>

<style>
  .action-menu { position: relative; display: flex; height: var(--full); width: calc(var(--trigger-squares) * var(--toolbar-step) + var(--line-width)); flex: none; }
  .dd-trigger { width: var(--full); height: var(--full); justify-content: center; }
  .dd-trigger.dd-open { background: var(--hover); }
  .dd-menu { position: absolute; top: calc(var(--full) - var(--line-width)); left: var(--zero); z-index: var(--overlay-z-index);
    width: calc(var(--menu-squares) * var(--toolbar-step) + var(--line-width)); display: flex; flex-direction: column;
    background: var(--raised); color: var(--text); border: var(--line-width) solid var(--strong-line); }
  .dd-menu.right { left: auto; right: var(--zero); }  /* flipped to the trigger's right edge: it never slides by pixels */
  .row { display: grid; grid-template-columns: var(--icon-size) 1fr auto; align-items: center; gap: var(--space-small); height: var(--menu-row-height);
    padding: var(--menu-padding); border: var(--zero); background: transparent; color: var(--text); font-size: var(--font-size-normal); text-align: left; cursor: pointer; outline: none; }
  .row.active { background: var(--accent); color: var(--accent-contrast); }
  .row:disabled { color: var(--muted); cursor: default; }
  .row .mark { display: grid; place-items: center; }
  .row iconify-icon { transform: none; }  /* menu icons sit at text size, not the bar's scaled button size */
  .name { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .hint { color: var(--muted); font-family: var(--font-code); font-size: var(--font-size-small); letter-spacing: normal; }
  .row.active .hint { color: inherit; }
  .separator { height: var(--menu-row-height); flex: none; background: linear-gradient(var(--line), var(--line)) center / var(--full) var(--line-width) no-repeat; }  /* one whole row with a line through it, so the list stays a whole number of rows */
</style>
