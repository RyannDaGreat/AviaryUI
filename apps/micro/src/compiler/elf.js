/** Minimal ELF32 little-endian reader: section table, memory sizes, global symbols. Pure; no dependencies. */

const ELF_MAGIC = [0x7f, 0x45, 0x4c, 0x46];
const CLASS_OFFSET = 4;
const DATA_OFFSET = 5;
const ELFCLASS32 = 1;
const ELFDATA2LSB = 1;
const EHDR_SHOFF = 0x20;
const EHDR_SHENTSIZE = 0x2e;
const EHDR_SHNUM = 0x30;
const EHDR_SHSTRNDX = 0x32;

const SHDR_NAME = 0;
const SHDR_TYPE = 4;
const SHDR_FLAGS = 8;
const SHDR_ADDR = 12;
const SHDR_OFFSET = 16;
const SHDR_SIZE = 20;
const SHDR_LINK = 24;

const SHT_SYMTAB = 2;
const SHF_ALLOC = 2;

const SYM_SIZE = 16;
const SYM_NAME = 0;
const SYM_INFO = 12;
const SYM_SHNDX = 14;
const SHN_UNDEF = 0;
const STB_GLOBAL = 1;
const STB_WEAK = 2;
const BINDING_SHIFT = 4;

/** AVR linker address space: flash is below 0x800000, SRAM at 0x800000+, EEPROM at 0x810000+. */
const DATA_SPACE_BASE = 0x800000;
const EEPROM_SPACE_BASE = 0x810000;

const decoder = new TextDecoder();

/**
 * Pure function. Reads a NUL-terminated ASCII string out of a byte array.
 *
 * @param {Uint8Array} bytes
 * @param {number} start
 * @returns {string}
 *
 * @example cString(new Uint8Array([104, 105, 0, 120]), 0) // 'hi'
 */
function cString(bytes, start) {
  let end = start;
  while (bytes[end] !== 0) end++;
  return decoder.decode(bytes.subarray(start, end));
}

/**
 * Pure function. Parses the section header table of an ELF32 little-endian file.
 *
 * @param {Uint8Array} bytes - whole ELF file
 * @returns {{name:string, type:number, flags:number, addr:number, offset:number, size:number, link:number}[]}
 *
 * @example readElfSections(elfBytes).map(s => s.name) // ['', '.text', '.data', '.bss', ...]
 */
export function readElfSections(bytes) {
  const isElf = ELF_MAGIC.every((b, i) => bytes[i] === b);
  if (!isElf) throw new Error('Not an ELF file (bad magic)');
  if (bytes[CLASS_OFFSET] !== ELFCLASS32 || bytes[DATA_OFFSET] !== ELFDATA2LSB) {
    throw new Error('Only 32-bit little-endian ELF files are supported');
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tableOffset = view.getUint32(EHDR_SHOFF, true);
  const entrySize = view.getUint16(EHDR_SHENTSIZE, true);
  const count = view.getUint16(EHDR_SHNUM, true);
  const namesIndex = view.getUint16(EHDR_SHSTRNDX, true);
  const raw = Array.from({ length: count }, (_, i) => {
    const at = tableOffset + i * entrySize;
    const u32 = (field) => view.getUint32(at + field, true);
    return { nameOffset: u32(SHDR_NAME), type: u32(SHDR_TYPE), flags: u32(SHDR_FLAGS), addr: u32(SHDR_ADDR), offset: u32(SHDR_OFFSET), size: u32(SHDR_SIZE), link: u32(SHDR_LINK) };
  });
  const names = raw[namesIndex];
  return raw.map(({ nameOffset, ...rest }) => ({ name: cString(bytes, names.offset + nameOffset), ...rest }));
}

/**
 * Pure function. Flash and RAM a linked AVR ELF needs, from its section table (no avr-size tool available).
 * Flash = every allocated section living in flash + the load image of initialised data (.data).
 * RAM = every allocated section in the data address space (.data + .bss + .noinit).
 *
 * @param {Uint8Array} bytes - linked ELF
 * @returns {{flashUsed:number, ramUsed:number, sections:{text:number, data:number, bss:number}}}
 *
 * @example elfSizes(blinkElf) // {flashUsed: 1018, ramUsed: 9, sections: {text: 1012, data: 6, bss: 3}}
 */
export function elfSizes(bytes) {
  const allocated = readElfSections(bytes).filter((s) => s.flags & SHF_ALLOC && s.size > 0);
  const inFlash = allocated.filter((s) => s.addr < DATA_SPACE_BASE);
  const inRam = allocated.filter((s) => s.addr >= DATA_SPACE_BASE && s.addr < EEPROM_SPACE_BASE);
  const sum = (list) => list.reduce((total, s) => total + s.size, 0);
  const sized = (name) => sum(allocated.filter((s) => s.name === name));
  const data = sized('.data');
  return { flashUsed: sum(inFlash) + data, ramUsed: sum(inRam), sections: { text: sized('.text'), data, bss: sized('.bss') } };
}

/**
 * Pure function. Names of the global and weak symbols an object file defines (what an `ar` symbol index lists).
 *
 * @param {Uint8Array} bytes - relocatable ELF object
 * @returns {string[]}
 *
 * @example elfDefinedSymbols(mainObject) // ['main', 'atexit', ...]
 */
export function elfDefinedSymbols(bytes) {
  const sections = readElfSections(bytes);
  const symtab = sections.find((s) => s.type === SHT_SYMTAB);
  if (!symtab) return [];
  const strtab = sections[symtab.link];
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const names = [];
  for (let at = symtab.offset; at < symtab.offset + symtab.size; at += SYM_SIZE) {
    const binding = view.getUint8(at + SYM_INFO) >> BINDING_SHIFT;
    const defined = view.getUint16(at + SYM_SHNDX, true) !== SHN_UNDEF;
    if (defined && (binding === STB_GLOBAL || binding === STB_WEAK)) names.push(cString(bytes, strtab.offset + view.getUint32(at + SYM_NAME, true)));
  }
  return names;
}
