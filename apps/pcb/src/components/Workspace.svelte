<!--
  Workspace: the layout every view shares. A tool bar on top, then a left pane (library, nets, layers), the canvas in the middle
  and a right pane (properties, guide, checks) separated by movable dividers. Views fill the snippets.
-->
<script>
  import SplitPane from "../aviary/svelte/SplitPane.svelte";
  import RightPane from "./RightPane.svelte";
  import {app} from "../state/store.svelte.js";

  let {tools, left, center, inspector, onjump, checks = "both", leftLabel = "Library", leftSplit = 0.2, rightSplit = 0.72} = $props();
  // svelte-ignore state_referenced_locally -- the props only give the starting split; the user drags it afterwards
  let outer = $state([leftSplit]), inner = $state([rightSplit]);
</script>

<div class="fill">
  <div class="theme-toolbar" aria-label="Tool bar">{@render tools()}</div>
  <div class="view">
    {#if left && app.panels.left}
      <SplitPane orientation="horizontal" bind:splits={outer} minPanePx={200}>
        {#snippet children(pane)}
          {#if pane === 0}
            <section class="pane" aria-label={leftLabel}>{@render left()}</section>
          {:else}
            {@render rest()}
          {/if}
        {/snippet}
      </SplitPane>
    {:else}
      {@render rest()}
    {/if}
  </div>
</div>

{#snippet rest()}
  {#if app.panels.right}
    <SplitPane orientation="horizontal" bind:splits={inner} snapFrom="end" minPanePx={200}>
      {#snippet children(pane)}
        {#if pane === 0}
          <section class="pane" aria-label="Canvas"><div class="fill-canvas">{@render center()}</div></section>
        {:else}
          <section class="pane" aria-label="Details"><RightPane {inspector} {onjump} {checks} /></section>
        {/if}
      {/snippet}
    </SplitPane>
  {:else}
    <section class="pane" aria-label="Canvas"><div class="fill-canvas">{@render center()}</div></section>
  {/if}
{/snippet}

<style>
  .fill-canvas { position: absolute; inset: var(--zero); }
</style>
