<script>
  /** Trimmer potentiometer. Pins 1 (0,0), W (1,0), 3 (2,0). The knob turns through KNOB_SWEEP_DEG. */
  import {METAL} from "./colors.js";
  let {props} = $props();
  const KNOB_START_DEG = -135;  // knob position 0
  const KNOB_SWEEP_DEG = 270;  // knob position 0 to 1
  const angle = $derived(KNOB_START_DEG + props.position * KNOB_SWEEP_DEG);
</script>

<g class="pot">
  {#each [0, 1, 2] as x}<line x1={x} y1="0" x2={x} y2="-1" stroke={METAL} stroke-width="0.22" />{/each}
  <rect x="-0.7" y="-4.4" width="3.4" height="3.4" rx="0.3" fill="#2a5db0" stroke="#00000066" stroke-width="0.08" />
  <circle cx="1" cy="-2.7" r="1.25" fill="#d8dadf" stroke="#00000055" stroke-width="0.08" />
  <g transform="translate(1 -2.7) rotate({angle})">
    <rect x="-1.1" y="-0.14" width="2.2" height="0.28" fill="#555a63" />
    <circle cx="-1.0" cy="0" r="0.16" fill="#e8d44d" />
  </g>
</g>
