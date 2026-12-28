/** WS281x (NeoPixel) data stream decoder: 800 kHz, one wire, 24 bits per pixel, green first. */

/** A bit is a 1 when the data line stays high longer than this many CPU cycles (T0H 0.35 us = 6, T1H 0.7 us = 11 at 16 MHz). */
export const ONE_BIT_MIN_HIGH_CYCLES = 9;
/** A low gap longer than this many CPU cycles (50 us at 16 MHz) latches the frame. */
export const LATCH_LOW_CYCLES = 800;
const BITS_PER_BYTE = 8;
const BYTES_PER_PIXEL = 3;

/**
 * Pure function. The bit a high time stands for.
 *
 * @param {number} highCycles - length of the high pulse (CPU cycles)
 * @returns {0|1}
 *
 * @example bitFromHighCycles(6) // 0
 * @example bitFromHighCycles(12) // 1
 */
export function bitFromHighCycles(highCycles) {
  return highCycles > ONE_BIT_MIN_HIGH_CYCLES ? 1 : 0;
}

/** Decodes pin changes of a NeoPixel DIN line into pixel colours. The strip shows what was last latched. */
export class Ws281xDecoder {
  /**
   * Command.
   *
   * @param {number} pixelCount - length of the strip; data for pixels past the end is dropped
   */
  constructor(pixelCount) {
    this.pixelCount = pixelCount;
    /** Latched colours, (pixelCount) x [r, g, b] 0..255. */
    this.pixels = Array.from({length: pixelCount}, () => [0, 0, 0]);
    this.reset();
  }

  /** Command. Forgets the partial frame and the line state; keeps the shown pixels only when `keepPixels`. */
  reset(keepPixels = false) {
    if (!keepPixels) this.pixels.forEach(p => { p[0] = p[1] = p[2] = 0; });
    this.level = 0;
    this.riseCycle = -Infinity;
    this.fallCycle = -Infinity;
    this.bitCount = 0;
    this.byteValue = 0;
    this.shifted = [];
  }

  /**
   * Command. The data line changed to `level` at `cycle`.
   *
   * @param {number} level - 0 or 1
   * @param {number} cycle - CPU cycle of the edge
   *
   * @example
   * const d = new Ws281xDecoder(1);
   * let t = 1000; // frame: green=255 red=0 blue=0 -> first 8 bits are 1s, the others 0s
   * for (let i = 0; i < 24; i++) { const high = i < 8 ? 12 : 6; d.edge(1, t); d.edge(0, t + high); t += 20; }
   * d.edge(1, t + 2000); // the gap latches
   * d.pixels[0] // [0, 255, 0]  (r, g, b)
   */
  edge(level, cycle) {
    if (level === this.level) return;
    this.level = level;
    if (level) { this.rise(cycle); return; }
    this.fall(cycle);
  }

  /** Command. Rising edge: a long enough low gap before it is a frame latch. */
  rise(cycle) {
    if (cycle - this.fallCycle > LATCH_LOW_CYCLES) this.latch();
    this.riseCycle = cycle;
  }

  /** Command. Falling edge: the high time before it is one data bit. */
  fall(cycle) {
    this.fallCycle = cycle;
    this.pushBit(bitFromHighCycles(cycle - this.riseCycle));
  }

  /** Command. Shifts one bit in (most significant first); every 8 bits form a byte. */
  pushBit(bit) {
    this.byteValue = (this.byteValue << 1) | bit;
    if (++this.bitCount % BITS_PER_BYTE === 0) { this.shifted.push(this.byteValue); this.byteValue = 0; }
  }

  /**
   * Command. Latches a finished frame once the line has been low for the latch time. The strip does that by itself; the
   * simulator asks at snapshot time instead of scheduling an event.
   *
   * @param {number} cycle - now
   */
  settle(cycle) {
    if (this.level === 0 && this.shifted.length > 0 && cycle - this.fallCycle > LATCH_LOW_CYCLES) this.latch();
  }

  /** Command. Latch: complete pixels of the frame replace the shown ones; a partial pixel is dropped. */
  latch() {
    const pixelsReceived = Math.min(Math.floor(this.shifted.length / BYTES_PER_PIXEL), this.pixelCount);
    for (let i = 0; i < pixelsReceived; i++) {
      const [green, red, blue] = this.shifted.slice(i * BYTES_PER_PIXEL, (i + 1) * BYTES_PER_PIXEL);
      this.pixels[i][0] = red; this.pixels[i][1] = green; this.pixels[i][2] = blue;
    }
    this.bitCount = 0;
    this.byteValue = 0;
    this.shifted.length = 0;
  }
}

