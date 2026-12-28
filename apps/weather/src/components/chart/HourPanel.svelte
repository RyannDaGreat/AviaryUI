<script>
  /**
   * One meteogram panel row: the title-and-readout cell, the y-axis gutter and the plot. Draws any scene from
   * hourPanels.js over the shared background (night hours, day boundaries) and under the shared now line and crosshair.
   */
  import {panelScene, PANELS} from "./hourPanels.js";
  import {crisp} from "../../lib/chartMath.js";
  import ReadoutRow from "./ReadoutRow.svelte";

  let {id, frame, shared, readIndex, cursorIndex, squares = PANELS[id].squares} = $props();

  let height = $state(0);
  let tickHeight = $state(0);
  const scene = $derived(height > 0 && frame.width > 0 ? panelScene(id, {...frame, height}) : null);
  const rows = $derived(scene && readIndex != null ? scene.readout(readIndex) : []);
  const dots = $derived(scene && cursorIndex != null ? scene.dots(cursorIndex) : []);

  /**
   * Pure function. A tick label's top in px: centred on its tick, kept inside the panel (a label cut by the row's frame
   * would be unreadable).
   *
   * @param {number} y - Tick px
   * @param {number} labelHeight - Label box px
   * @param {number} panelHeight - Plot px
   * @returns {number}
   *
   * @example tickTop(2, 12, 100)  // 0
   * @example tickTop(50, 12, 100) // 44
   */
  function tickTop(y, labelHeight, panelHeight) {
    return Math.min(panelHeight - labelHeight, Math.max(0, Math.round(y - labelHeight / 2)));
  }
</script>

<div class="row panel" style:--squares={squares} data-panel={id}>
  <div class="head">
    <span class="title">{PANELS[id].title}</span>
    <div class="readout">
      {#each rows as row, k (k)}<ReadoutRow {...row} />{/each}
    </div>
  </div>
  <div class="gutter" aria-hidden="true">
    {#if scene}
      {#each scene.ticks as tick, k (k)}
        <span class="tick" style:top="{tickTop(tick.y, tickHeight, height)}px" bind:clientHeight={tickHeight}>{tick.label}</span>
      {/each}
    {/if}
  </div>
  <div class="plot" bind:clientHeight={height}>
    {#if scene}
      <svg width={frame.width} {height} aria-hidden="true">
        {#each shared.nights as night, k (k)}<rect class="night" x={night.x} y="0" width={night.w} {height} />{/each}
        {#each scene.ticks.filter(t => t.grid !== false && t.y > 0 && t.y < height) as tick, k (k)}
          <line class="grid" x1="0" x2={frame.width} y1={tick.y} y2={tick.y} />
        {/each}
        {#each shared.days as x, k (k)}<line class="day" x1={x} x2={x} y1="0" y2={height} />{/each}
        {#each scene.layers as layer, k (k)}
          {#if layer.type === "line"}
            <path class="line" d={layer.d} style:stroke={layer.color} style:stroke-width={layer.width} />
          {:else if layer.type === "area"}
            <path class="area" d={layer.d} style:fill={layer.color} style:fill-opacity={layer.opacity} />
          {:else if layer.type === "bars"}
            {#each layer.items as bar, b (b)}<path d={bar.d} style:fill={bar.color} />{/each}
          {:else if layer.type === "cells"}
            {#each layer.items as cell, c (c)}<rect x={cell.x} y={cell.y} width={cell.w} height={cell.h} style:fill={cell.color} style:fill-opacity={cell.opacity} />{/each}
          {:else if layer.type === "arrows"}
            {#each layer.items as arrow, a (a)}
              {@const s = layer.size}
              <path class="arrow" transform="translate({arrow.x} {arrow.y}) rotate({arrow.angle})" d="M0,{-s / 2}L{s * 0.32},{s / 2}L0,{s / 4}L{-s * 0.32},{s / 2}Z" />
            {/each}
          {:else if layer.type === "labels"}
            {#each layer.items as label, l (l)}
              <text class="label" x={label.x} y={label.y} text-anchor={label.anchor} dominant-baseline={label.baseline}>{label.text}</text>
            {/each}
          {/if}
        {/each}
        {#if shared.now != null}<line class="now" x1={shared.now} x2={shared.now} y1="0" y2={height} />{/if}
        {#if cursorIndex != null}
          {@const x = crisp(frame.xs[cursorIndex])}
          <line class="crosshair" x1={x} x2={x} y1="0" y2={height} />
          {#each dots as dot, k (k)}<circle class="dot" cx={dot.x} cy={dot.y} style:fill={dot.color} />{/each}
        {/if}
      </svg>
    {/if}
  </div>
</div>

<style>
  .panel { height: calc(var(--squares) * var(--toolbar-step)); }
  .head { display: flex; flex-direction: column; gap: var(--chart-label-gap); padding: var(--space-small) var(--text-inset); overflow: hidden; }
  .title { font-family: var(--font-label); font-size: var(--font-size-small); letter-spacing: var(--letter-spacing); text-transform: uppercase; color: var(--muted); white-space: nowrap; }
  .readout { display: flex; flex-direction: column; }
  .gutter { position: relative; }
  .tick { position: absolute; right: var(--text-inset); font-size: var(--font-size-small); color: var(--muted); font-variant-numeric: tabular-nums; letter-spacing: normal; line-height: 1; white-space: nowrap; }
  .plot { position: relative; min-width: var(--zero); overflow: hidden; }
  svg { display: block; }
  .night { fill: var(--chart-night); }
  .grid { stroke: var(--chart-grid); stroke-width: var(--line-width); }
  .day { stroke: var(--line); stroke-width: var(--line-width); }
  .line { fill: none; stroke-linejoin: round; stroke-linecap: round; }
  .arrow { fill: var(--muted); }
  .label { font-size: var(--font-size-small); fill: var(--text); letter-spacing: normal; font-variant-numeric: tabular-nums; }
  .now { stroke: var(--chart-now); stroke-width: var(--line-width); }
  .crosshair { stroke: var(--chart-crosshair); stroke-width: var(--line-width); }
  .dot { r: var(--chart-dot-radius); stroke: var(--panel); stroke-width: calc(2 * var(--chart-dot-ring)); paint-order: stroke; }  /* paint-order: the fill covers the inner half of the stroke, leaving the ring outside the dot */
</style>
