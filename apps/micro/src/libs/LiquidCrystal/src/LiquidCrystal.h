// LiquidCrystal.h - driver for HD44780 character LCDs (16x2, 20x4, ...) wired directly to the pins.
// An API-compatible re-implementation written for Penguin Micro (not derived from any upstream source).
//
// Supports 4-bit mode (rs, [rw], enable, d4..d7) and 8-bit mode (rs, [rw], enable, d0..d7).
// begin() performs the datasheet "initialisation by instruction" sequence, with the real delays.
#ifndef LIQUIDCRYSTAL_H
#define LIQUIDCRYSTAL_H

#include <Arduino.h>
#include <Print.h>
#include <inttypes.h>

// HD44780 instructions
#define LCD_CLEARDISPLAY 0x01
#define LCD_RETURNHOME 0x02
#define LCD_ENTRYMODESET 0x04
#define LCD_DISPLAYCONTROL 0x08
#define LCD_CURSORSHIFT 0x10
#define LCD_FUNCTIONSET 0x20
#define LCD_SETCGRAMADDR 0x40
#define LCD_SETDDRAMADDR 0x80

// entry mode flags
#define LCD_ENTRYRIGHT 0x00
#define LCD_ENTRYLEFT 0x02
#define LCD_ENTRYSHIFTINCREMENT 0x01
#define LCD_ENTRYSHIFTDECREMENT 0x00

// display control flags
#define LCD_DISPLAYON 0x04
#define LCD_DISPLAYOFF 0x00
#define LCD_CURSORON 0x02
#define LCD_CURSOROFF 0x00
#define LCD_BLINKON 0x01
#define LCD_BLINKOFF 0x00

// cursor / display shift flags
#define LCD_DISPLAYMOVE 0x08
#define LCD_CURSORMOVE 0x00
#define LCD_MOVERIGHT 0x04
#define LCD_MOVELEFT 0x00

// function set flags
#define LCD_8BITMODE 0x10
#define LCD_4BITMODE 0x00
#define LCD_2LINE 0x08
#define LCD_1LINE 0x00
#define LCD_5x10DOTS 0x04
#define LCD_5x8DOTS 0x00

class LiquidCrystal : public Print {
 public:
  // 4-bit mode, RW tied to ground
  LiquidCrystal(uint8_t rs, uint8_t enable, uint8_t d4, uint8_t d5, uint8_t d6, uint8_t d7) { init(true, rs, NO_PIN, enable, 0, 0, 0, 0, d4, d5, d6, d7); }
  // 4-bit mode with a RW pin
  LiquidCrystal(uint8_t rs, uint8_t rw, uint8_t enable, uint8_t d4, uint8_t d5, uint8_t d6, uint8_t d7) { init(true, rs, rw, enable, 0, 0, 0, 0, d4, d5, d6, d7); }
  // 8-bit mode, RW tied to ground
  LiquidCrystal(uint8_t rs, uint8_t enable, uint8_t d0, uint8_t d1, uint8_t d2, uint8_t d3, uint8_t d4, uint8_t d5, uint8_t d6, uint8_t d7) { init(false, rs, NO_PIN, enable, d0, d1, d2, d3, d4, d5, d6, d7); }
  // 8-bit mode with a RW pin
  LiquidCrystal(uint8_t rs, uint8_t rw, uint8_t enable, uint8_t d0, uint8_t d1, uint8_t d2, uint8_t d3, uint8_t d4, uint8_t d5, uint8_t d6, uint8_t d7) { init(false, rs, rw, enable, d0, d1, d2, d3, d4, d5, d6, d7); }

