import {spiLoopbackCircuit} from '../circuits.js';
/** Example sketches of the SPI library (original code). */
export const SPI_EXAMPLES = [
  {
    id: 'spi-loopback',
    name: 'Send bytes and read back',
    description: 'Sends four bytes over SPI and prints what comes back. Connect MOSI (11) to MISO (12) to see them echoed.',
    circuit: spiLoopbackCircuit,
    files: [
      {
        name: 'sketch.ino',
        text: String.raw`#include <SPI.h>

const int CHIP_SELECT_PIN = 10;
const unsigned long SPI_CLOCK_HZ = 1000000;
const byte PATTERN[] = {0x55, 0xAA, 0x01, 0xFF};

void setup() {
  Serial.begin(9600);
  pinMode(CHIP_SELECT_PIN, OUTPUT);
  digitalWrite(CHIP_SELECT_PIN, HIGH);  // deselected
  SPI.begin();
}

void loop() {
  SPI.beginTransaction(SPISettings(SPI_CLOCK_HZ, MSBFIRST, SPI_MODE0));
  digitalWrite(CHIP_SELECT_PIN, LOW);
  for (unsigned int i = 0; i < sizeof(PATTERN); i++) {
    byte received = SPI.transfer(PATTERN[i]);
    Serial.print("sent 0x");
    Serial.print(PATTERN[i], HEX);
    Serial.print(", got 0x");
    Serial.println(received, HEX);
  }
  digitalWrite(CHIP_SELECT_PIN, HIGH);
  SPI.endTransaction();
  delay(2000);
}
`,
      },
    ],
  },
  {
    id: 'spi-shift-register',
    name: 'Shift register counter',
    description: 'Counts in binary on eight LEDs behind a 74HC595 shift register, latched with pin 10.',
    files: [
      {
        name: 'sketch.ino',
        text: String.raw`#include <SPI.h>

const int LATCH_PIN = 10;  // connected to the register's RCLK pin
const int COUNT_DELAY_MS = 200;

byte value = 0;

void setup() {
  pinMode(LATCH_PIN, OUTPUT);
  SPI.begin();
}

void loop() {
  SPI.beginTransaction(SPISettings(1000000, MSBFIRST, SPI_MODE0));
  SPI.transfer(value);
  SPI.endTransaction();

  digitalWrite(LATCH_PIN, HIGH);  // copy the shifted bits to the outputs
  digitalWrite(LATCH_PIN, LOW);

  value++;
  delay(COUNT_DELAY_MS);
}
`,
      },
    ],
  },
];
