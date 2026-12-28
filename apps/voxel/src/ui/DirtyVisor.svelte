<!-- Dust on the helmet visor (game/space/dustrules.js stepDirt: the opacity is the dirt, 0 clean .. 1 caked). Drawn once as a grey-brown film that is thick at the edges and speckled over the middle, and wiped (the opacity falls) once the player is in shelter. -->
<script>
  /** @type {{opacity: number}} */
  let {opacity} = $props();
  /** The film is this many cells across and down, then stretched over the screen as big square specks. */
  const CELLS_ACROSS = 128, CELLS_DOWN = 72;
  /** The dust colour (0..255 each) and the film's strongest alpha (0..255) at the corners. */
  const DUST = [128, 118, 104], EDGE_ALPHA = 200;
  /** Share of the middle cells that carry a speck, and the speck's alpha (0..255); the edges add to both with the distance from the middle. */
  const SPECK_SHARE = 0.05, SPECK_ALPHA = 150;
  const BYTE_SHIFT = 8, ALPHA_SHIFT = 24;
  let canvas = $state(null);

  $effect(() => {
    if (!canvas) return;
    const ctx = canvas.getContext("2d"), image = ctx.createImageData(CELLS_ACROSS, CELLS_DOWN), cells = new Uint32Array(image.data.buffer);
    for (let y = 0; y < CELLS_DOWN; y++) for (let x = 0; x < CELLS_ACROSS; x++) {
      const dx = (x + 0.5) / CELLS_ACROSS * 2 - 1, dy = (y + 0.5) / CELLS_DOWN * 2 - 1, edge = Math.min(1, Math.hypot(dx, dy) / Math.SQRT2) ** 3;
      const speck = Math.random() < SPECK_SHARE + edge * 0.5 ? SPECK_ALPHA * (0.4 + Math.random() * 0.6) : 0;
      const alpha = Math.min(255, Math.round(edge * EDGE_ALPHA * (0.6 + Math.random() * 0.4) + speck));
      cells[y * CELLS_ACROSS + x] = (alpha << ALPHA_SHIFT) | (DUST[2] << 2 * BYTE_SHIFT) | (DUST[1] << BYTE_SHIFT) | DUST[0];
    }
    ctx.putImageData(image, 0, 0);
  });
</script>

<canvas bind:this={canvas} width={CELLS_ACROSS} height={CELLS_DOWN} style:opacity aria-hidden="true"></canvas>

<style>
  canvas { position: absolute; inset: var(--zero); width: 100%; height: 100%; pointer-events: none; image-rendering: pixelated; }
</style>
