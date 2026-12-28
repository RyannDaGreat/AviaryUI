<script>
  /** A 5 mm LED. Local coordinates: anode leg at (0,0), cathode leg at (1,0); the dome rises toward negative y. */
  import {LED_COLORS, METAL} from "./colors.js";
  let {props, st} = $props();
  const color = $derived(LED_COLORS[props.color]);
  const light = $derived(st?.brightness ?? 0);
</script>

<g class="led">
  <line x1="0" y1="0" x2="0" y2="-1.3" stroke={METAL} stroke-width="0.22" />
  <line x1="1" y1="0" x2="1" y2="-1.3" stroke={METAL} stroke-width="0.22" />
  {#if light > 0 && !st?.burnt}
    <circle cx="0.5" cy="-2.2" r="3" fill="url(#pm-glow-{props.color})" opacity={light} />
  {/if}
  <path d="M -0.55 -1.2 L -0.55 -2.3 A 1.05 1.05 0 0 1 1.55 -2.3 L 1.55 -1.2 Z" fill={st?.burnt ? "#3a3a3a" : color.body} fill-opacity={st?.burnt ? 1 : 0.55 + 0.45 * light} stroke="#00000055" stroke-width="0.08" />
  <rect x="-0.7" y="-1.3" width="2.4" height="0.22" fill={st?.burnt ? "#2a2a2a" : color.body} fill-opacity="0.9" />
  <ellipse cx="0.15" cy="-2.7" rx="0.28" ry="0.5" fill="#ffffff" opacity={0.35 - 0.2 * light} />
  {#if st?.burnt}<path d="M -0.1 -2.7 L 1.1 -1.7 M 1.1 -2.7 L -0.1 -1.7" stroke="#d9d9d9" stroke-width="0.14" />{/if}
</g>
