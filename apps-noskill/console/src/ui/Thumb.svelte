<script>
  import { PALETTE_U32 } from '../lib/spec.js';
  let { data = null } = $props();
  let cv;
  $effect(() => {
    if (!cv) return;
    const ctx = cv.getContext('2d');
    const img = new ImageData(128, 128);
    const u = new Uint32Array(img.data.buffer);
    if (data) for (let i = 0; i < 16384; i++) u[i] = PALETTE_U32[data[i] & 15];
    else u.fill(0xff2a1a12);
    ctx.putImageData(img, 0, 0);
  });
</script>

<canvas bind:this={cv} width="128" height="128" style="width:100%;aspect-ratio:1;display:block"></canvas>
