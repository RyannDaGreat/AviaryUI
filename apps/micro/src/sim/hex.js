import {FLASH_BYTES} from "./constants.js";

/** Intel HEX record types. */
const RECORD_DATA = 0x00;
const RECORD_EOF = 0x01;
const RECORD_EXT_SEGMENT = 0x02;
const RECORD_START_SEGMENT = 0x03;
const RECORD_EXT_LINEAR = 0x04;
const RECORD_START_LINEAR = 0x05;
/** An erased flash byte reads 0xFF. */
const ERASED_FLASH_BYTE = 0xff;
/** Bytes of a record without its data: length, address (2), type, checksum. */
const RECORD_OVERHEAD_BYTES = 5;
const SEGMENT_SHIFT_BITS = 4;
const LINEAR_SHIFT_BITS = 16;

/**
 * Pure function. Decodes the two-digit hex pairs of a string into bytes. Throws on odd length or non-hex characters.
 *
 * @param {string} hex - for example "0A1B"
 * @param {number} lineNumber - for the error message
 * @returns {number[]}
 *
 * @example hexToBytes("0A1B", 1) // [10, 27]
 */
function hexToBytes(hex, lineNumber) {
  if (hex.length % 2 !== 0 || !/^[0-9a-fA-F]*$/.test(hex)) throw new Error(`HEX line ${lineNumber}: not a hex string`);
  const bytes = [];
  for (let i = 0; i < hex.length; i += 2) bytes.push(parseInt(hex.slice(i, i + 2), 16));
  return bytes;
}

/**
 * Pure function. Parses Intel HEX text into a flash image.
 *
 * Checks every record: start colon, hex digits, length field, checksum, type. Throws with the line number on any
 * problem, on an address beyond the flash, and on a missing end-of-file record. Unwritten flash reads 0xFF.
 *
 * @param {string} text - the .hex file contents
 * @param {number} [flashBytes] - size of the flash image
 * @returns {{bytes: Uint8Array, usedBytes: number}} `bytes` is (flashBytes) uint8; `usedBytes` is one past the highest byte written
 *
 * @example
 * parseIntelHex(":0400000001020304F2\n:00000001FF\n").bytes.slice(0, 5) // Uint8Array [1, 2, 3, 4, 255]
 * @example
 * parseIntelHex(":0400000001020304F3\n:00000001FF") // throws "HEX line 1: bad checksum"
 */
export function parseIntelHex(text, flashBytes = FLASH_BYTES) {
  const bytes = new Uint8Array(flashBytes).fill(ERASED_FLASH_BYTE);
  let usedBytes = 0, baseAddress = 0, sawEof = false;
  text.split(/\r?\n/).forEach((rawLine, index) => {
    const line = rawLine.trim();
    const lineNumber = index + 1;
    if (!line) return;
    if (sawEof) throw new Error(`HEX line ${lineNumber}: data after the end-of-file record`);
    if (line[0] !== ":") throw new Error(`HEX line ${lineNumber}: a record must start with ":"`);
    const record = hexToBytes(line.slice(1), lineNumber);
    if (record.length < RECORD_OVERHEAD_BYTES) throw new Error(`HEX line ${lineNumber}: record too short`);
    const [length, addressHigh, addressLow, type] = record;
    if (record.length !== length + RECORD_OVERHEAD_BYTES) throw new Error(`HEX line ${lineNumber}: length field says ${length} data bytes, record has ${record.length - RECORD_OVERHEAD_BYTES}`);
    if (record.reduce((sum, b) => sum + b, 0) % 256 !== 0) throw new Error(`HEX line ${lineNumber}: bad checksum`);
    const data = record.slice(4, 4 + length);
    if (type === RECORD_DATA) {
      const address = baseAddress + ((addressHigh << 8) | addressLow);
      if (address + length > flashBytes) throw new Error(`HEX line ${lineNumber}: address 0x${(address + length).toString(16)} is past the ${flashBytes} byte flash`);
      bytes.set(data, address);
      usedBytes = Math.max(usedBytes, address + length);
    } else if (type === RECORD_EOF) sawEof = true;
    else if (type === RECORD_EXT_SEGMENT) baseAddress = ((data[0] << 8) | data[1]) << SEGMENT_SHIFT_BITS;
    else if (type === RECORD_EXT_LINEAR) baseAddress = ((data[0] << 8) | data[1]) * 2 ** LINEAR_SHIFT_BITS;
    else if (type === RECORD_START_SEGMENT || type === RECORD_START_LINEAR) return; // entry point: the AVR starts at 0
    else throw new Error(`HEX line ${lineNumber}: unknown record type ${type}`);
  });
  if (!sawEof) throw new Error("HEX: missing end-of-file record");
  return {bytes, usedBytes};
}

/**
 * Pure function. Encodes bytes as Intel HEX text (16 data bytes per record), the inverse of `parseIntelHex`.
 *
 * @param {Uint8Array|number[]} bytes - program bytes starting at address 0
 * @returns {string}
 *
 * @example toIntelHex([1, 2, 3, 4]) // ":0400000001020304F2\n:00000001FF\n"
 */
export function toIntelHex(bytes) {
  const BYTES_PER_RECORD = 16;
  /** Pure function. Uppercase hex text of a byte list. */
  const toHex = list => list.map(b => b.toString(16).padStart(2, "0")).join("").toUpperCase();
  /** Pure function. One Intel HEX record line with its checksum. */
  const record = (address, type, data) => {
    const body = [data.length, address >> 8, address & 0xff, type, ...data];
    const checksum = (256 - (body.reduce((sum, b) => sum + b, 0) % 256)) % 256;
    return `:${toHex([...body, checksum])}\n`;
  };
  let out = "";
  for (let address = 0; address < bytes.length; address += BYTES_PER_RECORD) {
    out += record(address, RECORD_DATA, Array.from(bytes.slice(address, address + BYTES_PER_RECORD)));
  }
  return out + record(0, RECORD_EOF, []);
}
