/**
 * Build-time script: packs ONLY what an ATmega328P Uno-compatible build needs into src/compiler/{tools,assets}.
 *
 *   node scripts/pack-toolchain.mjs
 *
 * Reads @horang-corp/avr-gcc-wasm from node_modules (wasm tools, glue, Arduino core headers/objects, avr-libc) and the
 * header-only libraries in src/libs/<Name>/src. Writes:
 *   src/compiler/tools/<tool>.mjs        emscripten glue (patched so bundlers do not try to resolve the .wasm)
 *   src/compiler/tools/<tool>.wasm.gz    the four WebAssembly tools, gzipped
 *   src/compiler/assets/toolchain.pack.gz  headers + stripped objects/archives in one gzipped pack (see pack.js)
 * Re-run after changing a header in src/libs. The generated files are committed.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { APP_ROOT, COMPILER_DIR } from './nodeAssets.mjs';
import { TOOL_NAMES } from '../src/compiler/constants.js';
import { packFiles } from '../src/compiler/pack.js';
import { readArchive, writeArchive } from '../src/compiler/ar.js';
import { elfDefinedSymbols } from '../src/compiler/elf.js';

const PACKAGE_DIR = path.join(APP_ROOT, 'node_modules/@horang-corp/avr-gcc-wasm');
const ASSETS_DIR = path.join(PACKAGE_DIR, 'assets');
const LIBS_SRC_DIR = path.join(APP_ROOT, 'src/libs');
const GZIP_LEVEL = 9;
const STRIP_BATCH = 8;
/** avr-libc device headers: keep only io.h (dispatcher) and the ATmega328P one. */
const KEPT_IO_HEADERS = new Set(['io.h', 'iom328p.h']);
/** Core objects archived into libcore.a so the linker pulls only members the sketch references, like a real core. */
const CORE_OBJECT_PREFIX = 'core_';
/** Precompiled library objects kept in the pack (Servo, Wire, SPI); the rest of the package's libraries are dropped. */
const LIBRARY_OBJECTS = ['lib_Servo.o', 'lib_Wire.o', 'lib_twi.o', 'lib_SPI.o'];
/** Headers of the precompiled libraries, relative to the package's assets/fs. */
const LIBRARY_HEADER_FILES = [
  'arduino/libraries/SPI/src/SPI.h',
  'arduino/libraries/Wire/src/Wire.h',
  'arduino/libraries/Wire/src/utility/twi.h',
  'libraries/Servo/src/Servo.h',
  'libraries/Servo/src/avr/ServoTimers.h',
];
const FS_ROOTS = ['sysroot/gcc/include', 'sysroot/avr/include', 'arduino/core', 'arduino/variant'];

/**
 * Query (reads disk). All files below a folder, as paths relative to it.
 *
 * @param {string} dir
 * @returns {string[]}
 *
 * @example walk('/x/include') // ['avr/io.h', 'stdio.h', ...]
 */
const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true, recursive: true }).filter((e) => e.isFile()).map((e) => path.relative(dir, path.join(e.parentPath, e.name)));

/**
 * Pure function. Whether a header of avr-libc's include folder belongs in the pack.
 *
 * @param {string} relativePath - e.g. 'avr/iom168.h'
 * @returns {boolean}
 *
 * @example keepHeader('avr/iom168.h') // false
 * @example keepHeader('avr/iom328p.h') // true
 * @example keepHeader('stdio.h') // true
 */
const keepHeader = (relativePath) => {
  const [folder, file] = relativePath.split('/');
  const isDeviceHeader = folder === 'avr' && file !== undefined && /^io/.test(file) && !KEPT_IO_HEADERS.has(file);
  return !isDeviceHeader;
};

/**
 * Command (writes disk). Copies the emscripten glue (patched) and the gzipped wasm of every tool into src/compiler/tools.
 *
 * @returns {Promise<Object<string, WebAssembly.Module>>} compiled tool modules (needed to strip objects)
 *
 * @example await installTools()
 */
async function installTools() {
  const target = path.join(COMPILER_DIR, 'tools');
  fs.mkdirSync(target, { recursive: true });
  const modules = {};
  for (const tool of TOOL_NAMES) {
    const glue = fs.readFileSync(path.join(PACKAGE_DIR, 'tools', `${tool}.mjs`), 'utf8');
    // The tools are always started with our own instantiateWasm hook; this fallback URL is never used, and the
    // literal `new URL('x.wasm', import.meta.url)` would make bundlers look for a file that is not there.
    const patched = glue.replace(/new URL\('([\w.-]+\.wasm)', import\.meta\.url\)\.href/, "'$1'");
    if (patched === glue) throw new Error(`${tool}.mjs: expected wasm URL pattern not found; the package layout changed`);
    fs.writeFileSync(path.join(target, `${tool}.mjs`), patched);
    const wasm = fs.readFileSync(path.join(PACKAGE_DIR, 'tools', `${tool}.wasm`));
    fs.writeFileSync(path.join(target, `${tool}.wasm.gz`), zlib.gzipSync(wasm, { level: GZIP_LEVEL }));
    modules[tool] = await WebAssembly.compile(wasm);
  }
  return modules;
}

