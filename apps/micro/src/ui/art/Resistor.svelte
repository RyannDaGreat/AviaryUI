<script>
  /** Axial resistor. Pins 1 at (0,0) and 2 at (span,0); the body sits between them. */
  import {METAL, resistorBands} from "./colors.js";
  let {props} = $props();
  const span = $derived(props.span ?? 4);
  const BODY_MARGIN = 0.7;  // body stops this far from each leg end
  const BODY_HEIGHT = 1.0;
  const bodyWidth = $derived(span - 2 * BODY_MARGIN);
  const bands = $derived(resistorBands(props.ohms));
  const BAND_WIDTH = 0.22;
  const BAND_POSITIONS = [0.16, 0.34, 0.52, 0.8];  // fraction of the body: three value bands close together, tolerance apart
  const bandX = i => BODY_MARGIN + bodyWidth * BAND_POSITIONS[i];
</script>

<g class="resistor">
  <line x1="0" y1="0" x2={span} y2="0" stroke={METAL} stroke-width="0.22" />
  <rect x={BODY_MARGIN} y={-BODY_HEIGHT / 2} width={bodyWidth} height={BODY_HEIGHT} rx="0.45" fill="#d7b98c" stroke="#00000044" stroke-width="0.06" />
  {#each bands as color, i}
    <rect x={bandX(i)} y={-BODY_HEIGHT / 2} width={BAND_WIDTH} height={BODY_HEIGHT} fill={color} />
  {/each}
</g>
