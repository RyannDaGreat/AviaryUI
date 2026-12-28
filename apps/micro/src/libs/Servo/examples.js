import {servoCircuit} from '../circuits.js';
/** Example sketches of the Servo library (original code). Each `files` entry is an editor tab. */
export const SERVO_EXAMPLES = [
  {
    id: 'servo-sweep',
    name: 'Sweep',
    description: 'Moves a hobby servo on pin 9 slowly from 0 to 180 degrees and back.',
    circuit: servoCircuit,
    files: [
      {
        name: 'sketch.ino',
        text: String.raw`#include <Servo.h>

const int SERVO_PIN = 9;
const int STEP_DELAY_MS = 15;  // time the servo gets to reach each degree

Servo arm;  // one Servo object per motor

void setup() {
  arm.attach(SERVO_PIN);
}

void loop() {
  for (int angle = 0; angle <= 180; angle++) {
    arm.write(angle);
    delay(STEP_DELAY_MS);
  }
  for (int angle = 180; angle >= 0; angle--) {
    arm.write(angle);
    delay(STEP_DELAY_MS);
  }
}
`,
      },
    ],
  },
  {
    id: 'servo-knob',
    name: 'Knob',
    description: 'Turns the servo to follow a potentiometer on A0.',
    circuit: servoCircuit,
    files: [
      {
        name: 'sketch.ino',
        text: String.raw`#include <Servo.h>

const int SERVO_PIN = 9;
const int KNOB_PIN = A0;
const int ADC_MAX = 1023;  // analogRead() range is 0..1023

Servo arm;

void setup() {
  arm.attach(SERVO_PIN);
}

void loop() {
  int reading = analogRead(KNOB_PIN);
  int angle = map(reading, 0, ADC_MAX, 0, 180);
  arm.write(angle);
  delay(15);  // let the servo move before the next reading
}
`,
      },
    ],
  },
];
