import {
  CPU, AVRTimer, timer0Config, timer1Config, timer2Config, AVRIOPort, portBConfig, portCConfig, portDConfig, AVRUSART,
  usart0Config, AVRADC, adcConfig, AVRTWI, twiConfig, AVRSPI, spiConfig, AVREEPROM, eepromConfig,
} from "avr8js";
import {CPU_HZ, SRAM_BYTES} from "./constants.js";

/**
 * Command. Builds a fresh ATmega328P: CPU, timers 0-2, ports B/C/D, USART0, ADC, TWI, SPI and EEPROM. Creating a new
 * chip is how the simulator resets (avr8js CPU.reset does not clear SRAM or the peripherals). Flash and the EEPROM
 * backend are passed in, so they survive.
 *
 * TWI answers NACK to every address (a bus scan finds nothing); SPI loops MOSI back to MISO.
 *
 * @param {Uint16Array} progMem - flash as 16-bit words, (FLASH_BYTES / 2)
 * @param {object} eepromBackend - an avr8js EEPROMMemoryBackend (1024 bytes)
 * @returns {{cpu: CPU, ports: {B: AVRIOPort, C: AVRIOPort, D: AVRIOPort}, usart: AVRUSART, adc: AVRADC, twi: AVRTWI, spi: AVRSPI}}
 */
export function createMcu(progMem, eepromBackend) {
  const cpu = new CPU(progMem, SRAM_BYTES);
  for (const config of [timer0Config, timer1Config, timer2Config]) new AVRTimer(cpu, config);
  const ports = {B: new AVRIOPort(cpu, portBConfig), C: new AVRIOPort(cpu, portCConfig), D: new AVRIOPort(cpu, portDConfig)};
  const usart = new AVRUSART(cpu, usart0Config, CPU_HZ);
  const adc = new AVRADC(cpu, adcConfig);
  const twi = new AVRTWI(cpu, twiConfig, CPU_HZ); // default handler NACKs every address
  const spi = new AVRSPI(cpu, spiConfig, CPU_HZ);
  spi.onTransfer = byte => byte;
  new AVREEPROM(cpu, eepromBackend, eepromConfig);
  return {cpu, ports, usart, adc, twi, spi};
}

/**
 * Pure function. Port letter and bit of an MCU pin index (0..13 = D0..D13, 14..19 = A0..A5).
 *
 * @param {number} pin
 * @returns {{port: "B"|"C"|"D", bit: number}}
 *
 * @example pinPortBit(13) // {port: "B", bit: 5}
 * @example pinPortBit(2) // {port: "D", bit: 2}
 * @example pinPortBit(14) // {port: "C", bit: 0}
 */
export function pinPortBit(pin) {
  const FIRST_PORTB_PIN = 8, FIRST_PORTC_PIN = 14;
  if (pin < FIRST_PORTB_PIN) return {port: "D", bit: pin};
  if (pin < FIRST_PORTC_PIN) return {port: "B", bit: pin - FIRST_PORTB_PIN};
  return {port: "C", bit: pin - FIRST_PORTC_PIN};
}

/**
 * Pure function. The MCU pin index of a port bit, or -1 for a bit with no header pin (PB6, PB7, PC6, PC7).
 *
 * @param {"B"|"C"|"D"} port
 * @param {number} bit
 * @returns {number}
 *
 * @example mcuPinOfPortBit("B", 5) // 13
 * @example mcuPinOfPortBit("D", 7) // 7
 * @example mcuPinOfPortBit("B", 7) // -1
 */
export function mcuPinOfPortBit(port, bit) {
  const WIRED_BITS = {D: 8, B: 6, C: 6}, FIRST_PIN = {D: 0, B: 8, C: 14};
  return bit < WIRED_BITS[port] ? FIRST_PIN[port] + bit : -1;
}
