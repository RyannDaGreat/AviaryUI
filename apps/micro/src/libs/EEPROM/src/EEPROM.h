// EEPROM.h - read and write the on-chip EEPROM (1 KiB on the ATmega328P) like arrays and variables.
// An API-compatible re-implementation written for Penguin Micro (not derived from any upstream source).
//
//   EEPROM.read(addr), EEPROM.write(addr, v), EEPROM.update(addr, v)   single bytes
//   EEPROM[addr]                                                       a byte you can read and assign
//   EEPROM.get(addr, variable), EEPROM.put(addr, variable)             any type (structs, floats, ...)
//   EEPROM.length()                                                    number of bytes
// Writes take about 3.4 ms each and the cells wear out after ~100000 writes: put()/update()/assignment skip
// bytes that already hold the value.
#ifndef EEPROM_H
#define EEPROM_H

#include <Arduino.h>
#include <avr/io.h>
#include <inttypes.h>

// Direct EEPROM register access (the bundled C library does not ship the device-specific eeprom_*() functions).

// Reads one byte; waits for a running write first.
static inline uint8_t eepromReadByte(uint16_t address) {
  while (EECR & _BV(EEPE)) {
  }
  EEAR = address;
  EECR |= _BV(EERE);
  return EEDR;
}

// Writes one byte (erase + write in one step) unless the cell already holds it. The write completes in the
// background (about 3.4 ms); the next EEPROM access waits for it.
static inline void eepromUpdateByte(uint16_t address, uint8_t value) {
  if (eepromReadByte(address) == value) return;
  EEAR = address;
  EEDR = value;
  const uint8_t sreg = SREG;
  cli();  // EEPE must follow EEMPE within four clock cycles
  EECR |= _BV(EEMPE);
  EECR |= _BV(EEPE);
  SREG = sreg;
}

// A reference to one EEPROM byte: behaves like a uint8_t variable that lives in the EEPROM.
struct EERef {
  EERef(const int index) : index(index) {}

  uint8_t operator*() const { return eepromReadByte(index); }
  operator uint8_t() const { return **this; }

  EERef& operator=(const EERef& ref) { return *this = *ref; }
  EERef& operator=(uint8_t in) { return update(in); }
  EERef& update(uint8_t in) {
    eepromUpdateByte(index, in);
    return *this;
  }

  EERef& operator+=(uint8_t in) { return *this = **this + in; }
  EERef& operator-=(uint8_t in) { return *this = **this - in; }
  EERef& operator*=(uint8_t in) { return *this = **this * in; }
  EERef& operator/=(uint8_t in) { return *this = **this / in; }
  EERef& operator^=(uint8_t in) { return *this = **this ^ in; }
  EERef& operator%=(uint8_t in) { return *this = **this % in; }
  EERef& operator&=(uint8_t in) { return *this = **this & in; }
  EERef& operator|=(uint8_t in) { return *this = **this | in; }
  EERef& operator<<=(uint8_t in) { return *this = **this << in; }
  EERef& operator>>=(uint8_t in) { return *this = **this >> in; }

  EERef& operator++() { return *this += 1; }
  EERef& operator--() { return *this -= 1; }
  uint8_t operator++(int) {
    const uint8_t old = **this;
    ++*this;
    return old;
  }
  uint8_t operator--(int) {
    const uint8_t old = **this;
    --*this;
    return old;
  }

  int index;
};

// A pointer-like cursor over EEPROM bytes (what EEPROM.begin() and end() return).
struct EEPtr {
  EEPtr(const int index) : index(index) {}

  operator int() const { return index; }
  EEPtr& operator=(int in) { return index = in, *this; }

  bool operator!=(const EEPtr& ptr) { return index != ptr.index; }
  EERef operator*() { return index; }

  EEPtr& operator++() { return ++index, *this; }
  EEPtr& operator--() { return --index, *this; }
  EEPtr operator++(int) { return index++; }
  EEPtr operator--(int) { return index--; }

  int index;
};

struct EEPROMClass {
  EERef operator[](const int idx) { return idx; }
  uint8_t read(int idx) { return EERef(idx); }
  void write(int idx, uint8_t val) { EERef(idx).update(val); }
  void update(int idx, uint8_t val) { EERef(idx).update(val); }
  uint16_t length() { return E2END + 1; }

  EEPtr begin() { return 0x00; }
  EEPtr end() { return length(); }

  // Reads sizeof(T) bytes starting at idx into t.
  template <typename T>
  T& get(int idx, T& t) {
    uint8_t* ptr = (uint8_t*)&t;
    EEPtr e = idx;
    for (int count = sizeof(T); count; --count, ++e) *ptr++ = *e;
    return t;
  }

  // Writes the bytes of t starting at idx (only the bytes that changed).
  template <typename T>
  const T& put(int idx, const T& t) {
    const uint8_t* ptr = (const uint8_t*)&t;
    EEPtr e = idx;
    for (int count = sizeof(T); count; --count, ++e) (*e).update(*ptr++);
    return t;
  }
};

static EEPROMClass EEPROM;

#endif  // EEPROM_H
