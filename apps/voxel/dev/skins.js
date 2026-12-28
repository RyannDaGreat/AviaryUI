/**
 * Dev page for the creature skins: close-up contact sheets of every creature kind (and every look of the animals), seen from the front
 * three-quarter and from the side, plus the penguin avatar. Works on any tree (before or after skins), so before/after pairs come from
 * two trees. Driver: agents/.scratchpad/skins/shoot.cjs.
 *
 * `window.__skins`: `units()` lists {kind, look}; `sheet(units)` draws a sheet and returns a PNG data URL; `errors` collects units that threw.
 * Sets `window.__skinsReady` when ready.
 */
import * as THREE from "three";
import {Renderer} from "../src/game/render.js";
import {Mob, Mobs, KINDS} from "../src/game/mobs.js";
import {ANIMAL_KINDS, animalVariant} from "../src/game/animals.js";
import {buildPenguin} from "../src/game/net/avatar.js";
import {HUMANOID_KINDS} from "../src/game/people/index.js";
import {personFigure} from "../src/game/finds/figures.js";
import {buildFigure, gnomeParts, robedParts, wagonParts, horseParts, lampPostParts, carryParts, pickParts} from "../src/game/finds/figures.js";
import {dogParts, oxPlowParts} from "../src/game/work/figures.js";
import {humanParts, LOOKS} from "../src/game/vignettes/models.js";
import {PROP_KINDS} from "../src/game/finds/propkinds.js";
import {makeModel} from "../src/game/finds/skyships.js";
import {buildSled} from "../src/game/sleds/model.js";

/** Props made of boxes, drawn as unit kind "prop:<name>": [factory returning {group, lit?}, size [width, height] of the frame]. */
const HAUL_PATH = [[0, 0, 0], [0, 0, 4], [0, 0, 8]];
const PROPS = {
  sails: [() => PROP_KINDS.sails.make({x: 0, y: 0, z: 0}), [9, 9]], wheel: [() => PROP_KINDS.wheel.make({x: 0, y: 0, z: 0}), [6, 6]], gear: [() => PROP_KINDS.gear.make({x: 0, y: 0, z: 0}), [3, 3]],
  haul: [() => PROP_KINDS.cart.make({x: 0, y: 0, z: 0, path: HAUL_PATH, miner: {x: 1, z: 0, yaw: 0}}), [3, 3]], boat: [() => PROP_KINDS.boat.make({x: 0, y: 0, z: 0}), [3, 5]],
  sled: [() => buildSled("sled"), [1, 1]], toboggan: [() => buildSled("toboggan"), [1, 1]],
  airship: [() => makeModel("airship"), [12, 6]], starship: [() => makeModel("starship"), [8, 3]], probe: [() => makeModel("probe"), [4, 4]],
};

/** Scenery figures (finds/figures.js buildFigure) drawn next to the creatures: unit kind "fig:<name>", with the size [width, height] of its frame. */
const FIGURES = {
  gnome: [() => [...gnomeParts({tunic: "#7a8a3a"}), ...carryParts(), ...pickParts()], [0.6, 1.3]], robed: [robedParts, [0.6, 1.3]], wagon: [wagonParts, [1.6, 1.8]],
  horse: [() => horseParts("chestnut"), [1, 1.8]], lamp: [lampPostParts, [1, 2.7]],
  dog: [() => dogParts("tan"), [0.6, 0.7]], ox: [() => oxPlowParts("b"), [2, 1.8]],
  ...Object.fromEntries(Object.entries(LOOKS).map(([name, look]) => ["human_" + name, [() => humanParts(look), [0.7, 1.7]]])),
};

/** Designer people drawn as unit kind "person:<kind>:<seed>" (people/index.js HUMANOID_KINDS): the same looks on every tree, so before/after pairs match. */
const PEOPLE = ["gnome_villager:1", "gnome_villager:2", "gnome_shopkeeper:3", "gnome_miner:4", "gnome_guard:5", "child:6", "farmer:7", "citizen:8", "citizen:9", "story_person:10", "lamplighter:11", "bandit:12"];

