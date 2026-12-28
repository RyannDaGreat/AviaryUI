import {createStandardBoard, plug} from "../sim/circuitBuilder.js";
import {addPowerRails, addWires, COLOR, railWire} from "./wiring.js";

const SKETCH = String.raw`// Ultrasonic distance meter. It prints "cm:<distance>" lines (open the Serial Plotter to draw them)
// and beeps faster the closer something gets.
const int TRIG_PIN = 10;
const int ECHO_PIN = 9;
const int BUZZER_PIN = 8;

const unsigned long ECHO_TIMEOUT_US = 30000;  // gives up after about 5 m
const float ECHO_US_PER_CM = 58.0;            // sound travels there and back
const int MAX_CM = 400;                       // reported when no echo comes back
const unsigned long MEASURE_MS = 100;

const int BEEP_BELOW_CM = 100;                // no beeping when the object is farther away
const int CLOSEST_CM = 5;
const unsigned long FASTEST_GAP_MS = 80;      // time between beeps at CLOSEST_CM
const unsigned long SLOWEST_GAP_MS = 800;     // time between beeps at BEEP_BELOW_CM
const unsigned int BEEP_HZ = 2000;
const unsigned long BEEP_MS = 30;

unsigned long nextBeepAt = 0;

// Sends a 10 microsecond pulse and times the echo. Returns the distance in cm.
int measureCm() {
  digitalWrite(TRIG_PIN, LOW);
  delayMicroseconds(2);
  digitalWrite(TRIG_PIN, HIGH);
  delayMicroseconds(10);
  digitalWrite(TRIG_PIN, LOW);
  unsigned long echoUs = pulseIn(ECHO_PIN, HIGH, ECHO_TIMEOUT_US);
  if (echoUs == 0) return MAX_CM;
  return min((int)(echoUs / ECHO_US_PER_CM), MAX_CM);
}

void beepForDistance(int cm) {
  if (cm >= BEEP_BELOW_CM || millis() < nextBeepAt) return;
  tone(BUZZER_PIN, BEEP_HZ, BEEP_MS);
  nextBeepAt = millis() + map(max(cm, CLOSEST_CM), CLOSEST_CM, BEEP_BELOW_CM, FASTEST_GAP_MS, SLOWEST_GAP_MS);
}

void setup() {
  pinMode(TRIG_PIN, OUTPUT);
  pinMode(ECHO_PIN, INPUT);
  pinMode(BUZZER_PIN, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  int cm = measureCm();
  Serial.print("cm:");
  Serial.println(cm);
  beepForDistance(cm);
  delay(MEASURE_MS);
}
`;

/** The sensor's legs (VCC, TRIG, ECHO, GND) take columns 9-12; the buzzer takes 22 and 24. */
const SENSOR_COLUMN = 9;
const BUZZER_COLUMN = 22;
const BUZZER_MINUS_OFFSET = 2;

/** Pure function. HC-SR04 on pins 10 (TRIG) and 9 (ECHO), buzzer on pin 8. */
function circuit() {
  let c = addPowerRails(createStandardBoard());
  c = plug(c, {type: "hcsr04", id: "sonar", at: `e${SENSOR_COLUMN}`, props: {distanceCm: 60}});
  c = plug(c, {type: "buzzer", id: "buzzer", at: `e${BUZZER_COLUMN}`});
  c = railWire(c, `a${SENSOR_COLUMN}`, "B+");
  c = railWire(c, `a${SENSOR_COLUMN + 3}`, "B-");
  c = railWire(c, `a${BUZZER_COLUMN + BUZZER_MINUS_OFFSET}`, "B-");
  return addWires(c, [
    [`bb.a${SENSOR_COLUMN + 1}`, "uno.D10", COLOR.yellow],
    [`bb.a${SENSOR_COLUMN + 2}`, "uno.D9", COLOR.green],
    [`bb.a${BUZZER_COLUMN}`, "uno.D8", COLOR.orange],
  ]);
}

export const DISTANCE_METER = {
  id: "distance-meter",
  name: "Distance meter",
  description: "Measures distance with an ultrasonic sensor, plots it, and beeps faster when something is close.",
  parts: ["HC-SR04 ultrasonic sensor", "Buzzer"],
  files: [{name: "distance_meter.ino", text: SKETCH}],
  circuit,
};
