<script>
  /** 6 mm tactile switch. Pins: L1 (0,0), R1 (2,0), L2 (0,3), R2 (2,3). */
  import {METAL} from "./colors.js";
  let {props} = $props();
  const pressed = $derived(!!props.pressed);
</script>

<g class="button">
  {#each [[0, 0], [2, 0], [0, 3], [2, 3]] as [x, y]}
    <rect x={x - 0.2} y={y - 0.2} width="0.4" height="0.4" fill={METAL} />
  {/each}
  <rect x="-0.5" y="-0.45" width="3" height="3.9" rx="0.35" fill="#2a2a2e" stroke="#00000066" stroke-width="0.08" />
  <rect x="-0.25" y="-0.2" width="2.5" height="3.4" rx="0.25" fill="#34343a" />
  <circle cx="1" cy="1.5" r={pressed ? 0.95 : 1.0} fill={pressed ? "#a82f2f" : "#d94141"} stroke="#00000055" stroke-width="0.1" />
  {#if !pressed}<circle cx="0.7" cy="1.15" r="0.28" fill="#ffffff" opacity="0.3" />{/if}
</g>
