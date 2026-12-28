import {neopixelCircuit} from '../circuits.js';
/** Example sketches of the Adafruit_NeoPixel library (original code). */
export const NEOPIXEL_EXAMPLES = [
  {
    id: 'neopixel-rainbow',
    name: 'Rainbow',
    description: 'A rainbow that slowly rotates along a strip of 16 pixels on pin 6.',
    circuit: neopixelCircuit(16),
    files: [
      {
        name: 'sketch.ino',
        text: String.raw`#include <Adafruit_NeoPixel.h>

const int DATA_PIN = 6;
const int PIXEL_COUNT = 16;
const unsigned int HUE_STEP = 256;  // how far the colours move each frame (65536 = a full turn)

Adafruit_NeoPixel strip(PIXEL_COUNT, DATA_PIN, NEO_GRB + NEO_KHZ800);

unsigned int firstHue = 0;

void setup() {
  strip.begin();
  strip.setBrightness(60);  // full brightness is very bright and draws a lot of current
}

void loop() {
  for (int i = 0; i < PIXEL_COUNT; i++) {
    unsigned int hue = firstHue + (65536UL * i) / PIXEL_COUNT;
    strip.setPixelColor(i, strip.gamma32(strip.ColorHSV(hue)));
  }
  strip.show();
  firstHue += HUE_STEP;
  delay(20);
}
`,
      },
    ],
  },
  {
    id: 'neopixel-chase',
    name: 'Theater chase',
    description: 'Every third pixel lights up and the pattern marches along the strip, once per colour.',
    circuit: neopixelCircuit(12),
    files: [
      {
        name: 'sketch.ino',
        text: String.raw`#include <Adafruit_NeoPixel.h>

const int DATA_PIN = 6;
const int PIXEL_COUNT = 12;
const int SPACING = 3;       // one lit pixel in every SPACING
const int CHASE_DELAY_MS = 80;

Adafruit_NeoPixel strip(PIXEL_COUNT, DATA_PIN, NEO_GRB + NEO_KHZ800);

void chase(uint32_t color, int cycles) {
  for (int cycle = 0; cycle < cycles; cycle++) {
    for (int offset = 0; offset < SPACING; offset++) {
      strip.clear();
      for (int i = offset; i < PIXEL_COUNT; i += SPACING) {
        strip.setPixelColor(i, color);
      }
      strip.show();
      delay(CHASE_DELAY_MS);
    }
  }
}

void setup() {
  strip.begin();
  strip.setBrightness(50);
}

void loop() {
  chase(strip.Color(255, 0, 0), 10);  // red
  chase(strip.Color(0, 255, 0), 10);  // green
  chase(strip.Color(0, 0, 255), 10);  // blue
}
`,
      },
    ],
  },
  {
    id: 'neopixel-breathe',
    name: 'Breathing colour',
    description: 'All pixels fade in and out with a sine wave while the colour drifts around the wheel.',
    circuit: neopixelCircuit(8),
    files: [
      {
        name: 'sketch.ino',
        text: String.raw`#include <Adafruit_NeoPixel.h>

const int DATA_PIN = 6;
const int PIXEL_COUNT = 8;

Adafruit_NeoPixel strip(PIXEL_COUNT, DATA_PIN, NEO_GRB + NEO_KHZ800);

uint8_t phase = 0;
unsigned int hue = 0;

void setup() {
  strip.begin();
}

void loop() {
  uint8_t level = strip.sine8(phase);  // 0..255, smooth in and out
  strip.fill(strip.ColorHSV(hue, 255, level));
  strip.show();
  phase += 2;
  hue += 128;
  delay(15);
}
`,
      },
    ],
  },
];
