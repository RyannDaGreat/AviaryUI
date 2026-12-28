import {CYCLES_PER_US} from "./constants.js";

/** DDRAM holds 80 characters. In two-line mode line 1 lives at 0x00..0x27 and line 2 at 0x40..0x67. */
export const DDRAM_SIZE = 80;
const LINE_LENGTH = 40;
const LINE2_BASE = 0x40;
export const CGRAM_SIZE = 64;
export const CGRAM_CHARS = 8;
export const CGRAM_ROWS = 8;
export const VISIBLE_COLUMNS = 16;
export const VISIBLE_ROWS = 2;
export const SPACE_CODE = 0x20;
const ADDRESS_MASK_DDRAM = 0x7f;
const ADDRESS_MASK_CGRAM = 0x3f;
/** Busy time of the slow instructions (clear, home) and of every other instruction. */
const SLOW_INSTRUCTION_US = 1520;
const FAST_INSTRUCTION_US = 37;
const SLOW_INSTRUCTION_CYCLES = SLOW_INSTRUCTION_US * CYCLES_PER_US;
const FAST_INSTRUCTION_CYCLES = FAST_INSTRUCTION_US * CYCLES_PER_US;

/** Instruction bit masks (HD44780 datasheet). */
const INSTR_CLEAR = 0x01;
const INSTR_HOME_MASK = 0xfe;
const INSTR_HOME = 0x02;
const INSTR_ENTRY_MASK = 0xfc;
const INSTR_ENTRY = 0x04;
const ENTRY_INCREMENT = 0x02;
const ENTRY_SHIFT = 0x01;
const INSTR_DISPLAY_MASK = 0xf8;
const INSTR_DISPLAY = 0x08;
const DISPLAY_ON = 0x04;
const DISPLAY_CURSOR = 0x02;
const DISPLAY_BLINK = 0x01;
const INSTR_SHIFT_MASK = 0xf0;
const INSTR_SHIFT = 0x10;
const SHIFT_DISPLAY = 0x08;
const SHIFT_RIGHT = 0x04;
const INSTR_FUNCTION_MASK = 0xe0;
const INSTR_FUNCTION = 0x20;
const FUNCTION_8BIT = 0x10;
const FUNCTION_2LINE = 0x08;
const INSTR_CGRAM_MASK = 0xc0;
const INSTR_CGRAM = 0x40;
const INSTR_DDRAM = 0x80;
const NIBBLE_SHIFT = 4;
const NIBBLE_MASK = 0x0f;

/**
 * Pure function. Wraps a DDRAM address after an increment or decrement the way a 2-line controller addresses it:
 * 0x27 -> 0x40, 0x40 - 1 -> 0x27, 0x67 -> 0x00, 0x00 - 1 -> 0x67. In one-line mode it wraps over all 80 bytes.
 *
 * @param {number} address - DDRAM address before the move
 * @param {number} step - +1 or -1
 * @param {boolean} twoLines
 * @returns {number}
 *
 * @example stepDdramAddress(0x27, 1, true) // 0x40
 * @example stepDdramAddress(0x00, -1, true) // 0x67
 * @example stepDdramAddress(0x4f, 1, false) // 0x00
 */
export function stepDdramAddress(address, step, twoLines) {
  if (!twoLines) return (address + step + DDRAM_SIZE) % DDRAM_SIZE;
  if (step > 0) {
    if (address === LINE_LENGTH - 1) return LINE2_BASE;
    return address === LINE2_BASE + LINE_LENGTH - 1 ? 0 : address + 1;
  }
  if (address === LINE2_BASE) return LINE_LENGTH - 1;
  return address === 0 ? LINE2_BASE + LINE_LENGTH - 1 : address - 1;
}

/**
 * Pure function. Index into the 80-byte DDRAM storage for a visible cell. Storage holds line 1 at 0..39 and line 2 at
 * 40..79 (two-line mode); in one-line mode the 80 bytes are one line.
 *
 * @param {number} row - 0 or 1
 * @param {number} column - 0..15
 * @param {number} shift - display shift, 0..39
 * @param {boolean} twoLines
 * @returns {number}
 *
 * @example cellIndex(1, 0, 0, true) // 40
 * @example cellIndex(0, 15, 2, true) // 17
 * @example cellIndex(0, 39, 2, true) // 1  (the shift wraps inside the line)
 */
