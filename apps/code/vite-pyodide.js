/**
 * Vite plugin (Command): serve and copy the Pyodide runtime files from node_modules to `<out>/pyodide/`, so Python runs
 * from the app's own folder with no CDN. In dev it serves them at `/pyodide/<file>`.
 */
import fs from "node:fs";
import path from "node:path";

const PYODIDE_FILES = ["pyodide.mjs", "pyodide.asm.mjs", "pyodide.asm.wasm", "python_stdlib.zip", "pyodide-lock.json"];
const SOURCE = path.resolve("node_modules/pyodide");
const MIME = {".mjs": "text/javascript", ".wasm": "application/wasm", ".zip": "application/zip", ".json": "application/json"};

export function pyodideFiles() {
  return {
    name: "penguin-pyodide-files",
    configureServer(server) {
      server.middlewares.use("/pyodide/", (req, res, next) => {
        const name = decodeURIComponent(req.url.split("?")[0].replace(/^\//, ""));
        if (!PYODIDE_FILES.includes(name)) return next();
        res.setHeader("Content-Type", MIME[path.extname(name)]);
        fs.createReadStream(path.join(SOURCE, name)).pipe(res);
      });
    },
    generateBundle() {
      for (const name of PYODIDE_FILES) this.emitFile({type: "asset", fileName: `pyodide/${name}`, source: fs.readFileSync(path.join(SOURCE, name))});
    },
  };
}