/** Tile size in px, label height, gap between tiles. */
const TILE = 192, LABEL_H = 14, GAP = 4;
/** Tiles per sheet row. */
const COLS = 3;
/** Camera: vertical field of view (deg); front three-quarter yaw and elevation, side elevation (radians); share of the fitted distance (below 1: closer). */
const FOV = 38, YAW_FRONT = Math.PI / 6, ELEV_FRONT = 0.28, ELEV_SIDE = 0.12, CLOSE = 1;
/** Smallest framing radius in blocks (a butterfly fills its tile but not more). */
const MIN_RADIUS = 0.3, FRAME_PAD = 1.05; // models stick out of their size box (a horse's head), so the frame is padded
/** Daylight time of day. */
const DAYLIGHT = 0.2;
/** Random draws made to find every look of an animal. */
const LOOK_DRAWS = 200;
const PLAYER_COLOUR = "#d04a3a";

const canvas = document.getElementById("c");
const renderer = new Renderer(canvas, {pixelRatio: 1});
renderer.resize(TILE, TILE);
const errors = [];

/** Query. Every look of an animal kind, found by drawing variants. */
function looksOf(kind) {
  const set = new Set();
  for (let i = 0; i < LOOK_DRAWS; i++) set.add(animalVariant(kind).look);
  return [...set].sort();
}

/** Query. The units to draw: every kind (animals once per look) and the penguin avatar. */
function units() {
  const out = [{kind: "penguin_avatar", look: ""}, ...Object.keys(FIGURES).map(name => ({kind: "fig:" + name, look: ""})), ...PEOPLE.map(p => ({kind: "person:" + p, look: ""})), ...Object.keys(PROPS).map(name => ({kind: "prop:" + name, look: ""}))];
  for (const kind of Object.keys(KINDS)) {
    if (ANIMAL_KINDS[kind]) for (const look of looksOf(kind)) out.push({kind, look});
    else out.push({kind, look: ""});
  }
  return out;
}

/** A world with only light and air, for posing a creature (Mobs.animate reads the light of its cell). */
const POSE_WORLD = {getLight: () => ({sky: 15, block: 0}), getBlock: () => 0, minY: -64};
let poser = null;
/** Command. Puts a creature in a state (a gnome's "greet" or "strike", a wolf's "alert") and poses its model as the game does (Mobs.animate), `unit.state` of a sheet unit. */
function posed(mob, state) {
  poser ??= new Mobs(new THREE.Scene(), POSE_WORLD, {});
  mob.state = state; mob.age = 0.1; mob.speedNow = 0;
  poser.animate(mob, 0);
}

/** Query. A render argument with the camera on a box (centre c, radius r) from the given yaw and elevation. */
function view(c, r, yaw, elev) {
  const d = r / Math.sin((FOV / 2) * Math.PI / 180) * CLOSE;
  return {position: [c[0] + d * Math.sin(yaw) * Math.cos(elev), c[1] + d * Math.sin(elev), c[2] + d * Math.cos(yaw) * Math.cos(elev)], yaw, pitch: -elev, fov: FOV};
}

/** Command. Draws one tile of a unit in the given view ("front" or "side") onto ctx at (dx, dy). */
function tile(ctx, unit, which, dx, dy) {
  let object, height, width;
  if (unit.kind.startsWith("prop:")) {
    const [make, size] = PROPS[unit.kind.slice(5)], prop = make();
    for (const m of [prop.lit, prop.bright]) m?.color?.setScalar(1);
    object = prop.group; [width, height] = size;
  } else if (unit.kind.startsWith("person:")) {
    const [kind, seed] = unit.kind.slice(7).split(":"), fig = personFigure(HUMANOID_KINDS[kind](Number(seed)));
    fig.lit.color.setScalar(1); fig.bright.color.setScalar(1);
    object = fig.group; [width, height] = [0.7, 1.7];
  } else if (unit.kind.startsWith("fig:")) {
    const [parts, size] = FIGURES[unit.kind.slice(4)], fig = buildFigure(parts());
    fig.lit.color.setScalar(1); fig.bright.color.setScalar(1);
    object = fig.group; [width, height] = size;
  } else if (unit.kind === "penguin_avatar") {
    const p = buildPenguin(PLAYER_COLOUR); object = p.group; height = 1.4; width = 1.0; p.material.color.setScalar(1);
  } else {
    const mob = new Mob(unit.kind, 0, 0, 0, unit.look ? {variant: {look: unit.look}} : unit.hue ? {variant: {hue: unit.hue}} : {});
    if (unit.state) posed(mob, unit.state);
    for (const [part, rot] of Object.entries(unit.pose ?? {})) mob.model.parts[part].rotation.set(...rot); // `pose`: part -> [rx, ry, rz] by hand (a before picture of an old angle)
    mob.model.lit.color.setScalar(1); mob.model.bright.color.setScalar(1);
    object = mob.model.group; [width, height] = KINDS[unit.kind].size;
  }
  object.position.set(0, 0, 0); object.rotation.y = Math.PI; // models face -z; the camera is on +z
  renderer.scene.add(object);
  try {
    object.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(object), c = box.getCenter(new THREE.Vector3()).toArray(), r = Math.max(MIN_RADIUS, box.getSize(new THREE.Vector3()).length() / 2) * FRAME_PAD; // the real extent: a horse's head is above its size box
    const v = which === "side" ? view(c, r, Math.PI / 2, ELEV_SIDE) : which === "face" ? view(c, r, 0, ELEV_SIDE) : view(c, r, YAW_FRONT, ELEV_FRONT);
    renderer.render({...v, timeOfDay: DAYLIGHT, underwater: false, underLava: false, dt: 0.016, lights: []});
    ctx.drawImage(canvas, dx, dy);
  } finally { renderer.scene.remove(object); }
}

