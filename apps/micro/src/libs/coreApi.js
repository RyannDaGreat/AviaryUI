/**
 * Reference of the core API for editor completion and hover docs.
 * Entry shape: {name, kind: 'function'|'constant'|'type'|'class'|'macro', signature, doc} with one-line plain docs.
 * Member functions are named with their object, e.g. 'Serial.begin'.
 */

/**
 * Pure function. Builds one API entry.
 *
 * @param {'function'|'constant'|'type'|'class'|'macro'} kind
 * @param {string} name
 * @param {string} signature
 * @param {string} doc
 * @returns {{name:string, kind:string, signature:string, doc:string}}
 *
 * @example entry('function', 'delay', 'void delay(unsigned long ms)', 'Pauses the sketch.') // {name: 'delay', kind: 'function', ...}
 */
const entry = (kind, name, signature, doc) => ({ name, kind, signature, doc });
const fn = (name, signature, doc) => entry('function', name, signature, doc);
const constant = (name, signature, doc) => entry('constant', name, signature, doc);
const type = (name, signature, doc) => entry('type', name, signature, doc);
const cls = (name, signature, doc) => entry('class', name, signature, doc);
const macro = (name, signature, doc) => entry('macro', name, signature, doc);

export const CORE_API = [
  // --- sketch structure
  fn('setup', 'void setup()', 'Runs once at power-up and after every reset.'),
  fn('loop', 'void loop()', 'Runs again and again after setup() finishes.'),

  // --- digital I/O
  fn('pinMode', 'void pinMode(uint8_t pin, uint8_t mode)', 'Sets a pin to INPUT, OUTPUT or INPUT_PULLUP.'),
  fn('digitalWrite', 'void digitalWrite(uint8_t pin, uint8_t value)', 'Sets an output pin HIGH (5 V) or LOW (0 V).'),
  fn('digitalRead', 'int digitalRead(uint8_t pin)', 'Reads a pin: HIGH or LOW.'),

  // --- analog I/O
  fn('analogRead', 'int analogRead(uint8_t pin)', 'Reads the voltage on A0-A5 as a number from 0 (0 V) to 1023 (5 V).'),
  fn('analogWrite', 'void analogWrite(uint8_t pin, int value)', 'Outputs PWM (0 = always off, 255 = always on) on pins 3, 5, 6, 9, 10, 11.'),
  fn('analogReference', 'void analogReference(uint8_t mode)', 'Chooses the ADC reference voltage: DEFAULT, INTERNAL (1.1 V) or EXTERNAL.'),

  // --- advanced I/O
  fn('tone', 'void tone(uint8_t pin, unsigned int frequency, unsigned long duration = 0)', 'Plays a square wave of the given frequency in Hz; duration in ms, 0 = until noTone().'),
  fn('noTone', 'void noTone(uint8_t pin)', 'Stops the tone on a pin.'),
  fn('pulseIn', 'unsigned long pulseIn(uint8_t pin, uint8_t state, unsigned long timeout = 1000000)', 'Measures how long a pin stays at HIGH or LOW, in microseconds (0 on timeout).'),
  fn('pulseInLong', 'unsigned long pulseInLong(uint8_t pin, uint8_t state, unsigned long timeout = 1000000)', 'Like pulseIn() but timed with micros(), so it keeps working while interrupts run.'),
  fn('shiftOut', 'void shiftOut(uint8_t dataPin, uint8_t clockPin, uint8_t bitOrder, uint8_t value)', 'Sends one byte bit by bit on a data pin with a clock pin (MSBFIRST or LSBFIRST).'),
  fn('shiftIn', 'uint8_t shiftIn(uint8_t dataPin, uint8_t clockPin, uint8_t bitOrder)', 'Reads one byte bit by bit from a data pin with a clock pin.'),

  // --- time
  fn('delay', 'void delay(unsigned long ms)', 'Pauses the sketch for ms milliseconds.'),
  fn('delayMicroseconds', 'void delayMicroseconds(unsigned int us)', 'Pauses for us microseconds (accurate from 3 us up to 16383 us).'),
  fn('millis', 'unsigned long millis()', 'Milliseconds since power-up; wraps around after about 49.7 days.'),
  fn('micros', 'unsigned long micros()', 'Microseconds since power-up (4 us resolution); wraps around after about 71 minutes.'),

  // --- math
  fn('min', 'min(a, b)', 'The smaller of two numbers.'),
  fn('max', 'max(a, b)', 'The larger of two numbers.'),
  fn('abs', 'abs(x)', 'Absolute value.'),
  fn('constrain', 'constrain(x, low, high)', 'Limits x to the range low..high.'),
  fn('map', 'long map(long x, long fromLow, long fromHigh, long toLow, long toHigh)', 'Re-maps a number from one range to another (integer math).'),
  fn('pow', 'double pow(double base, double exponent)', 'Raises a number to a power.'),
  fn('sqrt', 'double sqrt(double x)', 'Square root.'),
  fn('sq', 'sq(x)', 'The square of a number.'),
  fn('sin', 'double sin(double radians)', 'Sine of an angle in radians.'),
  fn('cos', 'double cos(double radians)', 'Cosine of an angle in radians.'),
  fn('tan', 'double tan(double radians)', 'Tangent of an angle in radians.'),
  fn('atan2', 'double atan2(double y, double x)', 'Angle in radians of the point (x, y).'),
  fn('exp', 'double exp(double x)', 'e raised to the power x.'),
  fn('log', 'double log(double x)', 'Natural logarithm.'),
  fn('log10', 'double log10(double x)', 'Base-10 logarithm.'),
  fn('floor', 'double floor(double x)', 'Rounds down to a whole number.'),
  fn('ceil', 'double ceil(double x)', 'Rounds up to a whole number.'),
  fn('round', 'double round(double x)', 'Rounds to the nearest whole number.'),
  fn('fabs', 'double fabs(double x)', 'Absolute value of a floating-point number.'),
  fn('fmod', 'double fmod(double x, double y)', 'Remainder of x / y for floating-point numbers.'),
  fn('radians', 'radians(deg)', 'Converts degrees to radians.'),
  fn('degrees', 'degrees(rad)', 'Converts radians to degrees.'),
  fn('isnan', 'int isnan(double x)', 'True when a floating-point value is not a number.'),

  // --- random
  fn('random', 'long random(long max)', 'Pseudo-random number from 0 up to max - 1.'),
  fn('random', 'long random(long min, long max)', 'Pseudo-random number from min up to max - 1.'),
  fn('randomSeed', 'void randomSeed(unsigned long seed)', 'Starts the random sequence at a different place (use analogRead of an open pin).'),

  // --- bits and bytes
  fn('lowByte', 'lowByte(x)', 'The lowest byte of a number.'),
  fn('highByte', 'highByte(x)', 'The second lowest byte of a number.'),
  fn('bitRead', 'bitRead(x, n)', 'Reads bit n (0 = lowest) of x.'),
  fn('bitWrite', 'bitWrite(x, n, value)', 'Sets bit n of x to 0 or 1.'),
  fn('bitSet', 'bitSet(x, n)', 'Sets bit n of x to 1.'),
  fn('bitClear', 'bitClear(x, n)', 'Sets bit n of x to 0.'),
  fn('bit', 'bit(n)', 'The value of bit n: 1 << n.'),
  macro('_BV', '_BV(bit)', 'Bit value: 1 << bit (used with hardware registers).'),

  // --- interrupts
  fn('attachInterrupt', 'void attachInterrupt(uint8_t interrupt, void (*handler)(void), int mode)', 'Runs handler when pin 2 or 3 changes; mode is LOW, CHANGE, RISING or FALLING.'),
  fn('detachInterrupt', 'void detachInterrupt(uint8_t interrupt)', 'Turns an external interrupt off.'),
  fn('digitalPinToInterrupt', 'digitalPinToInterrupt(pin)', 'Interrupt number of a pin: pin 2 is 0, pin 3 is 1.'),
  fn('interrupts', 'void interrupts()', 'Allows interrupts again.'),
  fn('noInterrupts', 'void noInterrupts()', 'Blocks all interrupts (millis() and Serial pause too).'),
  fn('cli', 'void cli()', 'Clears the global interrupt flag (same as noInterrupts()).'),
  fn('sei', 'void sei()', 'Sets the global interrupt flag (same as interrupts()).'),
  macro('ISR', 'ISR(vector)', 'Defines an interrupt service routine for a vector such as TIMER1_COMPA_vect.'),

  // --- character helpers
  fn('isDigit', 'boolean isDigit(int c)', 'True for 0-9.'),
  fn('isAlpha', 'boolean isAlpha(int c)', 'True for a letter.'),
  fn('isAlphaNumeric', 'boolean isAlphaNumeric(int c)', 'True for a letter or a digit.'),
  fn('isSpace', 'boolean isSpace(int c)', 'True for a space, tab or line break.'),
  fn('isUpperCase', 'boolean isUpperCase(int c)', 'True for A-Z.'),
  fn('isLowerCase', 'boolean isLowerCase(int c)', 'True for a-z.'),
  fn('isPunct', 'boolean isPunct(int c)', 'True for punctuation such as , . ! ?'),
  fn('isHexadecimalDigit', 'boolean isHexadecimalDigit(int c)', 'True for 0-9, A-F, a-f.'),
  fn('isPrintable', 'boolean isPrintable(int c)', 'True for any character that shows up when printed, including the space.'),
  fn('isControl', 'boolean isControl(int c)', 'True for a control character such as a line break.'),
  fn('toUpperCase', 'int toUpperCase(int c)', 'Converts a letter to upper case.'),
  fn('toLowerCase', 'int toLowerCase(int c)', 'Converts a letter to lower case.'),

  // --- text and number conversion from the C library
  fn('strlen', 'size_t strlen(const char *s)', 'Number of characters before the terminating zero.'),
  fn('strcpy', 'char *strcpy(char *dest, const char *src)', 'Copies a string including its terminating zero.'),
  fn('strcmp', 'int strcmp(const char *a, const char *b)', 'Compares two strings: 0 when equal.'),
  fn('memcpy', 'void *memcpy(void *dest, const void *src, size_t n)', 'Copies n bytes.'),
  fn('memset', 'void *memset(void *dest, int value, size_t n)', 'Fills n bytes with a value.'),
  fn('sprintf', 'int sprintf(char *buffer, const char *format, ...)', 'Formats text into a buffer (%f is not supported; use dtostrf()).'),
  fn('snprintf', 'int snprintf(char *buffer, size_t size, const char *format, ...)', 'Like sprintf() but never writes more than size bytes.'),
  fn('dtostrf', 'char *dtostrf(double value, signed char width, unsigned char decimals, char *buffer)', 'Converts a float to text with a fixed number of decimals.'),
  fn('itoa', 'char *itoa(int value, char *buffer, int base)', 'Converts an integer to text in the given base.'),
  fn('atoi', 'int atoi(const char *s)', 'Converts text to an int.'),
  fn('atof', 'double atof(const char *s)', 'Converts text to a float.'),

  // --- Serial
  cls('Serial', 'HardwareSerial Serial', 'The USB / pins 0 and 1 serial port.'),
  fn('Serial.begin', 'void Serial.begin(unsigned long baud)', 'Starts the serial port at a speed such as 9600 or 115200 baud.'),
  fn('Serial.end', 'void Serial.end()', 'Stops the serial port so pins 0 and 1 are free again.'),
  fn('Serial.print', 'size_t Serial.print(value, format)', 'Prints text or a number; the optional format is DEC, HEX, OCT, BIN or the number of decimals for floats.'),
  fn('Serial.println', 'size_t Serial.println(value, format)', 'Like print() and then starts a new line.'),
  fn('Serial.write', 'size_t Serial.write(uint8_t byte)', 'Sends one raw byte (or a buffer: write(buf, len)).'),
  fn('Serial.available', 'int Serial.available()', 'Number of received bytes waiting to be read.'),
  fn('Serial.availableForWrite', 'int Serial.availableForWrite()', 'Number of bytes that can be sent without waiting.'),
  fn('Serial.read', 'int Serial.read()', 'Returns the next received byte, or -1 when there is none.'),
  fn('Serial.peek', 'int Serial.peek()', 'Returns the next received byte without removing it, or -1.'),
  fn('Serial.flush', 'void Serial.flush()', 'Waits until everything has been sent.'),
  fn('Serial.parseInt', 'long Serial.parseInt()', 'Reads the next whole number from the incoming text.'),
  fn('Serial.parseFloat', 'float Serial.parseFloat()', 'Reads the next floating-point number from the incoming text.'),
  fn('Serial.readString', 'String Serial.readString()', 'Reads characters until the timeout and returns them as a String.'),
  fn('Serial.readStringUntil', 'String Serial.readStringUntil(char terminator)', 'Reads characters until the terminator (or the timeout).'),
  fn('Serial.setTimeout', 'void Serial.setTimeout(unsigned long ms)', 'Sets how long the read and parse functions wait (default 1000 ms).'),
  fn('Serial.readBytes', 'size_t Serial.readBytes(char *buffer, size_t length)', 'Reads up to length bytes into a buffer; returns how many arrived.'),
  fn('Serial.readBytesUntil', 'size_t Serial.readBytesUntil(char terminator, char *buffer, size_t length)', 'Reads bytes until the terminator, the length or the timeout.'),
  fn('Serial.find', 'bool Serial.find(const char *target)', 'Reads until the target text is found; false on timeout.'),

  // --- String
  cls('String', 'String(value)', 'Text object that grows as needed. Uses heap memory: prefer char arrays on small boards.'),
  fn('String.length', 'unsigned int String.length()', 'Number of characters.'),
  fn('String.charAt', 'char String.charAt(unsigned int index)', 'Character at an index (0 = first).'),
  fn('String.substring', 'String String.substring(unsigned int from, unsigned int to)', 'The part from index from up to (not including) to.'),
  fn('String.indexOf', 'int String.indexOf(value)', 'Index of the first match, or -1.'),
  fn('String.toInt', 'long String.toInt()', 'Converts the text to a whole number.'),
  fn('String.toFloat', 'float String.toFloat()', 'Converts the text to a floating-point number.'),
  fn('String.toUpperCase', 'void String.toUpperCase()', 'Changes the text to upper case in place.'),
  fn('String.toLowerCase', 'void String.toLowerCase()', 'Changes the text to lower case in place.'),
  fn('String.trim', 'void String.trim()', 'Removes spaces and line breaks at both ends in place.'),
  fn('String.equals', 'unsigned char String.equals(const String &other)', 'True when both texts are identical.'),
  fn('String.startsWith', 'unsigned char String.startsWith(const String &prefix)', 'True when the text begins with the prefix.'),
  fn('String.endsWith', 'unsigned char String.endsWith(const String &suffix)', 'True when the text ends with the suffix.'),
  fn('String.replace', 'void String.replace(const String &find, const String &with)', 'Replaces every match in place.'),
  fn('String.concat', 'unsigned char String.concat(value)', 'Appends to the text (the + and += operators do the same).'),
  fn('String.c_str', 'const char *String.c_str()', 'The text as a plain C string.'),

  // --- program memory
  macro('PROGMEM', 'const T name[] PROGMEM', 'Keeps a constant table in flash memory instead of RAM; read it with pgm_read_byte() and friends.'),
  macro('F', 'F("text")', 'Keeps a string literal in flash memory: Serial.println(F("hello")) saves RAM.'),
  macro('PSTR', 'PSTR("text")', 'Keeps a string literal in flash memory and gives its address.'),
  fn('pgm_read_byte', 'uint8_t pgm_read_byte(const void *address)', 'Reads one byte from flash memory.'),
  fn('pgm_read_word', 'uint16_t pgm_read_word(const void *address)', 'Reads a 16-bit word from flash memory.'),
  fn('pgm_read_dword', 'uint32_t pgm_read_dword(const void *address)', 'Reads a 32-bit value from flash memory.'),

  // --- constants
  constant('HIGH', '#define HIGH 1', 'Logic level high (5 V).'),
  constant('LOW', '#define LOW 0', 'Logic level low (0 V).'),
  constant('INPUT', '#define INPUT 0', 'Pin mode: input.'),
  constant('OUTPUT', '#define OUTPUT 1', 'Pin mode: output.'),
  constant('INPUT_PULLUP', '#define INPUT_PULLUP 2', 'Pin mode: input with the internal pull-up resistor on.'),
  constant('LED_BUILTIN', '#define LED_BUILTIN 13', 'Pin of the on-board LED.'),
  constant('A0', '#define A0 14', 'Analog input pin A0 (digital pin 14).'),
  constant('A1', '#define A1 15', 'Analog input pin A1 (digital pin 15).'),
  constant('A2', '#define A2 16', 'Analog input pin A2 (digital pin 16).'),
  constant('A3', '#define A3 17', 'Analog input pin A3 (digital pin 17).'),
  constant('A4', '#define A4 18', 'Analog input pin A4 (digital pin 18, also SDA).'),
  constant('A5', '#define A5 19', 'Analog input pin A5 (digital pin 19, also SCL).'),
  constant('SDA', '#define SDA A4', 'I2C data pin.'),
  constant('SCL', '#define SCL A5', 'I2C clock pin.'),
  constant('SS', '#define SS 10', 'SPI chip select pin.'),
  constant('MOSI', '#define MOSI 11', 'SPI data out pin.'),
  constant('MISO', '#define MISO 12', 'SPI data in pin.'),
  constant('SCK', '#define SCK 13', 'SPI clock pin.'),
  constant('PI', '#define PI 3.1415926535897932384626433832795', 'The number pi.'),
  constant('HALF_PI', '#define HALF_PI 1.5707963267948966192313216916398', 'Pi divided by 2.'),
  constant('TWO_PI', '#define TWO_PI 6.283185307179586476925286766559', 'Pi times 2.'),
  constant('DEG_TO_RAD', '#define DEG_TO_RAD 0.017453292519943295769236907684886', 'Multiply degrees by this to get radians.'),
  constant('RAD_TO_DEG', '#define RAD_TO_DEG 57.295779513082320876798154814105', 'Multiply radians by this to get degrees.'),
  constant('EULER', '#define EULER 2.718281828459045235360287471352', 'The number e.'),
  constant('LSBFIRST', '#define LSBFIRST 0', 'Bit order: least significant bit first.'),
  constant('MSBFIRST', '#define MSBFIRST 1', 'Bit order: most significant bit first.'),
  constant('CHANGE', '#define CHANGE 1', 'Interrupt mode: any change of the pin.'),
  constant('FALLING', '#define FALLING 2', 'Interrupt mode: pin goes from HIGH to LOW.'),
  constant('RISING', '#define RISING 3', 'Interrupt mode: pin goes from LOW to HIGH.'),
  constant('DEFAULT', '#define DEFAULT 1', 'ADC reference: the 5 V supply.'),
  constant('INTERNAL', '#define INTERNAL 3', 'ADC reference: the internal 1.1 V source.'),
  constant('EXTERNAL', '#define EXTERNAL 0', 'ADC reference: the voltage on the AREF pin.'),
  constant('DEC', '#define DEC 10', 'Print format: decimal.'),
  constant('HEX', '#define HEX 16', 'Print format: hexadecimal.'),
  constant('OCT', '#define OCT 8', 'Print format: octal.'),
  constant('BIN', '#define BIN 2', 'Print format: binary.'),
  constant('true', 'true', 'Boolean value 1.'),
  constant('false', 'false', 'Boolean value 0.'),
  constant('F_CPU', '#define F_CPU 16000000L', 'CPU clock in Hz.'),
  constant('NUM_DIGITAL_PINS', '#define NUM_DIGITAL_PINS 20', 'Number of digital pins including A0-A5.'),
  constant('NUM_ANALOG_INPUTS', '#define NUM_ANALOG_INPUTS 6', 'Number of analog input pins.'),

  // --- types
  type('boolean', 'typedef bool boolean', 'true or false.'),
  type('byte', 'typedef uint8_t byte', 'Unsigned 8-bit number, 0 to 255.'),
  type('word', 'typedef unsigned int word', 'Unsigned 16-bit number, 0 to 65535.'),
  type('uint8_t', 'unsigned char', 'Unsigned 8-bit number, 0 to 255.'),
  type('int8_t', 'signed char', 'Signed 8-bit number, -128 to 127.'),
  type('uint16_t', 'unsigned int', 'Unsigned 16-bit number, 0 to 65535.'),
  type('int16_t', 'int', 'Signed 16-bit number, -32768 to 32767.'),
  type('uint32_t', 'unsigned long', 'Unsigned 32-bit number, 0 to 4294967295.'),
  type('int32_t', 'long', 'Signed 32-bit number, about -2.1 billion to 2.1 billion.'),
  type('uint64_t', 'unsigned long long', 'Unsigned 64-bit number.'),
  type('int64_t', 'long long', 'Signed 64-bit number.'),
  type('size_t', 'unsigned int', 'Unsigned 16-bit number used for sizes and counts.'),
  type('int', 'int', '16-bit signed number on this board (-32768 to 32767).'),
  type('long', 'long', '32-bit signed number.'),
  type('float', 'float', '32-bit floating-point number (about 6-7 digits); double is the same size here.'),
  type('double', 'double', 'Floating-point number; 32 bits on this board, same as float.'),
  cls('Print', 'class Print', 'Base class of everything that has print() and println().'),
  cls('Stream', 'class Stream : public Print', 'Base class of things you can read from, such as Serial.'),
  cls('HardwareSerial', 'class HardwareSerial : public Stream', 'Type of Serial.'),
];
