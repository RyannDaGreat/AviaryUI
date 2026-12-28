// The eeprom_read_*, eeprom_write_* and eeprom_update_* functions declared in <avr/eeprom.h>. The C library shipped
// with the board package has no device-specific part, so these are written against the EEPROM registers.
// pack-toolchain.mjs compiles this file into libcore.a (linked only when a sketch calls one of them).
#include <avr/eeprom.h>
#include <avr/interrupt.h>
#include <avr/io.h>
#include <stddef.h>

static uint8_t readByte(uint16_t address) {
  while (EECR & _BV(EEPE)) {
  }
  EEAR = address;
  EECR |= _BV(EERE);
  return EEDR;
}

static void writeByte(uint16_t address, uint8_t value) {
  while (EECR & _BV(EEPE)) {
  }
  EEAR = address;
  EEDR = value;
  const uint8_t sreg = SREG;
  cli();  // EEPE must follow EEMPE within four clock cycles
  EECR |= _BV(EEMPE);
  EECR |= _BV(EEPE);
  SREG = sreg;
}

static void updateByte(uint16_t address, uint8_t value) {
  if (readByte(address) != value) writeByte(address, value);
}

void eeprom_read_block(void* dst, const void* src, size_t n) {
  uint8_t* out = (uint8_t*)dst;
  uint16_t address = (uint16_t)src;
  while (n--) *out++ = readByte(address++);
}

void eeprom_write_block(const void* src, void* dst, size_t n) {
  const uint8_t* in = (const uint8_t*)src;
  uint16_t address = (uint16_t)dst;
  while (n--) writeByte(address++, *in++);
}

void eeprom_update_block(const void* src, void* dst, size_t n) {
  const uint8_t* in = (const uint8_t*)src;
  uint16_t address = (uint16_t)dst;
  while (n--) updateByte(address++, *in++);
}

uint8_t eeprom_read_byte(const uint8_t* p) { return readByte((uint16_t)p); }
void eeprom_write_byte(uint8_t* p, uint8_t value) { writeByte((uint16_t)p, value); }
void eeprom_update_byte(uint8_t* p, uint8_t value) { updateByte((uint16_t)p, value); }

uint16_t eeprom_read_word(const uint16_t* p) {
  uint16_t value;
  eeprom_read_block(&value, p, sizeof value);
  return value;
}
uint32_t eeprom_read_dword(const uint32_t* p) {
  uint32_t value;
  eeprom_read_block(&value, p, sizeof value);
  return value;
}
float eeprom_read_float(const float* p) {
  float value;
  eeprom_read_block(&value, p, sizeof value);
  return value;
}

void eeprom_write_word(uint16_t* p, uint16_t value) { eeprom_write_block(&value, p, sizeof value); }
void eeprom_write_dword(uint32_t* p, uint32_t value) { eeprom_write_block(&value, p, sizeof value); }
void eeprom_write_float(float* p, float value) { eeprom_write_block(&value, p, sizeof value); }

void eeprom_update_word(uint16_t* p, uint16_t value) { eeprom_update_block(&value, p, sizeof value); }
void eeprom_update_dword(uint32_t* p, uint32_t value) { eeprom_update_block(&value, p, sizeof value); }
void eeprom_update_float(float* p, float value) { eeprom_update_block(&value, p, sizeof value); }
