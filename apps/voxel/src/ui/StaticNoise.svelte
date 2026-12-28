<!-- Static noise over the whole screen while the Moon's radiation is high (the opacity is game/space/radrules.js noiseOpacity). It exists only while there is noise to show: no canvas and no timer when the dose is low. -->
<script>
  /** @type {{opacity: number}} */
  let {opacity} = $props();
  /** The noise is drawn this many cells across and down, then stretched over the screen: big square grains, and 20 thousand pixels per redraw. */
  const CELLS_ACROSS = 192, CELLS_DOWN = 108;
  /** Milliseconds between redraws: about 14 a second, the flicker of an old screen. */
  const REDRAW_MS = 70;
  /** Bright streaks across the picture per redraw, and the grey (0..255) they are drawn in. */
  const STREAKS = 3, STREAK_GREY = 235;
  const OPAQUE = 0xff000000, GREY_STEPS = 256, BYTE_SHIFT = 8;
  let canvas = $state(null);

  $effect(() => {
    if (!canvas) return;
    const ctx = canvas.getContext("2d"), image = ctx.createImageData(CELLS_ACROSS, CELLS_DOWN), cells = new Uint32Array(image.data.buffer);
    const grey = v => OPAQUE | (v << 2 * BYTE_SHIFT) | (v << BYTE_SHIFT) | v;
    const draw = () => {
      for (let i = 0; i < cells.length; i++) cells[i] = grey(Math.floor(Math.random() * GREY_STEPS));
      for (let s = 0; s < STREAKS; s++) { const row = Math.floor(Math.random() * CELLS_DOWN) * CELLS_ACROSS; cells.fill(grey(STREAK_GREY), row, row + CELLS_ACROSS); }
      ctx.putImageData(image, 0, 0);
    };
    draw();
    const timer = setInterval(draw, REDRAW_MS);
    return () => clearInterval(timer);
  });
</script>

<canvas bind:this={canvas} width={CELLS_ACROSS} height={CELLS_DOWN} style:opacity aria-hidden="true"></canvas>

<style>
  canvas { position: absolute; inset: var(--zero); width: 100%; height: 100%; pointer-events: none; }
</style>
