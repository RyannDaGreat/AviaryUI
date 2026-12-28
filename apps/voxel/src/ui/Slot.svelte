<!-- One inventory slot: icon, count, wear bar, item tooltip. Left and right clicks are separate callbacks. -->
<script>
  import ItemIcon from "./ItemIcon.svelte";
  import {items} from "../game/items.js";
  import {itemtip} from "./itemtip.svelte.js";
  import {buddyTag} from "../game/buddies/tag.js";
  import {longpress, wasLongPress} from "./longpress.js";
  let {sheet, stack = null, selected = false, label = "Slot", onclick, oncontext, dim = false, ...rest} = $props();  // rest: extra attributes of the button (the pack tags its slots with data-kind and data-index)
  const wear = $derived(stack && stack.dur !== undefined && items[stack.id].dur ? stack.dur / items[stack.id].dur : null);
  const tag = $derived(buddyTag(stack)); // a full Buddyball shows its Buddy (buddies/tag.js)
  const name = $derived(tag ? `${tag.name}, level ${tag.level}${tag.faint ? ", resting" : ""}` : stack ? items[stack.id].name : "");
</script>

<button class="slot" class:selected class:dim type="button" aria-label={stack ? `${label}: ${name}${stack.n > 1 ? ` x${stack.n}` : ""}` : `${label}: empty`} use:itemtip={stack ? stack.id : 0} use:longpress={e => oncontext?.(e)} {...rest}
  onclick={e => onclick?.(e)} oncontextmenu={e => { e.preventDefault(); if (!wasLongPress(e.currentTarget)) oncontext?.(e); }}>
  {#if stack}
    <ItemIcon {sheet} id={stack.id} />
    {#if stack.n > 1}<span class="count">{stack.n}</span>{/if}
    {#if wear !== null && wear < 1}<span class="wear" style:width="{Math.max(0, wear) * 100}%"></span>{/if}
    {#if tag}<span class="buddy-tag" class:faint={tag.faint} class:out={tag.out} style:--kind-colour={tag.colour}>{tag.short}</span><span class="wear" style:width="{tag.share * 100}%"></span>{/if}
  {/if}
</button>

<style>
  .buddy-tag { position: absolute; left: var(--line-width); top: var(--line-width); padding: var(--zero) var(--line-width); background: var(--kind-colour); color: var(--background); font-size: var(--font-size-small); line-height: 1; }
  .buddy-tag.faint { opacity: 0.45; }
  .buddy-tag.out { outline: var(--line-width) solid var(--accent); }
</style>