export function cellIndex(row, column, shift, twoLines) {
  if (!twoLines) return (column + shift) % DDRAM_SIZE;
  return row * LINE_LENGTH + ((column + shift) % LINE_LENGTH);
}

/** The HD44780 character controller behind a 16x2 text LCD: instruction decoder and display memory. */
export class Hd44780 {
  /** Command. Creates the controller in its power-on state. */
  constructor() {
    this.ddram = new Uint8Array(DDRAM_SIZE);
    this.cgram = new Uint8Array(CGRAM_SIZE);
    this.reset();
  }

  /** Command. Power-on state: display off, cleared, 8-bit interface, one line, ignoring everything but function set. */
  reset() {
    this.ddram.fill(SPACE_CODE);
    this.cgram.fill(0);
    this.address = 0;
    this.inCgram = false;
    this.shift = 0;
    this.increment = true;
    this.shiftOnWrite = false;
    this.displayOn = false;
    this.cursorOn = false;
    this.blinkOn = false;
    this.eightBit = true;
    this.twoLines = false;
    this.functionSeen = false;
    this.pendingNibble = -1;
    this.busyUntil = 0;
  }

  /**
   * Command. One bus write cycle (the E falling edge). `data` is the byte read from D0..D7 (unwired D0..D3 read 0). In
   * 4-bit mode only the high nibble D4..D7 counts and two cycles make one byte, high nibble first.
   *
   * @param {boolean} rs - register select: false = instruction, true = data
   * @param {number} data - 0..255
   * @param {number} cycle - CPU cycle of the edge (for the busy time)
   *
   * @example
   * const lcd = new Hd44780();
   * for (const nibble of [0x3, 0x3, 0x3, 0x2]) lcd.write(false, nibble << 4, 0); // switch to 4-bit
   * lcd.eightBit // false
   */
  write(rs, data, cycle) {
    if (this.eightBit) { this.execute(rs, data, cycle); return; }
    const nibble = (data >> NIBBLE_SHIFT) & NIBBLE_MASK;
    if (this.pendingNibble < 0) { this.pendingNibble = nibble; return; }
    const byte = (this.pendingNibble << NIBBLE_SHIFT) | nibble;
    this.pendingNibble = -1;
    this.execute(rs, byte, cycle);
  }

  /** Command. Runs one full byte as an instruction (rs false) or a data write (rs true). */
  execute(rs, byte, cycle) {
    if (rs) { if (this.functionSeen) this.writeData(byte); this.busyUntil = cycle + FAST_INSTRUCTION_CYCLES; return; }
    if ((byte & INSTR_FUNCTION_MASK) === INSTR_FUNCTION) { this.functionSet(byte); this.busyUntil = cycle + FAST_INSTRUCTION_CYCLES; return; }
    if (!this.functionSeen) return; // before the first function set the chip is still in its 8-bit reset state: ignore
    let slow = false;
    if (byte === INSTR_CLEAR) { this.clear(); slow = true; }
    else if ((byte & INSTR_HOME_MASK) === INSTR_HOME) { this.address = 0; this.inCgram = false; this.shift = 0; slow = true; }
    else if ((byte & INSTR_ENTRY_MASK) === INSTR_ENTRY) { this.increment = !!(byte & ENTRY_INCREMENT); this.shiftOnWrite = !!(byte & ENTRY_SHIFT); }
    else if ((byte & INSTR_DISPLAY_MASK) === INSTR_DISPLAY) { this.displayOn = !!(byte & DISPLAY_ON); this.cursorOn = !!(byte & DISPLAY_CURSOR); this.blinkOn = !!(byte & DISPLAY_BLINK); }
    else if ((byte & INSTR_SHIFT_MASK) === INSTR_SHIFT) this.shiftInstruction(byte);
    else if ((byte & INSTR_CGRAM_MASK) === INSTR_CGRAM) { this.address = byte & ADDRESS_MASK_CGRAM; this.inCgram = true; }
    else if (byte & INSTR_DDRAM) { this.address = byte & ADDRESS_MASK_DDRAM; this.inCgram = false; }
    this.busyUntil = cycle + (slow ? SLOW_INSTRUCTION_CYCLES : FAST_INSTRUCTION_CYCLES);
  }

