<!--
  StyleDialog — colour, line, points, fill, label, domain and slider options of the selected row (or table column).
  Every control is one or more whole squares; the dialog is as wide as its widest bar and the bars fill it.
-->
<script>
  import Modal from "../../aviary/svelte/Modal.svelte";
  import {graph} from "../state/doc.svelte.js";
  import {PALETTE} from "../state/palette.js";
  import {squares} from "../../aviary/bar/squares.js";

  let {analysis} = $props();
  let modal;
  let target = $state({itemId: null, columnId: null});

  const item = $derived(graph.item(target.itemId));
  const column = $derived(item?.columns?.find(c => c.id === target.columnId));
  const holder = $derived(column ?? item);
  const kind = $derived(column ? "points" : analysis.rows.get(target.itemId)?.kind);
  const hasLine = $derived(["curve", "inequality", "function", "polygon", "regression"].includes(kind) || (column && column.lines));
  const hasFill = $derived(["inequality", "polygon"].includes(kind));
  const hasPoints = $derived(kind === "points");
  const hasDomain = $derived(["curve", "function"].includes(kind) && !column);
  const isSlider = $derived(kind === "slider");
  const dragModes = [{value: "both", icon: "mdi:cursor-move", label: "Drag both"}, {value: "x", icon: "mdi:arrow-left-right", label: "Drag x"}, {value: "y", icon: "mdi:arrow-up-down", label: "Drag y"}, {value: "none", icon: "mdi:lock-outline", label: "No drag"}];
  const LINE_STYLES = [{value: "solid", icon: "mdi:minus", label: "Solid"}, {value: "dashed", icon: "mdi:minus", label: "Dashed"}, {value: "dotted", icon: "mdi:dots-horizontal", label: "Dotted"}];
  const POINT_STYLES = [{value: "point", icon: "mdi:circle", label: "Filled"}, {value: "open", icon: "mdi:circle-outline", label: "Open"}, {value: "cross", icon: "mdi:close", label: "Cross"}, {value: "none", icon: "mdi:eye-off-outline", label: "Hidden"}];
  const LOOPS = [{value: "pingpong", icon: "mdi:swap-horizontal", label: "Back and forth"}, {value: "forward", icon: "mdi:repeat", label: "Repeat"}, {value: "once", icon: "mdi:repeat-once", label: "Once"}];

  /** Command. Opens the dialog for a row (and a table column). */
  export function open(itemId, columnId = null) {
    target = {itemId, columnId};
    modal.open();
  }

  /** Command. Sets style fields on the row or column; one undo step per burst of edits to the same field. */
  function set(fields) {
    const key = `style:${target.itemId}:${Object.keys(fields).join()}`;
    if (column) { graph.record(key); Object.assign(column, fields); } else graph.update(item.id, fields, key);
  }
  /** Command. Sets a nested object field (label, domain, slider). */
  function setIn(field, fields) {
    set({[field]: {...$state.snapshot(item[field]), ...fields}});
  }
  /** Pure function. A number input's value, ignoring a half-typed one. */
  const number = (event, fallback) => (Number.isFinite(event.currentTarget.valueAsNumber) ? event.currentTarget.valueAsNumber : fallback);
</script>

