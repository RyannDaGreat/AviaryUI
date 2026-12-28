import {createStandardBoard, plug} from "../sim/circuitBuilder.js";
import {addPowerRails, addWires, COLOR, railWire} from "./wiring.js";

/** Uno pin of each segment, in the order a, b, c, d, e, f, g, dp. */
const SEGMENT_PINS = {a: 5, b: 6, c: 4, d: 8, e: 7, f: 10, g: 9, dp: 3};
const BUTTON_PIN = 2;

const SKETCH = String.raw`// A 7-segment digit counts 0 to 9, one number per second. Press the button to jump to the next digit at once.
// The dot lights for the first half of each second.
const int SEGMENT_PINS[] = {${["a", "b", "c", "d", "e", "f", "g"].map(s => SEGMENT_PINS[s]).join(", ")}};  // segments a, b, c, d, e, f, g
const int SEGMENT_COUNT = 7;
const int DOT_PIN = ${SEGMENT_PINS.dp};
const int BUTTON_PIN = ${BUTTON_PIN};  // wired to GND, so a press reads LOW
const unsigned long DIGIT_MS = 1000;
const unsigned long DOT_MS = 500;
const unsigned long DEBOUNCE_MS = 30;

// One bit per segment: bit 0 is a, bit 6 is g.
const byte DIGIT_SEGMENTS[10] = {
  0b0111111,  // 0
  0b0000110,  // 1
  0b1011011,  // 2
  0b1001111,  // 3
  0b1100110,  // 4
  0b1101101,  // 5
  0b1111101,  // 6
  0b0000111,  // 7
  0b1111111,  // 8
  0b1101111,  // 9
};

void showDigit(int digit) {
  for (int segment = 0; segment < SEGMENT_COUNT; segment++) {
    digitalWrite(SEGMENT_PINS[segment], bitRead(DIGIT_SEGMENTS[digit], segment));
  }
}

// Waits one digit time, or less if the button is pressed. The dot is on while the first half passes.
void waitForNextDigit() {
  unsigned long start = millis();
  digitalWrite(DOT_PIN, HIGH);
  while (millis() - start < DIGIT_MS) {
    if (millis() - start >= DOT_MS) digitalWrite(DOT_PIN, LOW);
    if (digitalRead(BUTTON_PIN) == LOW) {
      while (digitalRead(BUTTON_PIN) == LOW) {}  // wait for the button to be let go
      delay(DEBOUNCE_MS);
      return;
    }
  }
}

void setup() {
  for (int segment = 0; segment < SEGMENT_COUNT; segment++) pinMode(SEGMENT_PINS[segment], OUTPUT);
  pinMode(DOT_PIN, OUTPUT);
  pinMode(BUTTON_PIN, INPUT_PULLUP);
}

void loop() {
  for (int digit = 0; digit < 10; digit++) {
    showDigit(digit);
    waitForNextDigit();
  }
}
`;

/** The digit straddles the centre channel: its top row on row f, its bottom row on row b, five columns from here. */
const DIGIT_COLUMN = 8;
/** One resistor on the common pin keeps every segment inside the pin limit. Its far end goes to the T- rail. */
const COMMON_RESISTOR_SPAN = 3;
const BUTTON_COLUMN = 24;
/** Hole of each segment pin: top-row pins are reached from row h, bottom-row pins from row a. */
const SEGMENT_HOLES = {
  g: `h${DIGIT_COLUMN}`, f: `h${DIGIT_COLUMN + 1}`, a: `h${DIGIT_COLUMN + 3}`, b: `h${DIGIT_COLUMN + 4}`,
  e: `a${DIGIT_COLUMN}`, d: `a${DIGIT_COLUMN + 1}`, c: `a${DIGIT_COLUMN + 3}`, dp: `a${DIGIT_COLUMN + 4}`,
};

/** Pure function. A common-cathode digit with one resistor to GND, eight pins and a button. */
function circuit() {
  let c = addPowerRails(createStandardBoard(), {fiveVolt: false});
  c = plug(c, {type: "seg7", id: "digit", at: `f${DIGIT_COLUMN}`, props: {common: "cathode", color: "red"}});
  const commonColumn = DIGIT_COLUMN + 2;
  c = plug(c, {type: "resistor", id: "common_resistor", at: `j${commonColumn}`, props: {ohms: 100, span: COMMON_RESISTOR_SPAN}});
  c = railWire(c, `j${commonColumn + COMMON_RESISTOR_SPAN}`, "T-");
  for (const [segment, pin] of Object.entries(SEGMENT_PINS)) {
    c = addWires(c, [[`bb.${SEGMENT_HOLES[segment]}`, `uno.D${pin}`, COLOR.blue]]);
  }
  c = plug(c, {type: "button", id: "step", at: `f${BUTTON_COLUMN}`});
  c = railWire(c, `a${BUTTON_COLUMN}`, "B-");
  return addWires(c, [[`bb.j${BUTTON_COLUMN + 2}`, `uno.D${BUTTON_PIN}`, COLOR.yellow]]);
}

export const SEVEN_SEGMENT_COUNTER = {
  id: "seven-segment-counter",
  name: "Digit counter",
  description: "A 7-segment digit counts from 0 to 9; a button steps to the next digit.",
  parts: ["7-segment digit", "100 ohm resistor", "Push button"],
  files: [{name: "digit_counter.ino", text: SKETCH}],
  circuit,
};
