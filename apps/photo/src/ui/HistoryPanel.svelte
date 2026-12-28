<!-- HistoryPanel: every step of the active document. Click a step to go there; steps after the current one are dimmed (a new edit replaces them). -->
<script>
  import {tick} from "svelte";
  import {activeEditor} from "../state/app.svelte.js";

  let editor = $derived(activeEditor());
  let list = $state();

  /** Command. Keep the current step in view when the history changes. */
  $effect(() => {
    void editor?.index;
    tick().then(() => list?.querySelector("[aria-current=step]")?.scrollIntoView({block: "nearest"}));
  });
</script>

<div class="panel">
  <div class="theme-toolbar"><span class="bar-label joined-control bar-fill title">{editor ? `${editor.index + 1} of ${editor.entries.length}` : "History"}</span></div>
  <ol class="steps" bind:this={list} aria-label="History">
    {#each editor?.entries ?? [] as entry, at (entry.id)}
      <li><button class="step" class:future={at > editor.index} type="button" aria-current={at === editor.index ? "step" : undefined} onclick={() => editor.jump(at)}><iconify-icon icon={entry.icon}></iconify-icon><span>{entry.label}</span></button></li>
    {/each}
  </ol>
</div>

<style>
  .panel { display: flex; flex-direction: column; height: var(--full); min-height: var(--zero); }
  .title { justify-content: flex-start; }
  .steps { flex: 1 1 var(--zero); min-height: var(--zero); overflow-y: auto; margin: var(--zero); padding: var(--zero); list-style: none; background: var(--panel); border-left: var(--line-width) solid var(--line); }
  .step { display: flex; align-items: center; gap: var(--space-small); width: var(--full); height: var(--row-height); padding: var(--zero) var(--space-small); border: var(--zero); border-bottom: var(--line-width) solid var(--line); background: none; color: var(--text); text-align: left; cursor: pointer; font-size: var(--font-size-normal); }
  .step:hover { background: var(--hover); }
  .step[aria-current=step] { background: var(--selection); color: var(--accent); }
  .step.future { color: var(--muted); }
  .step span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
</style>
