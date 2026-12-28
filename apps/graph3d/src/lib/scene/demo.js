// Standalone test page for View.js: hand-made typed arrays (no geometry module), driven by URL params and buttons.
// URL params: theme=light|dark, items=saddle,sphere,tube,arrows,points,lines (default all), contours=0|1,
// clip=0|1, project=0|1, wire=0|1, colorMode=solid|value, preset=iso|top|front|side, projection=perspective|orthographic,
// aspect=cube|equal, walls=0|1. window.view / window.demo are exposed for puppeteer.
import {createView} from "./View.js";

const THEMES = {
  light: {background: "#f7f7f7", text: "#171717", line: "#d9d9d9", accent: "#2f5fb8", panel: "#ffffff"},
  dark: {background: "#0e1117", text: "#e4e8f0", line: "#2b3443", accent: "#7aa2f7", panel: "#151a23"},
};
const BOUNDS = {x: [-3, 3], y: [-3, 3], z: [-4, 4]};
const params = new URLSearchParams(location.search);
const flag = (name, dflt) => (params.has(name) ? params.get(name) === "1" : dflt);

/**
 * Pure function. Indexed triangle grid of a parametric surface p(u, v) with per-vertex values.
 * Normals come from `normalFn` or from central differences.
 *
 * @param {(u: number, v: number) => number[]} p - -> [x, y, z]
 * @param {number[]} ur - [u0, u1]
 * @param {number[]} vr - [v0, v1]
 * @param {number} nu - cells along u
 * @param {number} nv - cells along v
 * @param {(x: number, y: number, z: number) => number} valueFn
 * @param {Function} [normalFn] - (u, v) -> [nx, ny, nz]
 * @returns {{positions: Float32Array, normals: Float32Array, indices: Uint32Array, values: Float32Array, rows: number[][]}}
 *
 * @example gridMesh((u, v) => [u, v, 0], [0, 1], [0, 1], 1, 1, () => 0).indices // Uint32Array [0,2,1, 1,2,3]
 */
function gridMesh(p, ur, vr, nu, nv, valueFn, normalFn) {
  const n = (nu + 1) * (nv + 1);
  const positions = new Float32Array(3 * n), normals = new Float32Array(3 * n), values = new Float32Array(n);
  const h = 1e-4;
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
    const u = ur[0] + ((ur[1] - ur[0]) * i) / nu, v = vr[0] + ((vr[1] - vr[0]) * j) / nv;
    const k = i * (nv + 1) + j;
    const q = p(u, v);
    positions.set(q, 3 * k);
    values[k] = valueFn(...q);
    let nrm = normalFn?.(u, v);
    if (!nrm) {
      const du = p(u + h, v).map((x, c) => x - p(u - h, v)[c]);
      const dv = p(u, v + h).map((x, c) => x - p(u, v - h)[c]);
      nrm = [du[1] * dv[2] - du[2] * dv[1], du[2] * dv[0] - du[0] * dv[2], du[0] * dv[1] - du[1] * dv[0]];
    }
    const len = Math.hypot(...nrm) || 1;
    normals.set(nrm.map((x) => x / len), 3 * k);
  }
  const indices = [];
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const a = i * (nv + 1) + j, b = a + 1, c = a + nv + 1, d = c + 1;
    indices.push(a, c, b, b, c, d);
  }
  return {positions, normals, indices: new Uint32Array(indices), values};
}

/**
 * Pure function. Iso-parameter lines of a grid mesh: every `every`-th row and column as segments.
 *
 * @example gridLines({positions: new Float32Array(12)}, 1, 1, 1).length // 24 (4 segments of 6 floats)
 */
function gridLines(mesh, nu, nv, every) {
  const P = mesh.positions, out = [];
  const at = (i, j) => [...P.subarray(3 * (i * (nv + 1) + j), 3 * (i * (nv + 1) + j) + 3)];
  for (let i = 0; i <= nu; i += every) for (let j = 0; j < nv; j++) out.push(...at(i, j), ...at(i, j + 1));
  for (let j = 0; j <= nv; j += every) for (let i = 0; i < nu; i++) out.push(...at(i, j), ...at(i + 1, j));
  return new Float32Array(out);
}

