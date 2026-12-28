<!--
  Slot: one square holding an item stack (or empty). Drag and drop and click-to-move go through drag.js; `list` and `index` say which slot array it shows.
  `item` is {id, n} or null. Used in bars (inventory rows, hotbar) and in grids.
-->
<script>
  import {app} from "./app.svelte.js";
  import {itemIconURL} from "../game/art/icons.js";
  import {ITEM} from "../game/data/items.js";
  import {slotDown, slotUp} from "./drag.js";

  let {list, index, item, selected = false, hotkey = "", label = "", readonly = false, onpick = null} = $props();
  const def = $derived(item ? ITEM[item.id] : null);

  /** Command. Pointer press: pick up or drop through drag.js, or just report the click for read-only slots (crafting results, shop rows). */
  function down(e) { if (readonly) { onpick?.(e); return; } slotDown(e, list, index); }
  /** Command. Keyboard: Enter or Space acts like a click. */
  function key(e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); down({preventDefault() {}, shiftKey: e.shiftKey, button: 0}); } }
</script>

<button class="slot theme-control icon-button" class:active={selected} type="button" aria-label={def ? `${def.name}${item.n > 1 ? `, ${item.n}` : ""}` : label || "Empty slot"} aria-pressed={selected || undefined}
  onpointerdown={down} onpointerup={e => !readonly && slotUp(e, list, index)} onkeydown={key} oncontextmenu={e => e.preventDefault()}
  onpointerenter={() => { app.hover = item?.id ?? null; }} onpointerleave={() => { app.hover = null; }}>
  {#if item}<img src={itemIconURL(item.id)} alt="" draggable="false" />{/if}
  {#if hotkey}<span class="hotkey">{hotkey}</span>{/if}
  {#if item && item.n > 1}<span class="count">{item.n}</span>{/if}
</button>

<style>
  .slot { position: relative; }
  .slot img { width: var(--slot-icon); height: var(--slot-icon); image-rendering: pixelated; pointer-events: none; }
  .hotkey, .count { position: absolute; font-size: var(--slot-note-size); line-height: 1; pointer-events: none; color: var(--muted); }
  .hotkey { top: var(--space-small); left: var(--space-small); }
  .count { right: var(--space-small); bottom: var(--space-small); color: var(--text); }
</style>
