import {createStandardBoard, plug} from "../sim/circuitBuilder.js";
import {addPowerRails, addWires, COLOR, railWire} from "./wiring.js";

const SKETCH = String.raw`#include <LiquidCrystal.h>

// Reads a TMP36 temperature sensor on A0 and shows the temperature in Celsius and Fahrenheit on a 16x2 LCD.
// Change the temperature of the sensor in the inspector to see the numbers move.
const int SENSOR_PIN = A0;
const float ADC_STEPS = 1024.0;
const float SUPPLY_VOLTS = 5.0;
const float OFFSET_VOLTS = 0.5;       // the TMP36 outputs 0.5 V at 0 degrees C
const float VOLTS_PER_DEGREE = 0.01;  // and 10 mV more for every degree
const unsigned long REFRESH_MS = 500;
const byte DEGREE_CHAR = 0xDF;        // the degree sign in the display's built-in character set

// LCD pins: RS, ENABLE, D4, D5, D6, D7
LiquidCrystal lcd(7, 6, 5, 4, 3, 2);

float readCelsius() {
  float volts = analogRead(SENSOR_PIN) * SUPPLY_VOLTS / ADC_STEPS;
  return (volts - OFFSET_VOLTS) / VOLTS_PER_DEGREE;
}

// Writes "label value degree-sign unit" at the start of a row and blanks the rest of the row.
void showRow(int row, const char *label, float value, char unit) {
  lcd.setCursor(0, row);
  lcd.print(label);
  lcd.print(value, 1);
  lcd.write(DEGREE_CHAR);
  lcd.print(unit);
  lcd.print("   ");  // wipes what is left of a longer earlier value
}

void setup() {
  lcd.begin(16, 2);
}

void loop() {
  float celsius = readCelsius();
  float fahrenheit = celsius * 9.0 / 5.0 + 32.0;
  showRow(0, "Temp  ", celsius, 'C');
  showRow(1, "      ", fahrenheit, 'F');
  delay(REFRESH_MS);
}
`;

/** The sensor's legs (VS, OUT, GND) take columns 17-19; the contrast knob takes 27-29. */
const SENSOR_COLUMN = 17;
const KNOB_COLUMN = 27;
/** Contrast is best when V0 sits a little above GND: the knob starts near its GND end. */
const KNOB_START = 0.1;
/** The LCD sits right of the Uno and the breadboard, its pin 1 at this grid point. */
const LCD_ORIGIN = [46, 24];

/**
 * Pure function. The LCD, its contrast knob and the wiring to the Uno: RS and E on the given pins, D4 to D7 on pins 5, 4, 3, 2.
 *
 * @param {{rs: number, enable: number}} pins - Uno pin numbers for RS and E
 * @example lcdCircuit({rs: 12, enable: 11}).wires.some(w => w.a.length === 2) // true
 */
export function lcdCircuit({rs, enable}) {
  let c = addPowerRails(createStandardBoard());
  c = plug(c, {type: "pot", id: "contrast", at: `e${KNOB_COLUMN}`, props: {position: KNOB_START}});
  c = plug(c, {type: "lcd16x2", id: "lcd", at: LCD_ORIGIN});
  c = railWire(c, `a${KNOB_COLUMN}`, "B-");
  c = railWire(c, `a${KNOB_COLUMN + 2}`, "B+");
  return addWires(c, [
    [`bb.a${KNOB_COLUMN + 1}`, "lcd.V0", COLOR.purple],
    ["lcd.VSS", "bb.T-19", COLOR.ground],
    ["lcd.VDD", "bb.T+25", COLOR.power],
    ["lcd.RW", "bb.T-26", COLOR.ground],
    ["lcd.A", "bb.T+23", COLOR.power],
    ["lcd.K", "bb.T-25", COLOR.ground],
    [`uno.D${rs}`, "lcd.RS", COLOR.blue],
    [`uno.D${enable}`, "lcd.E", COLOR.yellow],
    ["uno.D5", "lcd.D4", COLOR.green],
    ["uno.D4", "lcd.D5", COLOR.orange],
    ["uno.D3", "lcd.D6", COLOR.white],
    ["uno.D2", "lcd.D7", COLOR.blue],
  ]);
}

/** Pure function. TMP36 on A0, LCD on pins 7, 6, 5, 4, 3, 2, a knob for the contrast. */
function circuit() {
  let c = plug(lcdCircuit({rs: 7, enable: 6}), {type: "tmp36", id: "sensor", at: `e${SENSOR_COLUMN}`, props: {tempC: 22}});
  c = railWire(c, `a${SENSOR_COLUMN}`, "B+");
  c = railWire(c, `a${SENSOR_COLUMN + 2}`, "B-");
  return addWires(c, [[`bb.a${SENSOR_COLUMN + 1}`, "uno.A0", COLOR.green]]);
}

export const LCD_THERMOMETER = {
  id: "lcd-thermometer",
  name: "LCD thermometer",
  description: "Shows the temperature from a TMP36 sensor in Celsius and Fahrenheit on a 16x2 LCD.",
  parts: ["TMP36 temperature sensor", "16x2 LCD", "Potentiometer (contrast)"],
  files: [{name: "thermometer.ino", text: SKETCH}],
  circuit,
};
