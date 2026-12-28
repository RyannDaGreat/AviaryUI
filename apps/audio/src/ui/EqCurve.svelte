<script>
  /**
   * The frequency response of an EQ-type effect with its current settings, on a log frequency axis: what the filter will
   * do to the spectrum before you apply it. Redraws as a parameter changes.
   */
  import {session} from "../state.svelte.js";
  import {eqCascade} from "../audio/dsp/effects.js";
  import {cascadeGainAt} from "../audio/dsp/biquad.js";
  import {gainToDb} from "../audio/dsp/analysis.js";
  import {MIN_HZ, MAX_HZ, hzToX} from "./pure.js";

  /** @type {{kind: string, values: object}} */
  let {kind, values} = $props();
  const GRID_HZ = [100, 1000, 10000];
  const RANGE_DB = {equalizer: [-24, 24], basstreble: [-30, 30], default: [-48, 12]};  // enough to show a 48 dB/octave cut, or a full-range EQ boost
  const GRID_DB_STEP = 12;
  let canvas = $state(), width = $state(0), height = $state(0);

  $effect(() => {
    const snapshot = {...values}, id = kind, rate = session.rate;
    session.family; session.mode;
    if (!canvas || !width) return;
    const dpr = devicePixelRatio, css = getComputedStyle(canvas), color = name => css.getPropertyValue(name).trim();
    canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr);
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const [lo, hi] = RANGE_DB[id] ?? RANGE_DB.default, y = db => (1 - (Math.min(hi, Math.max(lo, db)) - lo) / (hi - lo)) * height;
    ctx.fillStyle = color("--background"); ctx.fillRect(0, 0, width, height);
    ctx.font = `${color("--font-size-small")} ${color("--font-code")}`; ctx.textBaseline = "bottom";
    ctx.fillStyle = color("--line");
    for (const hz of GRID_HZ) ctx.fillRect(Math.round(hzToX(hz) * width), 0, 1, height);
    for (let db = Math.ceil(lo / GRID_DB_STEP) * GRID_DB_STEP; db <= hi; db += GRID_DB_STEP) { ctx.fillStyle = db === 0 ? color("--strong-line") : color("--line"); ctx.fillRect(0, Math.round(y(db)), width, 1); }
    ctx.fillStyle = color("--muted");
    for (const hz of GRID_HZ) ctx.fillText(hz >= 1000 ? `${hz / 1000}k` : String(hz), Math.round(hzToX(hz) * width) + 3, height - 2);
    const cascade = eqCascade(id, snapshot, rate);
    ctx.strokeStyle = color("--accent"); ctx.lineWidth = 2; ctx.beginPath();
    for (let px = 0; px <= width; px++) {
      const hz = MIN_HZ * (MAX_HZ / MIN_HZ) ** (px / width), db = gainToDb(cascadeGainAt(cascade, hz, rate));
      px ? ctx.lineTo(px, y(db)) : ctx.moveTo(px, y(db));
    }
    ctx.stroke();
  });
</script>

<div class="curve"><canvas bind:this={canvas} bind:clientWidth={width} bind:clientHeight={height} aria-label="Frequency response"></canvas></div>

<style>
  .curve { height: calc(3 * var(--toolbar-step) + var(--line-width)); margin-top: calc(-1 * var(--line-width)); border-top: var(--line-width) solid var(--line); border-bottom: var(--line-width) solid var(--line); }
  canvas { display: block; width: var(--full); height: var(--full); }
</style>
