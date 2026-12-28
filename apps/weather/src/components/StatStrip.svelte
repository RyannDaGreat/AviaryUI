<!--
  StatStrip: the conditions of one moment as one row of tiles under the sky. Tiles share one-pixel lines (the line colour
  shows through one-pixel gaps) and are four squares wide and two tall; the row scrolls sideways when the window is
  narrower than eight tiles. Each tile: an uppercase label, the value in the user's units, a short context line.
  Props: model (forecast model), row (scene.js rowAt: now, or the hour under the chart cursor), units.
-->
<script>
  import {format, compass} from "../lib/units.js";
  import {indexAt, hourWindow} from "../lib/forecast.js";
  import {uvCategory} from "../lib/chartScales.js";
  import {scrollEdges} from "../aviary/javascript/scroll-edges.js";

  let {model, row, units} = $props();

  const HOURS_AHEAD = 3;  // the pressure trend compares now with three hours later, the usual barometric tendency span
  const PRESSURE_STEADY_HPA = 1;  // smaller three-hour changes read as steady
  const HUMID_DEW_C = 16;  // dew points above this feel muggy
  const DRY_DEW_C = 5;  // below this the air feels dry
  const NEXT_HOURS = 24;
  const BEAUFORT_STORM_KMH = 75, BEAUFORT_HURRICANE_KMH = 118, STRONG_GUST_KMH = 50;  // Beaufort 10 and 12 lower limits; a gust worth a warning

  /**
   * Pure function. Sum of a column over rows [from, to), skipping missing values; null when all are missing.
   *
   * @example sumRange([1, null, 2], 0, 3) // 3
   * @example sumRange([null], 0, 1)       // null
   */
  function sumRange(values, from, to) {
    const present = values.slice(from, to).filter(value => value != null);
    return present.length ? present.reduce((a, b) => a + b, 0) : null;
  }

  /**
   * Pure function. Largest present value of a column over rows [from, to); 0 when none.
   *
   * @example maxRange([1, null, 7], 0, 3) // 7
   * @example maxRange([null], 0, 1)       // 0
   */
  function maxRange(values, from, to) {
    return Math.max(0, ...values.slice(from, to).filter(value => value != null));
  }

  const index = $derived(indexAt(model.hourly.time, row.time));
  const later = $derived(model.hourly.pressure[Math.min(index + HOURS_AHEAD, model.hourly.time.length - 1)]);
  const pressureChange = $derived(later != null && row.pressure != null ? later - row.pressure : null);
  const ahead = $derived(hourWindow(model.hourly, row.time, NEXT_HOURS));
  const rain24 = $derived(sumRange(model.hourly.precipitation, ahead.from, ahead.to));
  const snow24 = $derived(sumRange(model.hourly.snowfall, ahead.from, ahead.to));
  const chanceMax = $derived(maxRange(model.hourly.precipProbability, ahead.from, ahead.to));
  const uvMax = $derived(maxRange(model.hourly.uv, ahead.from, ahead.to));
  const gust = $derived(row.windGusts);

  const tiles = $derived([
    {label: "Wind", icon: "mdi:weather-windy", value: format("speed", row.windSpeed, units), note: `from ${compass(row.windDirection)}`, arrow: row.windDirection},
    {label: "Gusts", icon: "mdi:weather-windy-variant", value: format("speed", gust, units), note: gust >= BEAUFORT_HURRICANE_KMH ? "Hurricane force" : gust >= BEAUFORT_STORM_KMH ? "Storm force" : gust >= STRONG_GUST_KMH ? "Strong" : "Light to moderate"},
    {label: "Humidity", icon: "mdi:water-percent", value: row.humidity == null ? "—" : `${Math.round(row.humidity)}%`, note: `Dew point ${format("temperature", row.dewPoint, units)}`},
    {label: "Comfort", icon: "mdi:account-outline", value: row.dewPoint == null ? "—" : row.dewPoint > HUMID_DEW_C ? "Muggy" : row.dewPoint < DRY_DEW_C ? "Dry" : "Comfortable", note: `Feels like ${format("temperature", row.apparent, units)}`},
    {label: "Pressure", icon: "mdi:gauge", value: format("pressure", row.pressure, units), note: pressureChange == null ? "—" : Math.abs(pressureChange) < PRESSURE_STEADY_HPA ? "Steady" : pressureChange > 0 ? "Rising" : "Falling"},
    {label: "UV index", icon: "mdi:sun-wireless-outline", value: row.uv == null ? "—" : row.uv.toFixed(1), note: `${uvCategory(row.uv)?.label ?? "—"} · max ${uvMax.toFixed(0)} in 24 h`},
    {label: "Cloud cover", icon: "mdi:cloud-outline", value: row.cloudCover == null ? "—" : `${Math.round(row.cloudCover)}%`, note: `Visibility ${format("distance", row.visibility, units)}`},
    {label: "Next 24 h", icon: "mdi:weather-rainy", value: format("precipitation", rain24, units), note: snow24 ? `${format("snowfall", snow24, units)} snow · ${chanceMax}% chance` : `${chanceMax}% chance`},
  ]);
</script>

<div class="stats scroll-edges" use:scrollEdges role="list" aria-label="Conditions">
  {#each tiles as tile (tile.label)}
    <div class="tile" role="listitem">
      <span class="label"><iconify-icon icon={tile.icon}></iconify-icon>{tile.label}</span>
      <span class="value">{tile.value}{#if tile.arrow != null}<iconify-icon class="arrow" icon="mdi:navigation" style:rotate="{tile.arrow + 180}deg" aria-hidden="true"></iconify-icon>{/if}</span>
      <span class="note">{tile.note}</span>
    </div>
  {/each}
</div>

<style>
  .stats { --tile-width: calc(4 * var(--toolbar-step)); display: flex; gap: var(--line-width); background: var(--line);
    height: calc(2 * var(--toolbar-step) + var(--line-width)); border-top: var(--line-width) solid var(--line); flex: none; }
  .tile { flex: 1 0 var(--tile-width); display: flex; flex-direction: column; justify-content: center; gap: calc(var(--space-small) / 2); padding: var(--zero) var(--space-medium); background: var(--panel); min-width: var(--zero); }
  .label { display: flex; align-items: center; gap: var(--space-small); color: var(--muted); font-family: var(--font-label); font-size: var(--font-size-small); letter-spacing: var(--letter-spacing); text-transform: uppercase; white-space: nowrap; }
  .value { display: flex; align-items: center; gap: var(--space-small); font-size: var(--stat-value-size); color: var(--text); white-space: nowrap; }
  .arrow { color: var(--accent); }
  .note { color: var(--muted); font-size: var(--font-size-small); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
</style>
