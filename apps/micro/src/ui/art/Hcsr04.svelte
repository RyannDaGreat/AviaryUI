<script>
  /** Ultrasonic distance sensor. Pins VCC (0,0), TRIG (1,0), ECHO (2,0), GND (3,0) on its bottom edge; two transducers. */
  import {METAL} from "./colors.js";
  let {st} = $props();
  const LABELS = ["VCC", "TRIG", "ECHO", "GND"];
  const TRANSDUCERS = [-2.5, 6.5];
</script>

<g class="hcsr04">
  {#each [0, 1, 2, 3] as x}<line x1={x} y1="0" x2={x} y2="-0.8" stroke={METAL} stroke-width="0.2" />{/each}
  <rect x="-7" y="-9" width="18" height="8.2" rx="0.4" fill="#1f62b0" stroke="#00000066" stroke-width="0.1" />
  {#each TRANSDUCERS as cx}
    <circle {cx} cy="-5.1" r="3" fill="#b8bcc4" stroke="#00000066" stroke-width="0.12" />
    <circle {cx} cy="-5.1" r="2.4" fill="#2a2d33" />
    <circle {cx} cy="-5.1" r="1.4" fill="#454a54" />
  {/each}
  <rect x="2.2" y="-6.4" width="1.8" height="2.6" rx="0.3" fill="#c9cdd3" stroke="#00000055" stroke-width="0.08" />
  {#each LABELS as label, x}
    <text x={x} y="-1.05" text-anchor="middle" font-size="0.5" fill="#e6eefc">{label}</text>
  {/each}
  {#if st?.pinging || st?.echoing}
    {#each [4.1, 4.9, 5.7] as r, i}
      <path class="wave" style:animation-delay="{i * 0.15}s" d="M {-2.5 - r * 0.6} {-5.1 - r * 0.8} A {r} {r} 0 0 0 {-2.5 - r * 0.6} {-5.1 + r * 0.8}" fill="none" stroke="#9fd4ff" stroke-width="0.14" stroke-linecap="round" />
    {/each}
  {/if}
</g>

<style>
  .wave { animation: pulse 0.4s ease-in-out infinite alternate; }
  @keyframes pulse { from { opacity: 0.1; } to { opacity: 0.9; } }
</style>
