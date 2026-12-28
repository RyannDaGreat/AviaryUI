<script>
  import { live, setParam, commit } from '../../lib/store.svelte.js';
  import { SCALES } from '../../lib/defs.js';
  let { mod } = $props();
  const p = $derived(mod.params);
  const rel = $derived(SCALES[p.scale]?.mask || p.mask);
  const q = $derived(live.st[mod.id]?.q);
  const curPc = $derived(q === undefined || q === null ? -1 : ((q % 12) + 12) % 12);
  // piano layout: white keys 7, black keys 5
  const WHITE = [0, 2, 4, 5, 7, 9, 11];
  const BLACK = [[1, 0], [3, 1], [6, 3], [8, 4], [10, 5]];
  const KW = 17, KH = 44;
  function allowed(pc) { return !!rel[(pc - p.root + 12) % 12]; }
  function click(pc) {
    let mask = rel.slice();
    if (SCALES[p.scale].mask) setParam(mod.id, 'scale', SCALES.length - 1);
    const r = (pc - p.root + 12) % 12;
    mask[r] = mask[r] ? 0 : 1;
    setParam(mod.id, 'mask', mask);
    commit();
  }
</script>

<div class="qdisp" style="width:{7 * KW}px;height:{KH}px" title="Click keys to toggle notes (switches to Custom scale)">
  {#each WHITE as pc, i}
    <button class={['wkey', (allowed(pc)) && 'on', (curPc === pc) && 'cur']} style="left:{i * KW}px;width:{KW - 1}px;height:{KH}px" onclick={() => click(pc)} aria-label="note {pc}"></button>
  {/each}
  {#each BLACK as [pc, pos]}
    <button class={['bkey', (allowed(pc)) && 'on', (curPc === pc) && 'cur']} style="left:{pos * KW + KW * 0.68}px;width:{KW * 0.62}px;height:{KH * 0.6}px" onclick={() => click(pc)} aria-label="note {pc}"></button>
  {/each}
</div>
