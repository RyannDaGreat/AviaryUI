<!-- The one item tooltip: name, what it is, how it is made and what it is used in. Shows over everything (top layer), follows the element the pointer is on. -->
<script>
  import {computePosition, flip, offset, shift} from "@floating-ui/dom";
  import {tip, lookup, openLookup} from "./itemtip.svelte.js";
  import {shortcutContext} from "../game/shortcuts.js";
  import {tipFor, recipesMaking, recipesUsing, minedFrom, droppedBy} from "../game/describe.js";
  import {items} from "../game/items.js";

  let el = $state(null);
  const info = $derived(tip.id ? tipFor(tip.id) : null);
  /** The key hints at the bottom: only for what exists (a raw item has no recipe, an end product is used in nothing). */
  const keys = $derived.by(() => {
    if (!tip.id) return "";
    const key = items[tip.id].key;
    const how = recipesMaking(key).length || minedFrom(key).length || droppedBy(key).length, uses = recipesUsing(key).length;
    return [how ? "R how it is made" : "", uses ? "U what it is used in" : ""].filter(Boolean).join("   ");
  });

  /** Query. A length token in px (tokens are calc() text, so parseFloat of them is NaN): measures a hidden probe sized by the token. */
  function lengthPx(token) {
    const probe = document.createElement("div");
    probe.style.cssText = `position:absolute;visibility:hidden;width:var(${token})`;
    el.append(probe);
    const px = probe.getBoundingClientRect().width;
    probe.remove();
    return px;
  }

  $effect(() => {
    if (!el) return;
    if (!info || !tip.anchor || !tip.anchor.isConnected) { if (el.matches(":popover-open")) el.hidePopover(); return; }
    if (!el.matches(":popover-open")) el.showPopover();
    const gap = lengthPx("--tooltip-gap");
    computePosition(tip.anchor, el, {strategy: "fixed", placement: "bottom-start", middleware: [offset(gap), flip({padding: gap}), shift({padding: gap})]})
      .then(({x, y}) => Object.assign(el.style, {left: `${Math.round(x)}px`, top: `${Math.round(y)}px`}));
  });

  /** Command. R and U while the pointer is on an item open the lookup (inside the lookup they drill down). */
  function onkey(e) {
    if (!tip.id || e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.target.tagName === "INPUT") return;
    if (e.code !== "KeyR" && e.code !== "KeyU") return;
    if (shortcutContext.container && e.code === shortcutContext.takeAllCode && !e.shiftKey) return; // a chest is open: this key takes all (shortcuts.js); Shift+R is the recipe
    e.preventDefault(); e.stopPropagation();
    openLookup(tip.id, e.code === "KeyR" ? "make" : "use", !!lookup.id);
  }
</script>

<svelte:window onkeydowncapture={onkey} />

<div class="item-tip" popover="manual" role="tooltip" bind:this={el}>
  {#if info}
    <strong class="tip-name">{info.name}</strong>
    {#if info.desc}<span class="tip-desc">{info.desc}</span>{/if}
    {#if info.food}<span class="tip-dim">{info.food}</span>{/if}
    {#if info.durability}<span class="tip-dim">{info.durability}</span>{/if}
    {#if info.madeAt}<span class="tip-dim">{info.madeAt}</span>{/if}
    {#if info.usedIn}<span class="tip-dim">{info.usedIn}</span>{/if}
    {#if keys}<span class="tip-keys">{keys}</span>{/if}
  {/if}
</div>
