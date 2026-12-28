<script>
  /** NeoPixel strip. Pins 5V (0,0), DIN (1,0), GND (2,0); the strip runs to the right above its three lead wires. */
  import {METAL} from "./colors.js";
  import {NEOPIXEL_PITCH} from "../../parts/catalog.js";
  let {props, st} = $props();
  const MAX = 255;
  const STRIP_Y = -4.7, STRIP_H = 2.2;
  const LEAD_COLORS = ["#d33a2c", "#2f9e57", "#2a2a2a"];
  const length = $derived(NEOPIXEL_PITCH * props.count + 0.6);
  const DISPLAY_EXPONENT = 0.4;  // a pixel at 25% drive looks about half as bright to the eye: lift dim colours so low brightness settings stay visible
  /**
   * Pure function. Colour as drawn: same hue, brightness lifted by a power curve.
   *
   * @param {number[]} rgb - (r, g, b) 0..255 as sent to the strip
   * @returns {number[]} (r, g, b) 0..255
   *
   * @example vivid([60, 0, 0]) // [143, 0, 0]
   */
  const vivid = ([r, g, b]) => { const m = Math.max(r, g, b) / MAX; if (!m) return [0, 0, 0]; const k = m ** DISPLAY_EXPONENT / m; return [r, g, b].map(v => Math.min(MAX, Math.round(v * k))); };
  const pixel = i => vivid(st?.pixels?.[i] ?? [0, 0, 0]);
  const css = ([r, g, b]) => `rgb(${r}, ${g}, ${b})`;
  const lit = ([r, g, b]) => Math.max(r, g, b) / MAX;
</script>

<g class="neopixel">
  {#each [0, 1, 2] as x}
    <line x1={x} y1="0" x2={x} y2="-0.7" stroke={METAL} stroke-width="0.2" />
    <path d={`M ${x} -0.7 C ${x} -2 ${-1.3 + x * 0.5} -2.4 ${-1.2 + x * 0.55} ${STRIP_Y + STRIP_H - 0.2}`} fill="none" stroke={LEAD_COLORS[x]} stroke-width="0.3" />
  {/each}
  <rect x="-1.6" y={STRIP_Y} width={length + 1} height={STRIP_H} rx="0.3" fill="#e4e4e6" stroke="#00000055" stroke-width="0.08" />
  {#each Array.from({length: props.count}, (_, i) => i) as i}
    {@const rgb = pixel(i)}
    {@const x = 0.1 + i * NEOPIXEL_PITCH}
    {#if lit(rgb) > 0}<circle cx={x + 0.7} cy={STRIP_Y + STRIP_H / 2} r={1.3 + lit(rgb)} fill={css(rgb)} opacity="0.55" filter="url(#pm-blur)" />{/if}
    <rect {x} y={STRIP_Y + 0.35} width="1.4" height={STRIP_H - 0.7} rx="0.15" fill="#f6f6f2" stroke="#00000044" stroke-width="0.06" />
    <rect x={x + 0.25} y={STRIP_Y + 0.6} width="0.9" height={STRIP_H - 1.2} rx="0.45" fill={lit(rgb) > 0 ? css(rgb) : "#9a9a96"} />
  {/each}
</g>
