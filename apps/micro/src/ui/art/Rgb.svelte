<script>
  /** RGB LED, 4 legs: R(0,0) COM(1,0) G(2,0) B(3,0). */
  import {METAL} from "./colors.js";
  let {st} = $props();
  const MAX = 255;
  const tint = $derived(`rgb(${Math.round((st?.r ?? 0) * MAX)}, ${Math.round((st?.g ?? 0) * MAX)}, ${Math.round((st?.b ?? 0) * MAX)})`);
  const light = $derived(Math.max(st?.r ?? 0, st?.g ?? 0, st?.b ?? 0));
</script>

<g class="rgb">
  {#each [0, 1, 2, 3] as x}
    <line x1={x} y1="0" x2={x} y2={x === 1 ? -1.6 : -1.3} stroke={METAL} stroke-width="0.22" />
  {/each}
  {#if light > 0 && !st?.burnt}
    <circle cx="1.5" cy="-2.6" r="3.6" fill={tint} opacity={0.45 * light} />
    <circle cx="1.5" cy="-2.6" r="1.8" fill={tint} opacity={0.5 * light} />
  {/if}
  <path d="M -0.2 -1.5 L -0.2 -2.7 A 1.7 1.7 0 0 1 3.2 -2.7 L 3.2 -1.5 Z" fill={st?.burnt ? "#3a3a3a" : "#e6e6e6"} fill-opacity={st?.burnt ? 1 : 0.4} stroke="#00000055" stroke-width="0.08" />
  <rect x="-0.4" y="-1.6" width="3.8" height="0.24" fill="#dcdcdc" fill-opacity="0.8" />
  <ellipse cx="0.7" cy="-3.2" rx="0.3" ry="0.55" fill="#ffffff" opacity="0.3" />
</g>
