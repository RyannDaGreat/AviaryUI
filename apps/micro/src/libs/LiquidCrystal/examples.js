import {lcdExampleCircuit} from '../circuits.js';
/** Example sketches of the LiquidCrystal library (original code). */
export const LIQUIDCRYSTAL_EXAMPLES = [
  {
    id: 'lcd-hello',
    name: 'Hello, world',
    description: 'Prints a greeting on a 16x2 character LCD and counts the seconds since reset on the second row.',
    circuit: lcdExampleCircuit,
    files: [
      {
        name: 'sketch.ino',
        text: String.raw`#include <LiquidCrystal.h>

// LCD pins: RS, ENABLE, D4, D5, D6, D7
LiquidCrystal lcd(12, 11, 5, 4, 3, 2);

void setup() {
  lcd.begin(16, 2);  // 16 columns, 2 rows
  lcd.print("Hello");
}

void loop() {
  lcd.setCursor(0, 1);  // column 0 of the second row
  lcd.print(millis() / 1000);
  lcd.print(" s since reset");
  delay(250);
}
`,
      },
    ],
  },
  {
    id: 'lcd-scroll',
    name: 'Scroll and custom characters',
    description: 'Draws a heart and a smiley from custom 5x8 glyphs and scrolls the display sideways.',
    circuit: lcdExampleCircuit,
    files: [
      {
        name: 'sketch.ino',
        text: String.raw`#include <LiquidCrystal.h>

LiquidCrystal lcd(12, 11, 5, 4, 3, 2);

// Each glyph is 8 rows; the low 5 bits of each byte are the pixels of that row.
byte heart[8] = {
  0b00000,
  0b01010,
  0b11111,
  0b11111,
  0b11111,
  0b01110,
  0b00100,
  0b00000,
};
byte smiley[8] = {
  0b00000,
  0b01010,
  0b01010,
  0b00000,
  0b10001,
  0b01110,
  0b00000,
  0b00000,
};

const int HEART_SLOT = 0;
const int SMILEY_SLOT = 1;
const int SCROLL_DELAY_MS = 300;

void setup() {
  lcd.begin(16, 2);
  lcd.createChar(HEART_SLOT, heart);
  lcd.createChar(SMILEY_SLOT, smiley);
  lcd.setCursor(0, 0);  // createChar() leaves the cursor in character memory
  lcd.write(byte(HEART_SLOT));
  lcd.print(" scrolling ");
  lcd.write(byte(SMILEY_SLOT));
}

void loop() {
  for (int i = 0; i < 16; i++) {
    lcd.scrollDisplayLeft();
    delay(SCROLL_DELAY_MS);
  }
  for (int i = 0; i < 16; i++) {
    lcd.scrollDisplayRight();
    delay(SCROLL_DELAY_MS);
  }
}
`,
      },
    ],
  },
  {
    id: 'lcd-cursor',
    name: 'Cursor and blink',
    description: 'Types a message one letter at a time with a blinking cursor, then clears the display.',
    circuit: lcdExampleCircuit,
    files: [
      {
        name: 'sketch.ino',
        text: String.raw`#include <LiquidCrystal.h>

LiquidCrystal lcd(12, 11, 5, 4, 3, 2);

const char MESSAGE[] = "Typing...";
const int TYPE_DELAY_MS = 200;

void setup() {
  lcd.begin(16, 2);
  lcd.cursor();
  lcd.blink();
}

void loop() {
  lcd.clear();
  for (int i = 0; MESSAGE[i] != 0; i++) {
    lcd.write(MESSAGE[i]);
    delay(TYPE_DELAY_MS);
  }
  delay(1500);
}
`,
      },
    ],
  },
];