  // Powers up the controller. Takes about 55 ms. Call once in setup().
  void begin(uint8_t cols, uint8_t lines, uint8_t dotsize = LCD_5x8DOTS) {
    if (lines > 1) _displayfunction |= LCD_2LINE;
    _numlines = lines;
    setRowOffsets(0x00, 0x40, 0x00 + cols, 0x40 + cols);
    if (dotsize != LCD_5x8DOTS && lines == 1) _displayfunction |= LCD_5x10DOTS;

    pinMode(_rs_pin, OUTPUT);
    if (_rw_pin != NO_PIN) pinMode(_rw_pin, OUTPUT);
    pinMode(_enable_pin, OUTPUT);
    for (uint8_t i = 0; i < dataPinCount(); i++) pinMode(_data_pins[i], OUTPUT);

    delay(50);  // the controller needs more than 40 ms after its supply rises
    digitalWrite(_rs_pin, LOW);
    digitalWrite(_enable_pin, LOW);
    if (_rw_pin != NO_PIN) digitalWrite(_rw_pin, LOW);

    if (_displayfunction & LCD_8BITMODE) {
      command(LCD_FUNCTIONSET | _displayfunction);
      delayMicroseconds(4500);
      command(LCD_FUNCTIONSET | _displayfunction);
      delayMicroseconds(150);
      command(LCD_FUNCTIONSET | _displayfunction);
    } else {
      write4bits(0x03);  // three times "8-bit mode" to get a known state, then switch to 4-bit
      delayMicroseconds(4500);
      write4bits(0x03);
      delayMicroseconds(4500);
      write4bits(0x03);
      delayMicroseconds(150);
      write4bits(0x02);
    }
    command(LCD_FUNCTIONSET | _displayfunction);
    _displaycontrol = LCD_DISPLAYON | LCD_CURSOROFF | LCD_BLINKOFF;
    display();
    clear();
    _displaymode = LCD_ENTRYLEFT | LCD_ENTRYSHIFTDECREMENT;
    command(LCD_ENTRYMODESET | _displaymode);
  }

  // DDRAM start address of each display row (some 16x4 and 20x4 modules differ from the default).
  void setRowOffsets(int row0, int row1, int row2, int row3) {
    _row_offsets[0] = row0;
    _row_offsets[1] = row1;
    _row_offsets[2] = row2;
    _row_offsets[3] = row3;
  }

  void clear() {
    command(LCD_CLEARDISPLAY);
    delayMicroseconds(2000);  // takes 1.52 ms
  }

  void home() {
    command(LCD_RETURNHOME);
    delayMicroseconds(2000);
  }

  // Moves the cursor; row is clamped to the last configured row.
  void setCursor(uint8_t col, uint8_t row) {
    const uint8_t maxRows = sizeof(_row_offsets) / sizeof(*_row_offsets);
    if (row >= maxRows) row = maxRows - 1;
    if (row >= _numlines) row = _numlines - 1;
    command(LCD_SETDDRAMADDR | (col + _row_offsets[row]));
  }

  void noDisplay() { _displaycontrol &= ~LCD_DISPLAYON; command(LCD_DISPLAYCONTROL | _displaycontrol); }
  void display() { _displaycontrol |= LCD_DISPLAYON; command(LCD_DISPLAYCONTROL | _displaycontrol); }
  void noCursor() { _displaycontrol &= ~LCD_CURSORON; command(LCD_DISPLAYCONTROL | _displaycontrol); }
  void cursor() { _displaycontrol |= LCD_CURSORON; command(LCD_DISPLAYCONTROL | _displaycontrol); }
  void noBlink() { _displaycontrol &= ~LCD_BLINKON; command(LCD_DISPLAYCONTROL | _displaycontrol); }
  void blink() { _displaycontrol |= LCD_BLINKON; command(LCD_DISPLAYCONTROL | _displaycontrol); }

  void scrollDisplayLeft() { command(LCD_CURSORSHIFT | LCD_DISPLAYMOVE | LCD_MOVELEFT); }
  void scrollDisplayRight() { command(LCD_CURSORSHIFT | LCD_DISPLAYMOVE | LCD_MOVERIGHT); }

