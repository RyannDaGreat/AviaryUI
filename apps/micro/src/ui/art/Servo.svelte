<script>
  /** Hobby servo. Pins GND (0,0), V+ (1,0), SIG (2,0); the connector sits below the body, the horn turns above. */
  import {METAL} from "./colors.js";
  let {st} = $props();
  const angle = $derived(st?.angle ?? 90);
  const HORN_LENGTH = 3.3;
  const SHAFT = {x: 5.2, y: -5.2};
  const powered = $derived(st?.powered ?? false);
</script>

<g class="servo">
  {#each [0, 1, 2] as x}<line x1={x} y1="0" x2={x} y2="-0.8" stroke={METAL} stroke-width="0.2" />{/each}
  <rect x="-0.6" y="-1.7" width="3.2" height="1.1" fill="#222226" stroke="#00000088" stroke-width="0.07" />
  {#each [["#6b3a1d", 0], ["#d33a2c", 1], ["#e8832a", 2]] as [color, x]}
    <path d={`M ${x} -1.7 C ${x} -3 ${x + 0.4} -3.6 ${x + 0.6} -4.4`} fill="none" stroke={color} stroke-width="0.3" />
  {/each}
  <rect x="-3.6" y="-7.4" width="11.2" height="4.6" rx="0.5" fill={powered ? "#2c5ea8" : "#3a4658"} stroke="#00000077" stroke-width="0.1" />
  <rect x="-4.4" y="-6.1" width="12.8" height="1.4" fill={powered ? "#2c5ea8" : "#3a4658"} stroke="#00000077" stroke-width="0.1" />
  <circle cx="-3.8" cy="-5.4" r="0.35" fill="#10131a" /><circle cx="8.1" cy="-5.4" r="0.35" fill="#10131a" />
  <circle cx={SHAFT.x} cy={SHAFT.y} r="1.35" fill="#1b1d23" />
  <g transform="translate({SHAFT.x} {SHAFT.y}) rotate({-angle})" class="horn">
    <path d={`M 0 -0.55 L ${HORN_LENGTH} -0.3 L ${HORN_LENGTH} 0.3 L 0 0.55 Z`} fill="#f0f0f0" stroke="#00000066" stroke-width="0.08" />
    <circle cx="0" cy="0" r="0.6" fill="#f0f0f0" stroke="#00000066" stroke-width="0.08" />
    <circle cx={HORN_LENGTH - 0.45} cy="0" r="0.14" fill="#555" />
  </g>
  <text x="-3" y="-3.3" font-size="0.7" fill="#cfe0ff" opacity="0.9">{Math.round(angle)}°</text>
</g>

<style>
  .horn { transition: transform 40ms linear; }
</style>
