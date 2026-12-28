<!--
  ContextMenu: the right-click menu. It opens with its top-left corner at the pointer; where that does not fit it opens to the other
  side of the pointer (flips), never nudged. Rows are half a square. Arrows, Enter and Escape work; a press outside closes it.
  items: [{value, label, icon?, hint?, disabled?, separator?}]; onpick(value) runs after the menu closes; onclose() when it is gone.
-->
<script>
  import {onMount, tick} from "svelte";

  let {x, y, items, onpick, onclose} = $props();
  let menu, at = $state(null), active = $state(-1);  // at: where the menu sits, known once it is measured

  const enabled = $derived(items.map((item, i) => (item.disabled || item.separator ? -1 : i)).filter(i => i >= 0));

  /** Command. Choose a row: close, then run it. */
  function choose(i) {
    const item = items[i];
    if (!item || item.disabled || item.separator) return;
    const pick = onpick;  // read before closing: closing clears the props this menu was given
    onclose();
    pick(item.value);
  }

  /** Command. Move the highlight by one enabled row (wrapping). */
  function move(delta) {
    const at = enabled.indexOf(active);
    active = enabled[(at + delta + enabled.length) % enabled.length];
  }

  /** Command. Arrow keys, Enter and Escape. */
  function keys(event) {
    const actions = {ArrowDown: () => move(1), ArrowUp: () => move(-1), Enter: () => choose(active), Escape: onclose, Tab: onclose};
    const action = actions[event.key];
    if (!action) return;
    event.preventDefault();
    event.stopPropagation();
    action();
  }

  onMount(() => {
    tick().then(() => {
      const box = menu.getBoundingClientRect();
      at = {x: x + box.width > innerWidth ? x - box.width : x, y: y + box.height > innerHeight ? y - box.height : y};  // flip about the pointer
    });
    const outside = event => { if (!menu.contains(event.target)) onclose(); };
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("keydown", keys, true);  // the grid's own input holds the keyboard focus: the menu listens on the page
    return () => { document.removeEventListener("pointerdown", outside, true); document.removeEventListener("keydown", keys, true); };
  });
</script>

<div class="context-menu theme-dialog theme-menu" role="menu" tabindex="-1" aria-label="Context menu" bind:this={menu} style:left="{at?.x ?? 0}px" style:top="{at?.y ?? 0}px" style:visibility={at ? undefined : "hidden"}>
  {#each items as item, i (item.value)}
    {#if item.separator}
      <div class="separator" role="separator"></div>
    {:else}
      <!-- svelte-ignore a11y_click_events_have_key_events (keys are handled on the menu, which holds the focus) -->
      <div class={["row", {active: i === active, disabled: item.disabled}]} role="menuitem" tabindex="-1" aria-disabled={item.disabled || undefined}
        onpointerenter={() => { if (!item.disabled) active = i; }} onclick={() => choose(i)}>
        <span class="icon">{#if item.icon}<iconify-icon icon={item.icon}></iconify-icon>{/if}</span>
        <span class="text">{item.label}</span>
        {#if item.hint}<span class="hint">{item.hint}</span>{/if}
      </div>
    {/if}
  {/each}
</div>

<style>
  .context-menu {
    position: fixed; z-index: var(--overlay-z-index); width: calc(6 * var(--toolbar-step) + var(--line-width)); max-height: var(--full); overflow-y: auto;
    background: var(--raised); color: var(--text); border: var(--line-width) solid var(--strong-line); outline: none; font-size: var(--font-size-normal);
  }
  .row { display: flex; align-items: center; gap: var(--space-small); height: calc(var(--toolbar-height) / 2); padding: var(--zero) var(--text-inset); cursor: pointer; white-space: nowrap; }
  .row.active { background: var(--hover); }
  .row.disabled { color: var(--muted); cursor: default; }
  .icon { display: inline-flex; flex: none; width: var(--icon-size); color: var(--muted); }
  .text { flex: 1; overflow: hidden; text-overflow: ellipsis; }
  .hint { color: var(--muted); font-size: var(--font-size-small); }
  .separator { height: var(--line-width); background: var(--line); }
</style>
