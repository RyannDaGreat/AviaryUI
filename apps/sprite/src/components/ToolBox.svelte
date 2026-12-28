<!--
  The tool column: tools two to a row, each row a bar of two squares so stacked rows share their lines; below them
  the two colours (primary, secondary) and the swap button.
-->
<script>
  import {untrack} from "svelte";
  import {TOOLS} from "../lib/editor.svelte.js";
  import {run} from "../lib/commands.js";
  import {pixelToHex, pushRecent} from "../lib/color.js";
  import {refs, ui} from "../lib/app.svelte.js";

  const RECENT_MAX = 96;  // more than the column can show on any screen

  let {ed} = $props();
  const rows = Array.from({length: Math.ceil(TOOLS.length / 2)}, (_, row) => TOOLS.slice(row * 2, row * 2 + 2));
  $effect(() => { if (ed.primary >>> 24) ui.recent = pushRecent(untrack(() => ui.recent), ed.primary, RECENT_MAX); });
  const cssColor = pixel => (pixel >>> 24 ? pixelToHex(pixel) : "transparent");
</script>

<nav class="tools" aria-label="Tools">
  {#each rows as row}
    <div class="theme-toolbar">
      {#each row as tool}
        <button class="icon-button theme-control" class:active={ed.tool === tool.id} type="button" aria-pressed={ed.tool === tool.id}
          aria-label={tool.name} title="{tool.name} ({tool.key.toUpperCase()})" onclick={() => (ed.tool = tool.id)}>
          <iconify-icon icon={tool.icon}></iconify-icon>
        </button>
      {/each}
    </div>
  {/each}
  <div class="theme-toolbar" aria-label="Colours">
    <button class="icon-button theme-control swatch" type="button" aria-label="Primary colour" onclick={() => refs.dialogs.color.open("primary")}><span class="chip"><span class="fill" style:background={cssColor(ed.primary)}></span></span></button>
    <button class="icon-button theme-control swatch" type="button" aria-label="Secondary colour" onclick={() => refs.dialogs.color.open("secondary")}><span class="chip"><span class="fill" style:background={cssColor(ed.secondary)}></span></span></button>
  </div>
  <div class="theme-toolbar" aria-label="Colour actions">
    <button class="icon-button theme-control" type="button" aria-label="Swap colours (X)" title="Swap colours (X)" onclick={() => run("swapColors")}><iconify-icon icon="mdi:swap-horizontal"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Eraser colour" title="Secondary: clear" onclick={() => (ed.secondary = 0)}><iconify-icon icon="mdi:water-off-outline"></iconify-icon></button>
  </div>
  <div class="recent" role="group" aria-label="Recent colours">
    {#each ui.recent as pixel (pixel)}
      <button class="recent-swatch" type="button" style:background={cssColor(pixel)} aria-label={pixelToHex(pixel)} title={pixelToHex(pixel)} onclick={() => (ed.primary = pixel)} oncontextmenu={event => { event.preventDefault(); ed.secondary = pixel; }}></button>
    {/each}
  </div>
</nav>

<style>
  .tools { width: var(--tool-column-width); flex: none; display: flex; flex-direction: column; background: var(--panel); }
  .tools .theme-toolbar { flex: none; }
  /* A colour square: the colour on a checkerboard of the canvas's colours, so transparent shows as transparent. */
  .chip { display: block; width: calc(var(--toolbar-height) / 2); height: calc(var(--toolbar-height) / 2); border: var(--line-width) solid var(--strong-line);
    background-image: conic-gradient(var(--checker-b) 25%, var(--checker-a) 0 50%, var(--checker-b) 0 75%, var(--checker-a) 0); background-size: calc(var(--toolbar-height) / 4) calc(var(--toolbar-height) / 4); }
  .recent { flex: 1; min-height: var(--zero); overflow: hidden; display: grid; grid-template-columns: repeat(4, 1fr); align-content: start; padding: var(--zero); margin-top: calc(-1 * var(--line-width)); border-top: var(--line-width) solid var(--line); }
  .recent-swatch { aspect-ratio: 1; border: var(--zero); padding: var(--zero); cursor: pointer; }
  .recent-swatch:hover { outline: var(--line-width) solid var(--text); outline-offset: calc(-1 * var(--line-width)); }
  .fill { display: block; width: var(--full); height: var(--full); }
</style>