/** Pure function. All demo items for the given style switches. */
function buildItems(s) {
  const surfaceStyle = {wireframe: s.wire, gridLines: null, contours: {on: s.contours, count: 12, project: s.project}, shading: "smooth"};
  const saddle = gridMesh((u, v) => [u, v, (u * u - v * v) / 1.2], [-3, 3], [-3, 3], 120, 120, (x, y, z) => z);
  const sphere = gridMesh((u, v) => [1.2 + Math.sin(v) * Math.cos(u), -1.4 + Math.sin(v) * Math.sin(u), 2 + Math.cos(v)],
    [0, 2 * Math.PI], [Math.PI, 0], 64, 40, (x, y, z) => z, // v from pi to 0 so du x dv (the winding) points outward
    (u, v) => [Math.sin(v) * Math.cos(u), Math.sin(v) * Math.sin(u), Math.cos(v)]);
  // Helix tube: centre c(t) = (R cos t, R sin t, a t); Frenet normal N = (-cos t, -sin t, 0), B = T x N.
  const R = 1.6, a = 0.35, r = 0.12, L = Math.hypot(R, a);
  const tube = gridMesh((t, w) => {
    const N = [-Math.cos(t), -Math.sin(t), 0];
    const B = [(a * Math.sin(t)) / L, (-a * Math.cos(t)) / L, R / L];
    return [0, 1, 2].map((c) => [R * Math.cos(t), R * Math.sin(t), a * t][c] + r * (Math.cos(w) * N[c] + Math.sin(w) * B[c]));
  }, [-3 * Math.PI, 3 * Math.PI], [0, 2 * Math.PI], 400, 16, (x, y, z) => z);
  const n = 4, origins = [], vectors = [], magnitudes = [];
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) for (let k = 0; k < n; k++) {
    const [x, y, z] = [BOUNDS.x, BOUNDS.y, BOUNDS.z].map((rg, c) => rg[0] + ((rg[1] - rg[0]) * ([i, j, k][c] + 0.5)) / n);
    const v = [-y, x, 0.3 * z];
    origins.push(x, y, z);
    vectors.push(...v);
    magnitudes.push(Math.hypot(...v));
  }
  const pts = new Float32Array([-2, 2, 1, -1, 2.4, 1.8, 0, 2.6, 2.4, 1, 2.2, 3]);
  const spiral = [];
  for (let i = 0; i < 200; i++) {
    const t0 = (i / 200) * 6 * Math.PI, t1 = ((i + 1) / 200) * 6 * Math.PI;
    spiral.push(0.6 * Math.cos(t0), 0.6 * Math.sin(t0), -3.5 + t0 / 6, 0.6 * Math.cos(t1), 0.6 * Math.sin(t1), -3.5 + t1 / 6);
  }
  const base = {visible: true, opacity: 1, colorMode: s.colorMode, valueRange: [-4, 4]};
  return [
    {...base, id: "saddle", version: 1, type: "mesh", color: "#e8743b", colormap: "viridis", mesh: saddle,
      style: {...surfaceStyle, gridLines: s.gridLines ? gridLines(saddle, 120, 120, 10) : null}},
    {...base, id: "sphere", version: 1, type: "mesh", color: "#3b82c4", colormap: "plasma", valueRange: [1, 3], mesh: sphere, style: surfaceStyle},
    {...base, id: "tube", version: 1, type: "mesh", color: "#c2410c", colormap: "turbo", mesh: tube, style: {...surfaceStyle, contours: {on: false}}},
    {...base, id: "arrows", version: 1, type: "arrows", color: "#6d28d9", colormap: "magma", valueRange: null,
      arrows: {origins: new Float32Array(origins), vectors: new Float32Array(vectors), magnitudes: new Float32Array(magnitudes), maxMagnitude: Math.max(...magnitudes)}, style: {}},
    {...base, id: "points", version: 1, type: "points", color: "#16a34a", colorMode: "solid", points: pts, style: {size: 12, connect: true}},
    {...base, id: "lines", version: 1, type: "lines", color: "#be185d", colorMode: "solid", segments: new Float32Array(spiral), style: {width: 3}},
  ].filter((it) => s.items.includes(it.id));
}

const state = {
  theme: params.get("theme") ?? "light",
  items: (params.get("items") ?? "saddle,sphere,tube,arrows,points,lines").split(","),
  contours: flag("contours", true), project: flag("project", true), wire: flag("wire", false), gridLines: flag("grid", false),
  clip: flag("clip", true), walls: flag("walls", false), colorMode: params.get("colorMode") ?? "value",
};

const traceBox = document.getElementById("trace");
const frameBox = document.getElementById("frame");
const view = createView(document.getElementById("view"), {
  onTrace: (t) => (traceBox.textContent = t ? `${t.id}  (${t.point.map((v) => v.toFixed(2)).join(", ")})  value ${t.value?.toFixed(3) ?? "-"}` : "—"),
  onFrame: (ms) => (frameBox.textContent = `${ms.toFixed(1)} ms`),
});

/** Command (pushes the demo state into the view and page theme). */
function apply() {
  document.body.style.background = THEMES[state.theme].background;
  document.body.style.color = THEMES[state.theme].text;
  view.setOptions({colors: THEMES[state.theme], clip: state.clip, walls: state.walls,
    projection: params.get("projection") ?? "perspective", aspect: params.get("aspect") ?? "cube",
    font: "'JetBrains Mono', ui-monospace, monospace"});
  view.setObjects(buildItems(state));
}

view.setBounds(BOUNDS);
apply();
if (params.get("preset")) view.setCamera(params.get("preset"));

for (const button of document.querySelectorAll("[data-toggle]"))
  button.addEventListener("click", () => {
    const k = button.dataset.toggle;
    state[k] = k === "theme" ? (state.theme === "light" ? "dark" : "light") : k === "colorMode" ? (state.colorMode === "value" ? "solid" : "value") : !state[k];
    apply();
  });
for (const button of document.querySelectorAll("[data-preset]")) button.addEventListener("click", () => view.setCamera(button.dataset.preset));
document.getElementById("png").addEventListener("click", async () => {
  const blob = await view.exportPNG({scale: 2});
  window.open(URL.createObjectURL(blob));
});
document.getElementById("stl").addEventListener("click", () => {
  const a = Object.assign(document.createElement("a"), {href: URL.createObjectURL(view.exportSTL({binary: true})), download: "graph.stl"});
  a.click();
});

window.view = view;
window.demo = {state, apply};
