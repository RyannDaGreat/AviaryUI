<!--
  DemosView — the built-in projects. Click one to open it (your edits to a demo are kept; "Start over" restores the
  original files).
-->
<script>
  import {DEMOS} from "../demos/index.js";
  import {workspace, openDemo} from "../lib/workspace.svelte.js";
  import {attempt} from "../lib/notify.svelte.js";
</script>

<div class="demos">
  {#each DEMOS as demo (demo.id)}
    {@const current = workspace.demo === demo.id}
    <div class="demo" class:current>
      <button type="button" class="open" aria-label="Open {demo.name}" onclick={() => attempt("Opening the demo", () => openDemo(demo.id))}>
        <span class="badge"><iconify-icon icon={demo.icon}></iconify-icon></span>
        <span class="text">
          <span class="title">{demo.name}{#if current}<span class="here">open</span>{/if}</span>
          <span class="summary">{demo.summary}</span>
          <span class="tags">{#each demo.tags as tag}<span class="tag">{tag}</span>{/each}</span>
        </span>
      </button>
      {#if current}<button type="button" class="again" aria-label="Start {demo.name} over" title="Start over" onclick={() => attempt("Starting over", () => openDemo(demo.id, {fresh: true}))}><iconify-icon icon="mdi:restore"></iconify-icon></button>{/if}
    </div>
  {/each}
</div>

<style>
  .demos { height: 100%; overflow: auto; }
  .demo { position: relative; box-shadow: inset var(--zero) calc(-1 * var(--line-width)) var(--line); }
  .demo.current { background: var(--selection); }
  .open { display: flex; align-items: flex-start; gap: var(--space-medium); width: var(--full); padding: var(--space-medium); border: var(--zero); background: none; text-align: left; cursor: pointer; }
  .open:hover { background: var(--hover); }
  .badge { flex: none; display: grid; place-items: center; width: var(--toolbar-height); height: var(--toolbar-height); border: var(--line-width) solid var(--line); background: var(--panel); color: var(--accent); }
  .badge iconify-icon { transform: scale(var(--button-icon-scale)); }
  .text { display: flex; flex-direction: column; gap: var(--space-small); min-width: var(--zero); }
  .title { display: flex; gap: var(--space-small); align-items: center; font-family: var(--font-label); text-transform: uppercase; font-size: var(--font-size-normal); }
  .here { color: var(--accent); font-size: var(--font-size-small); }
  .summary { color: var(--muted); line-height: 1.4; }
  .tags { display: flex; flex-wrap: wrap; gap: var(--space-small); }
  .tag { font-size: var(--font-size-small); color: var(--muted); font-family: var(--font-code); }
  .tag::before { content: "#"; }
  .again { position: absolute; top: var(--space-small); right: var(--space-small); display: grid; place-items: center; width: var(--icon-size); height: var(--icon-size); padding: var(--zero); border: var(--zero); background: none; color: var(--muted); cursor: pointer; }
  .again:hover { color: var(--accent); }
</style>
