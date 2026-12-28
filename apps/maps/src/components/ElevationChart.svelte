<!--
  ElevationChart: the elevation profile of the selected route or line, under the map. Moving the pointer over it shows that spot on the map,
  with its distance, elevation and slope.
-->
<script>
  import {app} from "../lib/state.svelte.js";
  import {elevationStats, grade} from "../lib/elevation.js";
  import {formatDistance, formatElevation, distanceUnitMetres, elevationUnitMetres} from "../lib/geo.js";
  import {niceTicksIn, linearScale, linePaths, nearestIndex} from "../lib/chart.js";

  const TARGET_X_TICKS = 6;
  const TARGET_Y_TICKS = 4;
  const Y_HEADROOM = 0.12;  // empty space above the highest point, as a share of the range
  const MIN_RANGE_M = 20;  // a flat path still gets a readable vertical axis

  let width = $state(0), height = $state(0), axisWidth = $state(0), axisHeight = $state(0), dotRadius = $state(0), tickGap = $state(0), root = $state();
  const profile = $derived(app.profile);
  const units = $derived(app.project.units);
  const stats = $derived(profile ? elevationStats(profile.elevations) : null);

  /** Query. A design token as pixels (the chart is drawn in pixels, the sizes come from CSS tokens). */
  function tokenPixels(name) {
    const probe = document.createElement("div");
    probe.style.cssText = `position:absolute;visibility:hidden;width:var(${name})`;
    root.append(probe);
    const pixels = probe.getBoundingClientRect().width;
    probe.remove();
    return pixels;
  }

  $effect(() => {
    if (!root) return;
    axisWidth = tokenPixels("--chart-axis-width");
    axisHeight = tokenPixels("--chart-axis-height");
    dotRadius = tokenPixels("--chart-dot");
    tickGap = tokenPixels("--space-small");
  });

  const total = $derived(profile ? profile.distances.at(-1) : 0);
  const low = $derived(stats ? Math.min(stats.min, stats.max - MIN_RANGE_M) : 0);
  const high = $derived(stats ? stats.max + Math.max(MIN_RANGE_M, stats.max - low) * Y_HEADROOM : 1);
  const plot = $derived({left: axisWidth, right: width, top: axisHeight / 2, bottom: height - axisHeight});
  const xScale = $derived(linearScale([0, total || 1], [plot.left, plot.right]));
  const yScale = $derived(linearScale([low, high], [plot.bottom, plot.top]));
  const paths = $derived(profile && width ? linePaths(profile.distances.map(xScale), profile.elevations.map(yScale), plot.bottom) : null);
  const xTicks = $derived(niceTicksIn(0, total, TARGET_X_TICKS, distanceUnitMetres(total, units)));
  const yTicks = $derived(niceTicksIn(low, high, TARGET_Y_TICKS, elevationUnitMetres(units)));
  const hover = $derived.by(() => {
    if (!profile || app.hoverDistance === null) return null;
    const index = nearestIndex(profile.distances, app.hoverDistance);
    const before = Math.max(0, index - 1), after = Math.min(profile.distances.length - 1, index + 1);
    return {index, slope: grade(profile.distances[after] - profile.distances[before], profile.elevations[after] - profile.elevations[before])};
  });

  /** Command. The pointer moved over the chart: tells the map which distance it is at. */
  function pointerMoved(event) {
    const box = event.currentTarget.getBoundingClientRect();
    const x = Math.min(plot.right, Math.max(plot.left, event.clientX - box.left));
    app.hoverDistance = (x - plot.left) / (plot.right - plot.left) * total;
  }
</script>

<section class="chart" aria-label="Elevation profile" bind:this={root}>
  <div class="theme-toolbar" aria-label="Elevation bar">
    <span class="bar-label"><iconify-icon icon="mdi:chart-areaspline"></iconify-icon>Elevation</span>
    {#if profile}
      <span class="bar-text title"><span class="cut" title={profile.title}>{profile.title}</span></span>
      <div class="bar-fill"></div>
      {#if hover}
        <span class="bar-readout stats">{formatDistance(profile.distances[hover.index], units)} · {formatElevation(profile.elevations[hover.index], units)} · {hover.slope >= 0 ? "+" : ""}{hover.slope.toFixed(0)}%</span>
      {:else}
        <span class="bar-readout stats">Up {formatElevation(stats.ascent, units)} · Down {formatElevation(stats.descent, units)} · High {formatElevation(stats.max, units)} · Low {formatElevation(stats.min, units)}</span>
      {/if}
      <span class="bar-readout source">{profile.source === "track" ? "From the track" : "From terrain data"}</span>
    {/if}
    <button class="icon-button theme-control" type="button" aria-label="Close the profile" onclick={() => { app.profileClosed = true; app.profile = null; app.hoverDistance = null; }}><iconify-icon icon="mdi:close"></iconify-icon></button>
  </div>
  <div class="plot" bind:clientWidth={width} bind:clientHeight={height}>
    {#if profile && paths && width > 0}
      <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
      <svg {width} {height} role="img" aria-label="Elevation profile chart" onpointermove={pointerMoved} onpointerleave={() => { app.hoverDistance = null; }}>
        {#each yTicks as tick (tick)}
          <line class="grid" x1={plot.left} x2={plot.right} y1={yScale(tick)} y2={yScale(tick)} />
          <text class="tick" x={plot.left - tickGap} y={yScale(tick)} text-anchor="end" dominant-baseline="middle">{formatElevation(tick, units)}</text>
        {/each}
        {#each xTicks as tick (tick)}
          <text class="tick" x={xScale(tick)} y={plot.bottom + axisHeight / 2} text-anchor={tick === 0 ? "start" : "middle"} dominant-baseline="middle">{formatDistance(tick, units)}</text>
        {/each}
        <path class="area" d={paths.area} />
        <path class="line" d={paths.line} />
        {#if hover}
          <line class="cursor" x1={xScale(profile.distances[hover.index])} x2={xScale(profile.distances[hover.index])} y1={plot.top} y2={plot.bottom} />
          <circle class="cursor-dot" cx={xScale(profile.distances[hover.index])} cy={yScale(profile.elevations[hover.index])} r={dotRadius} />
        {/if}
      </svg>
    {:else if !profile}
      <p class="empty-hint">Select a route or a line to see how high it goes.</p>
    {/if}
  </div>
</section>

<style>
  .chart { display: flex; flex-direction: column; height: var(--full); background: var(--panel); }
  .plot { flex: 1; min-height: var(--zero); position: relative; }
  svg { display: block; position: absolute; inset: var(--zero); touch-action: none; }
  .grid { stroke: var(--line); stroke-width: var(--line-width); }
  .tick { fill: var(--muted); font-size: var(--font-size-small); font-family: var(--font-code); }
  .area { fill: var(--accent); opacity: 0.22; }
  .line { fill: none; stroke: var(--accent); stroke-width: calc(2 * var(--line-width)); stroke-linejoin: round; }
  .cursor { stroke: var(--text); stroke-width: var(--line-width); }
  .cursor-dot { fill: var(--panel); stroke: var(--accent); stroke-width: calc(2 * var(--line-width)); }
  .source { color: var(--muted); }
  .stats, .source { flex: none; }
  .title { flex: 0 1 auto; }
  .cut { overflow: hidden; text-overflow: ellipsis; }  /* the bar is a flex row, so the ellipsis needs its own block */
  /* container queries take literal widths: below 780px the label, title, figures and source no longer fit one row, so the source note goes (the title and figures stay) */
  .chart { container-type: inline-size; }
  @container (max-width: 780px) { .source { display: none; } }
</style>
