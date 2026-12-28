<!--
  ToolDock: the colours and the tools in one row of squares, docked at the bottom centre of the photo. The foreground and
  background colours open the colour dialog; the arrow swaps them. Each tool is one square; the current one carries the
  accent underline.
-->
<script>
  import {TOOLS} from "../tools/registry.js";
  import {selectTool} from "../tools/registry.js";
  import {app, openDialog, swapColors} from "../state/app.svelte.js";
  import {scrollEdges} from "../aviary/javascript/scroll-edges.js";

  /** Pure function. A tool's tooltip: its name and its shortcut key. @example toolTitle({label: "Brush", key: "b"}) // "Brush (B)" */
  const toolTitle = tool => `${tool.label} (${tool.key.toUpperCase()})`;
</script>

<div class="theme-toolbar framed dock scroll-edges" role="toolbar" aria-label="Tools" use:scrollEdges>
  <button class="icon-button theme-control swatch" type="button" aria-label="Foreground colour" title="Foreground colour" style:--swatch={app.fg} onclick={() => openDialog("color", {target: "fg"})}><span></span></button>
  <button class="icon-button theme-control swatch" type="button" aria-label="Background colour" title="Background colour" style:--swatch={app.bg} onclick={() => openDialog("color", {target: "bg"})}><span></span></button>
  <button class="icon-button theme-control" type="button" aria-label="Swap colours" title="Swap colours (X)" onclick={swapColors}><iconify-icon icon="mdi:swap-horizontal"></iconify-icon></button>
  {#each TOOLS as tool (tool.id)}
    <button class="icon-button theme-control" class:active={app.tool === tool.id} type="button" aria-pressed={app.tool === tool.id} aria-label={tool.label} title={toolTitle(tool)} onclick={() => selectTool(tool.id)}><iconify-icon icon={tool.icon}></iconify-icon></button>
  {/each}
</div>

<style>
  .dock { min-width: var(--zero); max-width: var(--full); }
  .swatch span { display: block; width: var(--swatch-size); height: var(--swatch-size); background: var(--swatch); }  /* a colour chip, no frame of its own: the button is the only border */
</style>
