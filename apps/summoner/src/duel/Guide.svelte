<!--
  Guide: the teaching panel of the tutorial and puzzle duels. The steps move on by themselves when the game reaches the state a step waits for.
  A step marked `manual` waits for the Next button (its moment has already passed by the time it shows). A puzzle also offers hints, one at a time, and says when the turn has passed without a win.
-->
<script>
  import {tick} from 'svelte';

  let {guide, game, version} = $props();
  let reached = $state(0), hints = $state(0), hidden = $state(false), panel = $state();

  /** Command. Shows one more hint and scrolls the panel down to it (the panel has a height limit, so a new hint would be out of sight). */
  async function showHint() { hints++; await tick(); panel?.scrollTo({top: panel.scrollHeight}); }

  $effect(() => {  // a step is finished once its test holds; the panel never goes back
    void version;
    while (reached < guide.steps.length - 1 && !guide.steps[reached].manual && guide.steps[reached].done(game)) reached++;
  });
  let step = $derived(guide.steps[reached]);
  let failed = $derived((void version, guide.failed?.(game) ?? false));
  let solved = $derived((void version, guide.solved?.(game) ?? false));
</script>

{#if !hidden}
  <aside class="guide theme-dialog" aria-label="Guide" data-testid="guide" bind:this={panel}>
    <header class="theme-toolbar">
      <span class="bar-text">{guide.name} · {reached + 1} of {guide.steps.length}</span>
      <div class="bar-fill"></div>
      <button class="icon-button theme-control" type="button" aria-label="Hide guide" onclick={() => { hidden = true; }}><iconify-icon icon="mdi:close"></iconify-icon></button>
    </header>
    <div class="body">
      <h2 class="heading">{solved ? 'Solved' : failed ? 'Not this time' : step.title}</h2>
      <p>{solved ? guide.solvedText : failed ? guide.failedText : step.text}</p>
      {#if step.manual && !failed && reached < guide.steps.length - 1}<button class="theme-control" type="button" onclick={() => { reached++; }}>Next</button>{/if}
      {#if guide.hints && !solved}
        {#each guide.hints.slice(0, hints) as hint}<p class="hint">{hint}</p>{/each}
        {#if hints < guide.hints.length}<button class="theme-control" type="button" onclick={showHint}>Show a hint</button>{/if}
      {/if}
    </div>
  </aside>
{:else}
  <button class="theme-control reopen" type="button" onclick={() => { hidden = false; }}>Guide</button>
{/if}

<style>
  .guide { flex: none; background: var(--panel); color: var(--text); border-bottom: var(--line-width) solid var(--accent); display: flex; flex-direction: column; max-height: var(--guide-height); overflow-y: auto; }
  .body { display: flex; flex-direction: column; gap: var(--space-small); padding: var(--space-medium); }
  .guide h2, .guide p { margin: var(--zero); }
  .body :global(.theme-control) { align-self: flex-start; }
  .hint { color: var(--warn); }
  .reopen { flex: none; }
</style>
