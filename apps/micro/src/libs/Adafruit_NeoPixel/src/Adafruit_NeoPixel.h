// Adafruit_NeoPixel.h - driver for WS2812-style addressable RGB/RGBW LEDs on a 16 MHz AVR.
// An API-compatible re-implementation written for Penguin Micro (not derived from any upstream source).
//
// show() bit-bangs the 800 kHz one-wire protocol with inline assembly: 20 CPU cycles per bit, the pin goes high at
// the start of every bit, stays high 6 cycles for a 0 bit and 13 cycles for a 1 bit, and is low for the rest.
// Interrupts are off while a frame is sent. NEO_KHZ400 is accepted for source compatibility; it is sent at 800 kHz.
#ifndef ADAFRUIT_NEOPIXEL_H
#define ADAFRUIT_NEOPIXEL_H

#include <Arduino.h>
#include <stdlib.h>
#include <string.h>

#if F_CPU != 16000000L
#error "Adafruit_NeoPixel supports 16 MHz boards only"
#endif

typedef uint16_t neoPixelType;

// Colour order encoding: bits 7..6 white offset, 5..4 red offset, 3..2 green offset, 1..0 blue offset.
// A white offset equal to the red offset means "3 bytes per pixel, no white".
#define NEO_ORDER(w, r, g, b) (((w) << 6) | ((r) << 4) | ((g) << 2) | (b))
#define NEO_RGB NEO_ORDER(0, 0, 1, 2)
#define NEO_RBG NEO_ORDER(0, 0, 2, 1)
#define NEO_GRB NEO_ORDER(1, 1, 0, 2)
#define NEO_GBR NEO_ORDER(2, 2, 0, 1)
#define NEO_BRG NEO_ORDER(1, 1, 2, 0)
#define NEO_BGR NEO_ORDER(2, 2, 1, 0)
#define NEO_WRGB NEO_ORDER(0, 1, 2, 3)
#define NEO_WRBG NEO_ORDER(0, 1, 3, 2)
#define NEO_WGRB NEO_ORDER(0, 2, 1, 3)
#define NEO_WGBR NEO_ORDER(0, 3, 1, 2)
#define NEO_WBRG NEO_ORDER(0, 2, 3, 1)
#define NEO_WBGR NEO_ORDER(0, 3, 2, 1)
#define NEO_RWGB NEO_ORDER(1, 0, 2, 3)
#define NEO_RWBG NEO_ORDER(1, 0, 3, 2)
#define NEO_GWRB NEO_ORDER(1, 2, 0, 3)
#define NEO_GWBR NEO_ORDER(1, 3, 0, 2)
#define NEO_BWRG NEO_ORDER(1, 2, 3, 0)
#define NEO_BWGR NEO_ORDER(1, 3, 2, 0)
#define NEO_RGWB NEO_ORDER(2, 0, 1, 3)
#define NEO_RBWG NEO_ORDER(2, 0, 3, 1)
#define NEO_GRWB NEO_ORDER(2, 1, 0, 3)
#define NEO_GBWR NEO_ORDER(2, 3, 0, 1)
#define NEO_BRWG NEO_ORDER(2, 1, 3, 0)
#define NEO_BGWR NEO_ORDER(2, 3, 1, 0)
#define NEO_RGBW NEO_ORDER(3, 0, 1, 2)
#define NEO_RBGW NEO_ORDER(3, 0, 2, 1)
#define NEO_GRBW NEO_ORDER(3, 1, 0, 2)
#define NEO_GBRW NEO_ORDER(3, 2, 0, 1)
#define NEO_BRGW NEO_ORDER(3, 1, 2, 0)
#define NEO_BGRW NEO_ORDER(3, 2, 1, 0)

#define NEO_KHZ800 0x0000
#define NEO_KHZ400 0x0100

