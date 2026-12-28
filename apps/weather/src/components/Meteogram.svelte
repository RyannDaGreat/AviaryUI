<script>
  /**
   * Meteogram: stacked hourly panels on one shared time axis (day row on top, hour row at the bottom), with night shading,
   * day boundaries, a "now" line and a shared crosshair. Hover or tap a panel to set `cursor`; click (or tap) holds it;
   * keyboard: Left/Right one hour, Home/End the ends, Escape clears.
   *
   * Props:
   *   model   - forecast model (forecast.js normalize)
   *   units   - unit settings (units.js)
   *   start   - naive ms; the window starts at the hour holding it (default: model.now)
   *   hours   - window length in hours (default 48)
   *   cursor  - $bindable naive ms of the hovered/held hour, or null
   *   panels  - panel ids (hourPanels.js PANEL_IDS; "precipitation" = chance + amount), default all
   *   compact - overview mode: only the temperature panel, at reduced height
   */
  import {hourWindow, clockTime, localDate, indexAt} from "../lib/forecast.js";
  import {format} from "../lib/units.js";
  import {crisp, runs, midnights, hourTickStep, HOUR_MS, DAY_MS} from "../lib/chartMath.js";
  import {PANEL_IDS, resolvePanels} from "./chart/hourPanels.js";
  import {measureLengths} from "./chart/measure.js";
  import HourPanel from "./chart/HourPanel.svelte";

  let {model, units, start = null, hours = 48, cursor = $bindable(null), panels = PANEL_IDS, compact = false} = $props();

  const COMPACT_SQUARES = 2;  // the overview's temperature panel: two squares tall
  const NARROW_SQUARES = 14;  // below this width (in squares) the title column moves above each plot, so the plot keeps the width
  const LABEL_CHAR = 0.18;  // squares per character of a small label (Futura PT at --font-size-small, measured on screenshots)
  const LENGTH_TOKENS = ["--toolbar-height", "--chart-bar-max", "--chart-gap", "--chart-bar-radius", "--chart-label-gap"];

  let root = $state(null), plotEl = $state(null);
  let rootWidth = $state(0), plotWidth = $state(0);
  let pinned = $state(false);
  let sizes = $state(null);
  $effect(() => { if (root && rootWidth) sizes = measureLengths(root, LENGTH_TOKENS); });  // re-read on resize: tokens may change with the layout
  const unit = $derived(sizes?.["--toolbar-height"] ?? 0);
  const narrow = $derived(unit > 0 && rootWidth < NARROW_SQUARES * unit);

  const panelIds = $derived(compact ? ["temperature"] : resolvePanels(panels));
  const win = $derived(hourWindow(model.hourly, start ?? model.now, hours));
  const times = $derived(model.hourly.time.slice(win.from, win.to));
  const hourWidth = $derived(times.length ? plotWidth / times.length : 0);

  /**
   * Pure function. Pixel x of a time: hour i of the window is centred in the i-th hour band.
   *
   * @param {number} t - Naive ms
   * @param {number} t0 - First hour of the window, naive ms
   * @param {number} hw - Pixels per hour
   * @returns {number}
   *
   * @example xOf(7200e3, 0, 10) // 25
   */
  function xOf(t, t0, hw) {
    return ((t - t0) / HOUR_MS + 0.5) * hw;
  }

  const xs = $derived(times.map(t => xOf(t, times[0], hourWidth)));
  const frame = $derived(sizes ? {
    times, xs, hourWidth, width: plotWidth, unit, units,
    slice: key => model.hourly[key].slice(win.from, win.to),
    barMax: sizes["--chart-bar-max"], gap: sizes["--chart-gap"], barRadius: sizes["--chart-bar-radius"], labelGap: sizes["--chart-label-gap"],
  } : null);

  const inside = x => x >= 0 && x < plotWidth;
  const shared = $derived({
    nights: runs(model.hourly.isDay.slice(win.from, win.to).map(d => d === 0)).map(([a, b]) => {
      const x = Math.round(a * hourWidth);
      return {x, w: Math.round(b * hourWidth) - x};
    }),
    days: times.length ? midnights(times[0], times.at(-1) + HOUR_MS).map(t => crisp(xOf(t, times[0], hourWidth))).filter(inside) : [],
    now: times.length && inside(xOf(model.now, times[0], hourWidth)) ? crisp(xOf(model.now, times[0], hourWidth)) : null,
  });

  const cursorIndex = $derived.by(() => {
    if (cursor == null || !times.length) return null;
    const i = Math.round((cursor - times[0]) / HOUR_MS);
    return i >= 0 && i < times.length ? i : null;
  });
  const nowIndex = $derived(times.length && model.now >= times[0] && model.now < times.at(-1) + HOUR_MS ? indexAt(times, model.now) : null);
  const readIndex = $derived(cursorIndex ?? nowIndex ?? (times.length ? 0 : null));
  const whenLabel = $derived(readIndex == null ? "" : cursorIndex == null && nowIndex != null ? "Now"
    : `${localDate(times[readIndex], {weekday: "short"})} ${clockTime(times[readIndex], units.clock)}`);

  /**
   * Pure function. Day labels of the day row: weekday and date at each day's start (the first day at the left edge),
   * dropping a label with no room before the next one.
   *
   * @param {number[]} starts - Naive ms of each day start in view (first may be before the window)
   * @param {Function} x - Naive ms -> px
   * @param {number} charPx - Pixels per label character
   * @param {number} width - Plot px
   * @returns {Array<{x: number, text: string}>}
   *
   * @example // dayLabels([day0, day1], x, 7, 900) -> [{x: 0, text: "Mon 21"}, {x: 452.5, text: "Tue 22"}]
   */
  function dayLabels(starts, x, charPx, width) {
    const items = starts.map(t => ({x: Math.max(0, Math.round(x(t))), text: `${localDate(t, {weekday: "short"})} ${new Date(t).getUTCDate()}`}));
    return items.filter((item, k) => {
      const end = item.x + (item.text.length + 2) * charPx;  // two characters of padding around the label
      return end <= (items[k + 1]?.x ?? width);
    });
  }

  const charPx = $derived(LABEL_CHAR * unit);
  const days = $derived(times.length ? dayLabels([Math.floor(times[0] / DAY_MS) * DAY_MS, ...midnights(times[0], times.at(-1) + HOUR_MS)], t => xOf(t, times[0], hourWidth), charPx, plotWidth) : []);
  const tickStep = $derived(hourTickStep(hourWidth, (clockTime(0, units.clock).length + 2) * charPx));
  const chip = $derived(cursorIndex == null ? null : {x: xs[cursorIndex], text: clockTime(times[cursorIndex], units.clock)});
  const hourTicks = $derived(times.flatMap((t, i) => {
    const text = clockTime(t, units.clock), half = (text.length * charPx) / 2;
    const x = xs[i];
    if (new Date(t).getUTCHours() % tickStep !== 0 || x - half < 0 || x + half > plotWidth) return [];
    if (chip && Math.abs(x - chip.x) < (text.length + chip.text.length) * charPx / 2 + charPx) return [];  // the cursor's time replaces a tick it would cover
    return [{x, text}];
  }));

  /**
   * Query. The window hour under a pointer's x, or null outside the plot.
   *
   * @param {number} clientX
   * @returns {number|null} Naive ms
   */
  function hourAt(clientX) {
    const rect = plotEl.getBoundingClientRect();
    const x = clientX - rect.left;
    if (x < 0 || x >= rect.width || !times.length) return null;
    return times[Math.min(times.length - 1, Math.floor(x / hourWidth))];
  }

  /** Command. Hover moves the cursor unless it is held. */
  function onpointermove(event) {
    if (!pinned) cursor = hourAt(event.clientX);
  }

  /** Command. A press holds the cursor at the pressed hour; pressing the held hour again lets it go. */
  function onpointerdown(event) {
    const t = hourAt(event.clientX);
    if (t == null) return;
    if (pinned && t === cursor) pinned = false;
    else { cursor = t; pinned = true; }
  }

  /** Command. Leaving clears a cursor that is not held. */
  function onpointerleave() {
    if (!pinned) cursor = null;
  }

  /** Command. Left/Right move the cursor one hour, Home/End jump to the ends, Escape clears it. */
  function onkeydown(event) {
    if (!times.length) return;
    const last = times.length - 1;
    const from = cursorIndex ?? readIndex;
    const target = {ArrowLeft: cursorIndex == null ? from : from - 1, ArrowRight: cursorIndex == null ? from : from + 1, Home: 0, End: last}[event.key];
    if (target != null) {
      cursor = times[Math.min(last, Math.max(0, target))];
      pinned = true;
      event.preventDefault();
    } else if (event.key === "Escape") {
      cursor = null;
      pinned = false;
    }
  }

  const valueText = $derived(readIndex == null ? "" : `${whenLabel}, ${format("temperature", model.hourly.temperature[win.from + readIndex], units)}`);
