<!-- LibrariesDialog: the bundled libraries, what each offers, a button to add its #include, and its examples. Libraries are linked only when a sketch includes them. -->
<script>
  import Modal from "../aviary/svelte/Modal.svelte";
  import {REGISTRY} from "../libs/registry.js";
  import {squares} from "../aviary/bar/squares.js";

  let {oninclude = () => {}, onexample = () => {}} = $props();
  let modal, selectedId = $state(REGISTRY[0].id);
  const library = $derived(REGISTRY.find(entry => entry.id === selectedId));
  const methods = $derived(library?.api ?? []);
  export const open = () => modal.open();
</script>

<Modal bind:this={modal} title="Library manager" class="wide" cancel="Close">
  <div class="layout">
    <ul class="list" aria-label="Libraries">
      {#each REGISTRY as entry (entry.id)}
        <li><button type="button" class:active={entry.id === selectedId} aria-pressed={entry.id === selectedId} onclick={() => (selectedId = entry.id)}><span>{entry.name}</span><span class="version">{entry.version ?? ""}</span></button></li>
      {/each}
    </ul>
    {#if library}
      <div class="detail">
        <h2>{library.name} <span class="version">{library.version ?? ""}</span></h2>
        <p>{library.description ?? ""}</p>
        <p class="meta">{library.kind === "header-only" ? "Compiled with your sketch" : "Precompiled"} · <code>{library.headers.map(h => `#include <${h}>`).join("  ")}</code></p>
        <div class="actions"><button class="theme-control" type="button" use:squares={{min: 4}} onclick={() => { modal.close(); oninclude(library); }}>Add #include</button></div>
        <h3>Examples</h3>
        <ul class="examples">
          {#each library.examples ?? [] as example (example.id)}
            <li><button type="button" onclick={() => { modal.close(); onexample(library, example); }}><span class="ename">{example.name}</span><span class="edesc">{example.description}</span></button></li>
          {/each}
        </ul>
        {#if methods.length}
          <h3>Functions</h3>
          <ul class="api">{#each methods as item}<li><code>{item.signature ?? item.name}</code><span>{item.doc ?? ""}</span></li>{/each}</ul>
        {/if}
      </div>
    {/if}
  </div>
</Modal>

<style>
  .layout { display: grid; grid-template-columns: calc(var(--toolbar-height) * 5) 1fr; gap: var(--space-large); height: 60vh; }
  .list, .examples, .api { list-style: none; margin: var(--zero); padding: var(--zero); }
  .list { border: var(--line-width) solid var(--line); overflow: auto; }
  .list button, .examples button { display: flex; justify-content: space-between; align-items: center; gap: var(--space-small); width: var(--full); height: var(--toolbar-height); padding: var(--zero) var(--text-inset); background: var(--panel); border: none; border-bottom: var(--line-width) solid var(--line); cursor: pointer; text-align: left; }
  .list button:hover, .examples button:hover { background: var(--hover); }
  .list button.active { color: var(--accent); background: var(--selection); }
  .version { color: var(--muted); font-size: var(--font-size-small); }
  .detail { overflow: auto; }
  h2, h3 { margin: var(--zero); font-family: var(--font-label); text-transform: uppercase; letter-spacing: var(--letter-spacing); }
  h2 { font-size: var(--font-size-normal); color: var(--accent); }
  h3 { margin-top: var(--space-large); font-size: var(--font-size-small); color: var(--muted); }
  p { margin: var(--space-small) var(--zero); }
  .meta { color: var(--muted); font-size: var(--font-size-small); }
  code { font-family: var(--font-code); font-size: var(--font-size-small); }
  .actions { margin: var(--space-medium) var(--zero); }
  .examples { border: var(--line-width) solid var(--line); margin-top: var(--space-small); }
  .examples button { flex-direction: column; align-items: flex-start; justify-content: center; gap: var(--zero); }
  .ename { font-size: var(--font-size-normal); }
  .edesc { color: var(--muted); font-size: var(--font-size-small); }
  .api li { display: flex; gap: var(--space-medium); padding: var(--zero) var(--zero); height: var(--row-height); align-items: center; font-size: var(--font-size-small); }
  .api span { color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
</style>
