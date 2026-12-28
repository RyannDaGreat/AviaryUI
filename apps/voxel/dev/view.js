// Dev page: fly a camera over a world. URL: view.html?seed=..&x=..&y=..&z=..&yaw=..&pitch=..&t=..&vd=..&extras=[{"kind":"castle","x":0,"z":0}]
import {World} from "../src/game/world.js";
import {Renderer} from "../src/game/render.js";

const q = new URLSearchParams(location.search);
const num = (k, d) => q.has(k) ? Number(q.get(k)) : d;
const cam = {x: num("x", 0), y: num("y", 90), z: num("z", 0), yaw: num("yaw", 0), pitch: num("pitch", -0.3)};
const canvas = document.getElementById("c");
const renderer = new Renderer(canvas, {pixelRatio: 1});
const extras = q.has("extras") ? JSON.parse(q.get("extras")) : [];
const world = new World({seed: q.get("seed") ?? "penguin", extras, workers: num("workers", 4)});
world.viewDistance = num("vd", 6);
renderer.setViewDistance(world.viewDistance);
world.on("mesh", (col, r) => renderer.setColumnMeshes(col, r));
world.on("unload", col => renderer.removeColumn(col));
const resize = () => renderer.resize(innerWidth, innerHeight);
addEventListener("resize", resize); resize();
let last = performance.now(), frames = 0, fpsT = 0, fps = 0;
const frame = now => {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  world.update(cam.x, cam.z);
  renderer.render({position: [cam.x, cam.y, cam.z], yaw: cam.yaw, pitch: cam.pitch, fov: 70, timeOfDay: num("t", 0.25), underwater: false, underLava: false, dt, lights: []});
  frames++; fpsT += dt; if (fpsT > 1) { fps = frames / fpsT; frames = 0; fpsT = 0; }
  const p = world.progress();
  document.getElementById("info").textContent = `fps ${fps.toFixed(0)} cols ${p.meshed}/${p.within} calls ${renderer.gl.info.render.calls} tris ${renderer.gl.info.render.triangles}`;
  window.__ready = p.meshed >= p.within && p.within > 0;
  requestAnimationFrame(frame);
};
requestAnimationFrame(frame);
window.__cam = cam; window.__world = world; window.__renderer = renderer;
