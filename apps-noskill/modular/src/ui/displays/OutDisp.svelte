<script>
  import { live } from '../../lib/store.svelte.js';
  let { mod } = $props();
  let dispP = [0, 0], holdP = [0, 0];
  let view = $state({ d: [0, 0], h: [0, 0] });
  $effect(() => {
    const st = live.st[mod.id];
    if (!st) return;
    const f = (v) => Math.max(0, (20 * Math.log10(v + 1e-6) + 54) / 54);
    const l = f(st.l), r = f(st.r);
    dispP = [Math.max(l, dispP[0] * 0.8), Math.max(r, dispP[1] * 0.8)];
    holdP = [Math.max(l, holdP[0] - 0.02), Math.max(r, holdP[1] - 0.02)];
    view = { d: dispP, h: holdP };
  });
</script>

<div class="meters">
  {#each [0, 1] as c}
    <div class="meter">
      <span>{c ? 'R' : 'L'}</span>
      <div class="mbar"><div class={['mfill', view.d[c] > 0.97 && 'hot']} style="width:{Math.min(1, view.d[c]) * 100}%"></div><i class="mhold" style="left:{Math.min(1, view.h[c]) * 100}%"></i></div>
    </div>
  {/each}
</div>