</script>

<div class="meteogram" class:narrow bind:this={root} bind:clientWidth={rootWidth} tabindex="0" role="slider"
  aria-label="Hourly forecast" aria-valuemin="0" aria-valuemax={Math.max(0, times.length - 1)} aria-valuenow={readIndex ?? 0} aria-valuetext={valueText}
  {onkeydown} {onpointermove} {onpointerdown} {onpointerleave}>
  <div class="row axis">
    <div class="head"><span class="when">{whenLabel}</span></div>
    <div class="gutter"></div>
    <div class="plot" bind:this={plotEl} bind:clientWidth={plotWidth}>
      <svg width={plotWidth} height="100%" aria-hidden="true">
        {#each shared.days as x, k (k)}<line class="day" x1={x} x2={x} y1="0" y2="100%" />{/each}
        {#if shared.now != null}<line class="now" x1={shared.now} x2={shared.now} y1="0" y2="100%" />{/if}
        {#if cursorIndex != null}<line class="crosshair" x1={crisp(xs[cursorIndex])} x2={crisp(xs[cursorIndex])} y1="0" y2="100%" />{/if}
      </svg>
      {#each days as day, k (k)}<span class="day-label" style:left="{day.x}px">{day.text}</span>{/each}
    </div>
  </div>
  {#if frame}
    {#each panelIds as id (id)}
      <HourPanel {id} {frame} {shared} {readIndex} {cursorIndex} squares={compact ? COMPACT_SQUARES : undefined} />
    {/each}
  {/if}
  <div class="row axis">
    <div class="head"><span class="zone">{model.place.timezoneAbbreviation ?? ""}</span></div>
    <div class="gutter"></div>
    <div class="plot">
      <svg width={plotWidth} height="100%" aria-hidden="true">
        {#each shared.days as x, k (k)}<line class="day" x1={x} x2={x} y1="0" y2="100%" />{/each}
        {#if shared.now != null}<line class="now" x1={shared.now} x2={shared.now} y1="0" y2="100%" />{/if}
        {#if cursorIndex != null}<line class="crosshair" x1={crisp(xs[cursorIndex])} x2={crisp(xs[cursorIndex])} y1="0" y2="100%" />{/if}
      </svg>
      {#each hourTicks as tick, k (k)}<span class="hour" style:left="{tick.x}px">{tick.text}</span>{/each}
      {#if chip}<span class="hour chip" style:left="{chip.x}px">{chip.text}</span>{/if}
    </div>
  </div>
</div>

<style>
  .meteogram { position: relative; background: var(--panel); color: var(--text); outline: none; touch-action: pan-y; user-select: none; -webkit-user-select: none; }
  .meteogram:focus { outline: var(--line-width) solid var(--accent); outline-offset: calc(-1 * var(--line-width)); }
  .meteogram :global(.row) { display: grid; grid-template-columns: var(--chart-head-width) var(--chart-axis-width) minmax(var(--zero), 1fr); border-bottom: var(--line-width) solid var(--line); }
  .meteogram :global(.row:last-child) { border-bottom: 0; }
  .meteogram :global(.row > .head) { border-right: var(--line-width) solid var(--line); min-width: var(--zero); }
  .meteogram :global(.panel > :is(.gutter, .plot)) { height: calc(var(--squares) * var(--toolbar-step) - var(--line-width)); }
  .meteogram.narrow :global(.row) { grid-template-columns: var(--chart-axis-width) minmax(var(--zero), 1fr); }
  .meteogram.narrow :global(.row > .head) { grid-column: 1 / -1; border-right: 0; }
  .meteogram.narrow :global(.panel .readout) { flex-direction: row; flex-wrap: wrap; column-gap: var(--space-medium); }
  .meteogram.narrow .axis > .head { display: none; }
  .axis { height: var(--chart-axis-row); }
  .meteogram > .axis { position: sticky; z-index: 3; background: var(--panel); }  /* the day row and the hour row stay in view while the panels scroll */
  .meteogram > .axis:first-child { top: var(--zero); }
  .meteogram > .axis:last-child { bottom: var(--zero); }
  .axis > .head { display: flex; align-items: center; padding: var(--zero) var(--text-inset); white-space: nowrap; overflow: hidden; }
  .when { font-size: var(--font-size-small); color: var(--text); letter-spacing: normal; }
  .zone { font-size: var(--font-size-small); color: var(--muted); letter-spacing: normal; }
  .plot { position: relative; min-width: var(--zero); overflow: hidden; }
  svg { position: absolute; inset: var(--zero); display: block; }
  .day { stroke: var(--line); stroke-width: var(--line-width); }
  .now { stroke: var(--chart-now); stroke-width: var(--line-width); }
  .crosshair { stroke: var(--chart-crosshair); stroke-width: var(--line-width); }
  .day-label { position: absolute; top: var(--zero); bottom: var(--zero); display: flex; align-items: center; padding-left: var(--chart-label-gap);
    font-family: var(--font-label); font-size: var(--font-size-small); letter-spacing: var(--letter-spacing); text-transform: uppercase; color: var(--text); white-space: nowrap; }
  .hour { position: absolute; top: var(--zero); bottom: var(--zero); display: flex; align-items: center; transform: translateX(-50%);
    font-size: var(--font-size-small); color: var(--muted); font-variant-numeric: tabular-nums; letter-spacing: normal; white-space: nowrap; }
  .chip { padding: var(--zero) var(--chart-label-gap); background: var(--raised); color: var(--text); }
</style>
