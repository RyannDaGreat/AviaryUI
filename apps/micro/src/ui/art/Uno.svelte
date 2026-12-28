<script>
  /** Uno-compatible board art. Local origin = the SCL pin of the top header (see parts/catalog.js). */
  import {METAL} from "./colors.js";
  let {mcu, tx = false, rx = false, powered = true} = $props();

  const TOP = [["SCL", 0], ["SDA", 1], ["AREF", 2], ["GND", 3], ["13", 4], ["12", 5], ["~11", 6], ["~10", 7], ["~9", 8], ["8", 9], ["7", 11], ["~6", 12], ["~5", 13], ["4", 14], ["~3", 15], ["2", 16], ["TX 1", 17], ["RX 0", 18]];
  const BOTTOM_Y = 19;
  const BOTTOM = [["IOREF", 5], ["RESET", 6], ["3V3", 7], ["5V", 8], ["GND", 9], ["GND", 10], ["VIN", 11], ["A0", 13], ["A1", 14], ["A2", 15], ["A3", 16], ["A4", 17], ["A5", 18]];
  const HEADER_RUNS = [[-0.5, 9.5, 0], [10.5, 18.5, 0], [4.5, 11.5, BOTTOM_Y], [12.5, 18.5, BOTTOM_Y]];  // x from, x to, y
  const PIN_POSITIONS = [...TOP.map(([, x]) => [x, 0]), ...BOTTOM.map(([, x]) => [x, BOTTOM_Y]), [4, BOTTOM_Y]];
  const LABEL_SIZE = 0.62;
  const builtin = $derived(mcu?.builtinLed ?? 0);
</script>

<g class="uno">
  <!-- connectors on the left edge -->
  <rect x="-10.6" y="2.6" width="6.4" height="6.3" fill="#c9ccd2" stroke="#00000077" stroke-width="0.12" />
  <rect x="-10.6" y="3.4" width="5.6" height="4.7" fill="#9ca0a8" />
  <rect x="-9.6" y="12.2" width="5.5" height="6.6" fill="#1b1b1e" stroke="#00000077" stroke-width="0.12" />
  <!-- PCB -->
  <rect x="-8" y="-1" width="27" height="21" rx="0.9" fill="var(--uno-pcb)" stroke="var(--uno-pcb-edge)" stroke-width="0.2" />
  <circle cx="-6.6" cy="0.2" r="0.7" fill="#0b2e32" /><circle cx="17.6" cy="1.4" r="0.7" fill="#0b2e32" />
  <circle cx="-6.6" cy="17.8" r="0.7" fill="#0b2e32" /><circle cx="17.6" cy="16.6" r="0.7" fill="#0b2e32" />
  <!-- header strips and sockets -->
  {#each HEADER_RUNS as [x1, x2, y]}<rect x={x1} y={y - 0.55} width={x2 - x1} height="1.1" fill="#16161a" />{/each}
  {#each PIN_POSITIONS as [x, y]}<rect x={x - 0.3} y={y - 0.3} width="0.6" height="0.6" fill="#050507" stroke="#4a4d56" stroke-width="0.08" />{/each}
  <!-- silkscreen pin labels -->
  {#each TOP as [name, x]}
    {#if name.length > 2 && !name.startsWith("~")}<text x="0" y="0" transform="translate({x + 0.25} 1) rotate(90)" font-size={LABEL_SIZE} fill="var(--silk)" opacity="var(--board-label-opacity)">{name}</text>
    {:else}<text x={x} y="1.6" text-anchor="middle" font-size={LABEL_SIZE} fill="var(--silk)" opacity="var(--board-label-opacity)">{name}</text>{/if}
  {/each}
  {#each BOTTOM as [name, x]}
    {#if name.length > 2}<text x="0" y="0" transform="translate({x + 0.25} {BOTTOM_Y - 1}) rotate(-90)" font-size={LABEL_SIZE} fill="var(--silk)" opacity="var(--board-label-opacity)">{name}</text>
    {:else}<text x={x} y={BOTTOM_Y - 0.95} text-anchor="middle" font-size={LABEL_SIZE} fill="var(--silk)" opacity="var(--board-label-opacity)">{name}</text>{/if}
  {/each}
  <text x="6" y="2" text-anchor="middle" font-size="0.6" fill="var(--silk)" opacity="var(--board-label-opacity)">DIGITAL (~PWM)</text>
  <text x="15.5" y="17.1" text-anchor="middle" font-size="0.6" fill="var(--silk)" opacity="var(--board-label-opacity)">ANALOG IN</text>
  <text x="7.5" y="17.1" text-anchor="middle" font-size="0.6" fill="var(--silk)" opacity="var(--board-label-opacity)">POWER</text>
  <!-- reset button, crystal, chips -->
  <rect x="-5.8" y="0.8" width="2.4" height="2.4" fill="#d6d9de" stroke="#00000066" stroke-width="0.1" /><circle cx="-4.6" cy="2" r="0.8" fill="#c43b3b" />
  <rect x="-1.6" y="4.4" width="3.2" height="1.5" rx="0.3" fill="#b9bcc2" stroke="#00000066" stroke-width="0.1" />
  <rect x="3.6" y="8.2" width="12" height="3.2" rx="0.3" fill="#18181c" stroke="#00000088" stroke-width="0.1" />
  {#each Array.from({length: 14}, (_, i) => i) as i}
    <rect x={3.9 + i * 0.84} y="7.7" width="0.32" height="0.5" fill={METAL} /><rect x={3.9 + i * 0.84} y="11.4" width="0.32" height="0.5" fill={METAL} />
  {/each}
  <circle cx="4.3" cy="10.6" r="0.28" fill="#33333a" />
  <text x="9.6" y="10.1" text-anchor="middle" font-size="0.62" fill="#a4a8b0">ATMEGA328P</text>
  <rect x="-5" y="9.2" width="3.4" height="1.5" rx="0.2" fill="#0d3b40" stroke="#00000066" stroke-width="0.1" />
  <text x="-3.3" y="10.3" text-anchor="middle" font-size="0.62" fill="#9fdada">16 MHz</text>
  <text x="-6.8" y="13.2" font-size="0.62" fill="var(--silk)" opacity="var(--board-label-opacity)">PENGUIN UNO</text>
  <text x="-6.8" y="14.0" font-size="0.46" fill="var(--silk)" opacity="var(--board-label-opacity)">UNO-COMPATIBLE</text>
  <!-- indicator LEDs: L (pin 13), TX, RX, ON -->
  {#each [[4.6, 3.4, "L", "#ffb340", builtin], [9.4, 3.4, "TX", "#ffb340", tx ? 1 : 0], [10.9, 3.4, "RX", "#ffb340", rx ? 1 : 0], [16.4, 14.2, "ON", "#52e07a", powered ? 1 : 0]] as [x, y, label, color, level]}
    {#if level > 0}<circle cx={x} cy={y} r="1.1" fill={color} opacity={0.5 * level} filter="url(#pm-blur)" />{/if}
    <rect x={x - 0.45} y={y - 0.3} width="0.9" height="0.6" rx="0.1" fill={color} opacity={0.25 + 0.75 * level} stroke="#00000055" stroke-width="0.06" />
    <text {x} y={y + 1.0} text-anchor="middle" font-size="0.46" fill="var(--silk)" opacity="var(--board-label-opacity)">{label}</text>
  {/each}
</g>
