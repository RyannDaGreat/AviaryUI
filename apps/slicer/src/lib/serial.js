/**
 * Experimental: sending G-code to a printer over Web Serial (Chromium, secure context only).
 * Protocol: one line at a time; the next line goes out when the printer answers "ok" (Marlin, Klipper and RepRap all do).
 */

export const BAUD_RATES = [115200, 250000, 57600, 230400, 500000];
const BOOT_WAIT_MS = 2000;  // many boards reset when the port opens; commands sent during the reboot are lost
const LINE_ENDING = "\n";

/** Query. Why Web Serial is unavailable ("" when it is available): plain http pages and some browsers do not offer it. */
export function serialUnavailableReason() {
  if (!window.isSecureContext) return "Web Serial needs a secure context (https or localhost). This page was opened over plain http, so the browser hides it. Export the G-code and print from a card or your printer software instead.";
  if (!("serial" in navigator)) return "This browser has no Web Serial. Use a Chromium-based browser (Chrome, Edge), or export the G-code.";
  return "";
}

/**
 * Pure function. The G-code lines worth sending: comments and blank lines removed.
 * @example sendableLines("G28 ; home\n\n;note\nM104 S200") // ["G28", "M104 S200"]
 */
export const sendableLines = text => text.split("\n").map(line => line.split(";")[0].trim()).filter(Boolean);

export class PrinterLink {
  /**
   * Command. Asks the user for a serial port and opens it.
   * @param {number} baud
   */
  async connect(baud) {
    this.port = await navigator.serial.requestPort();
    await this.port.open({baudRate: baud});
    this.writer = this.port.writable.getWriter();
    this.lines = this.#readLines();
    await new Promise(resolve => setTimeout(resolve, BOOT_WAIT_MS));
  }

  async *#readLines() {
    const reader = this.port.readable.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = "";
    try {
      for (;;) {
        const {value, done} = await reader.read();
        if (done) return;
        buffer += value;
        let at;
        while ((at = buffer.indexOf("\n")) >= 0) { yield buffer.slice(0, at).trim(); buffer = buffer.slice(at + 1); }
      }
    } finally {
      reader.releaseLock();
    }
  }

  /** Command. Sends one line and waits for the printer's "ok"; throws on an "Error" reply. */
  async sendLine(line) {
    await this.writer.write(new TextEncoder().encode(line + LINE_ENDING));
    for (;;) {
      const {value, done} = await this.lines.next();
      if (done) throw new Error("The printer closed the connection");
      if (/^ok\b/i.test(value)) return;
      if (/^error/i.test(value)) throw new Error(`Printer: ${value}`);
    }
  }

  /**
   * Command. Streams G-code to the printer.
   * @param {string} gcode
   * @param {(done: number, total: number) => void} onProgress
   * @param {{cancelled: boolean}} control set cancelled = true to stop after the current line
   */
  async stream(gcode, onProgress, control) {
    const lines = sendableLines(gcode);
    for (let i = 0; i < lines.length && !control.cancelled; i++) {
      await this.sendLine(lines[i]);
      onProgress(i + 1, lines.length);
    }
    if (control.cancelled) await this.sendLine("M104 S0").catch(error => console.error("could not turn the heater off after cancel", error));
  }

  /** Command. Closes the port. */
  async disconnect() {
    this.writer?.releaseLock();
    await this.port?.close();
  }
}
