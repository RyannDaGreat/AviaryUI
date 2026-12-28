<script>
  import { setParam, commit } from '../../lib/store.svelte.js';
  import { onMount } from 'svelte';
  let { mod } = $props();
  let ta;
  onMount(() => {
    let first = true;
    const ro = new ResizeObserver(() => {
      if (first) { first = false; return; }
      const w = Math.round(ta.offsetWidth), h = Math.round(ta.offsetHeight);
      if (Math.abs(w - mod.params.w) > 2 || Math.abs(h - mod.params.h) > 2) { setParam(mod.id, 'w', w); setParam(mod.id, 'h', h); }
    });
    ro.observe(ta);
    return () => ro.disconnect();
  });
</script>

<textarea
  bind:this={ta}
  class="notetext"
  spellcheck="false"
  style="width:{mod.params.w}px;height:{mod.params.h}px"
  value={mod.params.text}
  oninput={(e) => setParam(mod.id, 'text', e.currentTarget.value)}
  onchange={commit}
  onpointerdown={(e) => e.stopPropagation()}
  onwheel={(e) => e.stopPropagation()}
  onkeydown={(e) => e.stopPropagation()}
></textarea>
