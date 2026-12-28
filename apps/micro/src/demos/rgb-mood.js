import {createStandardBoard, plug} from "../sim/circuitBuilder.js";
import {addPowerRails, addWires, COLOR, railWire} from "./wiring.js";

const SKETCH = String.raw`// An RGB LED fades slowly through the colours of the rainbow. A potentiometer on A0 sets the brightness.
// The red, green and blue levels are printed in a form the Serial Plotter can draw.
const int RED_PIN = 11;
const int GREEN_PIN = 10;
const int BLUE_PIN = 9;
const int KNOB_PIN = A0;

const int ADC_MAX = 1023;
const int PWM_MAX = 255;
const int WHEEL_STEPS = 768;       // the colour wheel has three legs of 256 steps
const int LEG_STEPS = 256;
const unsigned long STEP_MS = 15;  // time per step: a full circle takes about 11 seconds

int wheelPosition = 0;

// Sets r, g and b (0..255) for a position on the colour wheel: red -> green -> blue -> red.
void colorWheel(int position, int &r, int &g, int &b) {
  int leg = position / LEG_STEPS;
  int step = position % LEG_STEPS;
  if (leg == 0) { r = PWM_MAX - step; g = step; b = 0; }
  else if (leg == 1) { r = 0; g = PWM_MAX - step; b = step; }
  else { r = step; g = 0; b = PWM_MAX - step; }
}

// Scales a colour level (0..255) by the brightness (0..255). The product needs a long: it can pass 32767.
int scale(int level, int brightness) {
  return (long)level * brightness / PWM_MAX;
}

void setup() {
  pinMode(RED_PIN, OUTPUT);
  pinMode(GREEN_PIN, OUTPUT);
  pinMode(BLUE_PIN, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  int r, g, b;
  colorWheel(wheelPosition, r, g, b);
  int brightness = map(analogRead(KNOB_PIN), 0, ADC_MAX, 0, PWM_MAX);
  r = scale(r, brightness);
  g = scale(g, brightness);
  b = scale(b, brightness);
  analogWrite(RED_PIN, r);
  analogWrite(GREEN_PIN, g);
  analogWrite(BLUE_PIN, b);

  Serial.print("red:");
  Serial.print(r);
  Serial.print(",green:");
  Serial.print(g);
  Serial.print(",blue:");
  Serial.println(b);

  wheelPosition = (wheelPosition + 1) % WHEEL_STEPS;
  delay(STEP_MS);
}
`;

/** The LED's legs (R, common, G, B) take columns 8-11. Each colour has its own resistor. */
const LED_COLUMN = 8;
const RESISTOR_SPAN = 3;
const KNOB_COLUMN = 17;
/** The knob starts near the bright end. */
const KNOB_START = 0.8;

/** Pure function. Common-cathode RGB LED on the PWM pins 11, 10, 9, and a brightness knob on A0. */
function circuit() {
  let c = addPowerRails(createStandardBoard());
  c = plug(c, {type: "rgb_led", id: "led", at: `e${LED_COLUMN}`, props: {common: "cathode"}});
  // Red: resistor on row a, left of its leg. Blue: row a, right of its leg. Green: row c, right of its leg.
  c = plug(c, {type: "resistor", id: "res_red", at: `a${LED_COLUMN - RESISTOR_SPAN}`, props: {ohms: 220, span: RESISTOR_SPAN}});
  c = plug(c, {type: "resistor", id: "res_blue", at: `a${LED_COLUMN + 3}`, props: {ohms: 220, span: RESISTOR_SPAN}});
  c = plug(c, {type: "resistor", id: "res_green", at: `c${LED_COLUMN + 2}`, props: {ohms: 220, span: RESISTOR_SPAN}});
  c = railWire(c, `d${LED_COLUMN + 1}`, "B-");
  c = plug(c, {type: "pot", id: "brightness", at: `e${KNOB_COLUMN}`, props: {position: KNOB_START}});
  c = railWire(c, `a${KNOB_COLUMN}`, "B-");
  c = railWire(c, `a${KNOB_COLUMN + 2}`, "B+");
  return addWires(c, [
    [`bb.c${LED_COLUMN - RESISTOR_SPAN}`, "uno.D11", COLOR.power],
    [`bb.d${LED_COLUMN + 2 + RESISTOR_SPAN}`, "uno.D10", COLOR.green],
    [`bb.c${LED_COLUMN + 3 + RESISTOR_SPAN}`, "uno.D9", COLOR.blue],
    [`bb.a${KNOB_COLUMN + 1}`, "uno.A0", COLOR.yellow],
  ]);
}

export const RGB_MOOD = {
  id: "rgb-mood",
  name: "RGB mood light",
  description: "An RGB LED fades through the rainbow; a knob sets how bright it is.",
  parts: ["RGB LED", "3 resistors (220 ohm)", "Potentiometer"],
  files: [{name: "mood_light.ino", text: SKETCH}],
  circuit,
};
