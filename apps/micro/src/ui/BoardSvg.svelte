<!--
  BoardSvg: draws a circuit (parts, wires) with the simulator's part states. Pure view: no pointer handling (Board.svelte adds that).
  Use `transform` (a viewport `translate scale` string) for the interactive board, or `viewBox` for a fixed picture (demo thumbnails).
-->
<script>
  import {PART_TYPES, worldBounds, fullProps} from "../parts/catalog.js";
  import {wirePath} from "./geometry.js";
  import {LED_COLORS} from "./art/colors.js";
  import Led from "./art/Led.svelte";
  import Rgb from "./art/Rgb.svelte";
  import Seg7 from "./art/Seg7.svelte";
  import Resistor from "./art/Resistor.svelte";
  import Button from "./art/Button.svelte";
  import Pot from "./art/Pot.svelte";
  import Buzzer from "./art/Buzzer.svelte";
  import Tmp36 from "./art/Tmp36.svelte";
  import Hcsr04 from "./art/Hcsr04.svelte";
  import Servo from "./art/Servo.svelte";
  import Neopixel from "./art/Neopixel.svelte";
  import Lcd from "./art/Lcd.svelte";
  import Uno from "./art/Uno.svelte";
  import Breadboard from "./art/Breadboard.svelte";

  let {circuit, states = {}, mcu = null, serialActivity = {tx: false, rx: false}, selection = null, netPoints = [], ghost = null, drawing = null,
       transform = undefined, viewBox = undefined, label = "Circuit"} = $props();

  const ART = {led: Led, rgb_led: Rgb, seg7: Seg7, resistor: Resistor, button: Button, pot: Pot, buzzer: Buzzer, tmp36: Tmp36, hcsr04: Hcsr04,
    servo: Servo, neopixel: Neopixel, lcd16x2: Lcd, uno: Uno, breadboard: Breadboard};
  const BOARD_CATEGORY = "Board";
  const BLUR = 0.28;  // glow blur, grid units
  const GLOW_STOPS = [[0, 0.95], [0.35, 0.45], [1, 0]];
  const WIRE_HALO = 0.52, WIRE_BODY = 0.36, WIRE_SELECT = 0.78, END_CAP = 0.3, RING = 0.62, RING_STROKE = 0.1, SELECT_PAD = 0.4, SELECT_STROKE = 0.12, DASH = "0.5 0.4";

  const ordered = $derived([...circuit.parts].sort((a, b) => (PART_TYPES[b.type].category === BOARD_CATEGORY) - (PART_TYPES[a.type].category === BOARD_CATEGORY)));
  const selectedPart = $derived(selection?.kind === "part" ? circuit.parts.find(p => p.id === selection.id) : null);
  const selectedBox = $derived(selectedPart ? worldBounds(selectedPart) : null);
  const stateOf = part => part.type === "uno" ? null : states[part.id];
</script>

<svg class="board-svg" viewBox={viewBox} role="img" aria-label={label} preserveAspectRatio="xMidYMid meet">
  <defs>
    {#each Object.entries(LED_COLORS) as [name, color]}
      <radialGradient id="pm-glow-{name}">{#each GLOW_STOPS as [offset, opacity]}<stop {offset} stop-color={color.glow} stop-opacity={opacity} />{/each}</radialGradient>
    {/each}
    <filter id="pm-blur" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation={BLUR} /></filter>
  </defs>
  <g {transform}>
    {#each ordered as part (part.id)}
      {@const Art = ART[part.type]}
      <g class="part" data-part={part.id} transform="translate({part.x} {part.y}) rotate({part.rot ?? 0})">
        {#if part.type === "uno"}
          <Art {mcu} tx={serialActivity.tx} rx={serialActivity.rx} />
        {:else}
          <Art props={fullProps(part)} st={stateOf(part)} />
        {/if}
      </g>
    {/each}
    {#if selectedBox}
      <rect class="selection" x={selectedBox.x - SELECT_PAD} y={selectedBox.y - SELECT_PAD} width={selectedBox.w + 2 * SELECT_PAD} height={selectedBox.h + 2 * SELECT_PAD} fill="none" stroke-width={SELECT_STROKE} stroke-dasharray={DASH} />
    {/if}
    {#each circuit.wires as wire (wire.id)}
      {@const d = wirePath(wire.a, wire.b)}
      {#if selection?.kind === "wire" && selection.id === wire.id}<path class="selection-line" {d} fill="none" stroke-width={WIRE_SELECT} stroke-linecap="round" />{/if}
      <path {d} fill="none" stroke="var(--wire-halo)" stroke-width={WIRE_HALO} stroke-linecap="round" />
      <path {d} fill="none" stroke={wire.color} stroke-width={WIRE_BODY} stroke-linecap="round" />
      <circle cx={wire.a[0]} cy={wire.a[1]} r={END_CAP} fill={wire.color} stroke="var(--wire-halo)" stroke-width="0.08" />
      <circle cx={wire.b[0]} cy={wire.b[1]} r={END_CAP} fill={wire.color} stroke="var(--wire-halo)" stroke-width="0.08" />
    {/each}
    {#each netPoints as [x, y]}<circle class="ring" cx={x} cy={y} r={RING} fill="none" stroke-width={RING_STROKE} />{/each}
    {#if drawing}
      <path d={wirePath(drawing.a, drawing.b)} fill="none" stroke={drawing.color} stroke-width={WIRE_BODY} stroke-dasharray={DASH} stroke-linecap="round" opacity="0.85" />
      <circle class="ring" cx={drawing.a[0]} cy={drawing.a[1]} r={RING} fill="none" stroke-width={RING_STROKE} />
      {#if drawing.snap}<circle class="ring" cx={drawing.snap[0]} cy={drawing.snap[1]} r={RING} fill="var(--accent)" fill-opacity="0.35" stroke-width={RING_STROKE} />{/if}
    {/if}
    {#if ghost}
      {@const GhostArt = ART[ghost.type]}
      <g class="ghost" transform="translate({ghost.x} {ghost.y}) rotate({ghost.rot ?? 0})" opacity="0.7">
        <GhostArt props={fullProps(ghost)} st={null} />
      </g>
    {/if}
  </g>
</svg>

<style>
  .board-svg { display: block; width: var(--full); height: var(--full); user-select: none; -webkit-user-select: none; }
  .board-svg :global(text) { letter-spacing: normal; font-family: var(--font-interface); }  /* silkscreen text keeps its natural spacing, not the page's wide tracking */
  .selection, .selection-line, .ring { stroke: var(--accent); }
  .selection-line { opacity: 0.55; }
  .ghost { pointer-events: none; }
</style>
