<script>
  /** 16x2 character LCD (HD44780). 16 header pins at y=0, x=0..15: VSS VDD V0 RS RW E D0-D7 A K. The module hangs below the header. */
  import {METAL} from "./colors.js";
  import {textPath, GLYPH_COLUMNS, GLYPH_ROWS} from "../lcdFont.js";
  let {st} = $props();

  const PINS = ["VSS", "VDD", "V0", "RS", "RW", "E", "D0", "D1", "D2", "D3", "D4", "D5", "D6", "D7", "A", "K"];
  const COLUMNS = 16, ROWS = 2;
  const GLASS = {x: -5, y: 3.7, w: 25, h: 7.0};
  const PX = 0.27, PY = 0.34;  // one LCD pixel
  const PITCH = GLASS.w / COLUMNS;  // one character cell
  const CELL_INSET = (PITCH - GLYPH_COLUMNS * PX) / 2;
  const ROW_GAP = 0.45;
  const ROW_TOP = [0, 1].map(r => GLASS.y + (GLASS.h - ROWS * GLYPH_ROWS * PY - ROW_GAP) / 2 + r * (GLYPH_ROWS * PY + ROW_GAP));
  const PIXEL_GAP = 0.05;  // drawn as a stroke in the glass colour so pixels read as separate dots
  const CONTRAST_FLOOR = 0.12;  // text opacity at zero contrast
  const BACKLIGHT = "#2c62d8", BACKLIGHT_OFF = "#3b4252", INK = "#e9f0ff", INK_OFF = "#1c2230";

  /** Pure function. Path of every pixel position of every cell of one row (the unlit dots). */
  function ghostRow() {
    const parts = [];
    for (let c = 0; c < COLUMNS; c++) for (let col = 0; col < GLYPH_COLUMNS; col++) for (let row = 0; row < GLYPH_ROWS; row++) {
      parts.push(`M${+(c * PITCH + col * PX).toFixed(3)} ${+(row * PY).toFixed(3)}h${PX}v${PY}h${-PX}z`);
    }
    return parts.join("");
  }
  const GHOST = ghostRow();

  const lit = $derived(st?.powered && st?.backlight !== false);
  const showText = $derived(st?.powered && st?.display !== false);
  const textOpacity = $derived(CONTRAST_FLOOR + (1 - CONTRAST_FLOOR) * (st?.contrast ?? 0.6));
  const rows = $derived([0, 1].map(r => showText ? textPath(st?.visibleCodes?.[r] ?? [], st?.cgram ?? [], {px: PX, py: PY, pitch: PITCH}) : ""));
  const cursor = $derived(st?.cursor);
</script>

<g class="lcd">
  <rect x="-8" y="-1" width="31" height="15" rx="0.5" fill="#1d6b4b" stroke="#00000066" stroke-width="0.1" />
  {#each [[-7.2, 13.2], [22.2, 13.2], [-7.2, 0.2], [22.2, 0.2]] as [x, y]}<circle cx={x} cy={y} r="0.45" fill="#0c2a1e" stroke="#c9a227" stroke-width="0.12" />{/each}
  {#each PINS as name, x}
    <circle cx={x} cy="0" r="0.42" fill="#c9a227" stroke="#00000044" stroke-width="0.05" /><circle cx={x} cy="0" r="0.2" fill="#0c2a1e" />
    <text {x} y="1.25" text-anchor="middle" font-size="0.46" fill="#e6f5ec">{name}</text>
  {/each}
  <rect x="-6.4" y="2.5" width="27.8" height="9.3" rx="0.4" fill="#23262b" stroke="#00000088" stroke-width="0.1" />
  <rect x={GLASS.x} y={GLASS.y} width={GLASS.w} height={GLASS.h} fill={lit ? BACKLIGHT : BACKLIGHT_OFF} />
  {#each [0, 1] as r}
    <g transform="translate({GLASS.x + CELL_INSET} {ROW_TOP[r]})">
      <path d={GHOST} fill={lit ? "#1a3fb0" : "#2f3644"} opacity={st?.powered ? 0.28 + 0.2 * (st?.contrast ?? 0.6) : 0.4} stroke={lit ? BACKLIGHT : BACKLIGHT_OFF} stroke-width={PIXEL_GAP} />
      <path d={rows[r]} fill={lit ? INK : INK_OFF} opacity={textOpacity} stroke={lit ? BACKLIGHT : BACKLIGHT_OFF} stroke-width={PIXEL_GAP} />
      {#if showText && cursor && cursor.row === r && (cursor.on || cursor.blink)}
        <rect class:blink={cursor.blink} x={cursor.col * PITCH} y={(cursor.blink ? 0 : 7) * PY} width={GLYPH_COLUMNS * PX} height={(cursor.blink ? GLYPH_ROWS : 1) * PY} fill={INK} opacity={textOpacity * (cursor.blink ? 0.85 : 1)} />
      {/if}
    </g>
  {/each}
  {#if !st?.powered}<text x="7.5" y="7.6" text-anchor="middle" font-size="0.8" fill="#7d889c">no power</text>{/if}
</g>

<style>
  .blink { animation: blinker 1s steps(1) infinite; }
  @keyframes blinker { 50% { opacity: 0; } }
</style>