/**
 * Command (runs avr-objcopy wasm). Removes debug sections from many ELF objects (a fresh tool instance each).
 *
 * @param {WebAssembly.Module} objcopyModule
 * @param {Uint8Array[]} objects
 * @returns {Promise<Uint8Array[]>} stripped copies, same order
 *
 * @example const [small] = await stripAll(module, [bigObject])
 */
async function stripAll(objcopyModule, objects) {
  const { runTool } = await import('../src/compiler/tools.js');
  const stripOne = async (data) => {
    const result = await runTool({ tool: 'avr-objcopy', wasmModule: objcopyModule, args: ['--strip-debug', '-R', '.comment', '/in.o', '/out.o'], files: [{ path: '/in.o', data }], outputs: ['/out.o'] });
    if (result.code !== 0) throw new Error(`avr-objcopy failed: ${result.output}`);
    return result.outputs['/out.o'];
  };
  const stripped = [];
  for (let i = 0; i < objects.length; i += STRIP_BATCH) stripped.push(...(await Promise.all(objects.slice(i, i + STRIP_BATCH).map(stripOne))));
  return stripped;
}

/**
 * Command (reads disk, runs objcopy). Re-archives a static library with debug info removed and a fresh symbol index.
 *
 * @param {WebAssembly.Module} objcopyModule
 * @param {string} file - path of the original .a
 * @returns {Promise<Uint8Array>}
 *
 * @example await restripArchive(module, 'libs/libc.a')
 */
async function restripArchive(objcopyModule, file) {
  const members = readArchive(new Uint8Array(fs.readFileSync(file)));
  const stripped = await stripAll(objcopyModule, members.map((m) => m.data));
  return writeArchive(members.map((m, i) => ({ name: m.name, data: stripped[i] })), elfDefinedSymbols);
}

/**
 * Query (reads disk). Header files of our own libraries: src/libs/<Name>/src/** -> /libraries/<Name>/src/**.
 *
 * @returns {{path:string, data:Uint8Array}[]}
 *
 * @example ownLibraryHeaders()[0].path // '/libraries/EEPROM/src/EEPROM.h'
 */
function ownLibraryHeaders() {
  const names = fs.readdirSync(LIBS_SRC_DIR, { withFileTypes: true }).filter((e) => e.isDirectory() && fs.existsSync(path.join(LIBS_SRC_DIR, e.name, 'src')));
  return names.flatMap(({ name }) => {
    const dir = path.join(LIBS_SRC_DIR, name, 'src');
    return walk(dir).map((rel) => ({ path: `/libraries/${name}/src/${rel}`, data: new Uint8Array(fs.readFileSync(path.join(dir, rel))) }));
  });
}

/**
 * Command (reads disk, runs cc1plus and avr-as). Compiles our own C++ sources in scripts/native into objects
 * (functions the board package ships no object for), with debug info stripped.
 *
 * @param {Object<string, WebAssembly.Module>} modules - the four wasm tools
 * @param {{path:string, data:Uint8Array}[]} headerEntries - headers the sources include
 * @returns {Promise<{name:string, data:Uint8Array}[]>} members named `<source>.o`
 *
 * @example (await compileNativeObjects(modules, headers)).map(o => o.name) // ['WInterrupts.o', 'avr_eeprom.o']
 */
async function compileNativeObjects(modules, headerEntries) {
  const { runTool } = await import('../src/compiler/tools.js');
  const { compilerArgs } = await import('../src/compiler/builder.js');
  const nativeDir = path.join(APP_ROOT, 'scripts/native');
  const sources = fs.readdirSync(nativeDir).filter((n) => n.endsWith('.cpp'));
  const objects = [];
  for (const file of sources) {
    const base = file.slice(0, -'.cpp'.length);
    const source = `/native/${file}`;
    const compiled = await runTool({ tool: 'cc1plus', wasmModule: modules.cc1plus, args: compilerArgs(source, `/build/${base}.s`, []), files: [...headerEntries, { path: source, data: fs.readFileSync(path.join(nativeDir, file), 'utf8') }], outputs: [`/build/${base}.s`] });
    if (compiled.code !== 0 || compiled.output) throw new Error(`${file}: compiler output must be empty and exit code 0:\n${compiled.output}`);
    const assembled = await runTool({ tool: 'avr-as', wasmModule: modules['avr-as'], args: ['-mmcu=atmega328p', '-o', `/build/${base}.o`, `/build/${base}.s`], files: [{ path: `/build/${base}.s`, data: compiled.outputs[`/build/${base}.s`] }], outputs: [`/build/${base}.o`] });
    if (assembled.code !== 0) throw new Error(`${file}: assembler failed:\n${assembled.output}`);
    objects.push({ name: `${base}.o`, data: assembled.outputs[`/build/${base}.o`] });
  }
  const [...stripped] = await stripAll(modules['avr-objcopy'], objects.map((o) => o.data));
  return objects.map((o, i) => ({ name: o.name, data: stripped[i] }));
}

