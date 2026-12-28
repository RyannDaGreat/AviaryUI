/**
 * Demo projects: each has a sketch, a wired circuit and a one-line description. `circuit()` builds a fresh circuit object each call.
 * Demo shape: {id, name, description, parts: string[], files: [{name, text}], circuit: () => {parts, wires}}.
 * The first demo is the one that loads at startup.
 */
import {BLINK} from "./blink.js";
import {TRAFFIC_LIGHT} from "./traffic-light.js";
import {SERVO_POT} from "./servo-pot.js";
import {NEOPIXEL_RAINBOW} from "./neopixel-rainbow.js";
import {LCD_THERMOMETER} from "./lcd-thermometer.js";
import {SIMON_SAYS} from "./simon-says.js";
import {SEVEN_SEGMENT_COUNTER} from "./seven-segment-counter.js";
import {DISTANCE_METER} from "./distance-meter.js";
import {RGB_MOOD} from "./rgb-mood.js";
import {SERIAL_ECHO} from "./serial-echo.js";

export const BLANK_SKETCH = `void setup() {
  // runs once at start
}

void loop() {
  // runs over and over
}
`;

/** Pure function. The Uno-compatible board and a breadboard below it, at the standard positions. */
export function standardBoard() {
  return {
    parts: [
      {id: "uno", type: "uno", x: 10, y: 2, rot: 0, props: {}},
      {id: "bb", type: "breadboard", x: 4, y: 27, rot: 0, props: {}},
    ],
    wires: [],
  };
}

export const DEMOS = [
  BLINK, TRAFFIC_LIGHT, SERVO_POT, NEOPIXEL_RAINBOW, LCD_THERMOMETER,
  SIMON_SAYS, SEVEN_SEGMENT_COUNTER, DISTANCE_METER, RGB_MOOD, SERIAL_ECHO,
];
