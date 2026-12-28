<!--
  ContextMenu — a right-click menu. Unlike the Dropdown it is not attached to a control, so it opens at the pointer:
  its corner sits on the click, and it flips (never shifts) to the other side of the click when it would leave the window.
  Same rows as the Dropdown: half a square tall, opaque, one line frame.

  Props: x, y {number} pointer position in px; items {{label, hint?, run, disabled?, divider?}[]}; onclose {() => void}
-->
<script>
  import {onMount} from "svelte";

  let {x, y, items, onclose} = $props();
  let menu = $state(), active = $state(0), placed = $state({left: 0, top: 0, ready: false});

  onMount(() => {
    const box = menu.getBoundingClientRect();
    placed = {left: x + box.width > innerWidth ? x - box.width : x, top: y + box.height > innerHeight ? y - box.height : y, ready: true};
    menu.focus();
  });

  /** Command. Run a row (unless disabled) and close. */
  function choose(item) {
    if (item.disabled) return;
    onclose();
    item.run();
  }

  /** Command. Arrow keys move over enabled rows, Enter runs, Escape closes. */
  function key(event) {
    const enabled = items.map((item, at) => (item.disabled ? -1 : at)).filter(at => at >= 0);
    if (event.key === "Escape") { event.preventDefault(); onclose(); }
    else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const at = enabled.indexOf(active), step = event.key === "ArrowDown" ? 1 : -1;
      active = enabled[(at + step + enabled.length) % enabled.length];
    } else if (event.key === "Enter") { event.preventDefault(); choose(items[active]); }
  }
</script>

<svelte:window onpointerdowncapture={event => { if (!menu.contains(event.target)) onclose(); }} onblur={onclose} onresize={onclose} />

<div class="context theme-dialog" role="menu" tabindex="-1" bind:this={menu} onkeydown={key} style:left="{placed.left}px" style:top="{placed.top}px" style:visibility={placed.ready ? "visible" : "hidden"}>
  {#each items as item, at}
    <div class="row" class:active={at === active} class:disabled={item.disabled} class:divider={item.divider} role="menuitem" tabindex="-1" aria-disabled={item.disabled || undefined}
      onpointerenter={() => { if (!item.disabled) active = at; }} onclick={() => choose(item)} onkeydown={() => {}}>
      <span class="label">{item.label}</span>{#if item.hint}<span class="hint">{item.hint}</span>{/if}
    </div>
  {/each}
</div>

<style>
  .context { position: fixed; z-index: calc(var(--overlay-z-index) + 10); min-width: calc(6 * var(--toolbar-step)); padding: var(--zero); background: var(--raised); border: var(--line-width) solid var(--strong-line); border-radius: var(--zero); outline: none; font-size: var(--font-size-normal); color: var(--text); }
  .row { display: flex; gap: var(--space-medium); align-items: center; height: var(--menu-row-height); padding: var(--zero) var(--space-small); cursor: pointer; white-space: nowrap; }
  .row.divider { box-shadow: inset var(--zero) var(--line-width) var(--line); }
  .row.active { background: var(--hover); }
  .row.disabled { color: var(--muted); cursor: default; }
  .label { flex: 1; }
  .hint { color: var(--muted); font-family: var(--font-code); font-size: var(--font-size-small); }
</style>
