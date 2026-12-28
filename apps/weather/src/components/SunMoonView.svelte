<!--
  SunMoonView: the sun and the moon on the selected forecast day. A bar steps through the days; below it a chart of the
  sun's height through the day (twilight and night shaded, hover to read any minute) with tiles for sunrise, sunset, day
  length, solar noon, golden hour and twilight; and the moon as a disc with its phase, age, rise and set and the next four
  principal phases. Polar night and midnight sun read as such.
  Props: model, units, day (selected index), onday(index).
-->
<script>
  import {scaleLinear} from "d3-scale";
  import {sunEvents, moonInfo, moonTimes, nextPhases, altitudeCurve, moonDiscPath, toInstant, signedDuration, untilText, intervalsText, MINUTE_MS, HOUR_MS, DAY_MS} from "../lib/astro.js";
  import {clockTime, localDate, duration} from "../lib/forecast.js";
  import {linePath, crisp} from "../lib/chartMath.js";

  let {model, units, day, onday} = $props();

  const CURVE_STEP_MS = 10 * MINUTE_MS;  // a sample every ten minutes: smooth at any chart width
  const CHART_SQUARES = 6;  // chart height in squares
  const PAD_TOP = 14, PAD_BOTTOM = 20;  // px kept for the peak label and the hour labels
  const MIN_SPAN_DEG = 12;  // the height axis reaches at least this far either side of the horizon, so a low winter sun still reads as low
  const CIVIL_DEG = -6;  // civil twilight limit (sun centre below the horizon)
  const HOUR_LABELS = [0, 6, 12, 18, 24];
  const MOON_SQUARES = 6;  // the moon disc's size

  const place = $derived(model.place);
  const dayMs = $derived(model.daily.time[day]);
  const events = $derived(sunEvents(dayMs, model.utcOffsetMs, place.latitude, place.longitude));
  const before = $derived(day > 0 ? sunEvents(model.daily.time[day - 1], model.utcOffsetMs, place.latitude, place.longitude) : null);
  const curve = $derived(altitudeCurve(dayMs, model.utcOffsetMs, place.latitude, place.longitude, CURVE_STEP_MS));
  const moonAtNoon = $derived(moonInfo(toInstant(dayMs + 12 * HOUR_MS, model.utcOffsetMs), place.latitude, place.longitude));
  const moonDay = $derived(moonTimes(dayMs, model.utcOffsetMs, place.latitude, place.longitude));
  const phases = $derived(nextPhases(toInstant(dayMs + 12 * HOUR_MS, model.utcOffsetMs)));
  const litRight = $derived(moonAtNoon.waxing !== place.latitude < 0);  // the lit side flips in the southern hemisphere

  const WIDE_TILES_SQUARES = 20;  // a panel this wide (in squares) shows its six tiles in three columns, narrower in two
  let width = $state(0), panelWidth = $state(0), unit = $state(40), root = $state(), hover = $state(null);
  const tileColumns = $derived(panelWidth >= WIDE_TILES_SQUARES * unit ? 3 : 2);
  $effect(() => { unit = parseFloat(getComputedStyle(root).getPropertyValue("--toolbar-height")); });
  const height = $derived(CHART_SQUARES * (unit - 1));
  const altitudes = $derived(curve.map(point => point.altitude));
  const xScale = $derived(scaleLinear().domain([dayMs, dayMs + DAY_MS]).range([0, width]));
  const yScale = $derived(scaleLinear().domain([Math.min(-MIN_SPAN_DEG, ...altitudes), Math.max(MIN_SPAN_DEG, ...altitudes)]).range([height - PAD_BOTTOM, PAD_TOP]));
  const path = $derived(linePath(curve.map(point => xScale(point.t)), altitudes.map(yScale)));
  const horizon = $derived(crisp(yScale(0)));
  const peak = $derived(curve.reduce((best, point) => point.altitude > best.altitude ? point : best));
  const nowX = $derived(model.now >= dayMs && model.now < dayMs + DAY_MS ? crisp(xScale(model.now)) : null);
  const hoverPoint = $derived(hover == null ? null : curve[Math.min(curve.length - 1, Math.max(0, Math.round((hover - dayMs) / CURVE_STEP_MS)))]);

  /** Command. Pointer over the chart reads the minute under it. */
  function onmove(event) {
    const rect = event.currentTarget.getBoundingClientRect();
    hover = dayMs + ((event.clientX - rect.left) / rect.width) * DAY_MS;
  }

  const clockOf = ms => ms == null ? "—" : clockTime(ms, units.clock);
  const deltaText = $derived(before ? `${signedDuration(events.dayLengthMs - before.dayLengthMs)} vs yesterday` : "First day shown");
  const stateNote = $derived(events.state === "polar-night" ? "Polar night: the sun stays below the horizon" : events.state === "midnight-sun" ? "Midnight sun: the sun stays above the horizon" : null);
  const twilight = $derived(intervalsText(events.civil, dayMs, units.clock));
  const golden = $derived(intervalsText(events.golden, dayMs, units.clock));
  const sunTiles = $derived([
    {label: "Sunrise", icon: "mdi:weather-sunset-up", value: clockOf(events.sunrise), note: events.sunrise == null ? (events.state === "polar-night" ? "Does not rise" : "Does not set") : `Dawn ${clockOf(events.dawn)}`},
    {label: "Sunset", icon: "mdi:weather-sunset-down", value: clockOf(events.sunset), note: events.sunset == null ? "—" : `Dusk ${clockOf(events.dusk)}`},
    {label: "Day length", icon: "mdi:timer-sand", value: duration(events.dayLengthMs / 1000), note: deltaText},
    {label: "Solar noon", icon: "mdi:white-balance-sunny", value: clockOf(events.solarNoon), note: `Sun ${events.noonAltitude.toFixed(0)}° high`},
    {label: "Golden hour", icon: "mdi:image-filter-hdr", value: golden[0] ?? "—", note: golden[1] ?? "Sun below 6° near the horizon"},
    {label: "Twilight", icon: "mdi:weather-night", value: twilight[0] ?? "—", note: twilight[1] ?? "Civil, sun 0° to -6°"},
  ]);
  const phaseRows = $derived([["New moon", phases.newMoon], ["First quarter", phases.firstQuarter], ["Full moon", phases.fullMoon], ["Last quarter", phases.lastQuarter]]
    .sort((a, b) => a[1] - b[1]));
  const moonTiles = $derived([
    {label: "Lit", icon: "mdi:moon-waning-crescent", value: `${Math.round(moonAtNoon.fraction * 100)}%`, note: "Of the visible disc"},
    {label: "Age", icon: "mdi:calendar-clock", value: `${moonAtNoon.age.toFixed(1)} days`, note: "Since the new moon"},
    {label: "Phase", icon: "mdi:moon-full", value: moonAtNoon.phaseName, note: moonAtNoon.waxing ? "Getting fuller" : "Getting thinner"},
    {label: "Moonrise", icon: "mdi:arrow-up-bold-outline", value: moonDay.alwaysUp ? "Up all day" : clockOf(moonDay.rise), note: moonDay.rise == null && !moonDay.alwaysUp ? "No moonrise today" : "Local time"},
    {label: "Moonset", icon: "mdi:arrow-down-bold-outline", value: moonDay.alwaysDown ? "Down all day" : clockOf(moonDay.set), note: moonDay.set == null && !moonDay.alwaysDown ? "No moonset today" : "Local time"},
    {label: "At noon", icon: "mdi:compass-outline", value: `${moonAtNoon.altitude.toFixed(0)}°`, note: moonAtNoon.altitude < 0 ? "Below the horizon" : "Above the horizon"},
  ]);
  const discRadius = $derived((MOON_SQUARES * (unit - 1)) / 2 - 2);  // a 2 px margin keeps the rim inside the box
  const discSize = $derived(MOON_SQUARES * (unit - 1));
