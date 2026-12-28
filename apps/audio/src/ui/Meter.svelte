<script>
  /**
   * A stereo level meter that spans whole squares in a bar: an icon, then the left and right peak bars on a dB scale with
   * a falling peak-hold tick and a clip light. It is a button: `onclick` (e.g. start monitoring the microphone).
   */
  import {onMount} from "svelte";
  /** @type {{levels: () => number[], icon: string, label: string, squares?: number, active?: boolean, onclick?: () => void}} */
  let {levels, icon, label, squares = 6, active = true, onclick = () => {}} = $props();
  const FLOOR_DB = -60;  // the meter's left end: quieter than this is silence for recording purposes
  const WARN_DB = -6, CLIP_DB = -0.1;  // amber zone from -6 dB; a peak at or above -0.1 dBFS counts as clipping
  const HOLD_MS = 1200, FALL_DB_PER_S = 20;  // peak-hold tick stays, then falls at this rate
  const TICKS = [-48, -36, -24, -12, -6, 0];  // scale marks
  let canvas, held = [FLOOR_DB, FLOOR_DB], heldAt = [0, 0], clipped = $state(false), frame;

  /**
   * Pure function. dB of a linear peak, floored.
   *
   * @example toDb(0.5) // ≈ -6.02
   * @example toDb(0) // -60
   */
  const toDb = x => Math.max(FLOOR_DB, 20 * Math.log10(Math.max(x, 1e-9)));
  /** Pure function. Fraction of the meter width at a dB value. @example at(-30) // 0.5 */
  const at = db => (db - FLOOR_DB) / -FLOOR_DB;

  /** Command. Paints one frame of the meter. */
  function draw(now) {
    frame = requestAnimationFrame(draw);
    const dpr = devicePixelRatio, w = canvas.clientWidth, h = canvas.clientHeight;
    if (canvas.width !== Math.round(w * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    const ctx = canvas.getContext("2d"), css = getComputedStyle(canvas);
    const color = name => css.getPropertyValue(name).trim();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const peaks = active ? levels() : [0, 0], bar = Math.floor(h / 2 - 2), gap = h - 2 * bar;
    peaks.forEach((peak, c) => {
      const db = toDb(peak), y = c ? bar + gap : 0;
      if (db >= held[c] || now - heldAt[c] > HOLD_MS) { held[c] = db >= held[c] ? db : Math.max(FLOOR_DB, held[c] - FALL_DB_PER_S / 60); if (db >= held[c]) heldAt[c] = now; }
      if (db >= CLIP_DB) clipped = true;
      ctx.fillStyle = color("--line"); ctx.fillRect(0, y, w, bar);
      const zones = [[FLOOR_DB, WARN_DB, "--meter-ok"], [WARN_DB, CLIP_DB, "--meter-warn"], [CLIP_DB, 0, "--meter-clip"]];
      for (const [a, b, token] of zones) {
        if (db <= a) continue;
        ctx.fillStyle = color(token);
        ctx.fillRect(at(a) * w, y, (at(Math.min(db, b)) - at(a)) * w, bar);
      }
      if (held[c] > FLOOR_DB) { ctx.fillStyle = color("--text"); ctx.fillRect(Math.min(w - 1, at(held[c]) * w), y, 1, bar); }
    });
    ctx.fillStyle = color("--muted");
    for (const tick of TICKS) ctx.fillRect(Math.min(w - 1, Math.round(at(tick) * w)), bar, 1, gap);
  }
  onMount(() => { frame = requestAnimationFrame(draw); return () => cancelAnimationFrame(frame); });
</script>

<button class="theme-control meter sq-{squares}" type="button" title={label} aria-label={label} onclick={() => { clipped = false; onclick(); }}>
  <iconify-icon {icon}></iconify-icon>
  <canvas bind:this={canvas} aria-hidden="true"></canvas>
  <span class="clip" class:on={clipped} aria-label={clipped ? "Clipped" : undefined}></span>
</button>

<style>
  .meter { gap: var(--space-small); padding: var(--zero) var(--space-small); }
  canvas { flex: 1; min-width: var(--zero); height: calc(var(--toolbar-height) / 2); }
  .clip { flex: none; width: var(--handle-size); height: calc(var(--toolbar-height) / 2); background: var(--line); }
  .clip.on { background: var(--meter-clip); }
</style>
