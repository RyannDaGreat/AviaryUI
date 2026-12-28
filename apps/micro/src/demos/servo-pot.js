import {createStandardBoard, plug} from "../sim/circuitBuilder.js";
import {addPowerRails, addWires, COLOR, railWire} from "./wiring.js";

const SKETCH = String.raw`#include <Servo.h>

// A potentiometer on A0 sets the angle of a servo on pin 9.
const int POT_PIN = A0;
const int SERVO_PIN = 9;
const int ADC_MAX = 1023;       // analogRead() returns 0..1023
const int MAX_ANGLE = 180;
const unsigned long SETTLE_MS = 15;  // the servo needs a moment to reach the new angle

Servo arm;

void setup() {
  arm.attach(SERVO_PIN);
}

void loop() {
  int reading = analogRead(POT_PIN);
  int angle = map(reading, 0, ADC_MAX, 0, MAX_ANGLE);
  arm.write(angle);
  delay(SETTLE_MS);
}
`;

/** The potentiometer's three legs take columns 17, 18, 19 (GND, wiper, 5V). The servo sits right of the Uno. */
const POT_COLUMN = 17;
const SERVO_ORIGIN = [34, 17];
/** Rail holes the servo's power wires reach at the right end of the top rails. */
const SERVO_5V_RAIL = "bb.T+29";
const SERVO_GND_RAIL = "bb.T-28";

/** Pure function. Pot on the breadboard, servo beside it, powered from the 5V rail. */
function circuit() {
  let c = addPowerRails(createStandardBoard());
  c = plug(c, {type: "pot", id: "knob", at: `e${POT_COLUMN}`});
  c = plug(c, {type: "servo", id: "arm", at: SERVO_ORIGIN});
  c = railWire(c, `a${POT_COLUMN}`, "B-");
  c = railWire(c, `a${POT_COLUMN + 2}`, "B+");
  return addWires(c, [
    [`bb.a${POT_COLUMN + 1}`, "uno.A0", COLOR.green],
    ["arm.GND", SERVO_GND_RAIL, COLOR.ground],
    ["arm.V+", SERVO_5V_RAIL, COLOR.power],
    ["arm.SIG", "uno.D9", COLOR.orange],
  ]);
}

export const SERVO_POT = {
  id: "servo-pot",
  name: "Servo knob",
  description: "Turn a knob and the servo arm follows it.",
  parts: ["Potentiometer", "Servo"],
  files: [{name: "servo_knob.ino", text: SKETCH}],
  circuit,
};
