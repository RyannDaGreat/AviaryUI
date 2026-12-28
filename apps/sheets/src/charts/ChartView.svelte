<!--
  ChartView: one chart (a Chart spec from doc.js and its ChartData from chartData()) drawn by Chart.js. Fills its parent box.
  Updates the same Chart.js instance in place when spec, data or theme change; only a data change animates (briefly).
-->
<script module>
  import {Chart, BarController, LineController, PieController, DoughnutController, ScatterController, BarElement, LineElement,
    PointElement, ArcElement, CategoryScale, LinearScale, Filler, Legend, Title, Tooltip} from "chart.js";

  // Only what the seven chart types use, so the rest of Chart.js is left out of the bundle.
  Chart.register(BarController, LineController, PieController, DoughnutController, ScatterController, BarElement, LineElement,
    PointElement, ArcElement, CategoryScale, LinearScale, Filler, Legend, Title, Tooltip);
</script>

<script>
  import {onDestroy} from "svelte";
  import {chartConfig} from "./chart-data.js";

  /** @type {{spec: Object, data: import("./chart-data.js").ChartData, theme: import("./chart-data.js").ChartTheme}} */
  let {spec, data, theme} = $props();

  let canvas;
  let chart;  // the Chart.js instance; not state: Chart.js owns it
  let shownData = "";  // the data the chart shows, as JSON: a new value is a data change, which animates

  $effect(() => {
    const config = chartConfig($state.snapshot(spec), $state.snapshot(data), $state.snapshot(theme));
    const dataKey = JSON.stringify(data);
    if (!chart) {
      chart = new Chart(canvas, {...config, options: {...config.options, animation: false}});  // appears at once; later data changes animate
    } else {
      chart.config.type = config.type;  // Chart.js swaps the dataset controllers for a new type on update
      chart.data = config.data;
      chart.options = config.options;
      chart.update(dataKey === shownData ? "none" : undefined);
    }
    shownData = dataKey;
  });

  /** Command. Redraws once a font finishes loading: the first draw may have used a fallback face for the theme font. */
  const redraw = () => chart?.update("none");
  document.fonts.addEventListener("loadingdone", redraw);

  onDestroy(() => {
    document.fonts.removeEventListener("loadingdone", redraw);
    chart?.destroy();
  });
</script>

<div class="chart-view" role="img" aria-label={spec.title || `${spec.type} chart`}>
  <canvas bind:this={canvas}></canvas>
</div>

<style>
  .chart-view canvas { letter-spacing: normal; }  /* Chrome draws canvas text with the element's letter spacing; the app's spaced labels would stretch the chart text */
  .chart-view { position: relative; width: var(--full); height: var(--full); min-width: var(--zero); min-height: var(--zero); overflow: hidden; }  /* Chart.js sizes the canvas from this box; it must be positioned and hold only the canvas */
</style>
