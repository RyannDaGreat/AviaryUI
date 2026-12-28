<!-- Start card: shown over an empty plate. Drop a model, open one, or start from a demo. A single column of full-width rows, so no seam doubles. -->
<script>
  import {DEMOS, loadDemo} from "../lib/demos.js";
  import {openModelDialog} from "../lib/actions.js";
</script>

<div class="wrap">
  <div class="card" role="group" aria-label="Start">
    <div class="head"><span class="title">Start</span><span class="note">Drop STL, OBJ or 3MF files on the plate</span></div>
    <button class="row" type="button" onclick={openModelDialog}><iconify-icon icon="mdi:file-import-outline"></iconify-icon><span class="name">Open a model</span><span class="blurb">Ctrl+O</span></button>
    {#each DEMOS as demo (demo.id)}
      <button class="row" type="button" onclick={() => loadDemo(demo.id)}><iconify-icon icon={demo.icon}></iconify-icon><span class="name">{demo.title}</span><span class="blurb">{demo.blurb}</span></button>
    {/each}
  </div>
</div>

<style>
  .wrap { position: absolute; inset: var(--zero); display: grid; place-items: center; pointer-events: none; }
  .card { pointer-events: auto; width: min(calc(15 * var(--toolbar-step) + var(--line-width)), calc(var(--full) - 2 * var(--space-large))); background: var(--panel); border: var(--line-width) solid var(--strong-line); }
  .head { display: flex; align-items: center; justify-content: space-between; gap: var(--space-medium); height: var(--toolbar-height); padding: var(--zero) var(--text-inset); border-bottom: var(--line-width) solid var(--line); }
  .title { font-family: var(--font-label); text-transform: uppercase; letter-spacing: var(--letter-spacing); font-size: var(--font-size-small); }
  .note { color: var(--muted); font-size: var(--font-size-small); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .row { display: grid; grid-template-columns: var(--toolbar-height) minmax(0, 1fr) minmax(0, 2fr); align-items: center; width: var(--full); height: var(--toolbar-height); padding: var(--zero); border: var(--zero); border-bottom: var(--line-width) solid var(--line); background: transparent; text-align: left; cursor: pointer; }
  .row:last-child { border-bottom: var(--zero); }
  .row:hover { background: var(--hover); }
  .row iconify-icon { justify-self: center; color: var(--accent); }
  .name { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .blurb { color: var(--muted); font-size: var(--font-size-small); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; padding-right: var(--text-inset); }
</style>