  /** Command. Function set: interface width (DL) and line count (N). A switch to 4-bit restarts the nibble pairing. */
  functionSet(byte) {
    this.functionSeen = true;
    const eightBit = !!(byte & FUNCTION_8BIT);
    if (eightBit !== this.eightBit) this.pendingNibble = -1;
    this.eightBit = eightBit;
    this.twoLines = !!(byte & FUNCTION_2LINE);
  }

  /** Command. Clear display: all spaces, address 0, shift 0, entry mode increment. */
  clear() {
    this.ddram.fill(SPACE_CODE);
    this.address = 0;
    this.inCgram = false;
    this.shift = 0;
    this.increment = true;
  }

  /** Command. Cursor or display shift instruction. */
  shiftInstruction(byte) {
    const step = byte & SHIFT_RIGHT ? 1 : -1;
    if (byte & SHIFT_DISPLAY) this.shift = (this.shift - step + LINE_LENGTH) % LINE_LENGTH; // shifting the display right moves the window left
    else if (this.inCgram) this.address = (this.address + step) & ADDRESS_MASK_CGRAM;
    else this.address = stepDdramAddress(this.address, step, this.twoLines);
  }

  /** Command. Data write into DDRAM or CGRAM at the address counter, then the entry-mode move. */
  writeData(byte) {
    const step = this.increment ? 1 : -1;
    if (this.inCgram) {
      this.cgram[this.address] = byte;
      this.address = (this.address + step) & ADDRESS_MASK_CGRAM;
      return;
    }
    const index = this.twoLines ? this.ramIndex(this.address) : this.address % DDRAM_SIZE;
    if (index >= 0) this.ddram[index] = byte;
    this.address = stepDdramAddress(this.address, step, this.twoLines);
    if (this.shiftOnWrite) this.shift = (this.shift + step + LINE_LENGTH) % LINE_LENGTH; // with I/D = 1 the display shifts left, the cursor stays
  }

  /** Pure function. DDRAM byte index of a 2-line address, or -1 for an address that holds nothing (0x28..0x3F, >0x67). */
  ramIndex(address) {
    if (address < LINE_LENGTH) return address;
    if (address >= LINE2_BASE && address < LINE2_BASE + LINE_LENGTH) return address - LINE2_BASE + LINE_LENGTH;
    return -1;
  }

  /**
   * Query. The character codes in the visible 16x2 window, honouring display shift. All spaces while the display is
   * off, and the second row is blank in one-line mode.
   *
   * @returns {number[][]} 2 rows of 16 codes
   */
  visibleCodes() {
    return Array.from({length: VISIBLE_ROWS}, (_, row) => Array.from({length: VISIBLE_COLUMNS}, (_, column) => {
      const blank = !this.displayOn || (!this.twoLines && row > 0);
      return blank ? SPACE_CODE : this.ddram[cellIndex(row, column, this.shift, this.twoLines)];
    }));
  }

  /** Query. The 8 user-defined characters as 8 arrays of 8 row bytes (5 low bits are the pixels). */
  cgramRows() {
    return Array.from({length: CGRAM_CHARS}, (_, c) => Array.from(this.cgram.slice(c * CGRAM_ROWS, (c + 1) * CGRAM_ROWS)));
  }

  /**
   * Query. Cursor row and column on the visible window (column may lie outside 0..15 when shifted away).
   *
   * @returns {{row: number, col: number, on: boolean, blink: boolean}}
   */
  cursor() {
    const twoLines = this.twoLines;
    const row = twoLines ? (this.address >= LINE2_BASE ? 1 : 0) : Math.floor(this.address / LINE_LENGTH);
    const offset = twoLines ? this.address & (LINE2_BASE - 1) : this.address % LINE_LENGTH;
    const col = ((offset - this.shift) % LINE_LENGTH + LINE_LENGTH) % LINE_LENGTH;
    const visible = !this.inCgram && this.displayOn && col < VISIBLE_COLUMNS;
    return {row: Math.min(row, VISIBLE_ROWS - 1), col, on: visible && this.cursorOn, blink: visible && this.blinkOn};
  }

  /** Query. True while the last instruction is still executing. */
  busy(cycle) {
    return cycle < this.busyUntil;
  }
}