<Modal bind:this={modal} title="Style" class="fit" cancel="Close">
  {#if holder}
    <div class="stack">
      <div class="theme-toolbar framed attached" aria-label="Colour">
        <span class="bar-label joined-control sq-2">Colour</span>
        {#each PALETTE as swatch}
          <button class="theme-control icon-button" class:active={holder.color === swatch.hex} type="button" style:--swatch={swatch.hex} aria-label={swatch.name} aria-pressed={holder.color === swatch.hex} onclick={() => set({color: swatch.hex})}><span class="swatch"></span></button>
        {/each}
        <label class="joined-control icon-button custom" aria-label="Custom colour"><input type="color" value={holder.color} aria-label="Custom colour" oninput={event => set({color: event.currentTarget.value})} /><iconify-icon icon="mdi:eyedropper-variant"></iconify-icon></label>
      </div>
      {#if hasLine}
        <div class="theme-toolbar framed attached" aria-label="Line">
          <span class="bar-label joined-control sq-2">Line</span>
          {#each LINE_STYLES as style}
            <button class="theme-control icon-button" class:active={holder.lineStyle === style.value} type="button" aria-pressed={holder.lineStyle === style.value} aria-label={style.label} onclick={() => set({lineStyle: style.value})}><iconify-icon icon={style.icon}></iconify-icon></button>
          {/each}
          <div class="bar-fill"></div>
          <label class="joined-control bar-input sq-3"><input type="number" min="0" step="0.5" value={holder.lineWidth} aria-label="Line width" onchange={event => set({lineWidth: number(event, holder.lineWidth)})} /><span>width</span></label>
          <label class="joined-control bar-input sq-3"><input type="number" min="0" max="1" step="0.05" value={holder.lineOpacity} aria-label="Line opacity" onchange={event => set({lineOpacity: number(event, holder.lineOpacity)})} /><span>alpha</span></label>
        </div>
      {/if}
      {#if hasFill}
        <div class="theme-toolbar framed attached" aria-label="Fill">
          <span class="bar-label joined-control sq-2">Fill</span>
          <div class="bar-fill"></div>
          <label class="joined-control bar-input sq-3"><input type="number" min="0" max="1" step="0.05" value={holder.fillOpacity} aria-label="Fill opacity" onchange={event => set({fillOpacity: number(event, holder.fillOpacity)})} /><span>alpha</span></label>
        </div>
      {/if}
      {#if hasPoints}
        <div class="theme-toolbar framed attached" aria-label="Points">
          <span class="bar-label joined-control sq-2">Points</span>
          {#each POINT_STYLES as style}
            <button class="theme-control icon-button" class:active={holder.pointStyle === style.value} type="button" aria-pressed={holder.pointStyle === style.value} aria-label={style.label} onclick={() => set({pointStyle: style.value})}><iconify-icon icon={style.icon}></iconify-icon></button>
          {/each}
          <div class="bar-fill"></div>
          <label class="joined-control bar-input sq-3"><input type="number" min="1" step="1" value={holder.pointSize} aria-label="Point size" onchange={event => set({pointSize: number(event, holder.pointSize)})} /><span>size</span></label>
        </div>
        {#if column}
          <div class="theme-toolbar framed attached" aria-label="Table options">
            <span class="bar-label joined-control sq-2">Drag</span>
            {#each dragModes as mode}
              <button class="theme-control icon-button" class:active={holder.drag === mode.value} type="button" aria-pressed={holder.drag === mode.value} aria-label={mode.label} onclick={() => set({drag: mode.value})}><iconify-icon icon={mode.icon}></iconify-icon></button>
            {/each}
            <div class="bar-fill"></div>
            <button class="theme-control sq-3" class:active={holder.lines} type="button" aria-pressed={holder.lines} onclick={() => set({lines: !holder.lines})}>Lines</button>
          </div>
        {:else}
          <div class="theme-toolbar framed attached" aria-label="Label">
            <button class="theme-control sq-2" class:active={item.label.show} type="button" aria-pressed={item.label.show} onclick={() => setIn("label", {show: !item.label.show})}>Label</button>
            <label class="bar-field"><input placeholder="Coordinates" aria-label="Label text" value={item.label.text} oninput={event => setIn("label", {text: event.currentTarget.value})} /></label>
          </div>
        {/if}
      {/if}
      {#if hasDomain}
        <div class="theme-toolbar framed attached" aria-label="Domain">
          <span class="bar-label joined-control sq-2">Domain</span>
          <label class="joined-control bar-input sq-3"><input aria-label="Domain minimum" placeholder="−∞" value={item.domain.min} onchange={event => setIn("domain", {min: event.currentTarget.value})} /><span>min</span></label>
          <label class="joined-control bar-input sq-3"><input aria-label="Domain maximum" placeholder="∞" value={item.domain.max} onchange={event => setIn("domain", {max: event.currentTarget.value})} /><span>max</span></label>
          <div class="bar-fill"></div>
        </div>
      {/if}
      {#if isSlider}
        <div class="theme-toolbar framed attached" aria-label="Slider range">
          <span class="bar-label joined-control sq-2">Range</span>
          <label class="joined-control bar-input sq-3"><input aria-label="Slider minimum" value={item.slider.min} onchange={event => setIn("slider", {min: event.currentTarget.value})} /><span>min</span></label>
          <label class="joined-control bar-input sq-3"><input aria-label="Slider maximum" value={item.slider.max} onchange={event => setIn("slider", {max: event.currentTarget.value})} /><span>max</span></label>
          <label class="joined-control bar-input sq-3"><input aria-label="Slider step" placeholder="auto" value={item.slider.step} onchange={event => setIn("slider", {step: event.currentTarget.value})} /><span>step</span></label>
          <div class="bar-fill"></div>
        </div>
        <div class="theme-toolbar framed attached" aria-label="Slider animation">
          <span class="bar-label joined-control sq-2">Play</span>
          {#each LOOPS as loop}
            <button class="theme-control icon-button" class:active={item.slider.loop === loop.value} type="button" aria-pressed={item.slider.loop === loop.value} aria-label={loop.label} onclick={() => setIn("slider", {loop: loop.value})}><iconify-icon icon={loop.icon}></iconify-icon></button>
          {/each}
          <div class="bar-fill"></div>
          <label class="joined-control bar-input sq-4"><input type="number" min="0" step="0.25" value={item.slider.speed} aria-label="Slider speed" onchange={event => setIn("slider", {speed: number(event, item.slider.speed)})} /><span>speed ×</span></label>
        </div>
      {/if}
    </div>
  {/if}
</Modal>

<style>
  .stack { display: flex; flex-direction: column; width: calc(11 * var(--toolbar-step) + var(--line-width)); max-width: var(--full); }
  .swatch { width: var(--dot-size); height: var(--dot-size); background: var(--swatch); border-radius: var(--full); display: block; }
  .custom { position: relative; cursor: pointer; display: grid; place-items: center; }
  .custom input { position: absolute; inset: var(--zero); opacity: 0; width: var(--full); height: var(--full); cursor: pointer; }
  .bar-field input { width: var(--full); }
</style>
