/** Example sketches of the Wire (I2C) library (original code). */
export const WIRE_EXAMPLES = [
  {
    id: 'wire-scanner',
    name: 'I2C scanner',
    description: 'Tries every 7-bit address and prints the ones that answer. Prints "No I2C devices found" on an empty bus.',
    files: [
      {
        name: 'sketch.ino',
        text: String.raw`#include <Wire.h>

const byte FIRST_ADDRESS = 1;
const byte LAST_ADDRESS = 126;  // 0 and 127 are reserved
const int SCAN_PAUSE_MS = 3000;

void setup() {
  Wire.begin();
  Serial.begin(9600);
  Serial.println("I2C scanner");
}

void loop() {
  int found = 0;
  for (byte address = FIRST_ADDRESS; address <= LAST_ADDRESS; address++) {
    Wire.beginTransmission(address);
    byte error = Wire.endTransmission();  // 0 = the device acknowledged
    if (error == 0) {
      Serial.print("Device at 0x");
      if (address < 16) {
        Serial.print('0');
      }
      Serial.println(address, HEX);
      found++;
    }
  }
  if (found == 0) {
    Serial.println("No I2C devices found");
  }
  delay(SCAN_PAUSE_MS);
}
`,
      },
    ],
  },
  {
    id: 'wire-register',
    name: 'Read a register',
    description: 'Reads two bytes from register 0 of a device at address 0x48 (a typical temperature sensor layout).',
    files: [
      {
        name: 'sketch.ino',
        text: String.raw`#include <Wire.h>

const byte DEVICE_ADDRESS = 0x48;
const byte REGISTER_ADDRESS = 0x00;
const byte BYTES_TO_READ = 2;

void setup() {
  Wire.begin();
  Serial.begin(9600);
}

void loop() {
  Wire.beginTransmission(DEVICE_ADDRESS);
  Wire.write(REGISTER_ADDRESS);  // choose the register to read
  if (Wire.endTransmission() != 0) {
    Serial.println("Device did not answer");
    delay(1000);
    return;
  }

  Wire.requestFrom(DEVICE_ADDRESS, BYTES_TO_READ);
  if (Wire.available() == BYTES_TO_READ) {
    int high = Wire.read();
    int low = Wire.read();
    Serial.print("Raw value: ");
    Serial.println((high << 8) | low);
  }
  delay(1000);
}
`,
      },
    ],
  },
];