// --- the bit sender: 20 cycles per bit, see the timing table in the comment at the top -------------------------------
// Cycle numbers are relative to the start of a bit. `st` takes effect on its second cycle.
//   c0   st port,hi         pin rises
//   c2   mov next,lo        |  next = hi when the data bit is 1, else lo
//   c3   sbrc byte,N        |  (sbrc + mov take 2 cycles whether or not the mov is skipped)
//   c4   mov next,hi        |
//   c5   nop
//   c6   st port,next       pin falls here for a 0 bit  -> high for 6 cycles
//   c8   10 cycles of padding (the last bit of a byte loads the next byte and counts bytes instead)
//   c13  st port,lo         pin falls here for a 1 bit  -> high for 13 cycles
//   c15  5 cycles of padding, the next bit starts at c20. The last bit of a byte ends with
//        nop, nop, breq (done?), rjmp (next byte): `brne` could not reach the loop start (7-bit range).
#define NEOPIXEL_PAD2 "rjmp .+0\n\t"
#define NEOPIXEL_BIT_HEAD(n) \
  "st %a[port], %[hi]\n\t" \
  "mov %[next], %[lo]\n\t" \
  "sbrc %[cur], " #n "\n\t" \
  "mov %[next], %[hi]\n\t" \
  "nop\n\t" \
  "st %a[port], %[next]\n\t"
#define NEOPIXEL_BIT(n) \
  NEOPIXEL_BIT_HEAD(n) NEOPIXEL_PAD2 NEOPIXEL_PAD2 "nop\n\t" \
  "st %a[port], %[lo]\n\t" \
  NEOPIXEL_PAD2 NEOPIXEL_PAD2 "nop\n\t"
#define NEOPIXEL_LAST_BIT \
  NEOPIXEL_BIT_HEAD(0) \
  "ld %[cur], %a[ptr]+\n\t" \
  "sbiw %[count], 1\n\t" \
  "nop\n\t" \
  "st %a[port], %[lo]\n\t" \
  "nop\n\t" "nop\n\t" \
  "breq 2f\n\t" \
  "rjmp 1b\n\t" \
  "2:\n\t"

class Adafruit_NeoPixel {
 public:
  Adafruit_NeoPixel(uint16_t n, int16_t pin = 6, neoPixelType type = NEO_GRB + NEO_KHZ800)
      : _pixels(0), _count(0), _bytes(0), _scale(256), _pin(pin), _port(0), _mask(0), _type(type), _bpp(3), _rOffset(1), _gOffset(0), _bOffset(2), _wOffset(1), _endTime(0) {
    updateType(type);
    updateLength(n);
    setPin(pin);
  }

  Adafruit_NeoPixel() : Adafruit_NeoPixel(0, 6, NEO_GRB + NEO_KHZ800) {}

  Adafruit_NeoPixel(const Adafruit_NeoPixel& other) : Adafruit_NeoPixel(other._count, other._pin, other._type) { copyPixelsFrom(other); }

  Adafruit_NeoPixel& operator=(const Adafruit_NeoPixel& other) {
    if (this != &other) {
      updateType(other._type);
      updateLength(other._count);
      setPin(other._pin);
      copyPixelsFrom(other);
    }
    return *this;
  }

  ~Adafruit_NeoPixel() { free(_pixels); }

  // Makes the data pin an output (low). Call once in setup().
  void begin() {
    if (_port) {
      pinMode(_pin, OUTPUT);
      digitalWrite(_pin, LOW);
    }
  }

  // Sends the pixel buffer to the LEDs (about 30 us per pixel; interrupts are off meanwhile).
  void show() {
    if (!_pixels || _bytes == 0 || !_port) return;
    while (!canShow()) {
    }
    volatile uint8_t* port = _port;
    const uint8_t* ptr = _pixels;
    uint16_t count = _bytes;
    uint8_t cur, next;
    const uint8_t sreg = SREG;
    cli();
    const uint8_t hi = *port | _mask;
    const uint8_t lo = *port & (uint8_t)~_mask;
    cur = *ptr++;
    asm volatile(
        "1:\n\t"
        NEOPIXEL_BIT(7) NEOPIXEL_BIT(6) NEOPIXEL_BIT(5) NEOPIXEL_BIT(4) NEOPIXEL_BIT(3) NEOPIXEL_BIT(2) NEOPIXEL_BIT(1)
        NEOPIXEL_LAST_BIT
        : [cur] "+r"(cur), [ptr] "+e"(ptr), [count] "+w"(count), [next] "=&r"(next)
        : [port] "e"(port), [hi] "r"(hi), [lo] "r"(lo)
        : "cc", "memory");
    SREG = sreg;
    _endTime = micros();
  }

