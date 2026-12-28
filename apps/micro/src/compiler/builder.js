/**
 * The compile pipeline core: tabs -> cc1plus -> avr-as -> avr-ld -> avr-objcopy -> Intel HEX.
 * Runs in a Worker (browser) or directly in Node; all assets come in through the `assets` argument.
 */
import { runTool } from './tools.js';
import { openPack } from './pack.js';
import { planUnits } from './merge.js';
import { librariesUsed } from './includes.js';
import { parseGccOutput } from './diagnostics.js';
import { elfSizes } from './elf.js';
import {
  BUILD_DIR, COMPILE_DEFINES, COMPILE_FLAGS, CORE_INCLUDE_DIRS, CRT_PATH, FLASH_MAX, LDSCRIPT_PATH, MCU, MULTILIB, RAM_MAX, RAM_ORIGIN, SKETCH_DIR, SYSROOT_DIRS,
} from './constants.js';

const decoder = new TextDecoder();
const SYSTEM_HEADER_DIRS = SYSROOT_DIRS;
/** The static libraries linked in this order inside a group (they reference each other). */
const LINK_LIBRARIES = ['core', 'm', 'c', 'gcc'];

/**
 * Pure function. Arguments for cc1plus (the compiler proper) for one translation unit.
 *
 * @param {string} source - virtual path of the .cpp
 * @param {string} assemblyOut - virtual path of the .s to write
 * @param {string[]} libraryIncludeDirs - virtual include folders of the libraries the sketch uses
 * @returns {string[]}
 *
 * @example compilerArgs('/sketch/sketch.ino.cpp', '/build/0.s', []).includes('-Os') // true
 */
export function compilerArgs(source, assemblyOut, libraryIncludeDirs) {
  const dumpBase = source.slice(source.lastIndexOf('/') + 1);
  return [
    '-quiet',
    '-imultilib', MULTILIB,
    ...COMPILE_DEFINES.map((define) => `-D${define}`),
    ...SYSTEM_HEADER_DIRS.flatMap((dir) => ['-isystem', dir]),
    ...[SKETCH_DIR, ...CORE_INCLUDE_DIRS, ...libraryIncludeDirs].flatMap((dir) => ['-I', dir]),
    source,
    '-mn-flash=1',
    '-mno-skip-bug',
    '-dumpbase', dumpBase,
    `-mmcu=${MULTILIB}`,
    '-auxbase-strip', assemblyOut,
    ...COMPILE_FLAGS,
    '-o', assemblyOut,
  ];
}

/**
 * Pure function. Arguments for the linker.
 *
 * @param {string[]} objectPaths - virtual paths of the .o files to link (sketch units, then library objects)
 * @param {string} elfOut
 * @returns {string[]}
 *
 * @example linkerArgs(['/build/0.o'], '/build/sketch.elf').includes('--gc-sections') // true
 */
export function linkerArgs(objectPaths, elfOut) {
  return [
    '-m', MULTILIB,
    `-Tdata=0x${RAM_ORIGIN.toString(16)}`,
    '--gc-sections',
    '-o', elfOut,
    CRT_PATH,
    ...objectPaths,
    '-L/libs',
    '--start-group', ...LINK_LIBRARIES.map((name) => `-l${name}`), '--end-group',
  ];
}

/**
 * Pure function. Safe single-line summary of a tool invocation for the log.
 *
 * @param {string} tool
 * @param {string} what
 * @returns {string}
 *
 * @example logHeader('avr-ld', 'Linking') // '==> Linking (avr-ld)'
 */
const logHeader = (tool, what) => `==> ${what} (${tool})`;

/**
 * Pure function. Guarantees a failed tool run produces at least one error diagnostic (no silent failures).
 *
 * @param {number} code - exit code
 * @param {string} output - tool output
 * @param {object[]} diagnostics - parsed from the output
 * @param {string} tool
 * @returns {object[]}
 *
 * @example explainFailure(1, 'weird', [], 'avr-ld')[0].message // 'avr-ld failed (exit code 1): weird'
 */
export function explainFailure(code, output, diagnostics, tool) {
  if (code === 0 || diagnostics.some((d) => d.severity === 'error')) return diagnostics;
  return [...diagnostics, { file: null, line: 0, col: 0, severity: 'error', message: `${tool} failed (exit code ${code}): ${output.trim() || 'no output'}` }];
}

/**
 * Query (reads the pack). Builds the files the compiler needs on its virtual disk.
 *
 * @param {{list:Function, get:Function}} pack
 * @param {string[]} dirs - virtual folders to include recursively
 * @returns {{path:string, data:Uint8Array}[]}
 *
 * @example packFilesUnder(pack, ['/arduino/core']).map(f => f.path)[0] // '/arduino/core/Arduino.h'
 */
export function packFilesUnder(pack, dirs) {
  return dirs.flatMap((dir) => pack.list(`${dir}/`).map((path) => ({ path, data: pack.get(path) })));
}

/**
 * Command (runs the whole toolchain; calls onStage). Compiles a sketch to Intel HEX.
 *
 * @param {{files:{name:string, text:string}[], assets:{pack:Uint8Array, modules:Object<string, WebAssembly.Module>},
 *   libraries:object[], onStage?:(name:string)=>void}} job
 * @returns {Promise<{ok:boolean, hex:string|null, diagnostics:object[], log:string, stages:{name:string, ms:number}[],
 *   size:{flashUsed:number, flashMax:number, ramUsed:number, ramMax:number}|null}>}
 *   User-code errors give `ok:false` with diagnostics; a broken toolchain throws.
 *
 * @example await buildSketch({files: [{name: 'sketch.ino', text: 'void setup(){} void loop(){}'}], assets, libraries}) // {ok: true, hex: ':100000...', ...}
 */
