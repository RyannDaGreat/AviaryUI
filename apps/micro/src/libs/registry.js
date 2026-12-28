/**
 * Registry of the libraries bundled with the compiler. A sketch that includes one of a library's `headers` gets
 * its `includeDirs` on the include path and its `objects` linked in (see compiler/includes.js, compiler/builder.js).
 *
 * Entry shape: {id, name, version, description, headers, kind, includeDirs, objects, api, examples}
 *   kind: 'precompiled' (headers + objects from the board package) or 'header-only' (our own source in src/libs/<id>/src)
 *   includeDirs / objects: absolute paths inside the toolchain pack (scripts/pack-toolchain.mjs)
 *   api: [{name, signature, doc}] one-line reference for the editor
 *   examples: [{id, name, description, files: [{name, text}]}] sketches that compile as they are
 */
import { SERVO_EXAMPLES } from './Servo/examples.js';
import { WIRE_EXAMPLES } from './Wire/examples.js';
import { SPI_EXAMPLES } from './SPI/examples.js';
import { EEPROM_EXAMPLES } from './EEPROM/examples.js';
import { LIQUIDCRYSTAL_EXAMPLES } from './LiquidCrystal/examples.js';
import { NEOPIXEL_EXAMPLES } from './Adafruit_NeoPixel/examples.js';

/** Version label of libraries whose objects come precompiled from the board package. */
const BUNDLED = 'bundled';
const OWN_VERSION = '1.0.0';

/**
 * Pure function. Shorthand for one API entry.
 *
 * @param {string} name
 * @param {string} signature
 * @param {string} doc
 * @returns {{name:string, signature:string, doc:string}}
 *
 * @example fn('attach', 'uint8_t attach(int pin)', 'Starts driving a servo on a pin.') // {name: 'attach', signature: '...', doc: '...'}
 */
const fn = (name, signature, doc) => ({ name, signature, doc });

