/**
 * STK500v1 uploader for Uno-class boards (the Optiboot / classic Uno bootloader), over any byte link.
 *
 * A "link" is `{write(bytes: Uint8Array): Promise<void>, read(count: number, timeoutMs: number): Promise<Uint8Array>}`;
 * `read` rejects on timeout. `webSerialLink(port)` makes one from a Web Serial port; tests use a software bootloader.
 * Upload flow: reset the board into its bootloader (DTR pulse), sync, check the chip signature, write 128-byte pages, read
 * them back to verify, leave programming mode (the new sketch starts).
 */

const STK = {GET_SYNC: 0x30, SET_DEVICE: 0x42, SET_DEVICE_EXT: 0x45, ENTER_PROGMODE: 0x50, LEAVE_PROGMODE: 0x51, LOAD_ADDRESS: 0x55, PROG_PAGE: 0x64, READ_PAGE: 0x74, READ_SIGN: 0x75,
  INSYNC: 0x14, OK: 0x10, CRC_EOP: 0x20, FLASH: 0x46};
/** ATmega328P: signature and flash page size (bytes). */
export const ATMEGA328P = {signature: [0x1e, 0x95, 0x0f], pageBytes: 128, flashBytes: 32768};
/** Upload speed of the Uno's bootloader (baud). Nano boards with the old bootloader use 57600. */
export const UPLOAD_BAUD = 115200;
const RESET_LOW_MS = 250, RESET_SETTLE_MS = 50;  // how long DTR is held for the auto-reset capacitor to fire, and the wait for the bootloader to start
const SYNC_ATTEMPTS = 10, SYNC_TIMEOUT_MS = 150;
const REPLY_TIMEOUT_MS = 1000;
/** avrdude's device parameter block for the ATmega328P; the bootloader only needs to receive 20 bytes after the opcode. */
const DEVICE_PARAMS = [0x86, 0x00, 0x00, 0x01, 0x01, 0x01, 0x01, 0x03, 0xff, 0xff, 0xff, 0xff, 0x00, 0x80, 0x04, 0x00, 0x00, 0x00, 0x80, 0x00];
const DEVICE_EXT_PARAMS = [0x05, 0x04, 0xd7, 0xc2, 0x00];

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

/**
 * Pure function. Parses Intel HEX text into a flash image.
 *
 * @param {string} hex
 * @returns {{bytes: Uint8Array, length: number}} `bytes` is the image from address 0; `length` is the highest used address + 1
 *
 * @example hexToImage(":020000000102FB\n:00000001FF\n").length // 2
 * @example hexToImage(":020000000102FB\n:00000001FF\n").bytes[1] // 2
 */
export function hexToImage(hex) {
  const bytes = new Uint8Array(ATMEGA328P.flashBytes).fill(0xff);
  let length = 0, base = 0;
  for (const raw of hex.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    if (line[0] !== ":") throw new Error(`HEX line does not start with ":": ${line}`);
    const record = line.slice(1).match(/../g).map(pair => parseInt(pair, 16));
    const [count, high, low, type] = record;
    if (record.length !== count + 5 || record.reduce((sum, byte) => (sum + byte) & 0xff, 0) !== 0) throw new Error(`Bad HEX record (length or checksum): ${line}`);
    if (type === 0x00) {
      const address = base + (high << 8 | low);
      if (address + count > bytes.length) throw new Error(`HEX data at ${address} does not fit the ${bytes.length}-byte flash`);
      bytes.set(record.slice(4, 4 + count), address);
      length = Math.max(length, address + count);
    } else if (type === 0x04) base = (record[4] << 8 | record[5]) << 16;
    else if (type === 0x01) break;
  }
  return {bytes, length};
}

/**
 * Command. Sends one STK500 command and checks the reply is INSYNC + payload + OK. Resolves with the payload.
 *
 * @param {object} link
 * @param {number[]} command - opcode and arguments (CRC_EOP is appended)
 * @param {number} payloadLength - bytes between INSYNC and OK
 * @param {number} [timeoutMs]
 * @returns {Promise<Uint8Array>}
 */
async function exchange(link, command, payloadLength = 0, timeoutMs = REPLY_TIMEOUT_MS) {
  await link.write(Uint8Array.from([...command, STK.CRC_EOP]));
  const reply = await link.read(payloadLength + 2, timeoutMs);
  if (reply[0] !== STK.INSYNC || reply[reply.length - 1] !== STK.OK) {
    throw new Error(`The board answered 0x${[...reply].map(b => b.toString(16)).join(" 0x")} to command 0x${command[0].toString(16)} (expected 0x14 ... 0x10)`);
  }
  return reply.slice(1, reply.length - 1);
}

/** Command. Tries to sync with the bootloader; resolves when it answers. Throws after SYNC_ATTEMPTS failures. */
async function sync(link, drain) {
  for (let attempt = 0; attempt < SYNC_ATTEMPTS; attempt++) {
    await drain();
    try {
      await exchange(link, [STK.GET_SYNC], 0, SYNC_TIMEOUT_MS);
      return;
    } catch (error) {
      if (attempt === SYNC_ATTEMPTS - 1) throw new Error(`The board did not answer the bootloader handshake (${SYNC_ATTEMPTS} tries). Is it an Uno-compatible board with the standard bootloader, and is the right port selected? (${error.message})`);
    }
  }
}

