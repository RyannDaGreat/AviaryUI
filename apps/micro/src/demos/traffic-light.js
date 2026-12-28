import {createStandardBoard, plug} from "../sim/circuitBuilder.js";
import {addLamp, addPowerRails, addWires, COLOR, railWire} from "./wiring.js";

const SKETCH = String.raw`// Traffic light with a pedestrian button.
// The lights cycle green, yellow, red. A press on the button ends the green early and makes the red last longer.
const int RED_PIN = 10;
const int YELLOW_PIN = 9;
const int GREEN_PIN = 8;
const int BUTTON_PIN = 2;  // wired to GND, so a press reads LOW

const unsigned long GREEN_MS = 6000;
const unsigned long MIN_GREEN_MS = 1500;  // the green lasts at least this long, even after a press
const unsigned long YELLOW_MS = 1500;
const unsigned long RED_MS = 4000;
const unsigned long WALK_RED_MS = 8000;   // red time when someone asked to cross

bool crossingRequested = false;

void setLights(bool red, bool yellow, bool green) {
  digitalWrite(RED_PIN, red);
  digitalWrite(YELLOW_PIN, yellow);
  digitalWrite(GREEN_PIN, green);
}

// Waits for the given time and remembers a button press meanwhile.
// With endOnRequest set, it returns as soon as someone has pressed the button.
void waitFor(unsigned long ms, bool endOnRequest) {
  unsigned long start = millis();
  while (millis() - start < ms) {
    if (digitalRead(BUTTON_PIN) == LOW) crossingRequested = true;
    if (endOnRequest && crossingRequested) return;
  }
}

void setup() {
  pinMode(RED_PIN, OUTPUT);
  pinMode(YELLOW_PIN, OUTPUT);
  pinMode(GREEN_PIN, OUTPUT);
  pinMode(BUTTON_PIN, INPUT_PULLUP);
  Serial.begin(9600);
}

void loop() {
  setLights(false, false, true);
  waitFor(MIN_GREEN_MS, false);
  waitFor(GREEN_MS - MIN_GREEN_MS, true);

  setLights(false, true, false);
  waitFor(YELLOW_MS, false);

  bool walk = crossingRequested;
  crossingRequested = false;
  setLights(true, false, false);
  if (walk) Serial.println("Red: pedestrians may cross");
  waitFor(walk ? WALK_RED_MS : RED_MS, false);
}
`;

/** Columns of the three lamp units (each is 6 columns wide: resistor, then LED). */
const LAMPS = [
  {id: "red", color: "red", col: 3, pin: "D10"},
  {id: "yellow", color: "yellow", col: 9, pin: "D9"},
  {id: "green", color: "green", col: 15, pin: "D8"},
];
/** The button sits across the centre channel; its left legs go to GND, its right legs to pin 2. */
const BUTTON_COLUMN = 26;
const BUTTON_RIGHT_COLUMN = BUTTON_COLUMN + 2;

/** Pure function. Three lamps with resistors and a pedestrian button. */
function circuit() {
  let c = addPowerRails(createStandardBoard(), {fiveVolt: false});
  for (const lamp of LAMPS) c = addLamp(c, lamp);
  c = plug(c, {type: "button", id: "walk", at: `f${BUTTON_COLUMN}`});
  c = addWires(c, [[`bb.j${BUTTON_RIGHT_COLUMN}`, "uno.D2", COLOR.yellow]]);
  return railWire(c, `a${BUTTON_COLUMN}`, "B-");
}

export const TRAFFIC_LIGHT = {
  id: "traffic-light",
  name: "Traffic light",
  description: "Red, yellow and green lights that cycle, with a button that asks to cross.",
  parts: ["3 LEDs (red, yellow, green)", "3 resistors (220 ohm)", "Push button"],
  files: [{name: "traffic_light.ino", text: SKETCH}],
  circuit,
};
