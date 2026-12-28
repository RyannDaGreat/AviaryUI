<!--
  InsertTab — the Insert ribbon tab: text box; shapes (the searchable gallery of every preset, plus one-click common
  shapes); line, arrow, elbow and curved connector tools; image, table (grid picker or any size), chart (type menu, then
  the data editor), icons (searchable picker); symbols, slide number and date. A drawing tool (app.tool) stays lit until
  the canvas has drawn with it. Controls are direct children of the ribbon bar, in whole squares.
-->
<script>
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import {app, currentSlide} from "../lib/state/app.svelte.js";
  import {GEOMS} from "../lib/model/shapes.js";
  import {CHART_TYPES} from "../lib/model/chart.js";
  import {insertImagesFromComputer} from "../io/assets.js";
  import ShapeGallery from "../elements/ShapeGallery.svelte";
  import TablePicker from "../elements/TablePicker.svelte";
  import {insertTable, insertChart, insertSymbol, insertFooter, elementDialogs, armTool, SYMBOLS} from "../elements/insert.svelte.js";

  let shapesOpen = $state(false), tableOpen = $state(false), symbolsOpen = $state(false);
  const canInsert = $derived(Boolean(currentSlide()) && (app.view === "normal" || app.view === "master"));
  const QUICK = [
    {geom: "rect", icon: "mdi:square-outline"}, {geom: "roundRect", icon: "mdi:square-rounded-outline"}, {geom: "ellipse", icon: "mdi:circle-outline"},
    {geom: "triangle", icon: "mdi:triangle-outline"}, {geom: "arrowRight", icon: "mdi:arrow-right-bold-outline"}, {geom: "star5", icon: "mdi:star-outline"},
  ];
  const LINES = [
    {id: "line", label: "Line", icon: "mdi:vector-line", tool: {type: "connector", route: "straight", headEnd: "none", tailEnd: "none"}},
    {id: "arrow", label: "Arrow", icon: "mdi:arrow-top-right", tool: {type: "connector", route: "straight", headEnd: "none", tailEnd: "triangle"}},
    {id: "elbow", label: "Elbow connector", icon: "mdi:vector-polyline", tool: {type: "connector", route: "elbow", headEnd: "none", tailEnd: "triangle"}},
    {id: "curved", label: "Curved connector", icon: "mdi:vector-curve", tool: {type: "connector", route: "curved", headEnd: "none", tailEnd: "triangle"}},
  ];
  const chartItems = CHART_TYPES.map(t => ({value: t.value, label: `${t.label} chart`, icon: t.icon}));

  /** Query. Whether a connector tool is the active one. @param {object} tool */
  function lineActive(tool) {
    const t = app.tool;
    return t?.type === "connector" && t.route === tool.route && t.tailEnd === tool.tailEnd;
  }
</script>

<button class="theme-control labelled" class:active={app.tool?.type === "textbox"} type="button" use:squares={{min: 3}} aria-pressed={app.tool?.type === "textbox"}
  title="Drag to draw" disabled={!canInsert} onclick={() => armTool({type: "textbox"})}><iconify-icon icon="mdi:format-text-variant-outline"></iconify-icon>Text box</button>

<span class="ribbon-gap"></span>