/**
 * Command. Uploads a HEX to a board in its bootloader.
 *
 * @param {object} link - see the file header
 * @param {string} hex - Intel HEX text
 * @param {{reset?: () => Promise<void>, drain?: () => Promise<void>, onProgress?: (info: {phase: string, done: number, total: number}) => void}} [hooks]
 *   reset: resets the board into the bootloader (DTR pulse); drain: discards unread input; onProgress: called per page
 * @returns {Promise<{bytes: number, pages: number}>}
 */
export async function uploadHex(link, hex, {reset = async () => {}, drain = async () => {}, onProgress = () => {}} = {}) {
  const {bytes, length} = hexToImage(hex);
  const pages = Math.ceil(length / ATMEGA328P.pageBytes);
  await reset();
  await sync(link, drain);
  await exchange(link, [STK.SET_DEVICE, ...DEVICE_PARAMS]);
  await exchange(link, [STK.SET_DEVICE_EXT, ...DEVICE_EXT_PARAMS]);
  await exchange(link, [STK.ENTER_PROGMODE]);
  const signature = await exchange(link, [STK.READ_SIGN], 3);
  if (signature.join() !== ATMEGA328P.signature.join()) {
    throw new Error(`This is not an ATmega328P: its signature is ${[...signature].map(b => b.toString(16).padStart(2, "0")).join(" ")} (expected ${ATMEGA328P.signature.map(b => b.toString(16)).join(" ")}).`);
  }
  const page = index => bytes.slice(index * ATMEGA328P.pageBytes, (index + 1) * ATMEGA328P.pageBytes);
  const address = index => [index * ATMEGA328P.pageBytes / 2 & 0xff, (index * ATMEGA328P.pageBytes / 2) >> 8];  // word address, low byte first
  for (let i = 0; i < pages; i++) {
    await exchange(link, [STK.LOAD_ADDRESS, ...address(i)]);
    await exchange(link, [STK.PROG_PAGE, ATMEGA328P.pageBytes >> 8, ATMEGA328P.pageBytes & 0xff, STK.FLASH, ...page(i)]);
    onProgress({phase: "Writing", done: i + 1, total: pages});
  }
  for (let i = 0; i < pages; i++) {
    await exchange(link, [STK.LOAD_ADDRESS, ...address(i)]);
    const back = await exchange(link, [STK.READ_PAGE, ATMEGA328P.pageBytes >> 8, ATMEGA328P.pageBytes & 0xff, STK.FLASH], ATMEGA328P.pageBytes);
    const want = page(i);
    const bad = back.findIndex((byte, k) => byte !== want[k]);
    if (bad >= 0) throw new Error(`Verification failed in page ${i} at byte ${bad}: wrote 0x${want[bad].toString(16)}, read 0x${back[bad].toString(16)}.`);
    onProgress({phase: "Verifying", done: i + 1, total: pages});
  }
  await exchange(link, [STK.LEAVE_PROGMODE]);
  return {bytes: length, pages};
}

/** Query. Whether Web Serial exists here (Chrome or Edge, secure context: https or localhost). */
export const hasWebSerial = () => "serial" in navigator;

/**
 * Command. Asks the user to pick a serial port (must run from a click), opens it and uploads the HEX.
 *
 * @param {string} hex
 * @param {{baudRate?: number, onProgress?: Function}} [options]
 * @returns {Promise<{bytes: number, pages: number}>}
 */
export async function uploadViaWebSerial(hex, {baudRate = UPLOAD_BAUD, onProgress} = {}) {
  const port = await navigator.serial.requestPort();
  await port.open({baudRate});
  const writer = port.writable.getWriter();
  const reader = port.readable.getReader();
  let queue = new Uint8Array(0);
  let closed = false;
  (async () => {
    while (!closed) {
      const {value, done} = await reader.read();
      if (done) break;
      queue = Uint8Array.from([...queue, ...value]);
    }
  })();
  const link = {
    write: bytes => writer.write(bytes),
    async read(count, timeoutMs) {
      const deadline = performance.now() + timeoutMs;
      while (queue.length < count) {
        if (performance.now() > deadline) throw new Error(`Timed out: ${queue.length} of ${count} bytes arrived`);
        await sleep(1);
      }
      const out = queue.slice(0, count);
      queue = queue.slice(count);
      return out;
    },
  };
  try {
    return await uploadHex(link, hex, {
      onProgress,
      drain: async () => { queue = new Uint8Array(0); },
      reset: async () => {
        await port.setSignals({dataTerminalReady: false, requestToSend: false});
        await sleep(RESET_LOW_MS);
        await port.setSignals({dataTerminalReady: true, requestToSend: true});
        await sleep(RESET_SETTLE_MS);
      },
    });
  } finally {
    closed = true;
    await reader.cancel();
    reader.releaseLock();
    writer.releaseLock();
    await port.close();
  }
}
