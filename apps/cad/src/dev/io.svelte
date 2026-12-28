<script>
  // Dev page for src/cad/io: open/save through files.js (native File System Access or the fallback) and the four
  // export writers on a sample sketch and a sample body. Served at ?dev=io by the dev server only.
  import {openFile, saveFile, hasFileSystemAccess} from "../cad/io/files.js";
  import {sketchToSvg, sketchToDxf, bodiesToObj, bodiesToStl} from "../cad/io/exports.js";

  const JSON_ACCEPT = {"application/json": [".json"]};
  const SAMPLE_PROJECT = JSON.stringify({format: "penguin-cad", version: 1, name: "Dev sample", params: [], features: []}, null, 2);

  const P = (id, x, y) => ({id, type: "point", x, y});
  const sketch = {
    constraints: [],
    entities: [
      P("a", 0, 0), P("b", 40, 0), P("c", 40, 20), P("d", 30, 30), P("e", 0, 30), P("k", 30, 20),
      {id: "l1", type: "line", p1: "a", p2: "b"}, {id: "l2", type: "line", p1: "b", p2: "c"},
      {id: "a1", type: "arc", c: "k", s: "c", e: "d", r: 10}, {id: "l3", type: "line", p1: "d", p2: "e"},
      {id: "l4", type: "line", p1: "e", p2: "a"},
      P("h", 12, 12), {id: "hole", type: "circle", c: "h", r: 6},
      P("s1", 24, 6), P("s2", 30, 12), P("s3", 26, 16),
      {id: "sp", type: "spline", pts: ["s1", "s2", "s3"], closed: true},
      P("m1", 20, -4), P("m2", 20, 34), {id: "axis", type: "line", p1: "m1", p2: "m2", construction: true},
    ],
  };

  /**
   * Pure function. A cube mesh in the kernel format (24 vertices with flat normals, 12 triangles).
   *
   * @param {number} size - Edge length (mm)
   * @returns {{vertices: Float32Array, normals: Float32Array, triangles: Uint32Array}} [24*3], [24*3], [12*3]
   *
   * @example cubeMesh(10).triangles.length // 36
   */
  function cubeMesh(size) {
    const faces = [[[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], [[0, 1, 0], [0, 0, 1], [1, 0, 0]],
      [[0, -1, 0], [1, 0, 0], [0, 0, 1]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [0, 1, 0], [1, 0, 0]]];
    const v = [], n = [], t = [];
    for (const [nn, u, w] of faces) {
      const base = v.length / 3;
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        for (let k = 0; k < 3; k++) v.push((size / 2) * (nn[k] + a * u[k] + b * w[k]));
        n.push(...nn);
      }
      t.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
    return {vertices: new Float32Array(v), normals: new Float32Array(n), triangles: new Uint32Array(t)};
  }
  const bodies = [{id: "f1", name: "Dev cube", mesh: cubeMesh(10)}];

  const nativePickers = {open: window.showOpenFilePicker, save: window.showSaveFilePicker};
  let fallback = $state(!hasFileSystemAccess());
  let status = $state("ready");
  let lastHandle = $state(null);
  let lastName = $state("");
  const svgText = sketchToSvg(sketch, {includeConstruction: true});
  const previewSvg = sketchToSvg(sketch, {includeConstruction: true, stroke: "currentColor"});  // follows the theme's --text

  /**
   * Command. Hides or restores the File System Access pickers so files.js takes its fallback path.
   */
  function toggleFallback() {
    fallback = !fallback;
    window.showOpenFilePicker = fallback ? undefined : nativePickers.open;
    window.showSaveFilePicker = fallback ? undefined : nativePickers.save;
    status = fallback ? "fallback: input + download" : "native File System Access";
  }

  /**
   * Command. Runs one files.js action and writes its outcome (result, cancel or error) to the status line.
   *
   * @param {string} label
   * @param {() => Promise<any>} action
   */
  async function run(label, action) {
    status = `${label}…`;
    try {
      const result = await action();
      if (result === null) { status = `${label}: cancelled`; return; }
      if (result.handle !== undefined) lastHandle = result.handle;
      lastName = result.name;
      const size = result.text !== undefined ? `${result.text.length} chars` : result.buffer ? `${result.buffer.byteLength} bytes` : "saved";
      status = `${label}: ${result.name}, ${size}, handle ${result.handle ? "yes" : "no"}`;
    } catch (error) {
      status = `${label}: ERROR ${error.message}`;
      throw error;  // also reach the console: never a silent failure
    }
  }

  const openText = () => run("open text", () => openFile({description: "Penguin CAD project", accept: JSON_ACCEPT}));
  const openBinary = () => run("open binary", () => openFile({description: "STL mesh", accept: {"model/stl": [".stl"]}, binary: true}));
  const saveAs = () => run("save as", () => saveFile({suggestedName: "dev-sample.json", description: "Penguin CAD project",
    accept: JSON_ACCEPT, blob: new Blob([SAMPLE_PROJECT], {type: "application/json"})}));
  const saveAgain = () => run("save", () => saveFile({suggestedName: lastName || "dev-sample.json", handle: lastHandle,
    blob: new Blob([SAMPLE_PROJECT.replace("Dev sample", "Dev sample (saved again)")], {type: "application/json"})}));
  const exportAs = (name, data, type) => run(`export ${name}`, () => saveFile({suggestedName: name, blob: new Blob([data], {type}),
    description: name, accept: {[type]: ["." + name.split(".").pop()]}}));
</script>

<main>
  <div class="theme-toolbar">
    <button class="theme-control" onclick={toggleFallback}>{fallback ? "Fallback" : "Native"}</button>
    <button class="theme-control" onclick={openText}>Open text</button>
    <button class="theme-control" onclick={openBinary}>Open binary</button>
    <button class="theme-control" onclick={saveAs}>Save as</button>
    <button class="theme-control" onclick={saveAgain}>Save</button>
    <div class="bar-fill"></div>
  </div>
  <div class="theme-toolbar">
    <button class="theme-control" onclick={() => exportAs("sketch.svg", svgText, "image/svg+xml")}>SVG</button>
    <button class="theme-control" onclick={() => exportAs("sketch.dxf", sketchToDxf(sketch), "image/vnd.dxf")}>DXF</button>
    <button class="theme-control" onclick={() => exportAs("bodies.obj", bodiesToObj(bodies), "model/obj")}>OBJ</button>
    <button class="theme-control" onclick={() => exportAs("bodies.stl", bodiesToStl(bodies), "model/stl")}>STL</button>
    <div class="bar-readout" data-testid="status">{status}</div>
    <div class="bar-fill"></div>
  </div>
  <div class="preview" role="img" aria-label="Sample sketch exported as SVG">{@html previewSvg}</div>
</main>

<style>
  main { position: fixed; inset: var(--zero); display: flex; flex-direction: column; }
  .preview { flex: 1; min-height: var(--zero); padding: var(--space-medium); background: var(--canvas); color: var(--text); }
  .preview :global(svg) { width: var(--full); height: var(--full); }
</style>
