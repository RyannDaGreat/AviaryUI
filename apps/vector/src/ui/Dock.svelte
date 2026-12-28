<!-- The right dock: properties of the selection above; layers and artboards below. Two panes split by a draggable one-pixel divider. -->
<script>
  import SplitPane from "../aviary/svelte/SplitPane.svelte";
  import Inspector from "../panels/Inspector.svelte";
  import Layers from "../panels/Layers.svelte";
  import Artboards from "../panels/Artboards.svelte";
  import {addArtboard, DEFAULT_ARTBOARD} from "../editor/actions.js";
  import {commands, context} from "../editor/registry.svelte.js";
  import {editor} from "../editor/store.svelte.js";

  const SPLIT = 0.56;  // properties get a little over half: they have more to show

  const summary = $derived(editor.selection.length === 0 ? (editor.artboardId ? "Artboard" : "Nothing selected") : editor.selection.length === 1 ? editor.selectedNodes[0]?.name : `${editor.selection.length} objects`);
</script>

<SplitPane orientation="vertical" splits={[SPLIT]}>
  {#snippet children(pane)}
    {#if pane === 0}
      <section class="pane" aria-label="Properties">
        <div class="theme-toolbar"><span class="bar-label">Properties</span><div class="bar-fill"></div><span class="bar-text summary">{summary}</span></div>
        <div class="scroll"><Inspector /></div>
      </section>
    {:else}
      <section class="pane" aria-label="Layers and artboards">
        <div class="theme-toolbar">
          <button class="theme-control theme-tab sq-3" class:active={editor.ui.dockTab === "layers"} type="button" aria-pressed={editor.ui.dockTab === "layers"} onclick={() => commands.run("show-layers", context)}>Layers</button>
          <button class="theme-control theme-tab sq-3" class:active={editor.ui.dockTab === "boards"} type="button" aria-pressed={editor.ui.dockTab === "boards"} onclick={() => commands.run("show-artboards", context)}>Artboards</button>
          <div class="bar-fill"></div>
          {#if editor.ui.dockTab === "layers"}
            <button class="icon-button theme-control" type="button" aria-label="New layer" onclick={() => commands.run("new-layer", context)}><iconify-icon icon="mdi:layers-plus"></iconify-icon></button>
          {:else}
            <button class="icon-button theme-control" type="button" aria-label="New artboard" onclick={() => addArtboard(undefined, DEFAULT_ARTBOARD.w, DEFAULT_ARTBOARD.h)}><iconify-icon icon="mdi:plus"></iconify-icon></button>
          {/if}
        </div>
        <div class="scroll">{#if editor.ui.dockTab === "layers"}<Layers />{:else}<Artboards />{/if}</div>
      </section>
    {/if}
  {/snippet}
</SplitPane>

<style>
  .pane { display: flex; flex-direction: column; height: var(--full); background: var(--panel); }
  .scroll { flex: 1; min-height: var(--zero); overflow-y: auto; margin-top: calc(-1 * var(--line-width)); }
  .summary { color: var(--text); }
  /* At this width the dock is five squares wide: its tabs take two squares each, so the add button is not cut off. */
  @media (max-width: 1000px) { .pane :global(.theme-tab.sq-3) { width: calc(2 * var(--toolbar-step) + var(--line-width)); } }
</style>
