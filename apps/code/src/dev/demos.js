// Dev-only harness for the demo projects: /src/dev/demos.html. Loads every demo and writes a JSON report into #out.
import {DEMOS, loadDemo, projectPath} from "../demos/index.js";

/** Command. Load one demo and report its file list, sizes, and which of its open/preview/markdown paths are missing. */
async function inspectDemo(demo) {
  const files = await loadDemo(demo.id);
  const wanted = [...demo.open, demo.preview, demo.markdown].filter(Boolean);
  return {
    id: demo.id,
    count: Object.keys(files).length,
    bytes: Object.values(files).reduce((sum, data) => sum + (typeof data === "string" ? data.length : data.length), 0),
    paths: Object.keys(files).sort(),
    missing: wanted.filter(path => !(path in files)),
    nonStrings: Object.entries(files).filter(([, data]) => typeof data !== "string").map(([path]) => path),
    runTarget: demo.run.startsWith("run ") && !((`/${demo.run.slice(4)}`) in files) ? demo.run : "",
  };
}

async function main() {
  const report = {demos: [], projectPath: projectPath("../welcome/sandbox/app.js", "welcome"), unknown: ""};
  for (const demo of DEMOS) report.demos.push(await inspectDemo(demo));
  report.unknown = await loadDemo("nope").then(() => "no error", error => error.message);
  document.getElementById("out").textContent = JSON.stringify(report);
}

main().catch(error => { document.getElementById("out").textContent = "ERROR " + error.stack; });
