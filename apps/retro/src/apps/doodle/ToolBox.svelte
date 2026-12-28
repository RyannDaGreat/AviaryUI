<!--
  Doodle's tool box: two columns of tool buttons with pixel icons, and under them the option box of the current tool
  (brush tips, eraser sizes, line widths, fill styles, magnifications, opaque / transparent).
  On Pebble it is a floating-style palette: a striped title strip, one-bit icons.
  Props: tool (id), options (see tools.js defaultOptions), oneBit, onpick(toolId), onoption(key, value)
-->
<script>
  import ToolIcon from "./ToolIcon.svelte";
  import {TOOL_ICONS, offsetsPath, sprayIconOffsets} from "./icons.js";
  import {TOOLS, BRUSHES, ERASER_SIZES, SPRAY_SIZES, LINE_WIDTHS, ZOOMS, FILL_STYLES, toolById} from "./tools.js";
  import {brushOffsets} from "./raster.js";

  let {tool, options, oneBit = false, onpick, onoption} = $props();

  const kind = $derived(toolById(tool).options);
  const OPT_W = 38;      // option-box art width in pixels (the box is two tool buttons wide)
  const ROW_H = 13;      // height of one option row (eraser sizes, line widths, magnifications)
  const BRUSH_CELL = 12; // one brush tip cell (3 per row)
  const FILL_ROW_H = 17; // one fill-style row
  const SPRAY_CELL = 26; // one airbrush size cell
</script>