/** Command. Draws a sheet of units (front and side tile each) and returns a PNG data URL. */
function sheet(list) {
  const rows = Math.ceil(list.length / COLS), cellW = 3 * TILE, out = document.createElement("canvas");
  out.width = COLS * (cellW + GAP) + GAP; out.height = rows * (TILE + LABEL_H + GAP) + GAP;
  const ctx = out.getContext("2d");
  ctx.fillStyle = "#14151a"; ctx.fillRect(0, 0, out.width, out.height);
  ctx.font = "11px monospace"; ctx.textBaseline = "top";
  list.forEach((u, i) => {
    const x0 = GAP + (i % COLS) * (cellW + GAP), y0 = GAP + Math.floor(i / COLS) * (TILE + LABEL_H + GAP);
    ctx.fillStyle = "#dde"; ctx.fillText(`${u.kind}${u.look ? ":" + u.look : ""}${u.hue ? ":" + u.hue : ""}${u.state ? " [" + u.state + "]" : ""}${u.tag ? " " + u.tag : ""}`, x0, y0);
    try { tile(ctx, u, "front", x0, y0 + LABEL_H); tile(ctx, u, "side", x0 + TILE, y0 + LABEL_H); tile(ctx, u, "face", x0 + 2 * TILE, y0 + LABEL_H); }
    catch (e) { errors.push(`${u.kind}: ${e.message}`); ctx.fillStyle = "#f55"; ctx.fillText(e.message.slice(0, 60), x0, y0 + LABEL_H); }
  });
  return out.toDataURL("image/png");
}


/** Herd scene: kinds drawn by the benchmark, creatures per row, spacing in blocks, and the swing of a moving leg (radians). */
const HERD_KINDS = ["sheep", "dog", "horse", "deer", "goat", "cat", "gnome", "waddler"], HERD_ROW = 20, HERD_GAP = 1.6, SWING = 0.5;

/**
 * Command. Builds `count` creatures in a grid in front of a camera, renders `frames` frames and reports the mean frame time plus the
 * renderer's own counts. `playing` swings every part each frame (moving creatures); paused leaves them still.
 *
 * @returns {{count, frames, playing, msPerFrame, calls, triangles, geometries, textures, buildMs, heapMB}}
 */
function bench(count, frames, playing) {
  const t0 = performance.now(), mobs = [];
  for (let i = 0; i < count; i++) {
    const m = new Mob(HERD_KINDS[i % HERD_KINDS.length], (i % HERD_ROW) * HERD_GAP, 0, -Math.floor(i / HERD_ROW) * HERD_GAP);
    m.model.lit.color.setScalar(1); m.model.bright.color.setScalar(1);
    m.model.group.rotation.y = Math.PI; renderer.scene.add(m.model.group); mobs.push(m);
  }
  const buildMs = performance.now() - t0, midX = (HERD_ROW - 1) * HERD_GAP / 2, rows = Math.ceil(count / HERD_ROW);
  const v = {position: [midX, 9, 8], yaw: 0, pitch: -0.55, fov: 60, timeOfDay: DAYLIGHT, underwater: false, underLava: false, dt: 0.016, lights: []};
  void rows;
  renderer.render(v); renderer.gl.getContext().finish();
  const t1 = performance.now();
  for (let f = 0; f < frames; f++) {
    if (playing) for (const m of mobs) for (const [name, node] of Object.entries(m.model.parts)) if (name.startsWith("leg")) node.rotation.x = Math.sin(f * 0.3 + (name.charCodeAt(name.length - 1) % 2) * Math.PI) * SWING;
    renderer.render(v);
  }
  renderer.gl.getContext().finish();
  const ms = (performance.now() - t1) / frames, info = renderer.gl.info;
  const out = {count, frames, playing, msPerFrame: +ms.toFixed(2), calls: info.render.calls, triangles: info.render.triangles, geometries: info.memory.geometries, textures: info.memory.textures,
    buildMs: +buildMs.toFixed(0), heapMB: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null};
  for (const m of mobs) renderer.scene.remove(m.model.group);
  return out;
}

