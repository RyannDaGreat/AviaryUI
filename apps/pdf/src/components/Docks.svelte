<!--
  Docks: the controls that sit on the page, in square-unit clusters along the bottom edge. Left: the tools (and, when a tool or
  an annotation needs it, one style bar stacked on top of them). Right: page and zoom. In Organize the left cluster holds the
  page actions. Nothing here moves when the state changes: a control that does not apply is disabled, not hidden.
-->
<script>
  import {ChevronDown} from "lucide-svelte";
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import {ui, rememberUi, TOOLS, COLORS, WIDTHS, FONT_SIZES, SHAPES, colorRgb, colorName, cssColor} from "../lib/ui.svelte.js";
  import {STAMPS} from "../lib/model.js";
  import {MODES} from "../lib/layout.js";
  import {chooseTool, deleteSelection, rotateSelected, duplicateSelected, addBlankAfterSelection, extractSelected} from "../lib/actions.js";
  import {mergeDialog, app} from "../lib/app.svelte.js";

  let {doc, commands} = $props();

  const OPACITIES = [0.25, 0.5, 0.75, 1].map(value => ({value, label: `${value * 100}%`}));
  const ZOOM_PRESETS = [{value: "width", label: "Fit width"}, {value: "page", label: "Fit page"}, ...[0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4, 8].map(value => ({value, label: `${value * 100}%`}))];
  const MODE_ICONS = {continuous: "mdi:view-agenda-outline", single: "mdi:file-outline", spread: "mdi:book-open-variant-outline", cover: "mdi:book-open-page-variant-outline"};
  const STAMP_ITEMS = STAMPS.map(value => ({value, label: value}));
  const TOOL_KEYS = Object.fromEntries(TOOLS.map(t => [t.id, t.key.toUpperCase()]));
  const BAR_TOOLS = new Set(["select", "hand", "highlight", "underline", "strikeout", "note", "freetext", "ink"]);  // the tools that get a button of their own; shape and stamp sit after them

  const selected = $derived(doc.selection.pageKey ? doc.state.pages.find(p => p.key === doc.selection.pageKey)?.annots.find(a => a.id === doc.selection.annot) ?? null : null);
  const kind = $derived(selected ? selected.type : ui.tool === "shape" ? (ui.shape === "arrow" ? "line" : ui.shape) : ui.tool);  // the annotation type being made or edited
  const styled = $derived(selected !== null || ["highlight", "underline", "strikeout", "note", "freetext", "ink", "shape", "stamp"].includes(ui.tool));
  const can = $derived({
    width: ["ink", "rect", "ellipse", "line"].includes(kind),
    fill: ["rect", "ellipse", "freetext"].includes(kind),
    size: kind === "freetext",
    stamp: kind === "stamp",
    opacity: kind !== "note",
  });
  const toolKey = $derived(selected ? (["rect", "ellipse", "line"].includes(selected.type) ? "shape" : selected.type) : ui.tool);  // the key of ui.toolColors this edit remembers
  const colorValue = $derived(selected ? colorName(selected.color) || "custom" : ui.toolColors[toolKey] ?? "red");
  const widthValue = $derived(selected?.width ?? ui.width);
  const opacityValue = $derived(selected?.opacity ?? ui.opacity);
  const sizeValue = $derived(selected?.fontSize ?? ui.fontSize);
  const fillValue = $derived(selected ? Boolean(selected.fill) : ui.fill);
  const stampValue = $derived(selected?.label ?? ui.stamp);
  const swatchColor = $derived(selected ? cssColor(selected.color) : cssColor(colorRgb(colorValue)));  // the real colour, also for one the palette does not have
  const colorItems = $derived(colorValue === "custom" ? [...COLORS, {value: "custom", label: "Custom", disabled: true}] : COLORS);

  const pages = $derived(doc.state.pages);
  const chosen = $derived(doc.selection.pages.length);
  const zoomLabel = $derived(`${Math.round(doc.view.zoom * 100)}%`);

  /** Command. Change one property of the selected annotation, else of the tool's defaults. @param {object} change - Fields to set on the annotation @param {() => void} remember - Sets the matching default */
  function style(change, remember) {
    if (selected) doc.updateAnnot(doc.selection.pageKey, selected.id, a => ({...a, ...change(a)}));
    remember();
    rememberUi();
  }

  const setColor = name => style(() => ({color: colorRgb(name)}), () => { ui.toolColors[toolKey] = name; });
  const setWidth = value => style(() => ({width: value}), () => { ui.width = value; });
  const setOpacity = value => style(() => ({opacity: value}), () => { ui.opacity = value; });
  const setSize = value => style(() => ({fontSize: value}), () => { ui.fontSize = value; });
  const setStamp = value => style(() => ({label: value}), () => { ui.stamp = value; });
  const setFill = () => style(a => ({fill: a.fill ? null : a.type === "freetext" ? [1, 0.97, 0.7] : a.color}), () => { ui.fill = !fillValue; });

  /** Command. Pick the shape the shape tool draws and start drawing it. @param {string} value - SHAPES value */
  function pickShape(value) {
    ui.shape = value;
    chooseTool(doc, "shape");
    rememberUi();
  }

  /** Command. Mark a dropdown's trigger as the active tool, so it carries the open-tab underline like a button. */
  function activeTrigger(node, active) {
    const set = on => node.querySelector(".dd-trigger")?.classList.toggle("active", on);
    set(active);
    return {update: set};
  }

  /** Command. Jump to a typed page number. @param {KeyboardEvent} event */
  function pageKey(event) {
    if (event.key !== "Enter") return;
    const n = Number.parseInt(event.target.value, 10);
    if (Number.isFinite(n)) doc.viewer?.goTo(n - 1);
    event.target.blur();
  }

  /** Command. A zoom preset: a fit or a percentage. @param {string|number} value */
  function pickZoom(value) {
    if (value === "width" || value === "page") doc.viewer.fit(value);
    else doc.viewer.zoomTo(value);
  }
