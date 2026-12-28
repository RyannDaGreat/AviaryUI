# Penguin Micro

A microcontroller IDE for Uno-compatible boards (ATmega328P, 16 MHz) that runs in the browser with no server.
Write a sketch, build it with a real AVR compiler (WebAssembly), run the machine code in an emulated chip, wire
parts on a virtual breadboard, watch the Serial Monitor and Plotter, and flash a real board over Web Serial.

Dev: `npm install && npm run dev` (port 49290). Build: `npm run build` writes `../../docs/micro/` (relative paths, works from any subfolder).
Re-pack the toolchain after editing `scripts/native` or a header in `src/libs`: `npm run pack`.

## What is in it

- **Editor**: CodeMirror 6, C/C++ highlighting, completion for the core API (184 entries), bundled library members (`servo.`, `lcd.`, `Wire.`), `#include` headers and words from the file; inline errors; tabs for multi-file sketches (`.ino`, `.cpp`, `.h`).
- **Build**: avr-gcc compiled to WebAssembly, running in a Worker. Preprocess, compile each tab, assemble, link, make Intel HEX. First build loads about 5.9 MB (gzip) once; after that a build takes about 100 ms. The compile is real: bad code gives the compiler's own errors on the right line.
- **Simulator**: avr8js emulates the chip (timers, PWM, ADC, serial, I2C, SPI, EEPROM, pin-change and external interrupts) at 16 MHz, 0.1x to 64x. A circuit solver gives LED currents, resistor dividers and wiring warnings (LED without resistor, shorts, unpowered parts).
- **Parts**: LED (6 colours), RGB LED, resistor, push button, potentiometer, buzzer (real sound, WebAudio), 7-segment digit, 16x2 LCD (HD44780 decoder, custom characters), servo, NeoPixel strip, TMP36 temperature sensor, HC-SR04 ultrasonic sensor. Drag from the palette, drag from any hole or pin to run a wire, click a part to change its settings. Pan and zoom with the SvelteLib PanZoom, with a mini map.
- **Serial Monitor** (send, baud, line ending; a baud that differs from the sketch shows garbage, as on a real board) and **Serial Plotter** (`value`, `a,b` or `name:value` lines).
- **Libraries**: Servo, Wire, SPI, EEPROM, LiquidCrystal, Adafruit_NeoPixel, each with its functions and runnable examples. `attachInterrupt` and `<avr/eeprom.h>` work.
- **Demos** (10): Blink, Traffic light (with a button), Servo knob, Rainbow strip, LCD thermometer, Simon says (buzzer), Seven-segment counter, Distance meter (plotter), RGB mood light, Serial echo.
- **Files**: save or open a sketch tab, a whole project (code plus wiring, `.pmicro.json`), export HEX. Uses the File System Access API where it exists, and a download or file chooser everywhere else (works over plain http).
- **Upload**: STK500v1 (Optiboot) over Web Serial with a DTR reset. Needs Chrome or Edge on https or localhost. The dialog says so.

## Keys

| Key | Action |
|---|---|
| Ctrl+Enter | Build and run |
| Ctrl+Shift+Enter | Verify (build only) |
| Ctrl+U | Upload |
| Ctrl+S / Ctrl+Shift+S | Save sketch tab / save project |
| Ctrl+O | Open |
| Space | Pause or resume (board focused) |
| R | Rotate selected part |
| Delete | Delete selected part or wire |
| Ctrl+Z / Ctrl+Y | Undo / redo circuit edits (text in the editor) |
| Escape | Stop placing a part |

## URL parameters (for checks)

`theme=light|dark`, `family=nocturne|whiteboard|graphite|tide|sandstone`, `demo=<id>|none`, `run=0`, `select=<part id>`,
`console=problems|output|circuit`, `serial=monitor|plotter`, `dialog=demos|libraries|upload|help`.

## Known gaps

- Upload is tested only against a software model of the bootloader (flash, verify, corrupt-image detection). It has not been tried on a real board.
- Only Uno-class ATmega328P. No other boards, no `.c` or `.S` tabs, NeoPixel at 800 kHz and 16 MHz only.
- No Wi-Fi, USB HID or other libraries beyond the six bundled ones. The compiler package ships no source for more.
- Linker errors have no file or line (the build keeps no debug info).
- Prototype generation skips templates and functions inside `#if`, so declare those before use.
- The simulator can show two LEDs lit for up to 20 ms when a sketch switches one pin off and another on (the circuit is re-solved every 20 ms of chip time).

## Deviations from the Aviary kit (each with its reason)

- **Vertical parts palette** left of the board: a column of square icon buttons, joined with single strokes. The kit has horizontal bars only; a palette of 12 parts needs a column beside the canvas.
- **Menu rows are half a square** (`--menu-row-height`), as the skill asks; set in `app.css`.
- **PanZoom wheel**: a mouse wheel and ctrl+wheel zoom, a trackpad scroll pans. The SvelteLib original always pans on scroll, which makes a mouse wheel useless for zooming a board.
- **MiniMap** restyled with theme tokens and draws part rectangles.
- **Inspector bar** holds range controls (`.bar-slider`) sized in whole squares.
- **Container query** in `App.svelte` hides the status readout and the wire colour when a pane is narrow. Container queries cannot read tokens, so the widths are rem.
- No kit file was changed.
