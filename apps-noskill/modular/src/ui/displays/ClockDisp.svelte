<script>
  import { live } from '../../lib/store.svelte.js';
  let { mod } = $props();
  const st = $derived(live.st[mod.id]);
  const beat = $derived(st && st.beat >= 0 ? Math.floor(st.beat) % 4 : -1);
  const frac = $derived(st && st.beat >= 0 ? st.beat % 1 : 0);
</script>

<div class="clockdisp" title="Beat indicator">
  <div class="bpmbig">{mod.params.bpm.toFixed(1)}<small>BPM</small></div>
  <div class="leds">
    {#each [0, 1, 2, 3] as i}
      <span class={['bled', (beat === i) && 'on', (i === 0) && 'down']} style={beat === i ? `opacity:${1 - frac * 0.55}` : ''}></span>
    {/each}
  </div>
</div>
