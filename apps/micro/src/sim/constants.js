/** Shared constants of the simulator. Units are in the name or the comment. */

/** CPU clock of the Uno-class board (Hz). */
export const CPU_HZ = 16_000_000;
export const CYCLES_PER_MS = CPU_HZ / 1000;
export const CYCLES_PER_US = CPU_HZ / 1_000_000;

/** Flash of the ATmega328P (bytes). */
export const FLASH_BYTES = 0x8000;
/** SRAM of the ATmega328P (bytes). */
export const SRAM_BYTES = 2048;
/** EEPROM of the ATmega328P (bytes). */
export const EEPROM_BYTES = 1024;

/** Supply voltages (V). */
export const VCC_VOLTS = 5;
export const V3V3_VOLTS = 3.3;

/** Logic thresholds for reading an analog node as a digital level (V): half of VCC. */
export const LOGIC_THRESHOLD_VOLTS = VCC_VOLTS / 2;

/** Names of the MCU pins in index order: index 0..13 = D0..D13, 14..19 = A0..A5. */
export const MCU_PIN_NAMES = [
  "D0", "D1", "D2", "D3", "D4", "D5", "D6", "D7", "D8", "D9", "D10", "D11", "D12", "D13",
  "A0", "A1", "A2", "A3", "A4", "A5",
];
export const MCU_PIN_COUNT = MCU_PIN_NAMES.length;
export const ANALOG_PIN_COUNT = 6;
export const FIRST_ANALOG_PIN = 14;
/** Index of D13 (the on-board LED pin). */
export const BUILTIN_LED_PIN = 13;

/** Pin modes as the snapshot reports them. */
export const MODE_IN = "in";
export const MODE_OUT = "out";
export const MODE_PULLUP = "pullup";

/**
 * What an MCU pin does to its net, as the level resolver sees it. LOW and HIGH are 0 and 1 on purpose: an output
 * pin's drive value is its level.
 */
export const DRIVE_LOW = 0;
export const DRIVE_HIGH = 1;
export const DRIVE_HIZ = -1;
export const DRIVE_PULLUP = 2;

/** Result of a level query for a net nobody drives. */
export const LEVEL_FLOATING = -1;
