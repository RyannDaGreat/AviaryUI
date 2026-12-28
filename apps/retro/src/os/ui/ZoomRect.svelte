<!--
  The minimize / restore animation: a few outline boxes sliding from one box to another, as the period systems drew it.
-->
<script>
  let {os} = $props();
  const TRAIL = 4;  // outline boxes drawn behind the leading one
  let boxes = $state([]);

  /**
   * Pure function. Linear blend of two boxes at t in [0, 1].
   *
   * Examples:
   *   lerpBox({x: 0, y: 0, w: 10, h: 10}, {x: 10, y: 20, w: 30, h: 10}, 0.5) // {x: 5, y: 10, w: 20, h: 10}
   */
  function lerpBox(a, b, t) {
    return {x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, w: a.w + (b.w - a.w) * t, h: a.h + (b.h - a.h) * t};
  }

  $effect(() => {
    const {from, to, start, ms} = os.zoomRect;
    let frame;
    const step = () => {
      const t = (performance.now() - start) / ms;
      if (t >= 1) { os.zoomRect = null; return; }
      boxes = Array.from({length: TRAIL}, (_, i) => lerpBox(from, to, Math.max(0, t - i * 0.08)));
      frame = requestAnimationFrame(step);
    };
    step();
    return () => cancelAnimationFrame(frame);
  });
</script>

{#each boxes as box}
  <div class="r-zoom-rect" style="left:{box.x}px;top:{box.y}px;width:{box.w}px;height:{box.h}px"></div>
{/each}
