import {createStandardBoard, plug} from "../sim/circuitBuilder.js";
import {addLamp, addPowerRails, addWires, COLOR, railWire} from "./wiring.js";

const SKETCH = String.raw`// Simon Says: watch the lights, then press the buttons in the same order.
// Each round adds one more colour to the pattern. Each colour has its own tone.
const int COLOR_COUNT = 4;
const int LED_PINS[COLOR_COUNT] = {11, 10, 9, 8};     // red, green, blue, yellow
const int BUTTON_PINS[COLOR_COUNT] = {7, 6, 5, 4};    // the same colours; a press reads LOW
const int TONES_HZ[COLOR_COUNT] = {262, 330, 392, 523};  // C4, E4, G4, C5
const int BUZZER_PIN = 3;

const int MAX_ROUNDS = 20;
const unsigned long STEP_MS = 400;         // how long each light and tone lasts
const unsigned long GAP_MS = 150;          // pause between two lights
const unsigned long ROUND_PAUSE_MS = 600;  // pause before a round starts
const unsigned long DEBOUNCE_MS = 30;
const int LOSE_TONE_HZ = 110;
const unsigned long LOSE_MS = 800;

byte pattern[MAX_ROUNDS];
int patternLength = 0;

// Lights one colour with its tone for the given time.
void showColor(int color, unsigned long ms) {
  digitalWrite(LED_PINS[color], HIGH);
  tone(BUZZER_PIN, TONES_HZ[color]);
  delay(ms);
  digitalWrite(LED_PINS[color], LOW);
  noTone(BUZZER_PIN);
}

void playPattern() {
  for (int i = 0; i < patternLength; i++) {
    showColor(pattern[i], STEP_MS);
    delay(GAP_MS);
  }
}

// Waits until a button is pressed and returns its colour number.
int waitForPress() {
  while (true) {
    for (int color = 0; color < COLOR_COUNT; color++) {
      if (digitalRead(BUTTON_PINS[color]) == LOW) return color;
    }
  }
}

// Keeps the colour lit while its button is held down.
void echoPress(int color) {
  digitalWrite(LED_PINS[color], HIGH);
  tone(BUZZER_PIN, TONES_HZ[color]);
  while (digitalRead(BUTTON_PINS[color]) == LOW) {}
  digitalWrite(LED_PINS[color], LOW);
  noTone(BUZZER_PIN);
  delay(DEBOUNCE_MS);
}

// Returns true when the player repeats the whole pattern.
bool readPattern() {
  for (int i = 0; i < patternLength; i++) {
    int pressed = waitForPress();
    echoPress(pressed);
    if (pressed != pattern[i]) return false;
  }
  return true;
}

void gameOver() {
  Serial.print("Game over. Score: ");
  Serial.println(patternLength - 1);
  tone(BUZZER_PIN, LOSE_TONE_HZ);
  delay(LOSE_MS);
  noTone(BUZZER_PIN);
  patternLength = 0;
}

void setup() {
  for (int color = 0; color < COLOR_COUNT; color++) {
    pinMode(LED_PINS[color], OUTPUT);
    pinMode(BUTTON_PINS[color], INPUT_PULLUP);
  }
  Serial.begin(9600);
  randomSeed(analogRead(A0));  // A0 is left open, so its noise seeds the random numbers
  Serial.println("Simon Says: watch the lights, then repeat them.");
}

void loop() {
  if (patternLength == MAX_ROUNDS) {
    Serial.println("You win!");
    patternLength = 0;
  }
  pattern[patternLength++] = random(COLOR_COUNT);
  delay(ROUND_PAUSE_MS);
  playPattern();
  if (readPattern()) {
    Serial.print("Score: ");
    Serial.println(patternLength);
  } else {
    gameOver();
  }
}
`;

/** Lamp units: resistor on row a (3 columns wide), LED on row d, five columns per unit. Pins match the sketch. */
const LAMPS = [
  {id: "red", color: "red", col: 3, pin: "D11"},
  {id: "green", color: "green", col: 8, pin: "D10"},
  {id: "blue", color: "blue", col: 13, pin: "D9"},
  {id: "yellow", color: "yellow", col: 18, pin: "D8"},
];
const LAMP_SPAN = 3;
/** Buttons use the upper half (rows i and f) so they never share a column group with a lamp. Left legs to GND, right legs to a pin. */
const BUTTONS = [
  {id: "red", col: 3, pin: "D7"},
  {id: "green", col: 8, pin: "D6"},
  {id: "blue", col: 13, pin: "D5"},
  {id: "yellow", col: 18, pin: "D4"},
];
const BUTTON_WIDTH = 2;
const BUZZER_COLUMN = 26;
const BUZZER_ROW = "g";

/** Pure function. Four coloured lamps with resistors, four buttons and a buzzer. */
function circuit() {
  let c = addPowerRails(createStandardBoard(), {fiveVolt: false});
  for (const lamp of LAMPS) c = addLamp(c, {...lamp, span: LAMP_SPAN, ledRow: "d"});
  for (const {id, col, pin} of BUTTONS) {
    c = plug(c, {type: "button", id: `btn_${id}`, at: `i${col}`});
    c = railWire(c, `j${col}`, "T-");
    c = addWires(c, [[`bb.j${col + BUTTON_WIDTH}`, `uno.${pin}`, COLOR.yellow]]);
  }
  c = plug(c, {type: "buzzer", id: "buzzer", at: `${BUZZER_ROW}${BUZZER_COLUMN}`});
  c = railWire(c, `j${BUZZER_COLUMN + 2}`, "T-");
  return addWires(c, [[`bb.j${BUZZER_COLUMN}`, "uno.D3", COLOR.orange]]);
}

export const SIMON_SAYS = {
  id: "simon-says",
  name: "Simon says",
  description: "Repeat a growing pattern of lights and tones with four buttons.",
  parts: ["4 LEDs (red, green, blue, yellow)", "4 resistors (220 ohm)", "4 push buttons", "Buzzer"],
  files: [{name: "simon_says.ino", text: SKETCH}],
  circuit,
};
