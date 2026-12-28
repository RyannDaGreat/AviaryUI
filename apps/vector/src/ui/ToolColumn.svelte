<!-- The tool column: one square per tool, a single column of shared one-pixel seams. -->
<script>
  import {editor, TOOLS} from "../editor/store.svelte.js";
  import {commands, context, keysText} from "../editor/registry.svelte.js";
</script>

<nav class="tools joined-controls" aria-label="Tools">
  {#each TOOLS as tool}
    <button class="icon-button theme-control" class:active={editor.tool === tool.id} type="button" aria-label={tool.label} aria-pressed={editor.tool === tool.id} title="{tool.label} ({keysText(commands.get(`tool-${tool.id}`).keys)})" onclick={() => commands.run(`tool-${tool.id}`, context)}><iconify-icon icon={tool.icon}></iconify-icon></button>
  {/each}
</nav>

<style>
  .tools { display: flex; flex-direction: column; width: var(--toolbar-height); flex: none; overflow-y: auto; scrollbar-width: none; background: var(--panel); }
  :global(:root body) .tools :global(button.theme-control) { height: var(--toolbar-height); flex: none; margin-left: var(--zero); margin-top: calc(-1 * var(--line-width)); }
  :global(:root body) .tools :global(button.theme-control:first-child) { margin-top: var(--zero); }
  .tools :global(button.theme-control.active) { background: var(--selection); color: var(--accent); }
</style>
