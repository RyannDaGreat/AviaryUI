// attachInterrupt() / detachInterrupt() for the two external interrupt pins of the ATmega328P (INT0 = pin 2,
// INT1 = pin 3). Original implementation: the board package ships no object for it, so pack-toolchain.mjs
// compiles this file and adds it to libcore.a (the linker only pulls it in when a sketch calls these functions).
#include <Arduino.h>
#include <avr/interrupt.h>
#include <avr/io.h>

static const uint8_t EXTERNAL_INTERRUPT_COUNT = 2;
static const uint8_t MODE_BITS = 3;  // ISCx1:ISCx0 -> 0 LOW, 1 CHANGE, 2 FALLING, 3 RISING (same numbers as the mode constants)

typedef void (*Handler)(void);
static Handler volatile handlers[EXTERNAL_INTERRUPT_COUNT];

void attachInterrupt(uint8_t interruptNum, void (*userFunc)(void), int mode) {
  if (interruptNum >= EXTERNAL_INTERRUPT_COUNT) return;  // only INT0 and INT1 exist on this chip
  handlers[interruptNum] = userFunc;
  const uint8_t sreg = SREG;
  cli();
  if (interruptNum == 0) {
    EICRA = (EICRA & ~(MODE_BITS << ISC00)) | ((mode & MODE_BITS) << ISC00);
    EIFR = _BV(INTF0);  // drop an edge that happened before attaching
    EIMSK |= _BV(INT0);
  } else {
    EICRA = (EICRA & ~(MODE_BITS << ISC10)) | ((mode & MODE_BITS) << ISC10);
    EIFR = _BV(INTF1);
    EIMSK |= _BV(INT1);
  }
  SREG = sreg;
}

void detachInterrupt(uint8_t interruptNum) {
  if (interruptNum >= EXTERNAL_INTERRUPT_COUNT) return;
  if (interruptNum == 0) EIMSK &= ~_BV(INT0);
  else EIMSK &= ~_BV(INT1);
  handlers[interruptNum] = 0;
}

ISR(INT0_vect) {
  Handler handler = handlers[0];
  if (handler) handler();
}

ISR(INT1_vect) {
  Handler handler = handlers[1];
  if (handler) handler();
}
