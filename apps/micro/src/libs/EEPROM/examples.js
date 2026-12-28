/** Example sketches of the EEPROM library (original code). */
export const EEPROM_EXAMPLES = [
  {
    id: 'eeprom-counter',
    name: 'Reset counter',
    description: 'Counts how often the board has been reset; the number survives power-off because it lives in EEPROM.',
    files: [
      {
        name: 'sketch.ino',
        text: String.raw`#include <EEPROM.h>

const int COUNTER_ADDRESS = 0;
const unsigned int ERASED = 0xFFFF;  // a never-written EEPROM cell reads as all ones

void setup() {
  Serial.begin(9600);

  unsigned int starts;
  EEPROM.get(COUNTER_ADDRESS, starts);
  if (starts == ERASED) {
    starts = 0;
  }
  starts++;
  EEPROM.put(COUNTER_ADDRESS, starts);

  Serial.print("Started ");
  Serial.print(starts);
  Serial.println(" time(s).");
}

void loop() {
}
`,
      },
    ],
  },
  {
    id: 'eeprom-settings',
    name: 'Save a settings struct',
    description: 'Stores a whole struct with put() and loads it back with get(), using a marker byte to detect first use.',
    files: [
      {
        name: 'sketch.ino',
        text: String.raw`#include <EEPROM.h>

struct Settings {
  byte magic;        // tells us the EEPROM holds real settings
  int brightness;
  float gain;
};

const int SETTINGS_ADDRESS = 16;
const byte MAGIC = 0xA5;

Settings settings;

void setup() {
  Serial.begin(9600);
  EEPROM.get(SETTINGS_ADDRESS, settings);

  if (settings.magic != MAGIC) {
    Serial.println("No saved settings, writing defaults.");
    settings.magic = MAGIC;
    settings.brightness = 128;
    settings.gain = 1.5;
  } else {
    Serial.println("Loaded saved settings.");
    settings.brightness += 1;  // change something so each run saves a new value
  }

  EEPROM.put(SETTINGS_ADDRESS, settings);
  Serial.print("brightness = ");
  Serial.println(settings.brightness);
  Serial.print("gain = ");
  Serial.println(settings.gain);
}

void loop() {
}
`,
      },
    ],
  },
  {
    id: 'eeprom-dump',
    name: 'Dump the first bytes',
    description: 'Prints the first 64 EEPROM bytes as hexadecimal, 16 per line.',
    files: [
      {
        name: 'sketch.ino',
        text: String.raw`#include <EEPROM.h>

const int BYTES_TO_SHOW = 64;
const int BYTES_PER_LINE = 16;

void setup() {
  Serial.begin(9600);
  Serial.print("EEPROM size: ");
  Serial.print(EEPROM.length());
  Serial.println(" bytes");

  for (int address = 0; address < BYTES_TO_SHOW; address++) {
    byte value = EEPROM.read(address);
    if (value < 0x10) {
      Serial.print('0');
    }
    Serial.print(value, HEX);
    Serial.print((address + 1) % BYTES_PER_LINE == 0 ? '\n' : ' ');
  }
}

void loop() {
}
`,
      },
    ],
  },
];
