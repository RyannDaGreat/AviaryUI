import {createStandardBoard, plug} from "../sim/circuitBuilder.js";
import {addPowerRails, addWires, COLOR, railWire} from "./wiring.js";

const SKETCH = String.raw`#include <Adafruit_NeoPixel.h>

// A strip of 8 NeoPixels shows a rainbow that slides along the strip.
const int STRIP_PIN = 6;
const int PIXEL_COUNT = 8;
const int BRIGHTNESS = 60;               // 0..255; a lower value is easier on the eyes
const unsigned long FRAME_MS = 20;
const unsigned long HUE_CIRCLE = 65536UL;  // one trip around the colour wheel
const unsigned int HUE_STEP = 512;         // how far the colours slide each frame

Adafruit_NeoPixel strip(PIXEL_COUNT, STRIP_PIN, NEO_GRB + NEO_KHZ800);
unsigned int firstHue = 0;

void setup() {
  strip.begin();
  strip.setBrightness(BRIGHTNESS);
}

void loop() {
  for (int i = 0; i < PIXEL_COUNT; i++) {
    // Space the pixels evenly around the colour wheel.
    unsigned int hue = firstHue + (unsigned long)i * HUE_CIRCLE / PIXEL_COUNT;
    strip.setPixelColor(i, strip.gamma32(strip.ColorHSV(hue)));
  }
  strip.show();
  firstHue += HUE_STEP;  // wraps around by itself at 65536
  delay(FRAME_MS);
}
`;

/** The strip's legs (5V, DIN, GND) take these three columns. */
const STRIP_COLUMN = 4;

/**
 * Pure function. A strip of `count` pixels on the breadboard: 5V and GND from the rails, data on pin 6.
 *
 * @param {number} [count] - 4, 8, 12 or 16 (the part's choices)
 * @example stripCircuit(16).parts.find(p => p.id === "strip").props.count // 16
 */
export function stripCircuit(count = 8) {
  let c = addPowerRails(createStandardBoard());
  c = plug(c, {type: "neopixel", id: "strip", at: `e${STRIP_COLUMN}`, props: {count}});
  c = railWire(c, `a${STRIP_COLUMN}`, "B+");
  c = railWire(c, `a${STRIP_COLUMN + 2}`, "B-");
  return addWires(c, [[`bb.a${STRIP_COLUMN + 1}`, "uno.D6", COLOR.green]]);
}

export const NEOPIXEL_RAINBOW = {
  id: "neopixel-rainbow",
  name: "Rainbow strip",
  description: "Eight NeoPixels show a rainbow that slides along the strip.",
  parts: ["NeoPixel strip (8 pixels)"],
  files: [{name: "rainbow.ino", text: SKETCH}],
  circuit: () => stripCircuit(),
};
