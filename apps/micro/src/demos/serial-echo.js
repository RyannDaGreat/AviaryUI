import {createStandardBoard} from "../sim/circuitBuilder.js";
import {addLamp, addPowerRails} from "./wiring.js";

const SKETCH = String.raw`// Sends back everything you type in the Serial Monitor. Type 'l' to toggle the LED on pin 8.
const int LED_PIN = 8;
const long BAUD_RATE = 9600;
const char TOGGLE_KEY = 'l';

bool ledOn = false;

void setup() {
  pinMode(LED_PIN, OUTPUT);
  Serial.begin(BAUD_RATE);
  Serial.println("Type something. Send 'l' to toggle the LED.");
}

void loop() {
  while (Serial.available() > 0) {
    char typed = Serial.read();
    Serial.write(typed);  // echo it back
    if (typed == TOGGLE_KEY) {
      ledOn = !ledOn;
      digitalWrite(LED_PIN, ledOn);
      Serial.println(ledOn ? " -> LED on" : " -> LED off");
    }
  }
}
`;

/** Pure function. One LED with its resistor on pin 8. */
function circuit() {
  const board = addPowerRails(createStandardBoard(), {fiveVolt: false});
  return addLamp(board, {id: "toggle", color: "green", col: 5, pin: "D8"});
}

export const SERIAL_ECHO = {
  id: "serial-echo",
  name: "Serial echo",
  description: "Sends back what you type in the Serial Monitor; the letter l toggles an LED.",
  parts: ["LED", "220 ohm resistor"],
  files: [{name: "serial_echo.ino", text: SKETCH}],
  circuit,
};
