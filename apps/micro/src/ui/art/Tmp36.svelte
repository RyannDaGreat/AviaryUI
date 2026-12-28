<script>
  /** TO-92 temperature sensor. Pins VS (0,0), OUT (1,0), GND (2,0). */
  import {METAL} from "./colors.js";
  let {props} = $props();
  const FREEZING = 0, HOT = 50;  // degrees C: the printed value's tint goes from blue to red between them
  const warmth = $derived(Math.min(1, Math.max(0, (props.tempC - FREEZING) / (HOT - FREEZING))));
</script>

<g class="tmp36">
  {#each [0, 1, 2] as x}<line x1={x} y1="0" x2={x} y2="-0.9" stroke={METAL} stroke-width="0.2" />{/each}
  <path d="M -0.55 -0.9 L -0.55 -2.2 A 1.55 1.55 0 0 1 2.55 -2.2 L 2.55 -0.9 Z" fill="#202024" stroke="#00000088" stroke-width="0.08" />
  <text x="1" y="-2" text-anchor="middle" font-size="0.62" fill="#c8ccd2" font-weight="700">TMP</text>
  <text x="1" y="-1.25" text-anchor="middle" font-size="0.5" fill={`hsl(${210 - 210 * warmth} 70% 65%)`}>{props.tempC}°</text>
</g>
