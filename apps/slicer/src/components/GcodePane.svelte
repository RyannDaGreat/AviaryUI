<!--
  G-code view (Preview): the G-code lines of the current layer, with the line at the playhead highlighted. Click a line to move the
  playhead there. Windowed: only the rows in view exist, so a layer of ten thousand lines costs the same as one of ten.
-->
<script>
  import {tick} from "svelte";
  import {store} from "../store/store.svelte.js";
  import {lowerBound} from "../viewport/toolpath.js";

  const OVERSCAN_ROWS = 6;  // rows rendered above and below the view, so fast scrolling shows no blanks
  let view = $state(), scrollTop = $state(0), viewHeight = $state(0), rowHeight = $state(1), offsets = null, offsetsFor = null;

  const parsed = $derived(store.slice.parsed);
  const gcode = $derived(store.slice.gcode);
  const head = $derived(parsed ? Math.min(parsed.n - 1, Math.floor(store.preview.head)) : 0);
  const layer = $derived(parsed ? parsed.layer[head] : 0);
  const supported = $derived(Boolean(parsed?.line && parsed?.layerLine && gcode));

  /** Query. Start offset of every line of the text (built once per G-code string). */
  function lineOffsets(text) {
    if (offsetsFor === text) return offsets;
    const starts = [0];
    for (let at = text.indexOf("\n"); at >= 0; at = text.indexOf("\n", at + 1)) starts.push(at + 1);
    offsets = Uint32Array.from(starts);
    offsetsFor = text;
    return offsets;
  }

  const range = $derived(supported ? [parsed.layerLine[layer], parsed.layerLine[layer + 1]] : [0, 0]);
  const lines = $derived.by(() => {
    if (!supported) return [];
    const starts = lineOffsets(gcode), [first, end] = range;
    return gcode.slice(starts[first], starts[Math.min(end, starts.length - 1)]).split("\n");
  });
  const current = $derived(supported ? parsed.line[head] - range[0] : -1);
  const first = $derived(Math.max(0, Math.floor(scrollTop / rowHeight) - OVERSCAN_ROWS));
  const last = $derived(Math.min(lines.length, Math.ceil((scrollTop + viewHeight) / rowHeight) + OVERSCAN_ROWS));

  $effect(() => {  // keep the playhead's line in view
    if (!view || current < 0) return;
    const top = current * rowHeight;
    tick().then(() => {
      if (top < view.scrollTop || top + rowHeight > view.scrollTop + view.clientHeight) view.scrollTop = Math.max(0, top - view.clientHeight / 2);
    });
  });

  /** Command. Moves the playhead to the first segment made by a line at or after the clicked one. */
  function jump(index) {
    const segment = lowerBound(parsed.line, range[0] + index);
    if (segment < parsed.n && parsed.layer[segment] === layer) store.preview.head = segment + 1 - 1e-3;
  }
</script>

<div class="theme-toolbar" aria-label="G-code bar"><span class="bar-label">G-code</span><span class="bar-text">layer {parsed ? layer + 1 : "–"}</span><div class="bar-fill"></div></div>
<div class="code" bind:this={view} bind:clientHeight={viewHeight} onscroll={event => scrollTop = event.currentTarget.scrollTop} role="listbox" aria-label="G-code of the current layer">
  <div class="spacer" style:height="calc({lines.length} * var(--menu-row-height))">
    <div class="probe" bind:clientHeight={rowHeight}></div>
    {#each lines.slice(first, last) as text, i (first + i)}
      <button class="line" class:current={first + i === current} type="button" role="option" aria-selected={first + i === current} style:top="calc({first + i} * var(--menu-row-height))" onclick={() => jump(first + i)}><span class="number">{range[0] + first + i + 1}</span><span class="text">{text}</span></button>
    {/each}
  </div>
</div>

<style>
  .code { flex: 1 1 0; min-height: calc(4 * var(--menu-row-height)); overflow: auto; border-top: var(--line-width) solid var(--line); background: var(--canvas); font-family: var(--font-code); font-size: var(--font-size-small); }
  .spacer { position: relative; min-width: max-content; }
  .probe { position: absolute; height: var(--menu-row-height); width: var(--zero); visibility: hidden; }
  .line { position: absolute; left: var(--zero); right: var(--zero); display: flex; align-items: center; gap: var(--space-medium); height: var(--menu-row-height); padding: var(--zero) var(--text-inset); border: var(--zero); background: transparent; text-align: left; cursor: pointer; white-space: pre; font: inherit; color: var(--text); }
  .line:hover { background: var(--hover); }
  .line.current { background: var(--selection); box-shadow: inset var(--line-width) var(--zero) var(--accent); }
  .number { min-width: var(--line-number-width); color: var(--muted); text-align: right; }
</style>