<div class="bar-slot sq-3">
  <Dropdown items={[]} action bind:open={shapesOpen} menuSquares={12} ariaLabel="Shapes" triggerClass={app.tool?.type === "shape" ? "menu-label active" : "menu-label"}>
    {#snippet trigger()}<span class="labelled"><iconify-icon icon="mdi:shape-outline"></iconify-icon>Shapes<iconify-icon class="caret" icon="mdi:chevron-down"></iconify-icon></span>{/snippet}
    {#snippet header()}<ShapeGallery current={app.tool?.type === "shape" ? app.tool.geom : null} onpick={geom => { app.tool = {type: "shape", geom}; shapesOpen = false; }} />{/snippet}
  </Dropdown>
</div>
{#each QUICK as q}
  <button class="icon-button theme-control" class:active={app.tool?.type === "shape" && app.tool.geom === q.geom} type="button" aria-label={GEOMS[q.geom].name}
    aria-pressed={app.tool?.type === "shape" && app.tool.geom === q.geom} disabled={!canInsert} onclick={() => armTool({type: "shape", geom: q.geom})}><iconify-icon icon={q.icon}></iconify-icon></button>
{/each}
{#each LINES as l}
  <button class="icon-button theme-control" class:active={lineActive(l.tool)} type="button" aria-label={l.label} aria-pressed={lineActive(l.tool)} disabled={!canInsert}
    onclick={() => armTool(l.tool)}><iconify-icon icon={l.icon}></iconify-icon></button>
{/each}

<span class="ribbon-gap"></span>

<button class="theme-control labelled" type="button" use:squares={{min: 2}} disabled={!canInsert} onclick={insertImagesFromComputer}><iconify-icon icon="mdi:image-outline"></iconify-icon>Image</button>
<div class="bar-slot sq-3">
  <Dropdown items={[]} action bind:open={tableOpen} menuSquares={6} triggerClass="menu-label" ariaLabel="Table">
    {#snippet trigger()}<span class="labelled"><iconify-icon icon="mdi:table-large-plus"></iconify-icon>Table<iconify-icon class="caret" icon="mdi:chevron-down"></iconify-icon></span>{/snippet}
    {#snippet header()}<TablePicker onpick={(rows, cols) => { tableOpen = false; if (canInsert) insertTable(rows, cols); }} />{/snippet}
  </Dropdown>
</div>
<div class="bar-slot sq-3">
  <Dropdown items={chartItems} action menuSquares={4} triggerClass="menu-label" ariaLabel="Chart" onchange={type => canInsert && insertChart(type)}>
    {#snippet trigger()}<span class="labelled"><iconify-icon icon="mdi:chart-box-outline"></iconify-icon>Chart<iconify-icon class="caret" icon="mdi:chevron-down"></iconify-icon></span>{/snippet}
    {#snippet item(it)}<span class="icon-row"><iconify-icon icon={it.icon}></iconify-icon>{it.label}</span>{/snippet}
  </Dropdown>
</div>
<button class="theme-control labelled" type="button" use:squares={{min: 2}} disabled={!canInsert} onclick={() => elementDialogs.icons = true}><iconify-icon icon="mdi:emoticon-happy-outline"></iconify-icon>Icons</button>

<span class="ribbon-gap"></span>

<div class="bar-slot sq-1">
  <Dropdown items={[]} action bind:open={symbolsOpen} menuSquares={8} triggerClass="icon-button" ariaLabel="Symbol" title="Symbol">
    {#snippet trigger()}<iconify-icon icon="mdi:omega"></iconify-icon>{/snippet}
    {#snippet header()}
      <div class="symbols">
        {#each SYMBOLS as s}
          <div class="caption">{s.group}</div>
          <div class="symbol-grid">
            {#each [...s.chars] as ch}<button type="button" class="symbol" aria-label="Insert {ch}" onclick={() => { symbolsOpen = false; insertSymbol(ch); }}>{ch}</button>{/each}
          </div>
        {/each}
      </div>
    {/snippet}
  </Dropdown>
</div>
<button class="icon-button theme-control" type="button" aria-label="Slide number" disabled={!canInsert || app.view !== "normal"} onclick={() => insertFooter("number")}><iconify-icon icon="mdi:pound-box-outline"></iconify-icon></button>
<button class="icon-button theme-control" type="button" aria-label="Date" disabled={!canInsert} onclick={() => insertFooter("date")}><iconify-icon icon="mdi:calendar-today"></iconify-icon></button>

<style>
  .labelled { display: inline-flex; align-items: center; justify-content: center; gap: var(--space-small); width: var(--full); }
  .caret { color: var(--muted); margin-right: calc(-1 * var(--space-small)); }
  .icon-row { display: flex; align-items: center; gap: var(--space-small); height: var(--full); }
  .symbols { display: flex; flex-direction: column; gap: var(--space-small); }
  .caption { color: var(--muted); font-size: var(--font-size-small); text-transform: uppercase; letter-spacing: var(--letter-spacing); }
  .symbol-grid { display: grid; grid-template-columns: repeat(10, 1fr); }
  .symbol { aspect-ratio: 1; min-height: var(--zero); padding: var(--zero); border: var(--line-width) solid var(--line); margin: var(--zero) var(--zero) calc(-1 * var(--line-width)) calc(-1 * var(--line-width)); background: var(--raised); color: var(--text); font-size: var(--font-size-normal); cursor: pointer; position: relative; }
  .symbol:nth-child(10n + 1) { margin-left: var(--zero); }
  .symbol:hover { z-index: var(--sticky-layer); border-color: var(--strong-line); background: var(--hover); }
</style>
