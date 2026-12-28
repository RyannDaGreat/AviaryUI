<!--
  SkyHarness (dev only, #/dev/sky): every SkyScene preset in a grid, plus a scene driven by sliders.
  Query params: ?theme=dark|light, ?preset=<id> shows one preset alone, sized by ?w=<px>&h=<px> (for screenshots and
  frame timing; the average draw time is also on window.skyTiming).
-->
<script>
  import SkyScene from "../components/SkyScene.svelte";
  import {WEATHER_CODES} from "../lib/weatherCodes.js";

  const DEGREE = Math.PI / 180;
  const TIMING_WINDOW = 120;  // frames averaged for the draw-time readout
  const BASE = {code: 0, isDay: 1, cloudCover: 0, precipitation: 0, snowfall: 0, windSpeed: 10, windDirection: 270, windGusts: 15, temperature: 18,
    visibility: 30000, sunAltitude: 45 * DEGREE, sunAzimuth: 0.2, moonPhase: 0.5, moonAltitude: -0.5, moonFraction: 1, time: wallClock(14)};

  /**
   * Pure function. Naive ms (wall clock as if UTC) for an hour on 2026-12-21.
   *
   * @param {number} hour
   * @returns {number}
   *
   * @example wallClock(0) // 1798243200000
   */
  function wallClock(hour) {
    return Date.UTC(2026, 11, 21, hour);
  }

  const PRESETS = [
    {id: "clear-day", label: "Clear day", props: {cloudCover: 5, temperature: 22}},
    {id: "golden-hour", label: "Golden hour", props: {code: 1, cloudCover: 20, sunAltitude: 3 * DEGREE, sunAzimuth: 1.9, temperature: 17, time: wallClock(17)}},
    {id: "dawn", label: "Civil dawn", props: {cloudCover: 10, isDay: 0, sunAltitude: -4 * DEGREE, sunAzimuth: -1.9, temperature: 6, time: wallClock(7)}},
    {id: "full-moon", label: "Clear night, full moon", props: {isDay: 0, sunAltitude: -35 * DEGREE, moonAltitude: 35 * DEGREE, moonPhase: 0.5, moonFraction: 1, temperature: 8, time: wallClock(21)}},
    {id: "crescent", label: "Crescent moon night", props: {isDay: 0, sunAltitude: -25 * DEGREE, moonAltitude: 18 * DEGREE, moonPhase: 0.12, moonFraction: 0.13, temperature: 3, time: wallClock(2)}},
    {id: "partly", label: "Partly cloudy", props: {code: 2, cloudCover: 45, windSpeed: 20, temperature: 19}},
    {id: "overcast", label: "Overcast", props: {code: 3, cloudCover: 100, sunAltitude: 30 * DEGREE, windSpeed: 15, temperature: 11}},
    {id: "fog", label: "Fog", props: {code: 45, cloudCover: 90, visibility: 300, sunAltitude: 15 * DEGREE, windSpeed: 4, temperature: 4}},
    {id: "drizzle", label: "Drizzle", props: {code: 53, cloudCover: 95, precipitation: 0.4, sunAltitude: 25 * DEGREE, windSpeed: 12, temperature: 9, visibility: 8000}},
    {id: "heavy-rain", label: "Heavy rain", props: {code: 65, cloudCover: 100, precipitation: 12, windSpeed: 35, windDirection: 250, windGusts: 55, temperature: 14, visibility: 4000}},
    {id: "thunder", label: "Thunderstorm", props: {code: 95, cloudCover: 100, precipitation: 15, windSpeed: 40, windGusts: 70, sunAltitude: 25 * DEGREE, temperature: 24, visibility: 5000}},
    {id: "hurricane", label: "Hurricane, 150 km/h gusts", props: {code: 82, cloudCover: 100, precipitation: 40, windSpeed: 120, windGusts: 150, windDirection: 90, sunAltitude: 20 * DEGREE, temperature: 26, visibility: 1500}},
    {id: "snow", label: "Snow", props: {code: 73, cloudCover: 100, snowfall: 1.2, precipitation: 1, sunAltitude: 15 * DEGREE, windSpeed: 8, temperature: -3, visibility: 3000}},
    {id: "blizzard", label: "Blizzard", props: {code: 75, cloudCover: 100, snowfall: 4, precipitation: 3, windSpeed: 65, windGusts: 90, windDirection: 300, sunAltitude: 12 * DEGREE, temperature: -12, visibility: 400}},
    {id: "freezing", label: "Freezing rain", props: {code: 66, cloudCover: 100, precipitation: 3, sunAltitude: 20 * DEGREE, windSpeed: 15, temperature: -1, visibility: 6000}},
    {id: "hail", label: "Hail", props: {code: 96, cloudCover: 100, precipitation: 10, windSpeed: 30, windGusts: 65, sunAltitude: 30 * DEGREE, temperature: 18, visibility: 5000}},
    {id: "desert-heat", label: "Desert heat, 45 °C", props: {cloudCover: 0, temperature: 45, sunAltitude: 70 * DEGREE, windSpeed: 12, windGusts: 20}},
    {id: "polar-night", label: "Polar night, -28 °C", props: {isDay: 0, sunAltitude: -9 * DEGREE, sunAzimuth: 0, moonAltitude: 22 * DEGREE, moonPhase: 0.7, moonFraction: 0.8, temperature: -28, windSpeed: 10, time: wallClock(12)}},
  ].map(preset => ({...preset, props: {...BASE, ...preset.props}}));

  const SLIDERS = [  // [prop, label, min, max, step, display scale]
    ["sunAltitude", "Sun alt °", -40 * DEGREE, 90 * DEGREE, DEGREE, 1 / DEGREE],
    ["sunAzimuth", "Sun az °", -Math.PI, Math.PI, 0.02, 1 / DEGREE],
    ["cloudCover", "Cloud %", 0, 100, 1, 1],
    ["precipitation", "Rain mm/h", 0, 50, 0.1, 1],
    ["snowfall", "Snow cm/h", 0, 6, 0.1, 1],
    ["windSpeed", "Wind km/h", 0, 160, 1, 1],
    ["windDirection", "Wind from °", 0, 360, 5, 1],
    ["windGusts", "Gusts km/h", 0, 200, 1, 1],
    ["temperature", "Temp °C", -40, 50, 1, 1],
    ["visibility", "Vis m", 50, 30000, 50, 1],
    ["moonAltitude", "Moon alt °", -30 * DEGREE, 90 * DEGREE, DEGREE, 1 / DEGREE],
    ["moonPhase", "Moon phase", 0, 1, 0.01, 1],
  ];
  const CODES = Object.entries(WEATHER_CODES).map(([value, entry]) => ({value: Number(value), label: `${value} ${entry.label}`}));

  const params = new URLSearchParams(location.search);
  const solo = PRESETS.find(preset => preset.id === params.get("preset"));
  const soloSize = {w: Number(params.get("w") ?? 1100), h: Number(params.get("h") ?? 300)};
  let mode = $state(params.get("theme") ?? "light");
  let paused = $state(false);
  let custom = $state({...PRESETS[0].props});
  let timings = $state({});

  $effect(() => { document.documentElement.dataset.theme = mode; });

  /** Command. Records a scene's draw time and keeps a running average (on window.skyTiming too, for scripts). */
  function record(id, ms) {
    const entry = timings[id] ?? {sum: 0, count: 0, samples: []};
    entry.samples.push(ms);
    entry.sum += ms;
    if (entry.samples.length > TIMING_WINDOW) entry.sum -= entry.samples.shift();
    entry.count++;
    timings[id] = entry;
    window.skyTiming = {...window.skyTiming, [id]: {average: entry.sum / entry.samples.length, frames: entry.count}};
  }

  /**
   * Pure function. Formats a timing entry as "1.23 ms".
   *
   * @example formatTiming({sum: 3, samples: [1, 2]}) // "1.50 ms"
   * @example formatTiming(undefined)                 // ""
   */
  function formatTiming(entry) {
    return entry ? `${(entry.sum / entry.samples.length).toFixed(2)} ms` : "";
  }
</script>

{#if solo}
  <div class="solo" style:width="{soloSize.w}px" style:height="{soloSize.h}px">
    <SkyScene {...solo.props} theme={mode} onframe={ms => record(solo.id, ms)} />
  </div>
{:else}
  <main class="sky-harness">
    <div class="theme-toolbar" aria-label="Harness bar">
      <span class="bar-label joined-control sq-4">Sky scenes</span>
      <div class="bar-fill"></div>
      <button class="theme-control sq-3" type="button" aria-pressed={paused} onclick={() => paused = !paused}>{paused ? "Play" : "Pause"}</button>
      <button class="icon-button theme-control" type="button" aria-label={mode === "dark" ? "Light mode" : "Dark mode"} onclick={() => mode = mode === "dark" ? "light" : "dark"}><iconify-icon icon={mode === "dark" ? "mdi:weather-sunny" : "mdi:weather-night"}></iconify-icon></button>
    </div>
    <section class="custom">
      <figure class="scene wide"><SkyScene {...custom} theme={mode} {paused} onframe={ms => record("custom", ms)} />
        <figcaption>Custom <span>{formatTiming(timings.custom)}</span></figcaption></figure>
      <div class="sliders">
        <label>Code <select bind:value={custom.code}>{#each CODES as option (option.value)}<option value={option.value}>{option.label}</option>{/each}</select></label>
        <label>Day <input type="checkbox" checked={custom.isDay === 1} onchange={event => custom.isDay = event.currentTarget.checked ? 1 : 0} /></label>
        {#each SLIDERS as [key, label, min, max, stepSize, scale] (key)}
          <label>{label} <input type="range" {min} {max} step={stepSize} bind:value={custom[key]} /><span>{Math.round(custom[key] * scale * 10) / 10}</span></label>
        {/each}
      </div>
    </section>
    <section class="grid">
      {#each PRESETS as preset (preset.id)}
        <figure class="scene"><SkyScene {...preset.props} theme={mode} {paused} onframe={ms => record(preset.id, ms)} />
          <figcaption>{preset.label} <span>{formatTiming(timings[preset.id])}</span></figcaption></figure>
      {/each}
    </section>
  </main>
{/if}

<style>
  :global(body:has(.sky-harness)), :global(body:has(.solo)) { overflow: auto; }
  .solo { position: relative; }
  .sky-harness {
    --scene-height: calc(6 * var(--toolbar-step));  /* in the 220–320 px range of the app's hero pane */
    --wide-scene-height: calc(7 * var(--toolbar-step));
    --card-min: calc(12 * var(--toolbar-step));
    min-height: 100vh; background: var(--background); color: var(--text);
  }
  .custom { display: grid; grid-template-columns: 2fr 1fr; gap: var(--space-medium); padding: var(--space-medium); }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(var(--card-min), 1fr)); gap: var(--space-medium); padding: var(--space-medium); }
  .scene { margin: var(--zero); border: var(--line-width) solid var(--line); background: var(--panel); }
  .scene :global(.sky-scene) { height: var(--scene-height); }
  .scene.wide :global(.sky-scene) { height: var(--wide-scene-height); }
  figcaption { display: flex; justify-content: space-between; padding: var(--space-small) var(--text-inset); border-top: var(--line-width) solid var(--line); font-size: var(--font-size-small); }
  figcaption span { color: var(--muted); font-family: var(--font-code); }
  .sliders { display: grid; align-content: start; gap: var(--space-small); font-size: var(--font-size-small); }
  .sliders label { display: grid; grid-template-columns: 1fr 2fr 1fr; align-items: center; gap: var(--space-small); }
  .sliders span { font-family: var(--font-code); color: var(--muted); text-align: right; }
</style>