  // Changes the data pin (call begin() afterwards).
  void setPin(int16_t pin) {
    _pin = pin;
    const bool valid = pin >= 0 && pin < NUM_DIGITAL_PINS && digitalPinToPort(pin) != NOT_A_PIN;
    _port = valid ? portOutputRegister(digitalPinToPort(pin)) : 0;
    _mask = valid ? digitalPinToBitMask(pin) : 0;
  }

  void setPixelColor(uint16_t n, uint8_t r, uint8_t g, uint8_t b) { setPixelColor(n, r, g, b, 0); }

  void setPixelColor(uint16_t n, uint8_t r, uint8_t g, uint8_t b, uint8_t w) {
    if (n >= _count) return;
    uint8_t* p = &_pixels[(uint16_t)n * _bpp];
    p[_rOffset] = scaled(r);
    p[_gOffset] = scaled(g);
    p[_bOffset] = scaled(b);
    if (_bpp == 4) p[_wOffset] = scaled(w);
  }

  // Colour packed as 0xWWRRGGBB (see Color()).
  void setPixelColor(uint16_t n, uint32_t c) { setPixelColor(n, (uint8_t)(c >> 16), (uint8_t)(c >> 8), (uint8_t)c, (uint8_t)(c >> 24)); }

  // Sets `count` pixels starting at `first` (count 0 = up to the end of the strip).
  void fill(uint32_t c = 0, uint16_t first = 0, uint16_t count = 0) {
    const uint32_t last = (uint32_t)first + count;
    const uint16_t end = (count == 0 || last > _count) ? _count : (uint16_t)last;
    for (uint16_t i = first; i < end; i++) setPixelColor(i, c);
  }

  void clear() { memset(_pixels, 0, _bytes); }

  // 0..255. Scales the colours already stored and every colour set afterwards.
  void setBrightness(uint8_t b) {
    const uint16_t newScale = (uint16_t)b + 1;
    if (newScale == _scale) return;
    for (uint16_t i = 0; i < _bytes; i++) {
      const uint32_t c = ((uint32_t)_pixels[i] * newScale) / _scale;
      _pixels[i] = c > 255 ? 255 : (uint8_t)c;
    }
    _scale = newScale;
  }

  void updateLength(uint16_t n) {
    free(_pixels);
    _pixels = (uint8_t*)malloc((uint32_t)n * _bpp + 1);  // +1: show() preloads one byte past the end
    if (_pixels) {
      _count = n;
      _bytes = n * _bpp;
      memset(_pixels, 0, _bytes + 1);
    } else {
      _count = _bytes = 0;
    }
  }

  void updateType(neoPixelType t) {
    const bool changesSize = hasWhite(t) != hasWhite(_type);
    _type = t;
    _wOffset = (t >> 6) & 3;
    _rOffset = (t >> 4) & 3;
    _gOffset = (t >> 2) & 3;
    _bOffset = t & 3;
    _bpp = hasWhite(t) ? 4 : 3;
    if (changesSize && _pixels) updateLength(_count);
  }

  // True when the LEDs have had at least 300 us to latch the previous frame.
  bool canShow() const { return (micros() - _endTime) >= 300UL; }

  uint8_t* getPixels() const { return _pixels; }
  uint8_t getBrightness() const { return _scale - 1; }
  int16_t getPin() const { return _pin; }
  uint16_t numPixels() const { return _count; }