/**
 * Command (reads disk). Collects every file of the pack.
 *
 * @param {WebAssembly.Module} objcopyModule
 * @returns {Promise<{path:string, data:Uint8Array}[]>}
 *
 * @example (await collectEntries(modules)).length // ~150
 */
async function collectEntries(modules) {
  const objcopyModule = modules['avr-objcopy'];
  const read = (file) => new Uint8Array(fs.readFileSync(file));
  const fsDir = path.join(ASSETS_DIR, 'fs');
  const headers = FS_ROOTS.flatMap((root) => walk(path.join(fsDir, root)).filter(keepHeader).map((rel) => ({ path: `/${root}/${rel}`, data: read(path.join(fsDir, root, rel)) })));
  const libraryHeaders = LIBRARY_HEADER_FILES.map((rel) => ({ path: `/${rel}`, data: read(path.join(fsDir, rel)) }));

  const objectsDir = path.join(ASSETS_DIR, 'objects');
  const coreNames = fs.readdirSync(objectsDir).filter((n) => n.startsWith(CORE_OBJECT_PREFIX));
  const coreStripped = await stripAll(objcopyModule, coreNames.map((n) => read(path.join(objectsDir, n))));
  const nativeObjects = await compileNativeObjects(modules, headers);
  const libcore = writeArchive([...coreNames.map((name, i) => ({ name, data: coreStripped[i] })), ...nativeObjects], elfDefinedSymbols);
  const libraryStripped = await stripAll(objcopyModule, LIBRARY_OBJECTS.map((n) => read(path.join(objectsDir, n))));
  const libsDir = path.join(ASSETS_DIR, 'libs');
  const [crt] = await stripAll(objcopyModule, [read(path.join(libsDir, 'crtatmega328p.o'))]);

  return [
    ...headers,
    ...libraryHeaders,
    ...ownLibraryHeaders(),
    { path: '/ldscripts/avr5.xn', data: read(path.join(ASSETS_DIR, 'ldscripts/avr5.xn')) },
    { path: '/libs/crtatmega328p.o', data: crt },
    { path: '/libs/libcore.a', data: libcore },
    { path: '/libs/libc.a', data: await restripArchive(objcopyModule, path.join(libsDir, 'libc.a')) },
    { path: '/libs/libm.a', data: await restripArchive(objcopyModule, path.join(libsDir, 'libm.a')) },
    { path: '/libs/libgcc.a', data: await restripArchive(objcopyModule, path.join(libsDir, 'libgcc.a')) },
    ...LIBRARY_OBJECTS.map((name, i) => ({ path: `/objects/${name}`, data: libraryStripped[i] })),
  ];
}

/**
 * Command (reads the registry; throws on a mismatch). Verifies every object and include folder the library registry
 * names really is in the pack, so a typo fails the build instead of a user's compile.
 *
 * @param {{path:string}[]} entries
 * @returns {Promise<void>}
 *
 * @example await verifyRegistry(entries)
 */
async function verifyRegistry(entries) {
  const { REGISTRY } = await import('../src/libs/registry.js');
  const paths = new Set(entries.map((e) => e.path));
  for (const lib of REGISTRY) {
    for (const object of lib.objects) if (!paths.has(object)) throw new Error(`Library ${lib.id}: object ${object} is not in the pack`);
    for (const dir of lib.includeDirs) if (![...paths].some((p) => p.startsWith(`${dir}/`))) throw new Error(`Library ${lib.id}: include folder ${dir} has no files in the pack`);
    for (const header of lib.headers) if (!lib.includeDirs.some((dir) => paths.has(`${dir}/${header}`))) throw new Error(`Library ${lib.id}: header ${header} not found in its include folders`);
  }
}

/**
 * Command (writes disk). Entry point: installs tools, builds and writes the pack, prints sizes.
 *
 * @returns {Promise<void>}
 *
 * @example await main()
 */
async function main() {
  const modules = await installTools();
  const started = performance.now();
  const entries = await collectEntries(modules);
  await verifyRegistry(entries);
  const raw = packFiles(entries);
  const gz = zlib.gzipSync(raw, { level: GZIP_LEVEL });
  fs.mkdirSync(path.join(COMPILER_DIR, 'assets'), { recursive: true });
  fs.writeFileSync(path.join(COMPILER_DIR, 'assets/toolchain.pack.gz'), gz);
  console.log(`pack: ${entries.length} files, ${raw.length} bytes raw, ${gz.length} bytes gzip (${Math.round(performance.now() - started)} ms)`);
  for (const tool of TOOL_NAMES) console.log(`tool ${tool}: ${fs.statSync(path.join(COMPILER_DIR, 'tools', `${tool}.wasm.gz`)).size} bytes gzip`);
}

await main();