export async function buildSketch({ files, assets, libraries, onStage = () => {} }) {
  const pack = openPack(assets.pack);
  const stages = [];
  const logParts = [];
  const diagnostics = [];
  const stage = async (name, work) => {
    onStage(name);
    const started = performance.now();
    const result = await work();
    stages.push({ name, ms: Math.round(performance.now() - started) });
    return result;
  };
  const finish = (ok, hex, size) => ({ ok, hex, diagnostics, log: logParts.join('\n'), stages, size });
  const run = async (tool, what, job) => {
    const result = await runTool({ tool, wasmModule: assets.modules[tool], ...job });
    logParts.push(logHeader(tool, what), ...(result.output ? [result.output] : []));
    return result;
  };

  const { plan, used } = await stage('Preprocessing', async () => {
    const planned = planUnits(files);
    return { plan: planned, used: librariesUsed(files.map((f) => f.text), libraries) };
  });
  for (const problem of plan.problems) diagnostics.push({ file: problem.file, line: 0, col: 0, severity: 'error', message: problem.message });
  if (plan.units.length === 0) diagnostics.push({ file: null, line: 0, col: 0, severity: 'error', message: 'Nothing to compile: add a .ino or .cpp tab' });
  if (diagnostics.length) return finish(false, null, null);

  const headerFiles = packFilesUnder(pack, [...SYSTEM_HEADER_DIRS, ...CORE_INCLUDE_DIRS, ...used.flatMap((lib) => lib.includeDirs)]);
  const sketchFiles = [...plan.supportFiles, ...plan.units].map((f) => ({ path: f.path, data: f.text }));
  const libraryIncludeDirs = used.flatMap((lib) => lib.includeDirs);
  const assemblies = [];
  for (const [index, unit] of plan.units.entries()) {
    const assemblyOut = `${BUILD_DIR}/${index}.s`;
    const result = await stage(`Compiling ${unit.name}`, () =>
      run('cc1plus', `Compiling ${unit.name}`, { args: compilerArgs(unit.path, assemblyOut, libraryIncludeDirs), files: [...headerFiles, ...sketchFiles], outputs: [assemblyOut] }),
    );
    diagnostics.push(...explainFailure(result.code, result.output, parseGccOutput(result.output, [`${SKETCH_DIR}/`]), 'cc1plus'));
    if (result.code === 0) assemblies.push(result.outputs[assemblyOut]);
  }
  if (assemblies.length < plan.units.length) return finish(false, null, null);

  const objects = await stage('Assembling', async () => {
    const built = [];
    for (const [index, assembly] of assemblies.entries()) {
      const objectOut = `${BUILD_DIR}/${index}.o`;
      const sourcePath = `${BUILD_DIR}/${index}.s`;
      const result = await run('avr-as', `Assembling ${plan.units[index].name}`, { args: [`-mmcu=${MCU}`, '-o', objectOut, sourcePath], files: [{ path: sourcePath, data: assembly }], outputs: [objectOut] });
      diagnostics.push(...explainFailure(result.code, result.output, parseGccOutput(result.output, [`${BUILD_DIR}/`]), 'avr-as'));
      if (result.code === 0) built.push({ path: objectOut, data: result.outputs[objectOut] });
    }
    return built;
  });
  if (objects.length < assemblies.length) return finish(false, null, null);

  const libraryObjects = [...new Set(used.flatMap((lib) => lib.objects))];
  const elfOut = `${BUILD_DIR}/sketch.elf`;
  const linked = await stage('Linking', async () => {
    const linkInputs = [
      ...objects,
      ...libraryObjects.map((path) => ({ path, data: pack.get(path) })),
      ...pack.list('/libs/').map((path) => ({ path, data: pack.get(path) })),
      { path: LDSCRIPT_PATH, data: pack.get(LDSCRIPT_PATH) },
    ];
    const objectPaths = [...objects.map((o) => o.path), ...libraryObjects];
    return run('avr-ld', 'Linking', { args: linkerArgs(objectPaths, elfOut), files: linkInputs, outputs: [elfOut] });
  });
  diagnostics.push(...explainFailure(linked.code, linked.output, parseGccOutput(linked.output), 'avr-ld'));
  if (linked.code !== 0) return finish(false, null, null);

  const elf = linked.outputs[elfOut];
  const hexOut = `${BUILD_DIR}/sketch.hex`;
  const hexResult = await stage('Making HEX', () => run('avr-objcopy', 'Making HEX', { args: ['-O', 'ihex', '-R', '.eeprom', elfOut, hexOut], files: [{ path: elfOut, data: elf }], outputs: [hexOut] }));
  diagnostics.push(...explainFailure(hexResult.code, hexResult.output, [], 'avr-objcopy'));
  if (hexResult.code !== 0) return finish(false, null, null);

  const { flashUsed, ramUsed } = elfSizes(elf);
  const size = { flashUsed, flashMax: FLASH_MAX, ramUsed, ramMax: RAM_MAX };
  if (flashUsed > FLASH_MAX) diagnostics.push({ file: null, line: 0, col: 0, severity: 'error', message: `Sketch is too big: ${flashUsed} bytes of flash used, ${FLASH_MAX} available` });
  const fits = flashUsed <= FLASH_MAX;
  return finish(fits, fits ? decoder.decode(hexResult.outputs[hexOut]) : null, size);
}
