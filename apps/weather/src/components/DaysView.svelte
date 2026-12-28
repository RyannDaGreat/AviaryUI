<!--
  DaysView: the 14-day forecast, one square-tall row per day, columns on the grid: date, conditions, low, a range bar
  on one shared temperature scale (coloured by the diverging scale), high, rain chance, precipitation with a bar, wind
  with gusts, UV, and sunrise and sunset. Click or press Enter on a row to select the day (the Sun and moon tab shows it,
  the Hours tab starts at it); double-click shows its hours at once. Narrow windows drop the wind and sun columns.
  Props: model, units, day (selected index), theme, onselect(index), onopen(index) (double-click: show that day's hours).
-->
<script>
  import {format} from "../lib/units.js";
  import {describeCode} from "../lib/weatherCodes.js";
  import {localDate, clockTime, dayIndex} from "../lib/forecast.js";
  import {temperatureColor, uvCategory} from "../lib/chartScales.js";

  let {model, units, day, theme, onselect, onopen} = $props();

  const NARROW_SQUARES = 30;  // below this width (in squares) the wind and sun columns go; their numbers stay in the Table tab
  const MEDIUM_SQUARES = 38;  // below this the sun column goes
  let width = $state(0), unit = $state(40);
  $effect(() => { unit = parseFloat(getComputedStyle(root).getPropertyValue("--toolbar-height")); });
  let root = $state();

  const daily = $derived(model.daily);
  const today = $derived(dayIndex(daily, model.now));
  const lowest = $derived(Math.min(...daily.tempMin.filter(value => value != null)));
  const highest = $derived(Math.max(...daily.tempMax.filter(value => value != null)));
  const rainMax = $derived(Math.max(1, ...daily.precipSum.map(value => value ?? 0)));
  const squares = $derived(width / unit);

  /**
   * Pure function. Position of a value in the shared temperature scale, as a percentage.
   *
   * @param {number} value - °C
   * @param {number} low - Scale start, °C
   * @param {number} high - Scale end, °C
   * @returns {number}
   *
   * @example percent(10, 0, 40) // 25
   * @example percent(5, 5, 5)   // 0  (a flat scale has no span)
   */
  function percent(value, low, high) {
    return high === low ? 0 : ((value - low) / (high - low)) * 100;
  }

  /** Pure function. The CSS gradient of a day's range bar. @example gradient(2, 14, "light") // "linear-gradient(90deg, rgb(...), rgb(...))" */
  const gradient = (min, max, mode) => `linear-gradient(90deg, ${temperatureColor(min, mode)}, ${temperatureColor(max, mode)})`;

  /** Command. Enter or Space on a row selects it (buttons do this natively; the arrows move between rows). */
  function keydown(event, index) {
    const move = {ArrowDown: 1, ArrowUp: -1}[event.key];
    if (move == null) return;
    event.preventDefault();
    const next = root.querySelectorAll(".day")[index + move];
    next?.focus();
  }
</script>

<div class="days" class:narrow={squares < NARROW_SQUARES} class:medium={squares < MEDIUM_SQUARES} bind:this={root} bind:clientWidth={width} role="group" aria-label="14-day forecast">
  <div class="head" aria-hidden="true">
    <span>Date</span><span>Conditions</span><span class="num">Low</span><span class="spread">Range</span><span class="num">High</span><span class="num">Chance</span><span class="amount-head">Precip.</span><span class="wind-col">Wind / gusts</span><span class="num uv-col">UV</span><span class="sun-col">Sun</span>
  </div>
  {#each daily.time as time, index (time)}
    {@const weather = describeCode(daily.code[index])}
    {@const uv = uvCategory(daily.uvMax[index])}
    <button class="day" class:selected={index === day} type="button" aria-pressed={index === day} onclick={() => onselect(index)} ondblclick={() => onopen(index)} onkeydown={event => keydown(event, index)}
      aria-label="{localDate(time, {weekday: 'long', month: 'long', day: 'numeric'})}: {weather.label}, high {format('temperature', daily.tempMax[index], units)}, low {format('temperature', daily.tempMin[index], units)}">
      <span class="date"><strong>{index === today ? "Today" : localDate(time, {weekday: "short"})}</strong><span class="muted">{localDate(time, {month: "short", day: "numeric"})}</span></span>
      <span class="cond"><iconify-icon icon={weather.icon}></iconify-icon><span class="label">{weather.label}</span></span>
      <span class="num">{format("temperature", daily.tempMin[index], units, {unit: false})}</span>
      <span class="spread"><span class="track"><span class="range" style:left="{percent(daily.tempMin[index], lowest, highest)}%" style:right="{100 - percent(daily.tempMax[index], lowest, highest)}%"
        style:background={gradient(daily.tempMin[index], daily.tempMax[index], theme)}></span></span></span>
      <span class="num">{format("temperature", daily.tempMax[index], units, {unit: false})}</span>
      <span class="num">{daily.precipProbMax[index] == null ? "—" : `${daily.precipProbMax[index]}%`}</span>
      <span class="amount"><span class="amount-text">{daily.snowfallSum[index] > 0 ? format("snowfall", daily.snowfallSum[index], units) : format("precipitation", daily.precipSum[index], units)}</span>
        <span class="track thin"><span class="bar" class:snow={daily.snowfallSum[index] > 0} style:width="{Math.min(100, ((daily.precipSum[index] ?? 0) / rainMax) * 100)}%"></span></span></span>
      <span class="wind-col">{format("speed", daily.windMax[index], units, {unit: false})} <span class="muted">/ {format("speed", daily.gustMax[index], units)}</span></span>
      <span class="num uv-col">{#if uv}<span class="uv-key" style:background={uv.color}></span>{/if}{daily.uvMax[index] == null ? "—" : daily.uvMax[index].toFixed(0)}</span>
      <span class="sun-col"><span class="muted">{daily.sunrise[index] === daily.sunset[index] ? "No sunrise" : `${clockTime(daily.sunrise[index], units.clock)} – ${clockTime(daily.sunset[index], units.clock)}`}</span></span>
    </button>
  {/each}
</div>

<style>
  .days { --columns: calc(3 * var(--toolbar-step)) calc(4 * var(--toolbar-step)) calc(2 * var(--toolbar-step) + var(--line-width)) minmax(calc(4 * var(--toolbar-step)), 1fr) calc(2 * var(--toolbar-step) + var(--line-width)) calc(2 * var(--toolbar-step)) calc(3 * var(--toolbar-step)) calc(4 * var(--toolbar-step)) var(--toolbar-height) calc(5 * var(--toolbar-step));
    background: var(--panel); color: var(--text); }
  .days.medium { --columns: calc(3 * var(--toolbar-step)) calc(4 * var(--toolbar-step)) calc(2 * var(--toolbar-step) + var(--line-width)) minmax(calc(4 * var(--toolbar-step)), 1fr) calc(2 * var(--toolbar-step) + var(--line-width)) calc(2 * var(--toolbar-step)) calc(3 * var(--toolbar-step)) calc(4 * var(--toolbar-step)) var(--toolbar-height); }
  .days.narrow { --columns: calc(3 * var(--toolbar-step)) calc(3 * var(--toolbar-step)) calc(2 * var(--toolbar-step) + var(--line-width)) minmax(calc(2 * var(--toolbar-step)), 1fr) calc(2 * var(--toolbar-step) + var(--line-width)) calc(2 * var(--toolbar-step)); }
  .days.medium .sun-col, .days.narrow .sun-col, .days.narrow .wind-col, .days.narrow .uv-col, .days.narrow :is(.amount, .amount-head) { display: none; }
  .head, .day { display: grid; grid-template-columns: var(--columns); align-items: center; width: var(--full); }
  .head { height: calc(var(--toolbar-height) / 2); border-bottom: var(--line-width) solid var(--line); color: var(--muted); font-family: var(--font-label); font-size: var(--font-size-small); letter-spacing: var(--letter-spacing); text-transform: uppercase; position: sticky; top: var(--zero); background: var(--panel); z-index: 1; }
  .head > span, .day > span { padding: var(--zero) var(--text-inset); min-width: var(--zero); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .day { height: var(--toolbar-height); padding: var(--zero); border: var(--zero); border-bottom: var(--line-width) solid var(--line); background: transparent; color: inherit; text-align: left; cursor: pointer; font-size: var(--font-size-normal); }
  .day:hover { background: var(--hover); }
  .day:focus { outline: none; background: var(--hover); box-shadow: inset var(--line-width) var(--line-width) var(--strong-line), inset calc(-1 * var(--line-width)) calc(-1 * var(--line-width)) var(--strong-line); }  /* four edges, as for every focused control */
  .day.selected { background: var(--selection); }
  .day.selected .date strong { color: var(--accent); }
  .num { text-align: right; font-variant-numeric: tabular-nums; }
  .head .num { text-align: right; }
  .date { display: flex; flex-direction: column; justify-content: center; line-height: 1.15; }
  .date strong { font-weight: normal; }
  .muted { color: var(--muted); font-size: var(--font-size-small); }
  .cond { display: flex; align-items: center; gap: var(--space-small); }
  .cond .label { overflow: hidden; text-overflow: ellipsis; font-size: var(--font-size-small); }
  .spread { padding: var(--zero) var(--space-small); }
  .track { position: relative; display: block; height: var(--chart-key-height); background: var(--chart-grid); }
  .range { position: absolute; top: var(--zero); bottom: var(--zero); border-radius: var(--chart-bar-radius); }
  .amount { display: flex; flex-direction: column; justify-content: center; gap: calc(var(--space-small) / 2); }
  .amount-text { font-variant-numeric: tabular-nums; line-height: 1; }
  .track.thin { height: var(--chart-gap); }
  .bar { display: block; height: var(--full); background: var(--chart-rain); }
  .bar.snow { background: var(--chart-snow); }
  .uv-col { display: flex; align-items: center; justify-content: flex-end; gap: var(--space-small); }
  .uv-key { width: var(--chart-key-height); height: var(--chart-key-height); }
  .sun-col { font-variant-numeric: tabular-nums; }
</style>