  void leftToRight() { _displaymode |= LCD_ENTRYLEFT; command(LCD_ENTRYMODESET | _displaymode); }
  void rightToLeft() { _displaymode &= ~LCD_ENTRYLEFT; command(LCD_ENTRYMODESET | _displaymode); }
  void autoscroll() { _displaymode |= LCD_ENTRYSHIFTINCREMENT; command(LCD_ENTRYMODESET | _displaymode); }
  void noAutoscroll() { _displaymode &= ~LCD_ENTRYSHIFTINCREMENT; command(LCD_ENTRYMODESET | _displaymode); }

  // Stores a 5x8 glyph (8 row bytes, low 5 bits used) in one of the 8 custom character slots, then use write(slot).
  void createChar(uint8_t location, const uint8_t charmap[]) {
    location &= 0x7;
    command(LCD_SETCGRAMADDR | (location << 3));
    for (uint8_t i = 0; i < 8; i++) write(charmap[i]);
  }

  // Sends one instruction byte (RS low).
  void command(uint8_t value) { send(value, LOW); }

  // Sends one character / data byte (RS high). Print's print() and println() end up here.
  virtual size_t write(uint8_t value) {
    send(value, HIGH);
    return 1;
  }
  using Print::write;

 private:
  enum : uint8_t { NO_PIN = 0xFF };

  void init(bool fourbit, uint8_t rs, uint8_t rw, uint8_t enable, uint8_t d0, uint8_t d1, uint8_t d2, uint8_t d3, uint8_t d4, uint8_t d5, uint8_t d6, uint8_t d7) {
    _rs_pin = rs;
    _rw_pin = rw;
    _enable_pin = enable;
    _data_pins[0] = d0;
    _data_pins[1] = d1;
    _data_pins[2] = d2;
    _data_pins[3] = d3;
    _data_pins[4] = d4;
    _data_pins[5] = d5;
    _data_pins[6] = d6;
    _data_pins[7] = d7;
    if (fourbit) {  // 4-bit wiring: the four wired pins become data pins 0..3
      for (uint8_t i = 0; i < 4; i++) _data_pins[i] = _data_pins[i + 4];
      _displayfunction = LCD_4BITMODE | LCD_1LINE | LCD_5x8DOTS;
    } else {
      _displayfunction = LCD_8BITMODE | LCD_1LINE | LCD_5x8DOTS;
    }
    _displaycontrol = 0;
    _displaymode = 0;
    _numlines = 1;
  }

  uint8_t dataPinCount() const { return (_displayfunction & LCD_8BITMODE) ? 8 : 4; }

  void send(uint8_t value, uint8_t mode) {
    digitalWrite(_rs_pin, mode);
    if (_rw_pin != NO_PIN) digitalWrite(_rw_pin, LOW);
    if (_displayfunction & LCD_8BITMODE) {
      write8bits(value);
    } else {
      write4bits(value >> 4);
      write4bits(value);
    }
  }

  // Puts the data on the pins first, then pulses ENABLE (the controller samples on the falling edge).
  void write4bits(uint8_t value) {
    for (uint8_t i = 0; i < 4; i++) digitalWrite(_data_pins[i], (value >> i) & 0x01);
    pulseEnable();
  }

  void write8bits(uint8_t value) {
    for (uint8_t i = 0; i < 8; i++) digitalWrite(_data_pins[i], (value >> i) & 0x01);
    pulseEnable();
  }

  // ENABLE must stay high at least 450 ns; the instruction then needs more than 37 us to execute.
  void pulseEnable() {
    digitalWrite(_enable_pin, LOW);
    delayMicroseconds(2);
    digitalWrite(_enable_pin, HIGH);
    delayMicroseconds(2);
    digitalWrite(_enable_pin, LOW);
    delayMicroseconds(100);
  }

  uint8_t _rs_pin;
  uint8_t _rw_pin;
  uint8_t _enable_pin;
  uint8_t _data_pins[8];
  uint8_t _displayfunction;
  uint8_t _displaycontrol;
  uint8_t _displaymode;
  uint8_t _numlines;
  uint8_t _row_offsets[4];
};

#endif  // LIQUIDCRYSTAL_H
