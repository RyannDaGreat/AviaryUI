<!--
  EmptyEditor — what an editor group shows with no tab open: the mark, square tiles for the first things to do, the
  shortcuts that matter, and the recent projects.
-->
<script>
  import Logo from "./Logo.svelte";
  import {runCommand, hintOf} from "../lib/commands.svelte.js";
  import {workspace, openStored} from "../lib/workspace.svelte.js";
  import {attempt} from "../lib/notify.svelte.js";

  const TILES = [
    {label: "New file", icon: "mdi:file-plus-outline", command: "file.newFile"},
    {label: "Open folder", icon: "mdi:folder-open-outline", command: "file.openFolder"},
    {label: "Import zip", icon: "mdi:folder-zip-outline", command: "file.importZip"},
    {label: "Demos", icon: "mdi:shape-outline", command: "view.demos"},
  ];
  const SHORTCUTS = [
    ["Go to file", "view.quickOpen"], ["Command palette", "view.palette"], ["Find in files", "edit.findInFiles"],
    ["Terminal", "view.terminal"], ["Run file", "run.file"], ["Split editor", "view.splitEditor"],
  ];
  const RECENT_COUNT = 4;  // projects listed: enough to switch back, short enough to fit beside the tiles on a small window
  const recent = $derived(workspace.list.filter(entry => entry.id !== workspace.id).slice(0, RECENT_COUNT));
</script>

<div class="empty">
  <div class="mark"><Logo size="calc(3 * var(--toolbar-height))" /></div>
  <h1>Penguin Code</h1>
  <p class="tagline">A code editor that runs in your browser. Your files stay on your computer.</p>
  <div class="tiles">
    {#each TILES as tile}
      <button type="button" class="theme-control tile" onclick={() => runCommand(tile.command)}><iconify-icon icon={tile.icon}></iconify-icon><span>{tile.label}</span></button>
    {/each}
  </div>
  <div class="columns">
    <dl class="keys">
      {#each SHORTCUTS as [label, id]}<div><dt>{label}</dt><dd><kbd>{hintOf(id)}</kbd></dd></div>{/each}
    </dl>
    {#if recent.length}
      <div class="recent">
        <h2>Recent</h2>
        {#each recent as entry (entry.id)}<button type="button" onclick={() => attempt("Opening the project", () => openStored(entry.id))}><iconify-icon icon={entry.kind === "disk" ? "mdi:folder-outline" : "mdi:shape-outline"}></iconify-icon>{entry.name}</button>{/each}
      </div>
    {/if}
  </div>
</div>

<style>
  .empty { position: absolute; inset: var(--zero); overflow: auto; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: var(--space-medium); padding: var(--space-large); text-align: center; }
  .mark { color: var(--accent); }
  h1 { margin: var(--zero); font-family: var(--font-label); font-weight: normal; text-transform: uppercase; letter-spacing: 0.3em; font-size: var(--font-size-normal); }  /* the product name: Futura medium, widely spaced, as a brand line */
  .tagline { margin: var(--zero); color: var(--muted); max-width: calc(14 * var(--toolbar-step)); line-height: 1.5; }
  .tiles { display: grid; grid-template-columns: repeat(4, calc(3 * var(--toolbar-step) + var(--line-width))); gap: var(--space-medium); margin-top: var(--space-medium); }
  .tile { flex-direction: column; justify-content: center; gap: var(--space-medium); height: calc(3 * var(--toolbar-step) + var(--line-width)); border: var(--line-width) solid var(--line); }
  .tile iconify-icon { transform: scale(2.2); color: var(--accent); margin-bottom: var(--space-small); }
  .tile:hover:not(:disabled) { border-color: var(--strong-line); }
  .columns { display: flex; flex-wrap: wrap; justify-content: center; gap: calc(var(--space-large) * 2); margin-top: var(--space-medium); text-align: left; }
  .keys { margin: var(--zero); display: grid; gap: var(--space-small); }
  .keys div { display: flex; gap: var(--space-large); justify-content: space-between; min-width: calc(7 * var(--toolbar-step)); }
  dt { color: var(--muted); }
  dd { margin: var(--zero); }
  h2 { margin: var(--zero) var(--zero) var(--space-small); font-family: var(--font-label); font-weight: normal; text-transform: uppercase; font-size: var(--font-size-small); color: var(--muted); }
  .recent { display: flex; flex-direction: column; align-items: flex-start; }
  .recent button { display: flex; gap: var(--space-small); align-items: center; border: var(--zero); background: none; padding: var(--zero); height: var(--menu-row-height); cursor: pointer; color: var(--text); }
  .recent button:hover { color: var(--accent); }
</style>
