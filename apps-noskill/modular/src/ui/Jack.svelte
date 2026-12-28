<script>
  import { S, DRAG, live } from '../lib/store.svelte.js';
  import { MODULES } from '../lib/defs.js';

  let { mid, type, port, kind } = $props();
  const conn = $derived(kind === 'in'
    ? S.cables.some((c) => c.to[0] === mid && c.to[1] === port.id)
    : S.cables.some((c) => c.from[0] === mid && c.from[1] === port.id));
  const lvl = $derived.by(() => {
    if (kind !== 'out') return 0;
    const idx = MODULES[type].outputs.findIndex((p) => p.id === port.id);
    const v = live.levels[mid]?.[idx] || 0;
    return Math.round(Math.min(1, v) * 5) / 5;
  });
  const snapped = $derived(DRAG.active && DRAG.snap && DRAG.snap.m === mid && DRAG.snap.p === port.id && DRAG.snap.k === kind);
  const targetable = $derived(DRAG.active && DRAG.from && DRAG.from.k !== kind);
</script>

<div class="jackcell {kind}">
  <div class={[`jack ${kind}`, (conn) && 'conn', (snapped) && 'snapped', (targetable) && 'targetable']}
   
    style="--lv:{lvl}"
    data-m={mid}
    data-p={port.id}
    data-k={kind}
    role="button"
    tabindex="-1"
    aria-label="{kind === 'in' ? 'Input' : 'Output'} {port.label}"
    title="{kind === 'in' ? 'Input' : 'Output'}: {port.label}{conn ? ' (patched)' : ''} — drag to patch"
  >
    <div class="jhole"></div>
  </div>
  <span class="jl">{port.label}</span>
</div>