export const REGISTRY = [
  {
    id: 'Servo',
    name: 'Servo',
    version: BUNDLED,
    description: 'Drives hobby servo motors with 50 Hz pulses on any pin (uses Timer1; up to 12 servos on an Uno-compatible board).',
    headers: ['Servo.h'],
    kind: 'precompiled',
    includeDirs: ['/libraries/Servo/src'],
    objects: ['/objects/lib_Servo.o'],
    api: [
      fn('attach', 'uint8_t attach(int pin)', 'Starts driving a servo on this pin; returns the channel number.'),
      fn('attach', 'uint8_t attach(int pin, int min, int max)', 'Like attach(pin) with custom pulse widths in microseconds for 0 and 180 degrees.'),
      fn('detach', 'void detach()', 'Stops sending pulses to the servo.'),
      fn('write', 'void write(int value)', 'Moves to an angle (0-180); values of 200 and more are taken as microseconds.'),
      fn('writeMicroseconds', 'void writeMicroseconds(int us)', 'Sets the pulse width in microseconds (about 1000 to 2000).'),
      fn('read', 'int read()', 'Returns the last angle that was written (0-180).'),
      fn('readMicroseconds', 'int readMicroseconds()', 'Returns the last pulse width that was written, in microseconds.'),
      fn('attached', 'bool attached()', 'True when this servo object is attached to a pin.'),
    ],
    examples: SERVO_EXAMPLES,
  },
  {
    id: 'Wire',
    name: 'Wire',
    version: BUNDLED,
    description: 'I2C (two-wire) bus master and slave on A4 (SDA) and A5 (SCL).',
    headers: ['Wire.h'],
    kind: 'precompiled',
    includeDirs: ['/arduino/libraries/Wire/src', '/arduino/libraries/Wire/src/utility'],
    objects: ['/objects/lib_Wire.o', '/objects/lib_twi.o'],
    api: [
      fn('begin', 'void begin()', 'Joins the bus as master.'),
      fn('begin', 'void begin(uint8_t address)', 'Joins the bus as a slave with a 7-bit address.'),
      fn('setClock', 'void setClock(uint32_t hz)', 'Sets the bus clock, for example 400000 for fast mode.'),
      fn('beginTransmission', 'void beginTransmission(uint8_t address)', 'Starts queueing bytes for the device at this 7-bit address.'),
      fn('write', 'size_t write(uint8_t value)', 'Queues one byte (or answers a master when called in an onRequest handler).'),
      fn('endTransmission', 'uint8_t endTransmission(bool stop = true)', 'Sends the queued bytes; returns 0 on success, 2 = no answer to the address, 3 = no answer to data.'),
      fn('requestFrom', 'uint8_t requestFrom(uint8_t address, uint8_t count)', 'Reads count bytes from a device; returns how many arrived.'),
      fn('available', 'int available()', 'Number of received bytes left to read.'),
      fn('read', 'int read()', 'Returns the next received byte.'),
      fn('onReceive', 'void onReceive(void (*handler)(int))', 'Slave: handler called when the master has sent data.'),
      fn('onRequest', 'void onRequest(void (*handler)())', 'Slave: handler called when the master asks for data.'),
    ],
    examples: WIRE_EXAMPLES,
  },
  {
    id: 'SPI',
    name: 'SPI',
    version: BUNDLED,
    description: 'Hardware SPI master on pins 11 (MOSI), 12 (MISO) and 13 (SCK).',
    headers: ['SPI.h'],
    kind: 'precompiled',
    includeDirs: ['/arduino/libraries/SPI/src'],
    objects: ['/objects/lib_SPI.o'],
    api: [
      fn('begin', 'void begin()', 'Starts SPI as master and sets MOSI, SCK and SS as outputs.'),
      fn('end', 'void end()', 'Turns SPI off.'),
      fn('beginTransaction', 'void beginTransaction(SPISettings settings)', 'Starts a transfer sequence with the given clock, bit order and mode.'),
      fn('endTransaction', 'void endTransaction()', 'Ends the transfer sequence.'),
      fn('transfer', 'uint8_t transfer(uint8_t data)', 'Sends one byte and returns the byte received at the same time.'),
      fn('transfer16', 'uint16_t transfer16(uint16_t data)', 'Sends two bytes and returns the two bytes received.'),
      fn('transfer', 'void transfer(void *buffer, size_t count)', 'Sends count bytes from the buffer and replaces them with the bytes received.'),
      fn('SPISettings', 'SPISettings(uint32_t clock, uint8_t bitOrder, uint8_t dataMode)', 'Settings for beginTransaction(): clock in Hz, MSBFIRST or LSBFIRST, SPI_MODE0 to SPI_MODE3.'),
      fn('setClockDivider', 'void setClockDivider(uint8_t divider)', 'Old style clock setting, for example SPI_CLOCK_DIV16.'),
    ],
    examples: SPI_EXAMPLES,
  },
  {
    id: 'EEPROM',
    name: 'EEPROM',
    version: OWN_VERSION,
    description: 'Reads and writes the 1 KiB of non-volatile memory inside the chip, as bytes or whole variables.',
    headers: ['EEPROM.h'],
    kind: 'header-only',
    includeDirs: ['/libraries/EEPROM/src'],
    objects: [],
    api: [
      fn('read', 'uint8_t read(int address)', 'Returns the byte at an address (an erased cell reads 255).'),
      fn('write', 'void write(int address, uint8_t value)', 'Stores a byte (takes about 3.4 ms).'),
      fn('update', 'void update(int address, uint8_t value)', 'Stores a byte only if it differs from what is there; saves wear.'),
      fn('get', 'T &get(int address, T &variable)', 'Reads sizeof(T) bytes into a variable of any type.'),
      fn('put', 'const T &put(int address, const T &variable)', 'Writes a variable of any type, changing only bytes that differ.'),
      fn('length', 'uint16_t length()', 'Size of the EEPROM in bytes (1024).'),
      fn('operator[]', 'EERef operator[](int address)', 'EEPROM[address] reads or assigns a byte like an array element.'),
    ],
    examples: EEPROM_EXAMPLES,
  },
  {
    id: 'LiquidCrystal',
    name: 'LiquidCrystal',
    version: OWN_VERSION,
    description: 'Text on HD44780 character LCDs (16x2, 20x4, ...) wired to digital pins in 4-bit or 8-bit mode.',
    headers: ['LiquidCrystal.h'],
    kind: 'header-only',
    includeDirs: ['/libraries/LiquidCrystal/src'],
    objects: [],
    api: [
      fn('LiquidCrystal', 'LiquidCrystal(rs, enable, d4, d5, d6, d7)', 'Creates the display object for 4-bit wiring (RW tied to ground).'),
      fn('LiquidCrystal', 'LiquidCrystal(rs, rw, enable, d4, d5, d6, d7)', 'Same with a RW pin.'),
      fn('LiquidCrystal', 'LiquidCrystal(rs, enable, d0, d1, d2, d3, d4, d5, d6, d7)', 'Creates the display object for 8-bit wiring (a RW form exists too).'),
      fn('begin', 'void begin(uint8_t cols, uint8_t rows)', 'Initialises the display (takes about 55 ms); call once in setup().'),
      fn('clear', 'void clear()', 'Clears the screen and moves the cursor to the top left.'),
      fn('home', 'void home()', 'Moves the cursor to the top left without clearing.'),
      fn('setCursor', 'void setCursor(uint8_t col, uint8_t row)', 'Moves the cursor; the next character appears there.'),
      fn('print', 'size_t print(value)', 'Prints text or numbers at the cursor (all Serial.print forms work).'),
      fn('write', 'size_t write(uint8_t character)', 'Writes one character code, for example a custom character 0-7.'),
      fn('createChar', 'void createChar(uint8_t slot, const uint8_t glyph[8])', 'Defines custom character 0-7 from 8 row bytes of 5 pixels.'),
      fn('display', 'void display()', 'Turns the display on (text stays in memory while off).'),
      fn('noDisplay', 'void noDisplay()', 'Turns the display off.'),
      fn('cursor', 'void cursor()', 'Shows an underline cursor.'),
      fn('noCursor', 'void noCursor()', 'Hides the underline cursor.'),
      fn('blink', 'void blink()', 'Makes the cursor position blink as a block.'),
      fn('noBlink', 'void noBlink()', 'Stops the blinking block.'),
      fn('scrollDisplayLeft', 'void scrollDisplayLeft()', 'Shifts everything on the screen one column left.'),
      fn('scrollDisplayRight', 'void scrollDisplayRight()', 'Shifts everything on the screen one column right.'),
      fn('autoscroll', 'void autoscroll()', 'Shifts the display as characters are written, so the cursor stays put.'),
      fn('noAutoscroll', 'void noAutoscroll()', 'Turns autoscroll off.'),
      fn('leftToRight', 'void leftToRight()', 'Text written from now on flows left to right.'),
      fn('rightToLeft', 'void rightToLeft()', 'Text written from now on flows right to left.'),
    ],
    examples: LIQUIDCRYSTAL_EXAMPLES,
  },
  {
    id: 'Adafruit_NeoPixel',
    name: 'Adafruit_NeoPixel',
    version: OWN_VERSION,
    description: 'Addressable RGB LED strips and rings (WS2812 and compatible) driven by one data pin at 800 kHz.',
    headers: ['Adafruit_NeoPixel.h'],
    kind: 'header-only',
    includeDirs: ['/libraries/Adafruit_NeoPixel/src'],
    objects: [],
    api: [
      fn('Adafruit_NeoPixel', 'Adafruit_NeoPixel(uint16_t count, int16_t pin, neoPixelType type = NEO_GRB + NEO_KHZ800)', 'Creates a strip of count pixels on a data pin; type = colour order (NEO_GRB, NEO_RGB, NEO_RGBW ...) plus speed.'),
      fn('begin', 'void begin()', 'Prepares the data pin; call once in setup().'),
      fn('show', 'void show()', 'Sends all pixel colours to the LEDs (interrupts are off for about 30 us per pixel).'),
      fn('setPixelColor', 'void setPixelColor(uint16_t n, uint8_t r, uint8_t g, uint8_t b)', 'Sets pixel n (counting from 0) to a colour; takes effect after show().'),
      fn('setPixelColor', 'void setPixelColor(uint16_t n, uint32_t color)', 'Sets pixel n to a packed colour such as Color(r, g, b).'),
      fn('fill', 'void fill(uint32_t color = 0, uint16_t first = 0, uint16_t count = 0)', 'Sets a run of pixels to one colour (count 0 = to the end).'),
      fn('clear', 'void clear()', 'Sets every pixel to black.'),
      fn('setBrightness', 'void setBrightness(uint8_t brightness)', 'Scales all colours, 0 (off) to 255 (full).'),
      fn('numPixels', 'uint16_t numPixels()', 'Number of pixels in the strip.'),
      fn('getPixelColor', 'uint32_t getPixelColor(uint16_t n)', 'Returns the packed colour of pixel n.'),
      fn('Color', 'static uint32_t Color(uint8_t r, uint8_t g, uint8_t b)', 'Packs red, green and blue (0-255) into one number.'),
      fn('ColorHSV', 'static uint32_t ColorHSV(uint16_t hue, uint8_t sat = 255, uint8_t val = 255)', 'Colour from hue (0-65535 around the wheel), saturation and value.'),
      fn('gamma32', 'static uint32_t gamma32(uint32_t color)', 'Applies a gamma curve so colours look even to the eye.'),
      fn('sine8', 'static uint8_t sine8(uint8_t x)', 'One sine period: 0-255 in, 0-255 out (128 at 0).'),
    ],
    examples: NEOPIXEL_EXAMPLES,
  },
];