<div class="toolbox">
  {#if oneBit}
    <div class="palette-title" aria-hidden="true"></div>
    <svg class="defs" width="0" height="0" aria-hidden="true">
      <pattern id="doodle-dither" width="2" height="2" patternUnits="userSpaceOnUse"><path d="M0 0h1v1h-1zM1 1h1v1h-1z" fill="#000" /></pattern>
    </svg>
  {/if}
  <div class="tools" role="toolbar" aria-label="Tools">
    {#each TOOLS as t (t.id)}
      <button type="button" class={["r-tool", "tool", {on: t.id === tool}]} data-tip={t.name} aria-label={t.name} aria-pressed={t.id === tool}
        data-tool={t.id} onclick={() => onpick(t.id)}>
        <ToolIcon rows={TOOL_ICONS[t.id]} {oneBit} />
      </button>
    {/each}
  </div>
  <div class="options r-sunken" aria-label="Tool options">
    {#if kind === "opacity"}
      {#each [false, true] as transparent}
        <button type="button" class={["opt", "opacity", {sel: options.transparent === transparent}]} aria-label={transparent ? "Transparent" : "Opaque"}
          data-tip={transparent ? "Draw transparent" : "Draw opaque"} onclick={() => onoption("transparent", transparent)}>
          <svg width={OPT_W} height="22" shape-rendering="crispEdges" aria-hidden="true">
            <rect x="7" y="3" width="14" height="10" fill="var(--shape-a)" />
            {#if !transparent}<rect x="13" y="7" width="18" height="13" fill="#ffffff" stroke="currentColor" />{/if}
            <path d="M18 9h8v8h-8z" fill="var(--shape-b)" />
          </svg>
        </button>
      {/each}
    {:else if kind === "eraser"}
      {#each ERASER_SIZES as size, i}
        <button type="button" class={["opt", "row", {sel: options.eraser === i}]} aria-label="Eraser {size} pixels" onclick={() => onoption("eraser", i)}>
          <svg width={OPT_W} height={ROW_H} shape-rendering="crispEdges" aria-hidden="true">
            <rect x={(OPT_W - size) / 2} y={(ROW_H - size) / 2} width={size} height={size} fill="currentColor" />
          </svg>
        </button>
      {/each}
    {:else if kind === "zoom"}
      {#each ZOOMS as zoom, i}
        <button type="button" class={["opt", "row", "text", {sel: options.magnify === i}]} aria-label="Magnify {zoom} times" onclick={() => onoption("magnify", i)}>{zoom}x</button>
      {/each}
    {:else if kind === "brush"}
      <div class="brushes">
        {#each BRUSHES as brush, i}
          <button type="button" class={["opt", {sel: options.brush === i}]} aria-label="{brush.shape} brush {brush.size}" onclick={() => onoption("brush", i)}>
            <svg width={BRUSH_CELL} height={BRUSH_CELL} shape-rendering="crispEdges" aria-hidden="true">
              <path fill="currentColor" d={offsetsPath(brushOffsets(brush.shape, brush.size), BRUSH_CELL / 2, BRUSH_CELL / 2)} />
            </svg>
          </button>
        {/each}
      </div>
    {:else if kind === "spray"}
      <div class="sprays">
        {#each SPRAY_SIZES as size, i}
          <button type="button" class={["opt", {sel: options.spray === i}]} aria-label="Spray {size} pixels" onclick={() => onoption("spray", i)}>
            <svg width={SPRAY_CELL} height={SPRAY_CELL} shape-rendering="crispEdges" aria-hidden="true">
              <path fill="currentColor" d={offsetsPath(sprayIconOffsets(size), SPRAY_CELL / 2, SPRAY_CELL / 2)} />
            </svg>
          </button>
        {/each}
      </div>
    {:else if kind === "width"}
      {#each LINE_WIDTHS as width, i}
        <button type="button" class={["opt", "row", {sel: options.width === i}]} aria-label="Line width {width}" onclick={() => onoption("width", i)}>
          <svg width={OPT_W} height={ROW_H - 2} shape-rendering="crispEdges" aria-hidden="true">
            <rect x="4" y={Math.floor((ROW_H - 2 - width) / 2)} width={OPT_W - 8} height={width} fill="currentColor" />
          </svg>
        </button>
      {/each}
    {:else if kind === "fill"}
      {#each FILL_STYLES as style}
        <button type="button" class={["opt", "row", {sel: options.fill === style.id}]} aria-label={style.name} data-tip={style.name} onclick={() => onoption("fill", style.id)}>
          <svg width={OPT_W} height={FILL_ROW_H} shape-rendering="crispEdges" aria-hidden="true">
            <rect x="5.5" y="3.5" width={OPT_W - 11} height={FILL_ROW_H - 7}
              fill={style.id === "outline" ? "none" : oneBit ? "url(#doodle-dither)" : "var(--fill-grey)"} stroke={style.id === "fill" ? "none" : "currentColor"} />
          </svg>
        </button>
      {/each}
    {/if}
  </div>
</div>

<style>
  .toolbox {
    --tool: 25px; --cols: 2; --opt-h: 70px; --opt-pad: 2px; --gap: 2px; --pad: 3px; --title-h: 9px;
    --shape-a: #808080; --shape-b: #000000; --fill-grey: #808080;
    display: flex; flex-direction: column; align-items: center; gap: var(--gap); padding: var(--pad); flex: none;
  }
  .tools { display: grid; grid-template-columns: repeat(var(--cols), var(--tool)); grid-auto-rows: var(--tool); }
  .tool { min-width: 0; width: var(--tool); height: var(--tool); padding: 0; }
  .tool :global(svg) { display: block; }
  .options { width: calc(var(--tool) * var(--cols)); height: var(--opt-h); padding: var(--opt-pad); display: flex; flex-direction: column;
    align-items: stretch; justify-content: space-evenly; overflow: hidden; }
  .opt { border: 0; padding: 0; background: none; color: var(--r-window-text); display: flex; align-items: center; justify-content: center; }
  .opt svg { display: block; }
  .opt.sel { background: var(--r-select); color: var(--r-select-text); }
  .row.text { font: inherit; height: calc(var(--opt-h) / 5); }
  .brushes { display: grid; grid-template-columns: repeat(3, 1fr); grid-auto-rows: 1fr; height: 100%; }
  .sprays { display: grid; grid-template-columns: repeat(2, 1fr); grid-auto-rows: 1fr; height: 100%; }
  .palette-title { display: none; }
  .defs { position: absolute; }

  /* Pebble: a floating-style palette with a striped title strip and a hard black frame. */
  :global(.os[data-skin="pebble"]) .toolbox {
    --tool: 24px; --pebble-stripes: repeating-linear-gradient(to bottom, #000 0 1px, #fff 1px 2px);
    padding: 0; gap: 0; margin: var(--pad); align-self: flex-start; background: #fff; border: 1px solid #000; box-shadow: 1px 1px 0 #000;
    --shape-a: #000;
  }
  :global(.os[data-skin="pebble"]) .palette-title { display: block; align-self: stretch; height: var(--title-h); background: var(--pebble-stripes);
    background-clip: content-box; padding: 1px; border-bottom: 1px solid #000; }
  :global(.os[data-skin="pebble"]) .tools { gap: 0; }
  :global(.os[data-skin="pebble"]) .tool { box-shadow: inset -1px -1px #000; background: #fff; }
  :global(.os[data-skin="pebble"]) .tool.on, :global(.os[data-skin="pebble"]) .tool:active { background: #000; }
  :global(.os[data-skin="pebble"]) .tool.on :global(svg), :global(.os[data-skin="pebble"]) .tool:active :global(svg) { filter: invert(1); }
  :global(.os[data-skin="pebble"]) .options { box-shadow: none; border-top: 1px solid #000; background: #fff; }
  :global(.os[data-skin="pebble"]) .opt { color: #000; }
  :global(.os[data-skin="pebble"]) .opt.sel { background: #000; color: #fff; }
</style>
