/** Dev page (?view=rendertest): a small hand-made world to look at the renderer before the real generator exists. */
import {World} from "../game/world/world.js";
import {T, W, makeFrame} from "../game/data/tiles.js";
import {Renderer} from "../game/render/renderer.js";
import {BackgroundState} from "../game/render/background.js";
import {makeNoise} from "../game/noise.js";
import {LIQ} from "../game/consts.js";

const WIDTH = 400, HEIGHT = 260, SURFACE = 90;

/** Command. Build the test world. */
export function makeTestWorld() {
  const w = new World(WIDTH, HEIGHT, 1);
  const n = makeNoise(5), cave = makeNoise(9);
  for (let x = 0; x < WIDTH; x++) {
    const h = SURFACE + Math.round(n(x * 0.02, 0) * 10);
    for (let y = h; y < HEIGHT; y++) {
      const i = w.idx(x, y);
      const depth = y - h;
      w.tile[i] = depth < 1 ? T.grass : depth < 12 ? T.dirt : T.stone;
      if (x > 250) w.tile[i] = depth < 1 ? T.sand : depth < 12 ? T.sand : T.sandstone;
      if (depth > 6 && cave(x * 0.06, y * 0.06) > 0.35) w.tile[i] = 0;
      if (depth > 6 && cave(x * 0.06, y * 0.06) < 0.35) w.wall[i] = W.stone_wall;
      if (depth > 3 && depth <= 6) w.wall[i] = W.dirt_wall;
      if (w.tile[i] === T.stone && cave(x * 0.2 + 40, y * 0.2) > 0.55) w.tile[i] = T.copper_ore;
      if (w.tile[i] === T.stone && cave(x * 0.2 + 90, y * 0.2) > 0.6) w.tile[i] = T.ferrite_ore;
    }
  }
  for (let y = 140; y < 175; y++) for (let x = 100; x < 115; x++) if (w.tile[w.idx(x, y)] === 0) { w.liq[w.idx(x, y)] = 255; w.liqType[w.idx(x, y)] = y > 165 ? LIQ.LAVA : LIQ.WATER; }
  w.finishGeneration();
  const sy = SURFACE + Math.round(n(50 * 0.02, 0) * 10);
  w.placeObject(50, sy - 1, "torch");
  w.placeObject(54, sy - 2, "workbench");
  w.placeObject(60, sy - 2, "chest", 0);
  return w;
}

/** Command. Run the page. */
export function run(root) {
  const canvas = document.createElement("canvas");
  canvas.style.cssText = "position:fixed;inset:0;width:100%;height:100%;display:block";
  root.append(canvas);
  const world = makeTestWorld();
  const r = new Renderer(canvas);
  r.setWorld(world);
  const bg = new BackgroundState();
  const params = new URLSearchParams(location.search);
  const hour = Number(params.get("hour") ?? 12);
  const zoom = Number(params.get("zoom") ?? 3);
  let camX = Number(params.get("x") ?? 50) * 16, camY = Number(params.get("y") ?? 88) * 16;
  const frame = t => {
    bg.approach("meadow", 1);
    r.render({camX, camY, zoom, hour, time: t / 1000, horizon: SURFACE * 16, bg, lights: [{x: 52, y: 88, r: 1, g: 0.7, b: 0.3}], ambient: Number(params.get("ambient") ?? 0)}, batch => {
      batch.draw("glow", 52 * 16, 88 * 16, {w: 64, h: 64, add: true, emit: true, color: [1, 0.6, 0.2, 0.5]});
    });
    window.__frames = (window.__frames ?? 0) + 1;
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  window.__rt = {world, r, set: (x, y) => { camX = x * 16; camY = y * 16; }};
}
