<!--
  EditorArea — the editor groups side by side, with draggable dividers on whole squares (the kit's SplitPane).
-->
<script>
  import SplitPane from "../aviary/svelte/SplitPane.svelte";
  import EditorGroup from "./EditorGroup.svelte";
  import {layout} from "../lib/layout.svelte.js";
</script>

<div class="area">
  <SplitPane orientation="horizontal" bind:splits={layout.groupSplits}>
    {#snippet children(index)}
      {#if layout.groups[index]}{#key layout.groups[index].id}<EditorGroup group={layout.groups[index]} />{/key}{/if}
    {/snippet}
  </SplitPane>
</div>

<style>
  .area { flex: 1; min-height: var(--zero); min-width: var(--zero); position: relative; }
</style>
