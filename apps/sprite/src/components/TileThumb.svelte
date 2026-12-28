<!--
  A tile's pixels on a canvas, enlarged by a whole number so every pixel is a sharp square.
  Props: pixels (Uint32Array, height*width, 0xAABBGGRR), width, height, scale (whole number >= 1),
  rev (any value that changes when the pixels change: the document's `rev`, so an edit redraws).
-->
<script>
  let {pixels, width, height, scale, rev} = $props();
  let canvas;

  /** Command. Draw the pixels on the canvas (it has the tile's own size; CSS enlarges it). */
  $effect(() => {
    void rev;
    const bytes = new Uint8ClampedArray(pixels.buffer, pixels.byteOffset, pixels.byteLength);  // 0xAABBGGRR little-endian = RGBA bytes
    canvas.getContext("2d").putImageData(new ImageData(bytes, width, height), 0, 0);
  });
</script>

<canvas bind:this={canvas} {width} {height} style:--tile-w={width} style:--tile-h={height} style:--tile-scale={scale} aria-hidden="true"></canvas>

<style>
  /* One tile pixel is --line-width wide (1px): that token is the app's pixel unit, so the enlarged size is a whole number of them. */
  canvas { display: block; width: calc(var(--tile-w) * var(--tile-scale) * var(--line-width)); height: calc(var(--tile-h) * var(--tile-scale) * var(--line-width)); image-rendering: pixelated; }
</style>