/** Crowd scene: gnomes per row, the gap between them (blocks) and the picture size (px). */
const CROWD_ROW = 20, CROWD_GAP = 1.4, CROWD_W = 1100, CROWD_H = 560;

/**
 * Command. A crowd of `count` real creatures of one kind (each a Mob with its own look) in a grid, seen from a camera at height `eye` and distance `back` behind the front row, as a PNG data URL, with the renderer's counts.
 * @returns {{png: string, count: number, calls: number, triangles: number, geometries: number, textures: number, buildMs: number, heapMB: number|null}}
 */
function crowd(kind, count, eye, back) {
  const t0 = performance.now(), mobs = [];
  for (let i = 0; i < count; i++) {
    const m = new Mob(kind, (i % CROWD_ROW) * CROWD_GAP, 0, -Math.floor(i / CROWD_ROW) * CROWD_GAP);
    m.model.lit.color.setScalar(1); m.model.bright.color.setScalar(1);
    m.model.group.rotation.y = Math.PI; renderer.scene.add(m.model.group); mobs.push(m);
  }
  const buildMs = performance.now() - t0, midX = (CROWD_ROW - 1) * CROWD_GAP / 2;
  renderer.resize(CROWD_W, CROWD_H);
  renderer.render({position: [midX, eye, back], yaw: 0, pitch: -0.25, fov: 50, timeOfDay: DAYLIGHT, underwater: false, underLava: false, dt: 0.016, lights: []});
  const info = renderer.gl.info, png = canvas.toDataURL("image/png");
  const out = {png, count, calls: info.render.calls, triangles: info.render.triangles, geometries: info.memory.geometries, textures: info.memory.textures, buildMs: +buildMs.toFixed(0), heapMB: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null};
  for (const m of mobs) renderer.scene.remove(m.model.group);
  renderer.resize(TILE, TILE);
  return out;
}

/** Lineup scene: the picture size, the gap between neighbours (blocks) and the camera pitch. */
const LINEUP_GAP = 1.1, LINEUP_W = 2400, LINEUP_H = 360, LINEUP_PITCH = -0.1;

/**
 * Command. A row of gnomes (one per `extras` entry, each the `extra` of a real Mob: spawnKey, shop, biome...) side by side, seen from the front at height `eye`, distance `back`, as a PNG data URL.
 * Draws one row; for a second row pass more extras than `perRow` and they stand behind each other.
 * @param {object[]} extras @param {number} eye @param {number} back @param {number} perRow
 * @returns {{png: string, looks: object[]}} looks: presentation, hat, hair, beard of each gnome in order
 */
function lineup(extras, eye, back, perRow = extras.length) {
  const mobs = extras.map((extra, i) => {
    const m = new Mob("gnome", (i % perRow) * LINEUP_GAP, 0, -Math.floor(i / perRow) * LINEUP_GAP, extra);
    m.model.lit.color.setScalar(1); m.model.bright.color.setScalar(1);
    m.model.group.rotation.y = Math.PI; renderer.scene.add(m.model.group); return m;
  });
  renderer.resize(LINEUP_W, LINEUP_H);
  renderer.render({position: [(perRow - 1) * LINEUP_GAP / 2, eye, back], yaw: 0, pitch: LINEUP_PITCH, fov: 30, timeOfDay: DAYLIGHT, underwater: false, underLava: false, dt: 0.016, lights: []});
  const png = canvas.toDataURL("image/png");
  const looks = mobs.map(m => ({presentation: m.appearance.presentation, outfit: m.appearance.outfit, hat: m.appearance.look.hat, hair: m.appearance.hair.style, beard: m.appearance.beard.style}));
  for (const m of mobs) renderer.scene.remove(m.model.group);
  renderer.resize(TILE, TILE);
  return {png, looks};
}

window.__skins = {units, sheet, bench, crowd, lineup, errors, THREE};
window.__skinsReady = true;