  // Colour of pixel n as 0xWWRRGGBB, with the brightness setting taken out again.
  uint32_t getPixelColor(uint16_t n) const {
    if (n >= _count) return 0;
    const uint8_t* p = &_pixels[(uint16_t)n * _bpp];
    const uint32_t w = (_bpp == 4) ? unscaled(p[_wOffset]) : 0;
    return (w << 24) | ((uint32_t)unscaled(p[_rOffset]) << 16) | ((uint32_t)unscaled(p[_gOffset]) << 8) | unscaled(p[_bOffset]);
  }

  static uint32_t Color(uint8_t r, uint8_t g, uint8_t b) { return ((uint32_t)r << 16) | ((uint32_t)g << 8) | b; }
  static uint32_t Color(uint8_t r, uint8_t g, uint8_t b, uint8_t w) { return ((uint32_t)w << 24) | Color(r, g, b); }

  // hue 0..65535 around the colour wheel (red, yellow, green, cyan, blue, magenta), saturation and value 0..255.
  static uint32_t ColorHSV(uint16_t hue, uint8_t sat = 255, uint8_t val = 255) {
    const uint16_t wheel = ((uint32_t)hue * 1530UL) >> 16;  // 0..1529: six regions of 255 steps
    const uint8_t region = wheel / 255;
    const uint8_t pos = wheel % 255;
    uint8_t r, g, b;
    switch (region) {
      case 0: r = 255; g = pos; b = 0; break;
      case 1: r = 255 - pos; g = 255; b = 0; break;
      case 2: r = 0; g = 255; b = pos; break;
      case 3: r = 0; g = 255 - pos; b = 255; break;
      case 4: r = pos; g = 0; b = 255; break;
      default: r = 255; g = 0; b = 255 - pos; break;
    }
    const uint16_t whiteMix = (uint16_t)(255 - sat) + 1;  // 1 (full saturation) .. 256 (pure white)
    const uint16_t valueScale = (uint16_t)val + 1;
    r = (uint8_t)(((uint16_t)(r + (((uint16_t)(255 - r) * whiteMix) >> 8)) * valueScale) >> 8);
    g = (uint8_t)(((uint16_t)(g + (((uint16_t)(255 - g) * whiteMix) >> 8)) * valueScale) >> 8);
    b = (uint8_t)(((uint16_t)(b + (((uint16_t)(255 - b) * whiteMix) >> 8)) * valueScale) >> 8);
    return Color(r, g, b);
  }

  // Perceptual brightness curve (gamma 2.6) of one 0..255 value.
  static uint8_t gamma8(uint8_t x) {
    static const uint8_t PROGMEM curve[256] = {
      0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,
      0,  0,  0,  0,  0,  0,  0,  0,  1,  1,  1,  1,  1,  1,  1,  1,
      1,  1,  1,  1,  2,  2,  2,  2,  2,  2,  2,  2,  3,  3,  3,  3,
      3,  3,  4,  4,  4,  4,  5,  5,  5,  5,  5,  6,  6,  6,  6,  7,
      7,  7,  8,  8,  8,  9,  9,  9, 10, 10, 10, 11, 11, 11, 12, 12,
     13, 13, 13, 14, 14, 15, 15, 16, 16, 17, 17, 18, 18, 19, 19, 20,
     20, 21, 21, 22, 22, 23, 24, 24, 25, 25, 26, 27, 27, 28, 29, 29,
     30, 31, 31, 32, 33, 34, 34, 35, 36, 37, 38, 38, 39, 40, 41, 42,
     42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57,
     58, 59, 60, 61, 62, 63, 64, 65, 66, 68, 69, 70, 71, 72, 73, 75,
     76, 77, 78, 80, 81, 82, 84, 85, 86, 88, 89, 90, 92, 93, 94, 96,
     97, 99,100,102,103,105,106,108,109,111,112,114,115,117,119,120,
    122,124,125,127,129,130,132,134,136,137,139,141,143,145,146,148,
    150,152,154,156,158,160,162,164,166,168,170,172,174,176,178,180,
    182,184,186,188,191,193,195,197,199,202,204,206,209,211,213,215,
    218,220,223,225,227,230,232,235,237,240,242,245,247,250,252,255};
    return pgm_read_byte(&curve[x]);
  }

