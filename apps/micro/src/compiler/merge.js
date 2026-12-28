/** Turns the editor's tabs into translation units the way the real IDE does. Pure. */
import { addPrototypes } from './prototypes.js';
import { MAIN_TAB_NAME, SKETCH_DIR } from './constants.js';

const HEADER_EXTENSIONS = ['.h', '.hpp', '.hh', '.hxx', '.inc', '.tcc', '.ipp'];
const CPP_EXTENSIONS = ['.cpp', '.cc', '.cxx'];
const UNSUPPORTED = { c: 'C source tabs (.c) are not supported: rename the tab to .cpp', asm: 'Assembly tabs (.S/.s) are not supported', unknown: 'Unsupported tab type' };
const ARDUINO_INCLUDE = '#include <Arduino.h>\n';

/**
 * Pure function. What a tab is, from its file name.
 *
 * @param {string} name - e.g. 'util.cpp'
 * @returns {'ino'|'cpp'|'header'|'c'|'asm'|'unknown'}
 *
 * @example tabKind('sketch.ino') // 'ino'
 * @example tabKind('Motor.h') // 'header'
 */
export function tabKind(name) {
  const lower = name.toLowerCase();
  const endsWith = (list) => list.some((ext) => lower.endsWith(ext));
  if (lower.endsWith('.ino') || lower.endsWith('.pde')) return 'ino';
  if (endsWith(CPP_EXTENSIONS)) return 'cpp';
  if (endsWith(HEADER_EXTENSIONS)) return 'header';
  if (lower.endsWith('.c')) return 'c';
  if (lower.endsWith('.s')) return 'asm';
  return 'unknown';
}

/**
 * Pure function. Orders `.ino` tabs: the main sketch tab first, the others by name.
 *
 * @param {{name:string}[]} inoFiles - in editor order
 * @returns {{name:string}[]}
 *
 * @example orderInoTabs([{name: 'b.ino'}, {name: 'sketch.ino'}, {name: 'a.ino'}]).map(f => f.name) // ['sketch.ino', 'a.ino', 'b.ino']
 */
export function orderInoTabs(inoFiles) {
  const main = inoFiles.find((f) => f.name === MAIN_TAB_NAME) ?? inoFiles[0];
  const others = inoFiles.filter((f) => f !== main).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  return [main, ...others];
}

/**
 * Pure function. Escapes a file name for use inside a `#line` directive string.
 *
 * @param {string} name
 * @returns {string}
 *
 * @example lineDirectiveName('a"b.ino') // 'a\\"b.ino'
 */
const lineDirectiveName = (name) => name.replace(/["\\]/g, '\\$&');

/**
 * Pure function. Merges `.ino` tabs into one C++ text: `#include <Arduino.h>`, then each tab preceded by
 * `#line 1 "name"`, then function prototypes. Diagnostics therefore report the tab's own name and line.
 *
 * @param {{name:string, text:string}[]} inoFiles - non-empty, in any order
 * @returns {{text:string, prototypes:string[]}}
 *
 * @example mergeInoTabs([{name: 'sketch.ino', text: 'void setup() {}\nvoid loop() {}'}]).text.split('\n')[0] // '#include <Arduino.h>'
 */
export function mergeInoTabs(inoFiles) {
  const body = orderInoTabs(inoFiles)
    .map((f) => `#line 1 "${lineDirectiveName(f.name)}"\n${f.text.endsWith('\n') ? f.text : `${f.text}\n`}`)
    .join('');
  return addPrototypes(ARDUINO_INCLUDE + body);
}

/**
 * Pure function. Plans what to compile and which files the compiler's virtual disk needs.
 *
 * @param {{name:string, text:string}[]} files - editor tabs
 * @returns {{units:{name:string, path:string, text:string}[], supportFiles:{path:string, text:string}[],
 *   problems:{file:string, message:string}[], prototypes:string[]}}
 *   `units` are compiled separately (merged .ino unit first); `supportFiles` are headers on the include path.
 *
 * @example planUnits([{name: 'sketch.ino', text: 'void setup(){}void loop(){}'}, {name: 'm.h', text: ''}]).units.length // 1
 */
export function planUnits(files) {
  const kindOf = (f) => tabKind(f.name);
  const inos = files.filter((f) => kindOf(f) === 'ino');
  const merged = inos.length ? mergeInoTabs(inos) : { text: '', prototypes: [] };
  const units = [];
  if (inos.length) {
    const mainName = orderInoTabs(inos)[0].name;
    units.push({ name: mainName, path: `${SKETCH_DIR}/${mainName}.cpp`, text: merged.text });
  }
  for (const f of files.filter((file) => kindOf(file) === 'cpp')) units.push({ name: f.name, path: `${SKETCH_DIR}/${f.name}`, text: f.text });
  const supportFiles = files.filter((f) => kindOf(f) === 'header').map((f) => ({ path: `${SKETCH_DIR}/${f.name}`, text: f.text }));
  const problems = files.filter((f) => UNSUPPORTED[kindOf(f)]).map((f) => ({ file: f.name, message: UNSUPPORTED[kindOf(f)] }));
  return { units, supportFiles, problems, prototypes: merged.prototypes };
}
