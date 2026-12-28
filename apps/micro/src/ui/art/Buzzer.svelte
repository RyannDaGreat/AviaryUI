<script>
  /** Piezo buzzer. Pins + (0,0) and - (2,0); a round can above them. Sound waves show while it sounds. */
  import {METAL} from "./colors.js";
  let {st} = $props();
  const sounding = $derived((st?.freq ?? 0) > 0);
</script>

<g class="buzzer">
  <line x1="0" y1="0" x2="0" y2="-0.4" stroke={METAL} stroke-width="0.22" />
  <line x1="2" y1="0" x2="2" y2="-0.4" stroke={METAL} stroke-width="0.22" />
  <circle cx="1" cy="-2.9" r="2.5" fill="#1d1d21" stroke="#00000088" stroke-width="0.1" />
  <circle cx="1" cy="-2.9" r="1.85" fill="none" stroke="#33333a" stroke-width="0.12" />
  <circle cx="1" cy="-2.9" r="0.3" fill="#050505" />
  <text x="-0.85" y="-4.6" font-size="0.9" fill="#d8d8d8" font-weight="700">+</text>
  {#if sounding}
    {#each [3.2, 3.9, 4.6] as r, i}
      <path class="wave" style:animation-delay="{i * 0.18}s" d="M {1 + r * 0.5} {-2.9 - r * 0.8} A {r} {r} 0 0 1 {1 + r * 0.5} {-2.9 + r * 0.8}" fill="none" stroke="#e8e8e8" stroke-width="0.14" stroke-linecap="round" />
    {/each}
  {/if}
</g>

<style>
  .wave { animation: pulse 0.5s ease-in-out infinite alternate; }
  @keyframes pulse { from { opacity: 0.15; } to { opacity: 0.9; } }
</style>