</script>

{#snippet label(text)}<span class="dd-trigger-label">{text}</span><ChevronDown class="dd-caret" size={14} aria-hidden="true" />{/snippet}
{#snippet swatch(item)}<span class="swatch" style:background={item.value === "custom" ? swatchColor : cssColor(colorRgb(item.value))}></span>{item.label}{/snippet}

<div class="docks" class:zen={ui.zen}>
  <div class="cluster left">
    {#if app.view === "read"}
      {#if styled}
        <div class="theme-toolbar framed attached" aria-label="Style">
          <div class="bar-slot sq-2"><Dropdown up items={colorItems} value={colorValue} ariaLabel="Colour" onchange={setColor}>
            {#snippet trigger(item)}<span class="swatch" style:background={swatchColor}></span><ChevronDown class="dd-caret" size={14} aria-hidden="true" />{/snippet}
            {#snippet item(it)}{@render swatch(it)}{/snippet}
          </Dropdown></div>
          <div class="bar-slot sq-2"><Dropdown up items={WIDTHS} disabled={!can.width} value={widthValue} ariaLabel="Line width" onchange={setWidth}>{#snippet trigger()}<iconify-icon icon="mdi:format-line-weight"></iconify-icon><span class="dd-trigger-label">{widthValue}</span>{/snippet}</Dropdown></div>
          <div class="bar-slot sq-2"><Dropdown up items={OPACITIES} disabled={!can.opacity} value={opacityValue} ariaLabel="Opacity" onchange={setOpacity}>{#snippet trigger()}<iconify-icon icon="mdi:circle-opacity"></iconify-icon><span class="dd-trigger-label">{Math.round(opacityValue * 100)}</span>{/snippet}</Dropdown></div>
          <div class="bar-slot sq-2"><Dropdown up items={FONT_SIZES} disabled={!can.size} value={sizeValue} ariaLabel="Text size" onchange={setSize}>{#snippet trigger()}<iconify-icon icon="mdi:format-size"></iconify-icon><span class="dd-trigger-label">{sizeValue}</span>{/snippet}</Dropdown></div>
          <div class="bar-slot sq-3"><Dropdown up items={STAMP_ITEMS} disabled={!can.stamp} value={stampValue} ariaLabel="Stamp word" onchange={setStamp}>{#snippet trigger()}<iconify-icon icon="mdi:stamper"></iconify-icon><span class="dd-trigger-label stamp-word">{stampValue}</span>{/snippet}</Dropdown></div>
          <button class="icon-button theme-control" class:active={fillValue} type="button" aria-label="Fill" aria-pressed={fillValue} disabled={!can.fill} onclick={setFill}><iconify-icon icon="mdi:format-color-fill"></iconify-icon></button>
          <button class="icon-button theme-control" type="button" aria-label="Delete" disabled={!selected} onclick={() => deleteSelection(doc)}><iconify-icon icon="mdi:trash-can-outline"></iconify-icon></button>
        </div>
      {/if}
      <div class="theme-toolbar framed" aria-label="Tools">
        {#each TOOLS.filter(t => BAR_TOOLS.has(t.id)) as tool (tool.id)}
          <button class="icon-button theme-control" class:active={ui.tool === tool.id} type="button" aria-label={`${tool.label} (${TOOL_KEYS[tool.id]})`} aria-pressed={ui.tool === tool.id} onclick={() => chooseTool(doc, tool.id)}><iconify-icon icon={tool.icon}></iconify-icon></button>
        {/each}
        <div class="bar-slot sq-2" use:activeTrigger={ui.tool === "shape"}><Dropdown up items={SHAPES} value={ui.shape} ariaLabel="Shape (R)" onchange={pickShape}>
          {#snippet trigger()}<iconify-icon icon={SHAPES.find(s => s.value === ui.shape).icon}></iconify-icon><ChevronDown class="dd-caret" size={14} aria-hidden="true" />{/snippet}
          {#snippet item(it)}<iconify-icon icon={it.icon}></iconify-icon>{it.label}{/snippet}
        </Dropdown></div>
        <button class="icon-button theme-control" class:active={ui.tool === "stamp"} type="button" aria-label="Stamp (S)" aria-pressed={ui.tool === "stamp"} onclick={() => chooseTool(doc, "stamp")}><iconify-icon icon="mdi:stamper"></iconify-icon></button>
        <button class="icon-button theme-control" type="button" aria-label="Undo (Ctrl Z)" disabled={!doc.past.length} onclick={() => doc.undo()}><iconify-icon icon="mdi:undo"></iconify-icon></button>
        <button class="icon-button theme-control" type="button" aria-label="Redo (Ctrl Shift Z)" disabled={!doc.future.length} onclick={() => doc.redo()}><iconify-icon icon="mdi:redo"></iconify-icon></button>
      </div>
    {:else}
      <div class="theme-toolbar framed" aria-label="Page actions">
        <button class="theme-control sq-2" type="button" onclick={() => { doc.selection.pages = pages.map(p => p.key); }}>All</button>
        <button class="icon-button theme-control" type="button" aria-label="Turn left" disabled={!chosen} onclick={() => rotateSelected(doc, -90)}><iconify-icon icon="mdi:rotate-left"></iconify-icon></button>
        <button class="icon-button theme-control" type="button" aria-label="Turn right" disabled={!chosen} onclick={() => rotateSelected(doc, 90)}><iconify-icon icon="mdi:rotate-right"></iconify-icon></button>
        <button class="icon-button theme-control" type="button" aria-label="Copy page" disabled={!chosen} onclick={() => duplicateSelected(doc)}><iconify-icon icon="mdi:content-copy"></iconify-icon></button>
        <button class="icon-button theme-control" type="button" aria-label="Delete pages" disabled={!chosen} onclick={() => deleteSelection(doc)}><iconify-icon icon="mdi:trash-can-outline"></iconify-icon></button>
        <button class="icon-button theme-control" type="button" aria-label="Blank page" onclick={() => addBlankAfterSelection(doc)}><iconify-icon icon="mdi:file-plus-outline"></iconify-icon></button>
        <button class="icon-button theme-control" type="button" aria-label="Add pages from files" onclick={() => mergeDialog(doc, undefined)}><iconify-icon icon="mdi:file-import-outline"></iconify-icon></button>
        <button class="icon-button theme-control" type="button" aria-label="Save pages as a file" disabled={!chosen} onclick={() => extractSelected(doc)}><iconify-icon icon="mdi:file-export-outline"></iconify-icon></button>
        <button class="icon-button theme-control" type="button" aria-label="Split into files" onclick={() => { app.dialog = "split"; }}><iconify-icon icon="mdi:content-cut"></iconify-icon></button>
        <button class="icon-button theme-control" type="button" aria-label="Undo (Ctrl Z)" disabled={!doc.past.length} onclick={() => doc.undo()}><iconify-icon icon="mdi:undo"></iconify-icon></button>
        <button class="icon-button theme-control" type="button" aria-label="Redo (Ctrl Shift Z)" disabled={!doc.future.length} onclick={() => doc.redo()}><iconify-icon icon="mdi:redo"></iconify-icon></button>
        <span class="joined-control bar-readout sq-3" role="status">{chosen} of {pages.length}</span>
      </div>
    {/if}
  </div>

  {#if app.view === "read"}
    <div class="cluster right">
      <div class="theme-toolbar framed" aria-label="Page and zoom">
        <button class="icon-button theme-control" type="button" aria-label="Previous page" disabled={doc.view.page === 0} onclick={() => doc.viewer?.step(-1)}><iconify-icon icon="mdi:chevron-up"></iconify-icon></button>
        <label class="joined-control bar-input sq-2"><input type="text" inputmode="numeric" aria-label="Page" value={doc.view.page + 1} onkeydown={pageKey} onfocus={event => event.target.select()} /></label>
        <span class="joined-control bar-readout sq-2" role="status">of {pages.length}</span>
        <button class="icon-button theme-control" type="button" aria-label="Next page" disabled={doc.view.page >= pages.length - 1} onclick={() => doc.viewer?.step(1)}><iconify-icon icon="mdi:chevron-down"></iconify-icon></button>
        <button class="icon-button theme-control" type="button" aria-label="Zoom out (Ctrl -)" onclick={() => doc.viewer?.zoomBy(1 / 1.25)}><iconify-icon icon="mdi:minus"></iconify-icon></button>
        <div class="bar-slot sq-3"><Dropdown up items={ZOOM_PRESETS} value={doc.view.fit === "custom" ? doc.view.zoom : doc.view.fit} ariaLabel="Zoom" onchange={pickZoom}>{#snippet trigger()}<span class="dd-trigger-label mono">{zoomLabel}</span><ChevronDown class="dd-caret" size={14} aria-hidden="true" />{/snippet}</Dropdown></div>
        <button class="icon-button theme-control" type="button" aria-label="Zoom in (Ctrl +)" onclick={() => doc.viewer?.zoomBy(1.25)}><iconify-icon icon="mdi:plus"></iconify-icon></button>
        <div class="bar-slot sq-2"><Dropdown up items={MODES} value={doc.view.mode} ariaLabel="Page layout" onchange={value => { doc.view.mode = value; }}>
          {#snippet trigger()}<iconify-icon icon={MODE_ICONS[doc.view.mode]}></iconify-icon><ChevronDown class="dd-caret" size={14} aria-hidden="true" />{/snippet}</Dropdown></div>
        <button class="icon-button theme-control" type="button" aria-label="Turn view (Shift R)" onclick={() => { doc.view.rotation = (doc.view.rotation + 90) % 360; }}><iconify-icon icon="mdi:rotate-right"></iconify-icon></button>
      </div>
    </div>
  {/if}
</div>

<style>
  .docks { position: absolute; left: var(--zero); right: calc(var(--rail-width) - var(--line-width)); bottom: var(--zero); display: flex; flex-wrap: wrap-reverse; justify-content: space-between; align-items: flex-end; pointer-events: none; }
  .docks.zen { display: none; }
  .cluster { pointer-events: auto; display: flex; flex-direction: column; }
  .cluster .theme-toolbar { margin-bottom: var(--zero); background: var(--panel); }  /* opaque: the page runs under the docks */
  .cluster.left { width: fit-content; }  /* the widest bar sets it: the tools bar and the style bar above it are both thirteen squares; the page actions are fifteen */
  .swatch { width: var(--icon-size); height: var(--icon-size); flex: none; border: var(--line-width) solid var(--strong-line); }
  .stamp-word { font-size: var(--font-size-small); }
  .mono { font-family: var(--font-code); }
  .bar-slot :global(.dd-trigger) { justify-content: center; gap: var(--space-small); padding-inline: var(--space-small); }
</style>
