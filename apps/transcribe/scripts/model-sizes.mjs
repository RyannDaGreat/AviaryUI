// Writes src/lib/model-sizes.json: the byte size of every bundled model file, so the load bar knows its total before the
// download starts. Servers that stream without a Content-Length (the hub's static server) give the browser no total,
// and transformers.js then reports each file as 100% loaded from its first byte.
// Run after changing public/models: `npm run model-sizes` (dev and build run it too).
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const modelFolder = path.join(root, "public/models/whisper-base");

/** Query. Every file under a folder (recursive), as a path relative to `base` with "/" separators. */
function relativeFiles(folder, base) {
  return fs.readdirSync(folder, {withFileTypes: true}).flatMap(entry => {
    const full = path.join(folder, entry.name);
    return entry.isDirectory() ? relativeFiles(full, base) : [path.relative(base, full).split(path.sep).join("/")];
  });
}

const sizes = Object.fromEntries(relativeFiles(modelFolder, modelFolder).sort().map(file => [file, fs.statSync(path.join(modelFolder, file)).size]));
fs.writeFileSync(path.join(root, "src/lib/model-sizes.json"), JSON.stringify(sizes, null, 1) + "\n");
console.log(`src/lib/model-sizes.json: ${Object.keys(sizes).length} files`);