</script>

<div class="sunmoon" bind:this={root}>
  <div class="theme-toolbar framed" aria-label="Day">
    <button class="icon-button theme-control" type="button" aria-label="Previous day" disabled={day <= 0} onclick={() => onday(day - 1)}><iconify-icon icon="mdi:chevron-left"></iconify-icon></button>
    <span class="bar-label joined-control sq-5" aria-live="polite">{localDate(dayMs, {weekday: "short", month: "short", day: "numeric"})}</span>
    <button class="icon-button theme-control" type="button" aria-label="Next day" disabled={day >= model.daily.time.length - 1} onclick={() => onday(day + 1)}><iconify-icon icon="mdi:chevron-right"></iconify-icon></button>
    <span class="bar-text note">{stateNote ?? `${place.name} · ${model.place.timezoneAbbreviation ?? ""}`}</span>
  </div>
  <div class="panels">
    <section class="sun" aria-label="Sun" bind:clientWidth={panelWidth} style:--tile-columns={tileColumns}>
      <!-- svelte-ignore a11y_no_static_element_interactions (the readout under the pointer is a pointer-only extra; every value is also in the tiles) -->
      <div class="chart" bind:clientWidth={width} style:height="{height}px" onpointermove={onmove} onpointerleave={() => hover = null}>
        {#if width}
          <svg {width} {height} role="img" aria-label="Sun height through the day">
            <rect class="night" x="0" y={horizon} {width} height={Math.max(0, height - PAD_BOTTOM - horizon)} />
            <rect class="civil" x="0" y={horizon} {width} height={Math.max(0, yScale(CIVIL_DEG) - horizon)} />
            <line class="horizon" x1="0" x2={width} y1={horizon} y2={horizon} />
            <clipPath id="above"><rect x="0" y="0" {width} height={Math.max(0, horizon)} /></clipPath>
            <path class="fill" clip-path="url(#above)" d="{path} L {xScale(dayMs + DAY_MS)} {yScale(0)} L {xScale(dayMs)} {yScale(0)} Z" />
            <path class="curve" d={path} />
            {#each HOUR_LABELS as hour (hour)}
              <line class="tick" x1={crisp(xScale(dayMs + hour * HOUR_MS))} x2={crisp(xScale(dayMs + hour * HOUR_MS))} y1={height - PAD_BOTTOM} y2={height - PAD_BOTTOM + 4} />
              <text class="axis" x={Math.min(width - 2, Math.max(2, xScale(dayMs + hour * HOUR_MS)))} y={height - 6} text-anchor={hour === 0 ? "start" : hour === 24 ? "end" : "middle"}>{clockTime(dayMs + hour * HOUR_MS, units.clock)}</text>
            {/each}
            {#if peak.altitude > 0}<text class="axis peak" x={Math.min(width - 24, Math.max(24, xScale(peak.t)))} y={yScale(peak.altitude) - 5} text-anchor="middle">{peak.altitude.toFixed(0)}°</text>{/if}
            {#if nowX != null}<line class="now" x1={nowX} x2={nowX} y1="0" y2={height - PAD_BOTTOM} />{/if}
            {#if hoverPoint}
              <line class="crosshair" x1={crisp(xScale(hoverPoint.t))} x2={crisp(xScale(hoverPoint.t))} y1="0" y2={height - PAD_BOTTOM} />
              <circle class="dot" cx={xScale(hoverPoint.t)} cy={yScale(hoverPoint.altitude)} />
            {/if}
          </svg>
          <span class="readout">{#if hoverPoint}{clockTime(hoverPoint.t, units.clock)} · sun {hoverPoint.altitude.toFixed(1)}° {hoverPoint.altitude < 0 ? "below" : "above"} the horizon{:else}Sun height through the day{/if}</span>
        {/if}
      </div>
      <div class="tiles">
        {#each sunTiles as tile (tile.label)}
          <div class="tile"><span class="label"><iconify-icon icon={tile.icon}></iconify-icon>{tile.label}</span><span class="value">{tile.value}</span><span class="note">{tile.note}</span></div>
        {/each}
      </div>
    </section>
    <section class="moon" aria-label="Moon" style:--tile-columns={tileColumns}>
      <div class="disc" style:height="{discSize}px">
        <svg width={discSize} height={discSize} role="img" aria-label="{moonAtNoon.phaseName}, {Math.round(moonAtNoon.fraction * 100)}% lit">
          <circle class="dark" cx={discSize / 2} cy={discSize / 2} r={discRadius} />
          <path class="lit" d={moonDiscPath(moonAtNoon.fraction, litRight, discSize / 2, discSize / 2, discRadius)} />
        </svg>
        <div class="phases">
          {#each phaseRows as [name, instant] (name)}
            {@const naive = instant + model.utcOffsetMs}
            <span class="phase"><span>{name}</span><span class="muted">{localDate(naive, {month: "short", day: "numeric"})} {clockTime(naive, units.clock)}</span><span class="muted">in {untilText(Math.max(0, instant - toInstant(dayMs + 12 * HOUR_MS, model.utcOffsetMs)))}</span></span>
          {/each}
        </div>
      </div>
      <div class="tiles">
        {#each moonTiles as tile (tile.label)}
          <div class="tile"><span class="label"><iconify-icon icon={tile.icon}></iconify-icon>{tile.label}</span><span class="value">{tile.value}</span><span class="note">{tile.note}</span></div>
        {/each}
      </div>
    </section>
  </div>
</div>

<style>
  .sunmoon { background: var(--panel); color: var(--text); }
  .sunmoon > .theme-toolbar { position: sticky; top: var(--zero); z-index: 3; }
  .note { flex: 1; }
  .panels { display: grid; grid-template-columns: repeat(auto-fit, minmax(calc(20 * var(--toolbar-step)), 1fr)); gap: var(--line-width); background: var(--line); margin-top: calc(-1 * var(--line-width)); }
  .sun, .moon { background: var(--panel); min-width: var(--zero); display: flex; flex-direction: column; }
  .chart { position: relative; border-top: var(--line-width) solid var(--line); border-bottom: var(--line-width) solid var(--line); touch-action: pan-y; }
  .chart svg { display: block; }
  .night { fill: var(--chart-night); }
  .civil { fill: color-mix(in srgb, var(--chart-sun) 10%, transparent); }
  .horizon { stroke: var(--strong-line); stroke-width: var(--line-width); }
  .fill { fill: color-mix(in srgb, var(--chart-sun) calc(var(--chart-wash-strong) * 100%), transparent); }
  .curve { fill: none; stroke: var(--chart-sun); stroke-width: var(--chart-line-data); stroke-linejoin: round; }
  .tick { stroke: var(--line); stroke-width: var(--line-width); }
  .axis { fill: var(--muted); font-size: var(--font-size-small); letter-spacing: normal; font-variant-numeric: tabular-nums; }
  .axis.peak { fill: var(--text); }
  .now { stroke: var(--chart-now); stroke-width: var(--line-width); }
  .crosshair { stroke: var(--chart-crosshair); stroke-width: var(--line-width); }
  .dot { r: var(--chart-dot-radius); fill: var(--chart-sun); stroke: var(--panel); stroke-width: calc(2 * var(--chart-dot-ring)); paint-order: stroke; }
  .readout { position: absolute; top: var(--space-small); left: var(--space-medium); color: var(--muted); font-size: var(--font-size-small); letter-spacing: normal; pointer-events: none; }
  .tiles { display: grid; grid-template-columns: repeat(var(--tile-columns), minmax(var(--zero), 1fr)); gap: var(--line-width); background: var(--line); }
  .tile { display: flex; flex-direction: column; justify-content: center; gap: calc(var(--space-small) / 2); height: calc(2 * var(--toolbar-step) + var(--line-width)); padding: var(--zero) var(--space-medium); background: var(--panel); min-width: var(--zero); }
  .label { display: flex; align-items: center; gap: var(--space-small); color: var(--muted); font-family: var(--font-label); font-size: var(--font-size-small); letter-spacing: var(--letter-spacing); text-transform: uppercase; white-space: nowrap; }
  .value { font-size: var(--stat-value-size); white-space: nowrap; font-variant-numeric: tabular-nums; }
  .tile .note { color: var(--muted); font-size: var(--font-size-small); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; flex: none; }
  .disc { display: grid; grid-template-columns: calc(8 * var(--toolbar-step)) minmax(var(--zero), 1fr); align-items: center; padding: var(--zero) var(--space-medium) var(--zero) var(--zero); border-top: var(--line-width) solid var(--line); border-bottom: var(--line-width) solid var(--line); }
  .disc svg { display: block; margin: var(--zero) auto; }
  .dark { fill: var(--moon-shadow); stroke: var(--line); stroke-width: var(--line-width); }
  .lit { fill: var(--moon-lit); }
  .phases { display: flex; flex-direction: column; min-width: var(--zero); flex: 1; }
  .phase { display: grid; grid-template-columns: minmax(calc(4 * var(--toolbar-step)), 1fr) minmax(var(--zero), 1fr) auto; gap: var(--space-medium); align-items: center; height: var(--toolbar-height); border-bottom: var(--line-width) solid var(--line); font-size: var(--font-size-normal); white-space: nowrap; }
  .phase:last-child { border-bottom: 0; }
  .muted { color: var(--muted); font-size: var(--font-size-small); }
</style>
