import {createStandardBoard} from "../sim/circuitBuilder.js";
import {addLamp, addPowerRails} from "./wiring.js";

const SKETCH = String.raw`// Blink an LED on pin 8: one second on, one second off.
const int LED_PIN = 8;
const unsigned long HALF_PERIOD_MS = 500;  // time spent on, and time spent off

void setup() {
  pinMode(LED_PIN, OUTPUT);
}

void loop() {
  digitalWrite(LED_PIN, HIGH);
  delay(HALF_PERIOD_MS);
  digitalWrite(LED_PIN, LOW);
  delay(HALF_PERIOD_MS);
}
`;

/** Pure function. The Blink circuit: pin 8 -> 220 ohm resistor -> LED -> GND. */
function circuit() {
  const board = addPowerRails(createStandardBoard(), {fiveVolt: false});
  return addLamp(board, {id: "blink", color: "red", col: 5, pin: "D8"});
}

export const BLINK = {
  id: "blink",
  name: "Blink",
  description: "Turns an LED on and off every half second.",
  parts: ["LED", "220 ohm resistor"],
  files: [{name: "blink.ino", text: SKETCH}],
  circuit,
};