  // gamma8() applied to each of the four bytes of a packed colour.
  static uint32_t gamma32(uint32_t color) {
    uint8_t* bytes = (uint8_t*)&color;
    for (uint8_t i = 0; i < 4; i++) bytes[i] = gamma8(bytes[i]);
    return color;
  }

  // One period of a sine wave: x 0..255 maps to 0..255 (128 at x = 0 and 128, 255 at x = 64).
  static uint8_t sine8(uint8_t x) {
    static const uint8_t PROGMEM wave[256] = {
    128,131,134,137,140,143,146,149,152,155,158,162,165,167,170,173,
    176,179,182,185,188,190,193,196,198,201,203,206,208,211,213,215,
    218,220,222,224,226,228,230,232,234,235,237,238,240,241,243,244,
    245,246,248,249,250,250,251,252,253,253,254,254,254,255,255,255,
    255,255,255,255,254,254,254,253,253,252,251,250,250,249,248,246,
    245,244,243,241,240,238,237,235,234,232,230,228,226,224,222,220,
    218,215,213,211,208,206,203,201,198,196,193,190,188,185,182,179,
    176,173,170,167,165,162,158,155,152,149,146,143,140,137,134,131,
    128,124,121,118,115,112,109,106,103,100, 97, 93, 90, 88, 85, 82,
     79, 76, 73, 70, 67, 65, 62, 59, 57, 54, 52, 49, 47, 44, 42, 40,
     37, 35, 33, 31, 29, 27, 25, 23, 21, 20, 18, 17, 15, 14, 12, 11,
     10,  9,  7,  6,  5,  5,  4,  3,  2,  2,  1,  1,  1,  0,  0,  0,
      0,  0,  0,  0,  1,  1,  1,  2,  2,  3,  4,  5,  5,  6,  7,  9,
     10, 11, 12, 14, 15, 17, 18, 20, 21, 23, 25, 27, 29, 31, 33, 35,
     37, 40, 42, 44, 47, 49, 52, 54, 57, 59, 62, 65, 67, 70, 73, 76,
     79, 82, 85, 88, 90, 93, 97,100,103,106,109,112,115,118,121,124};
    return pgm_read_byte(&wave[x]);
  }

 private:
  static bool hasWhite(neoPixelType t) { return ((t >> 6) & 3) != ((t >> 4) & 3); }

  uint8_t scaled(uint8_t c) const { return (uint8_t)(((uint16_t)c * _scale) >> 8); }

  uint8_t unscaled(uint8_t c) const {
    const uint32_t v = (((uint32_t)c << 8) + (_scale >> 1)) / _scale;
    return v > 255 ? 255 : (uint8_t)v;
  }

  void copyPixelsFrom(const Adafruit_NeoPixel& other) {
    if (_pixels && other._pixels && _bytes == other._bytes) memcpy(_pixels, other._pixels, _bytes);
    _scale = other._scale;
  }

  uint8_t* _pixels;
  uint16_t _count;
  uint16_t _bytes;
  uint16_t _scale;  // brightness + 1, 1..256; 256 leaves colours unchanged
  int16_t _pin;
  volatile uint8_t* _port;
  uint8_t _mask;
  neoPixelType _type;
  uint8_t _bpp;
  uint8_t _rOffset, _gOffset, _bOffset, _wOffset;
  uint32_t _endTime;
};

#undef NEOPIXEL_PAD2
#undef NEOPIXEL_BIT_HEAD
#undef NEOPIXEL_BIT
#undef NEOPIXEL_LAST_BIT

#endif  // ADAFRUIT_NEOPIXEL_H
