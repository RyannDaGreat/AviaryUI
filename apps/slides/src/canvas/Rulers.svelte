<!--
  Rulers — inch rulers along the canvas's top and left edges (shown while guides.rulers is on): numbered inches from the
  slide's top-left corner, finer ticks as the zoom allows, and the selection's extent marked on each.
-->
<script>
  import {viewport} from "./view.svelte.js";

  let {slide, bounds = null} = $props();

  const INCH = 96;  // slide units per inch (deck.js)
  const MIN_TICK_PX = 6;  // finest tick spacing drawn: closer ticks blur into a grey band
  const DIVISIONS = [8, 4, 2, 1];  // ticks per inch to try, finest first (eighths, quarters, halves, whole)
  const LABEL_GAP = 3;  // px between an inch tick and its number
  const LABEL_DROP = 12;  // px below a tick on the left ruler where its number's baseline sits (about one small text line)

  const z = $derived(viewport.zoom);
  const perInch = $derived(DIVISIONS.find(n => INCH / n * z >= MIN_TICK_PX) ?? 1);
  const labelEvery = $derived(Math.max(1, Math.ceil(MIN_TICK_PX * 4 / (INCH * z))));  // inches between numbers, so numbers never touch

  /**
   * Pure function. The ticks along one axis: position in px, and whether it is an inch (major) or half inch.
   *
   * @param {number} length - slide length on this axis, slide units
   * @param {number} pan - viewport pan on this axis, px
   * @param {number} zoom
   * @param {number} divisions - ticks per inch
   * @returns {{at: number, inch: number|null, half: boolean}[]}
   *
   * @example ticks(192, 0, 1, 2) // [{at: 0, inch: 0, half: false}, {at: 48, inch: null, half: true}, {at: 96, inch: 1, half: false}, {at: 144, inch: null, half: true}, {at: 192, inch: 2, half: false}]
   */
  function ticks(length, pan, zoom, divisions) {
    const out = [];
    const count = Math.floor(length / INCH * divisions);
    for (let i = 0; i <= count; i++) {
      const units = i * INCH / divisions;
      out.push({at: Math.round(pan + units * zoom) + 0.5, inch: i % divisions === 0 ? i / divisions : null, half: divisions >= 2 && i % divisions === divisions / 2});
    }
    return out;
  }

  const across = $derived(ticks(slide.w, viewport.panX, z, perInch));
  const down = $derived(ticks(slide.h, viewport.panY, z, perInch));
</script>

<div class="ruler top" aria-hidden="true">
  <svg>
    {#if bounds}<rect class="extent" x={bounds.x * z + viewport.panX} y="0" width={bounds.w * z} height="100%" />{/if}
    {#each across as t}
      <line x1={t.at} x2={t.at} y1="100%" y2={t.inch !== null ? "35%" : t.half ? "60%" : "78%"} />
      {#if t.inch !== null && t.inch % labelEvery === 0}<text x={t.at + LABEL_GAP} y="45%">{t.inch}</text>{/if}
    {/each}
  </svg>
</div>
<div class="ruler left" aria-hidden="true">
  <svg>
    {#if bounds}<rect class="extent" x="0" y={bounds.y * z + viewport.panY} width="100%" height={bounds.h * z} />{/if}
    {#each down as t}
      <line y1={t.at} y2={t.at} x1="100%" x2={t.inch !== null ? "35%" : t.half ? "60%" : "78%"} />
      {#if t.inch !== null && t.inch % labelEvery === 0}<text x="12%" y={t.at + LABEL_DROP}>{t.inch}</text>{/if}
    {/each}
  </svg>
</div>
<div class="corner" aria-hidden="true"></div>

<style>
  .ruler, .corner { position: absolute; background: var(--panel); pointer-events: none; }
  .top { left: var(--zero); right: var(--zero); top: var(--zero); height: var(--ruler-size); box-shadow: inset var(--zero) calc(-1 * var(--line-width)) var(--line); }
  .left { top: var(--zero); bottom: var(--zero); left: var(--zero); width: var(--ruler-size); box-shadow: inset calc(-1 * var(--line-width)) var(--zero) var(--line); }
  .corner { left: var(--zero); top: var(--zero); width: var(--ruler-size); height: var(--ruler-size); box-shadow: inset calc(-1 * var(--line-width)) calc(-1 * var(--line-width)) var(--line); }
  svg { width: var(--full); height: var(--full); display: block; overflow: hidden; }
  line { stroke: var(--muted); stroke-width: var(--line-width); }
  text { fill: var(--muted); font-family: var(--font-code); font-size: var(--ruler-font-size); }
  .extent { fill: var(--marquee-fill); }
</style>
