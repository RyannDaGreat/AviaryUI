/** Shared constants of the in-browser AVR compile pipeline (ATmega328P, Uno-compatible board at 16 MHz). */

export const MCU = 'atmega328p';
export const MULTILIB = 'avr5';
export const CPU_HZ = 16000000;

/** Flash an Uno-compatible board offers a sketch: 32 KiB minus the 512-byte bootloader. */
export const FLASH_MAX = 32256;
export const RAM_MAX = 2048;

/** Address of the first SRAM byte as the linker sees it. 0x60-0xFF are I/O registers, so SRAM starts at 0x100. */
export const RAM_ORIGIN = 0x800100;

/** Virtual folders inside the compiler tools' in-memory file systems. */
export const SKETCH_DIR = '/sketch';
export const BUILD_DIR = '/build';

/** Name under which the merged tab sources are compiled; diagnostics report the original tab names via #line. */
export const MAIN_TAB_NAME = 'sketch.ino';

/** Virtual folders inside the packed toolchain (see scripts/pack-toolchain.mjs). */
export const SYSROOT_DIRS = ['/sysroot/gcc/include', '/sysroot/avr/include'];
export const CORE_INCLUDE_DIRS = ['/arduino/core', '/arduino/variant'];
export const LIBS_DIR = '/libs';
export const LDSCRIPT_PATH = '/ldscripts/avr5.xn';
export const CRT_PATH = '/libs/crtatmega328p.o';

/** Names of the four wasm tools, in pipeline order. */
export const TOOL_NAMES = ['cc1plus', 'avr-as', 'avr-ld', 'avr-objcopy'];

/** Defines every translation unit is compiled with, like the real board package for an Uno. */
export const COMPILE_DEFINES = [
  '__AVR_ATmega328P__',
  '__AVR_DEVICE_NAME__=atmega328p',
  `F_CPU=${CPU_HZ}L`,
  'ARDUINO=10819',
  'ARDUINO_AVR_UNO',
  'ARDUINO_ARCH_AVR',
];

/** Flags of the original package plus -Wall; -fpermissive is NOT used so errors match the real toolchain. */
export const COMPILE_FLAGS = [
  '-Wall',
  '-Wno-unused-parameter',
  '-fmessage-length=0',
  '-Os',
  '-std=gnu++11',
  '-fno-exceptions',
  '-fno-threadsafe-statics',
  '-fno-rtti',
  '-fno-enforce-eh-specs',
  '-ffunction-sections',
  '-fdata-sections',
];
