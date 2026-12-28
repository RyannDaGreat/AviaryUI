<!--
  Palette: every tile and object the editor can place, grouped, as square buttons drawn with the level's own art.
  Choosing an item makes it the brush. Buttons are whole squares and share one-pixel borders, so a pane that is N
  squares wide holds exactly N columns.
-->
<script>
  import {TILES, TILE_GROUPS} from "../game/tiles.js";
  import {ENTITY_TYPES, ENTITY_GROUPS} from "../game/entities.js";
  import {drawIcon} from "../game/render.js";
  import {TILE} from "../game/constants.js";

  /** editor: the Editor; art: createArt(); onpick(): called after a brush is chosen */
  let {editor, art, onpick} = $props();

  const ICON_SCALE = 2;  // art px are drawn this many device px wide in a palette button
  const ICON_PX = TILE * ICON_SCALE;
  const DECOR = "Decor";
  const sections = $derived([
    {title: "Tiles", groups: TILE_GROUPS.map(name => ({name, items: TILES.filter(t => t.group === name).map(t => ({kind: "tile", id: t.code, label: t.label}))}))},
    {title: "Objects", groups: ENTITY_GROUPS.map(name => ({name, items: ENTITY_TYPES.filter(t => t.group === name).map(t => ({kind: "entity", id: t.type, label: t.label}))}))},
  ]);

  /** Command (draws). Svelte action: paints a palette item's art into its canvas, again when the level's theme changes. */
  function icon(node, params) {
    const paint = ({item, theme}) => drawIcon(node, art, item, theme);
    paint(params);
    return {update: paint};
  }

  /** Command. Makes an item the brush; decor goes to the back layer and everything else to the main layer. */
  function choose(item) {
    editor.brush = {kind: item.kind, id: item.id};
    if (item.kind === "tile") {
      const decor = TILES.find(t => t.code === item.id).group === DECOR;
      if (decor && editor.layer === "main") editor.layer = "back";
      if (!decor && editor.layer !== "main") editor.layer = "main";
    }
    if (editor.tool === "erase" || editor.tool === "select" || editor.tool === "pick") editor.tool = "paint";
    onpick?.();
  }
</script>

<div class="palette" role="group" aria-label="Palette">
  {#each sections as section}
    <div class="theme-toolbar"><span class="bar-label">{section.title}</span></div>
    {#each section.groups as group}
      <div class="group-name bar-label">{group.name}</div>
      <div class="grid joined-controls">
        {#each group.items as item}
          {@const on = editor.brush.kind === item.kind && editor.brush.id === item.id}
          <button class="theme-control swatch" class:active={on} type="button" aria-label={item.label} aria-pressed={on} onclick={() => choose(item)}>
            <canvas width={ICON_PX} height={ICON_PX} use:icon={{item, theme: editor.level.theme}}></canvas>
          </button>
        {/each}
      </div>
    {/each}
  {/each}
</div>

<style>
  .palette { height: var(--full); overflow-y: auto; background: var(--panel); }
  .group-name { height: var(--row-height); }
  .grid { display: flex; flex-wrap: wrap; padding-top: var(--line-width); margin-bottom: calc(-1 * var(--line-width)); }
  /* Rows share their top and bottom lines: each swatch overlaps the row above by one line. */
  :global(:root body) .grid .swatch { width: var(--toolbar-height); height: var(--toolbar-height); padding: var(--zero); margin-top: calc(-1 * var(--line-width)); display: grid; place-items: center; }
  .swatch canvas { width: calc(var(--toolbar-height) - 2 * var(--space-small)); height: calc(var(--toolbar-height) - 2 * var(--space-small)); image-rendering: pixelated; }
  :global(:root body) .grid .swatch.active { border-color: var(--accent); background: var(--selection); z-index: var(--sticky-layer); }
</style>
