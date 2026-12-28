<!--
  EqPlot: the EQ's frequency response (low cut, high cut, low shelf, mid bell, high shelf) as a curve over a log
  frequency axis and a dB axis. Not interactive. Props: params (the EQ effect's params object).
-->
<script>
  import PlotCanvas from "./PlotCanvas.svelte";
  import {eqResponse, PLOT_FREQ_RANGE, PLOT_DB_RANGE} from "./dspPlots.js";

  let {params} = $props();

  /** Frequencies with a vertical line and a label. */
  const FREQ_MARKS = [{hz: 100, text: "100"}, {hz: 1000, text: "1k"}, {hz: 10000, text: "10k"}];
  /** dB values with a horizontal line (0 is drawn stronger). */
  const DB_MARKS = [-12, 0, 12];
  /** Points of the curve per pixel of width: one is enough for a smooth line. */
  const SAMPLES_PER_PIXEL = 1;
  const PAD = 6;

  /** Command. Read every param the curve depends on. */
  function watch() {
    for (const key of ["lowCut", "highCut", "lowGain", "lowFreq", "midGain", "midFreq", "midQ", "highGain", "highFreq"]) params[key];
  }

  /** Command. Draw grid, labels and the response curve. */
  function draw(ctx, width, height, colors, dpr) {
    const [low, high] = PLOT_FREQ_RANGE, [dbLow, dbHigh] = PLOT_DB_RANGE, line = 1 / dpr;
    const x = hz => PAD + Math.log(hz / low) / Math.log(high / low) * (width - 2 * PAD);
    const y = db => PAD + (1 - (db - dbLow) / (dbHigh - dbLow)) * (height - 2 * PAD);
    ctx.fillStyle = colors.background;
    ctx.fillRect(0, 0, width, height);
    ctx.font = `${colors.font.small}px ${colors.font.family}`;
    ctx.textBaseline = "top";
    ctx.fillStyle = colors.line;
    for (const {hz} of FREQ_MARKS) ctx.fillRect(Math.round(x(hz) * dpr) / dpr, 0, line, height);
    for (const db of DB_MARKS) { ctx.fillStyle = db === 0 ? colors.strongLine : colors.line; ctx.fillRect(0, Math.round(y(db) * dpr) / dpr, width, line); }
    ctx.fillStyle = colors.muted;
    for (const {hz, text} of FREQ_MARKS) ctx.fillText(text, x(hz) + 3, height - colors.font.small - 3);
    for (const db of DB_MARKS) ctx.fillText(`${db > 0 ? "+" : ""}${db}`, 3, y(db) + 2);
    const count = Math.max(2, Math.round(width * SAMPLES_PER_PIXEL));
    const freqs = Array.from({length: count}, (_, index) => low * (high / low) ** (index / (count - 1)));
    const response = eqResponse(params, freqs);
    ctx.beginPath();
    response.forEach((db, index) => { const px = x(freqs[index]), py = Math.min(height, Math.max(0, y(db))); index ? ctx.lineTo(px, py) : ctx.moveTo(px, py); });
    ctx.strokeStyle = colors.accent;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
</script>

<PlotCanvas label="EQ frequency response" {draw} {watch} />
