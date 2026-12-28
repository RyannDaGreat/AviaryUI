<script>
  /** One 7-segment digit. Pins: top row g f COM a b at y=0, bottom row e d COM2 c dp at y=6. */
  import {LED_COLORS, METAL} from "./colors.js";
  let {props, st} = $props();
  const color = $derived(LED_COLORS[props.color]);
  const LEN = 2.1;  // segment length
  const WID = 0.55;  // segment width
  const SEGMENTS = {
    a: {x: 2, y: 1.0, h: true}, g: {x: 2, y: 3.0, h: true}, d: {x: 2, y: 5.0, h: true},
    f: {x: 0.85, y: 2.0, h: false}, b: {x: 3.15, y: 2.0, h: false}, e: {x: 0.85, y: 4.0, h: false}, c: {x: 3.15, y: 4.0, h: false},
  };
  const BODY = {x: -0.5, y: -0.7, w: 5, h: 7.4};
  const DP = {x: 3.95, y: 5.3, r: 0.28};

  /**
   * Pure function. Polygon points of a hexagonal segment centred at (x, y).
   *
   * @example segmentPoints({x: 0, y: 0, h: true}) // "-1.05,0 -0.775,-0.275 0.775,-0.275 1.05,0 0.775,0.275 -0.775,0.275"
   */
  function segmentPoints({x, y, h}) {
    const half = LEN / 2, tip = WID / 2;
    const pts = [[-half, 0], [-half + tip, -tip], [half - tip, -tip], [half, 0], [half - tip, tip], [-half + tip, tip]];
    return pts.map(([px, py]) => (h ? `${x + px},${y + py}` : `${x + py},${y + px}`)).join(" ");
  }
  const level = name => st?.segs?.[name] ?? 0;
</script>

<g class="seg7">
  {#each [0, 1, 2, 3, 4] as i}
    <line x1={i} y1="0" x2={i} y2="-0.7" stroke={METAL} stroke-width="0.2" />
    <line x1={i} y1="6" x2={i} y2="6.7" stroke={METAL} stroke-width="0.2" />
  {/each}
  <rect x={BODY.x} y={BODY.y} width={BODY.w} height={BODY.h} rx="0.2" fill="#242424" stroke="#00000066" stroke-width="0.08" />
  {#each Object.entries(SEGMENTS) as [name, seg]}
    <polygon points={segmentPoints(seg)} fill={color.glow} opacity={0.12 + 0.88 * level(name)} />
    {#if level(name) > 0.1}<polygon points={segmentPoints(seg)} fill={color.glow} opacity={0.35 * level(name)} filter="url(#pm-blur)" />{/if}
  {/each}
  <circle cx={DP.x} cy={DP.y} r={DP.r} fill={color.glow} opacity={0.12 + 0.88 * level("dp")} />
</g>
