/** Runs one of the four WebAssembly build tools (cc1plus, avr-as, avr-ld, avr-objcopy) in its own in-memory file system. */
import createCc1plus from './tools/cc1plus.mjs';
import createAvrAs from './tools/avr-as.mjs';
import createAvrLd from './tools/avr-ld.mjs';
import createObjcopy from './tools/avr-objcopy.mjs';

const FACTORIES = { cc1plus: createCc1plus, 'avr-as': createAvrAs, 'avr-ld': createAvrLd, 'avr-objcopy': createObjcopy };

/**
 * Command. Writes a file into an emscripten file system, creating parent folders.
 *
 * @param {object} fs - emscripten `FS`
 * @param {string} path - absolute path
 * @param {Uint8Array|string} data
 */
function writeFile(fs, path, data) {
  const folder = path.slice(0, path.lastIndexOf('/'));
  if (folder) fs.mkdirTree(folder);
  fs.writeFile(path, data);
}

/**
 * Command. Runs a tool once on a fresh instance: copies `files` into its virtual disk, calls `main(args)`,
 * and reads back `outputs`. A non-zero exit code is returned (it is the user's code that failed, e.g. a syntax
 * error); a crash of the tool itself (wasm trap, missing output file) throws.
 *
 * @param {{tool:'cc1plus'|'avr-as'|'avr-ld'|'avr-objcopy', wasmModule:WebAssembly.Module, args:string[],
 *   files:{path:string, data:Uint8Array|string}[], outputs?:string[]}} job
 * @returns {Promise<{code:number, output:string, outputs:Object<string, Uint8Array>}>} `output` = stdout+stderr lines in order
 *
 * @example await runTool({tool: 'avr-objcopy', wasmModule, args: ['-O', 'ihex', '/a.elf', '/a.hex'], files: [{path: '/a.elf', data}], outputs: ['/a.hex']})
 * // {code: 0, output: '', outputs: {'/a.hex': Uint8Array}}
 */
export async function runTool({ tool, wasmModule, args, files, outputs = [] }) {
  const lines = [];
  const record = (line) => lines.push(line);
  const instance = await FACTORIES[tool]({
    noInitialRun: true,
    instantiateWasm(imports, done) {
      WebAssembly.instantiate(wasmModule, imports).then((wasmInstance) => done(wasmInstance, wasmModule));
      return {};
    },
    print: record,
    printErr: record,
  });
  for (const { path, data } of files) writeFile(instance.FS, path, data);
  for (const path of outputs) instance.FS.mkdirTree(path.slice(0, path.lastIndexOf('/')) || '/');
  const code = instance.callMain(args) ?? 0;
  const output = lines.join('\n');
  const read = (path) => {
    if (!instance.FS.analyzePath(path).exists) throw new Error(`${tool} exited with code ${code} and did not produce ${path}\n${output}`);
    return instance.FS.readFile(path);
  };
  const produced = code === 0 ? Object.fromEntries(outputs.map((path) => [path, read(path)])) : {};
  return { code, output, outputs: produced };
}
