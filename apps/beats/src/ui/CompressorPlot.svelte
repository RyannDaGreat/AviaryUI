<!--
  CompressorPlot: the compressor's transfer curve (input level against output level, both in dB) with the 1:1 line and the
  threshold. Not interactive. Props: params (the compressor effect's params object).
-->
<script>
  import PlotCanvas from "./PlotCanvas.svelte";
  import {compressorOut} from "./dspPlots.js";

  let {params} = $props();

  /** The plot covers this range of levels on both axes, dB (the threshold spec's range). */
  const RANGE = [-60, 0];
  /** Grid lines every this many dB. */
  const GRID_DB = 12;
  /** Padding around the plot in px, and the curve's line width. */
  const PAD = 6, CURVE_WIDTH = 1.5;

  /** Command. Read every param the curve depends on. */
  function watch() { params.threshold; params.ratio; params.knee; params.makeup; }

  /** Command. Draw grid, diagonal, threshold and the transfer curve. */
  function draw(ctx, width, height, colors, dpr) {
    const [low, high] = RANGE, line = 1 / dpr, size = Math.min(width, height) - 2 * PAD, left = (width - size) / 2;
    const x = db => left + (db - low) / (high - low) * size, y = db => PAD + (1 - (db - low) / (high - low)) * size;
    ctx.fillStyle = colors.background;
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = colors.line;
    for (let db = low; db <= high; db += GRID_DB) { ctx.fillRect(Math.round(x(db) * dpr) / dpr, y(high), line, size); ctx.fillRect(x(low), Math.round(y(db) * dpr) / dpr, size, line); }
    ctx.strokeStyle = colors.muted;  // the 1:1 diagonal: output equals input
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x(low), y(low)); ctx.lineTo(x(high), y(high)); ctx.stroke();
    ctx.fillStyle = colors.strongLine;  // threshold
    ctx.fillRect(Math.round(x(params.threshold) * dpr) / dpr, y(high), line, size);
    ctx.beginPath();
    for (let db = low; db <= high; db += 1) {
      const out = Math.min(high, Math.max(low, compressorOut(params, db)));
      db === low ? ctx.moveTo(x(db), y(out)) : ctx.lineTo(x(db), y(out));
    }
    ctx.strokeStyle = colors.accent;
    ctx.lineWidth = CURVE_WIDTH;
    ctx.stroke();
    ctx.font = `${colors.font.small}px ${colors.font.family}`;
    ctx.fillStyle = colors.muted;
    ctx.textBaseline = "bottom";
    ctx.fillText("in", x(high) - ctx.measureText("in").width, y(low) - 3);
    ctx.textBaseline = "top";
    ctx.fillText("out", x(low) + 3, y(high) + 2);
  }
</script>

<PlotCanvas label="Compressor transfer curve" {draw} {watch} />
