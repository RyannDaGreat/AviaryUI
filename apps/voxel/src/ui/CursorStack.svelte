<!-- The stack you carry with the cursor in a pack or crate window. A popover, so it paints in the top layer above the dialog (a plain fixed element hides behind it). -->
<script>
  import ItemIcon from "./ItemIcon.svelte";
  let {sheet, stack, x, y} = $props();
  let el = $state(null);
  $effect(() => { if (el && !el.matches(":popover-open")) el.showPopover(); });
</script>

<div class="cursor-stack" popover="manual" bind:this={el} style:left="{x}px" style:top="{y}px"><ItemIcon {sheet} id={stack.id} />{#if stack.n > 1}<span class="count">{stack.n}</span>{/if}</div>
