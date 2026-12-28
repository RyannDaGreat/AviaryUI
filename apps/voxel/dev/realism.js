/**
 * Dev page for the realism review (agents/.scratchpad/voxel2/realism/README in changes2.md, "realism review").
 * Makes contact sheets of every item: a block placed on a grass stage (3/4 view and a close-up, daylight), the item held in first person,
 * and the inventory icon. Multiblock kinds (doors, gates) are placed whole and also shown open; furniture is placed facing the camera.
 *
 * The page exposes `window.__realism`: `sheets()` lists the sheets ({name, file, keys}); `render(i)` draws sheet i and returns a PNG data URL;
 * `renderKeys(keys)` draws a sheet of just those item keys (for before/after pairs); `errors` collects units that threw (reported, never hidden).
 * Driver: agents/.scratchpad/voxel2/realism/shoot.cjs. Sets `window.__realismReady` when the page is ready.
 */
import * as THREE from "three";
import {blocks, ID} from "../src/game/blocks.js";
import {items} from "../src/game/items.js";
import {KINDS, partsOf} from "../src/game/multiblock/define.js";
import {FURN_IDS} from "../src/game/furniture/blockdefs.js";
import {computeLight, RW, RSY} from "../src/game/light.js";
import {meshColumn, regionIndex} from "../src/game/mesher.js";
import {CS, LEGACY_H} from "../src/game/constants.js";
import {Renderer} from "../src/game/render.js";
import {Hand} from "../src/game/hand.js";
import {Mob, KINDS as MOB_KINDS} from "../src/game/mobs.js";
import {buildIconSheet, drawItemIcon} from "../src/game/icons.js";
import {PartViews} from "../src/game/light/views.js";
import {TILE_ARRAYS} from "../src/game/shaders/layers.js";
import {pickTileUniforms} from "../src/game/textures/tilearrays.js";
import {PARTS} from "../src/game/light/parts.js";
import {POWER_MIN} from "../src/game/light/constants.js";
import {attachPieces} from "../src/game/signals/pieces.js";

attachPieces(); // the signal part models; the game attaches them in signals/runtime.js, which this page does not load

/** Panel size in px, icon cell size in the icon sheet, icon panel size (4x the sheet cell, crisp). */
const PANEL = 160, ICON_CELL = 32, ICON_PANEL = 128;
/** Render size: 16:9 like the game window, so the held item sits where the player sees it; world panels crop the middle, held panels the right end. */
const FRAME_W = Math.round(PANEL * 16 / 9);
/** Row label height and gap between cells in px. */
const LABEL_H = 14, GAP = 6;
/** Time of day for the stage: 0.25 is noon with the sun straight up; a little before it gives side faces a lit and a shaded side. */
const DAYLIGHT = 0.19;
/** Ground: the top grass layer is at y = GROUND_Y, objects stand at y = GROUND_Y + 1, in the middle of the centre column. */
const GROUND_Y = 39, STAGE_X = 8, STAGE_Z = 8;
/** Camera: vertical field of view (degrees), 3/4 view yaw and elevation (radians), close-up yaw and elevation, distance factors of a close-up. */
const FOV = 38, YAW_3Q = Math.PI / 4, ELEV_3Q = 0.5, YAW_CLOSE = -Math.PI / 5, ELEV_CLOSE = 0.62, CLOSE_SINGLE = 0.58, CLOSE_BIG = 0.8;
/** Creature side view: elevation (radians). Creatures face +z (toward the camera) on the stage; their models are built facing -z. */
const MOB_SIDE_ELEV = 0.2;
/** Smallest framing radius (blocks) so a thin thing like a flower is not blown up to fill the panel. */
const MIN_RADIUS = 0.75;
/** Held view: eye height above the ground, eye z, pitch (radians), field of view like the game. */
const EYE_HEIGHT = 1.62, EYE_Z = 11, HELD_PITCH = -0.16, HELD_FOV = 70;
/** Units per sheet column count and row count by panel count. */
const LAYOUT = {4: {cols: 3, rows: 8}, 3: {cols: 4, rows: 8}, 2: {cols: 6, rows: 10}};
const SKY = "#7aa7d8";

const canvas = document.getElementById("c");
const renderer = new Renderer(canvas, {pixelRatio: 1});
renderer.resize(FRAME_W, PANEL);
const hand = new Hand(renderer.handScene, renderer.tileData);
const iconSheet = buildIconSheet(ICON_CELL);
const region = new Uint16Array(RSY * LEGACY_H); // a 2.1-sized stage (128 layers from y = 0) is plenty for one piece
const stageColumn = {cx: 0, cz: 0, meshes: null};
const errors = [];

/** Query. The cell index of world cell (x, y, z) of the centre column inside the region array. */
const at = (x, y, z) => regionIndex(x, y, z);

/**
 * Command. Fills the module's region with a flat grass field and puts `cells` and their support on it, then lights and meshes it and gives
 * the meshes to the renderer. Support: a stone-brick wall behind wall pieces, a plank ceiling over ceiling pieces.
 *
 * @param {Array<[number, number, number, number]>} cells - [x, y, z, id] in centre-column coordinates
 * @param {string|null} attached - "wall", "ceiling" or null: what the piece needs to hang on
 */
function buildStage(cells, attached) {
  region.fill(0);
  for (let y = 0; y <= GROUND_Y; y++) for (let z = -CS; z < RW - CS; z++) for (let x = -CS; x < RW - CS; x++) region[at(x, y, z)] = y === GROUND_Y ? ID.grass : ID.dirt;
  const box = bounds(cells);
  const pond = pondKind(cells);
  if (pond) for (let z = STAGE_Z - POND_R; z <= STAGE_Z + POND_R; z++) for (let x = STAGE_X - POND_R; x <= STAGE_X + POND_R; x++) {
    if (pond === "lily") { region[at(x, GROUND_Y - 1, z)] = ID.sand; region[at(x, GROUND_Y, z)] = ID.water_8; }
    else { region[at(x, GROUND_Y, z)] = ID.sand; region[at(x, GROUND_Y + 1, z)] = ID.water_8; }
  }
  if (attached === "wall") for (let x = box.min[0] - 1; x <= box.max[0] + 1; x++) for (let y = box.min[1]; y <= box.max[1] + 2; y++) region[at(x, y, box.min[2] - 1)] = ID.stone_brick;
  // the ceiling is the row of cells right on top of the piece, no wider, so it hides nothing of the piece from the raised camera
  if (attached === "ceiling") for (let x = box.min[0]; x < box.max[0]; x++) for (let z = box.min[2]; z < box.max[2]; z++) region[at(x, box.max[1], z)] = ID.oak_planks;
  for (const [x, y, z, id] of cells) region[at(x, y, z)] = id;
  let top = GROUND_Y;
  for (let i = region.length - 1; i >= 0; i--) if (region[i] !== 0) { top = Math.floor(i / (RW * RW)); break; }
  const {sky, blk} = computeLight(region, LEGACY_H, null, top);
  const sections = meshColumn(region, sky, blk, {y0: 0, syLo: 0, syHi: Math.floor(Math.min(top + 1, LEGACY_H - 1) / CS), floorY: 0});
  renderer.setColumnMeshes(stageColumn, {sections});
}

/** Radius (blocks) of the pond under water plants and lily pads. */
const POND_R = 4;

/**
 * Pure function. Whether a piece needs water around it: "plant" for pieces that are themselves water (seaweed, kelp, coral), "lily" for pads that float on it.
 *
 * @param {Array<[number, number, number, number]>} cells
 * @returns {"plant"|"lily"|null}
 */
function pondKind(cells) {
  if (cells.some(c => blocks[c[3]].liquid)) return "plant";
  return cells.some(c => blocks[c[3]].key === "lily_pad") ? "lily" : null;
}

/** Pure function. Bounding box of placed cells in blocks: {min, max} with max exclusive-ish (cell + 1). @example bounds([[8, 40, 8, 1]]) // {min: [8, 40, 8], max: [9, 41, 9]} */
function bounds(cells) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const c of cells) for (let a = 0; a < 3; a++) { min[a] = Math.min(min[a], c[a]); max[a] = Math.max(max[a], c[a] + 1); }
  return {min, max};
}

/**
 * Query. Cells an item needs and the support it hangs on.
 *
 * @param {object} it - item
 * @param {boolean} open - multiblock kinds: the open pose
 * @returns {{cells: Array<[number, number, number, number]>, attached: string|null}}
 */
function placement(it, open) {
  const x = STAGE_X, y = GROUND_Y + 1, z = STAGE_Z;
  if (KINDS.has(it.key)) {
    // facing 2 (south): the front looks toward the camera
    const cells = partsOf(it.key, x - Math.floor(KINDS.get(it.key).size[0] / 2), y, z, 2, 0, open ? 1 : 0);
    return {cells, attached: null};
  }
  const furn = it.exactBlock ? null : FURN_IDS[it.key]; // "block:" units show exactly the block named (a furniture facing), items the facing toward the camera
  const id = furn ? (furn[2] ?? furn[0]) : it.block;
  const def = blocks[id];
  const attached = def.attached === "wall" ? "wall" : def.attached === "ceiling" || def.attached === "ceiling_or_rope" ? "ceiling" : null;
  const lift = attached === "ceiling" ? 1 : attached === "wall" ? 1 : 0;
  return {cells: [[x, y + lift, z, id]], attached};
}

/** Facings tried for a part on the stage, best first: south (toward the camera), east, north. */
const PART_FACINGS = [4, 2, 0];
/** Power given to a part on the stage: well over the threshold, so lamps and outputs show their lit pose. */
const STAGE_POWER = POWER_MIN * 4;
/** The game's own part renderer (instanced pieces with tile skins), so the sheets show exactly what the world shows. Created on first use (needs the renderer). */
let partViews = null;

/**
 * Command. Light parts (beam and signal parts) are not in the chunk meshes; the game draws them with light/views.js PartViews.
 * Writes the pieces of every part cell, powered, in full light and facing the camera. Returns whether any cell was a part.
 *
 * @param {Array<[number, number, number, number]>} cells
 * @returns {boolean}
 */
function addPartModels(cells) {
  partViews ??= new PartViews(renderer.scene, null, pickTileUniforms(renderer.uniforms, TILE_ARRAYS));
  partViews.begin(cells.length);
  let any = false;
  for (const [x, y, z, id] of cells) {
    const d = blocks[id];
    if (!d.part || d.meshed) continue;
    const faces = PARTS.get(d.part).faces, facing = PART_FACINGS.find(f => faces.includes(f)) ?? faces[0];
    const part = {kind: d.part, facing, a: 0, b: 0, pa: 0, x, y, z};
    const ctx = {alpha: 1, power: STAGE_POWER, open: 1, spin: 0, a: 0, angle: 0, belt: 0, speed: 0, time: 0, colorOf: () => "#c8b090"};
    partViews.putPart(part, ctx, 1);
    any = true;
  }
  partViews.end();
  return any;
}

/** Command. Clears the part pieces written by addPartModels. */
function removePartModels(any) {
  if (!any) return;
  partViews.begin(0);
  partViews.end();
}

/** Command. Puts the camera for a world view. Returns the render argument. */
function worldView(box, mode) {
  const c = [0, 1, 2].map(a => (box.min[a] + box.max[a]) / 2), r = Math.max(MIN_RADIUS, Math.hypot(...[0, 1, 2].map(a => box.max[a] - box.min[a])) / 2);
  const fov = FOV, base = r / Math.sin((fov / 2) * Math.PI / 180) * 0.92;
  const close = mode === "close", yaw = mode === "mobside" ? Math.PI / 2 : close ? YAW_CLOSE : YAW_3Q, elev = mode === "mobside" ? MOB_SIDE_ELEV : close ? ELEV_CLOSE : ELEV_3Q;
  const d = close ? base * (r > 1.3 ? CLOSE_BIG : CLOSE_SINGLE) : base;
  const position = [c[0] + d * Math.sin(yaw) * Math.cos(elev), c[1] + d * Math.sin(elev), c[2] + d * Math.cos(yaw) * Math.cos(elev)];
  return {position, yaw, pitch: -elev, fov};
}

/** Command. Renders one frame with the renderer's camera set to `view`. */
function frame(view) {
  renderer.render({...view, timeOfDay: DAYLIGHT, underwater: false, underLava: false, dt: 0.016, lights: []});
}

/**
 * Command. Draws one panel of a unit onto the 2d context at (dx, dy).
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {string} panel - "3q", "close", "held" or "icon"
 * @param {object} unit - {item, open}
 */
function drawPanel(ctx, panel, unit, dx, dy) {
  if (unit.mob) { drawMob(ctx, panel, unit.mob, dx, dy); return; }
  const it = unit.item;
  if (panel === "icon") {
    ctx.fillStyle = "#3a3d46"; ctx.fillRect(dx, dy, ICON_PANEL, PANEL);
    drawItemIcon(ctx, iconSheet, it.id, dx, dy + (PANEL - ICON_PANEL) / 2, ICON_PANEL);
    return;
  }
  if (panel === "held") {
    buildStage([], null);
    hand.setItem(it.id);
    const cam = renderer.camera, pos = [STAGE_X + 0.5, GROUND_Y + 1 + EYE_HEIGHT, EYE_Z];
    cam.position.set(...pos); cam.rotation.set(HELD_PITCH, 0, 0, "YXZ");
    if (Math.abs(cam.fov - HELD_FOV) > 0.01) { cam.fov = HELD_FOV; cam.updateProjectionMatrix(); }
    const state = {speed: 0, sprint: 0, grounded: true, using: false, light: 1};
    hand.update(cam, 1, state); hand.update(cam, 1, state); hand.freeze = true; hand.update(cam, 0, state);
    frame({position: pos, yaw: 0, pitch: HELD_PITCH, fov: HELD_FOV});
    hand.group.visible = false; hand.freeze = false;
    ctx.drawImage(canvas, FRAME_W - PANEL, 0, PANEL, PANEL, dx, dy, PANEL, PANEL);
    return;
  }
  hand.group.visible = false;
  const {cells, attached} = placement(it, unit.open);
  buildStage(cells, attached);
  const parts = addPartModels(cells);
  try {
    frame(worldView(bounds(cells), panel));
    ctx.drawImage(canvas, (FRAME_W - PANEL) / 2, 0, PANEL, PANEL, dx, dy, PANEL, PANEL);
  } finally { removePartModels(parts); }
}

/** Command. Draws a creature standing on the stage, seen from the 3/4 front ("mob3q") or the side ("mobside"). */
function drawMob(ctx, panel, kind, dx, dy) {
  hand.group.visible = false;
  buildStage([], null);
  const mob = new Mob(kind, STAGE_X + 0.5, GROUND_Y + 1, STAGE_Z + 0.5);
  mob.model.group.rotation.y = Math.PI;
  mob.model.lit.color.setScalar(1); mob.model.bright.color.setScalar(1);
  renderer.scene.add(mob.model.group);
  try {
    const [w, h] = MOB_KINDS[kind].size, x = STAGE_X + 0.5, y = GROUND_Y + 1, z = STAGE_Z + 0.5;
    frame(worldView({min: [x - w / 2, y, z - w / 2], max: [x + w / 2, y + h, z + w / 2]}, panel === "mobside" ? "mobside" : "3q"));
    ctx.drawImage(canvas, (FRAME_W - PANEL) / 2, 0, PANEL, PANEL, dx, dy, PANEL, PANEL);
  } finally { renderer.scene.remove(mob.model.group); }
}

/** Pure function. Panel list of a unit. */
const panelsOf = unit => unit.panels;

/**
 * Command. Draws a whole sheet and returns it as a PNG data URL.
 *
 * @param {Array<object>} units
 * @returns {string}
 */
function drawSheet(units) {
  const panels = panelsOf(units[0]), cellW = panels.reduce((w, p) => w + (p === "icon" ? ICON_PANEL : PANEL), 0);
  const {cols} = LAYOUT[panels.length], rows = Math.ceil(units.length / cols);
  const sheet = document.createElement("canvas");
  sheet.width = cols * (cellW + GAP) + GAP; sheet.height = rows * (PANEL + LABEL_H + GAP) + GAP;
  const ctx = sheet.getContext("2d");
  ctx.fillStyle = "#14151a"; ctx.fillRect(0, 0, sheet.width, sheet.height);
  ctx.font = "11px monospace"; ctx.textBaseline = "top";
  units.forEach((unit, i) => {
    const x0 = GAP + (i % cols) * (cellW + GAP), y0 = GAP + Math.floor(i / cols) * (PANEL + LABEL_H + GAP);
    let failed = null, x = x0;
    for (const p of unit.panels) {
      try { drawPanel(ctx, p, unit, x, y0 + LABEL_H); }
      catch (e) {
        failed = `${unit.label}: ${e.message}`;
        errors.push({key: unit.label, panel: p, message: e.message, stack: e.stack});
        ctx.fillStyle = "#802020"; ctx.fillRect(x, y0 + LABEL_H, p === "icon" ? ICON_PANEL : PANEL, PANEL);
      }
      x += p === "icon" ? ICON_PANEL : PANEL;
    }
    ctx.fillStyle = failed ? "#ff8080" : "#e8e8e8";
    ctx.fillText(`${i + 1} ${unit.label}`.slice(0, Math.floor(cellW / 6.6)), x0 + 2, y0 + 1);
  });
  return sheet.toDataURL("image/png");
}

/** Pure function. Group (sheet family) of an item. */
function groupOf(it) {
  if (it.kind !== "block") return `items_${it.kind}`;
  const b = blocks[it.block];
  if (KINDS.has(it.key)) return "multiblock";
  if (FURN_IDS[it.key]) return "furniture";
  if (b.shape === "slab" || b.shape === "stair" || b.place === "vslab" || b.place === "stair" || b.place === "slab") return "derived";
  if (b.cat === "light") return "light";
  if (b.cat === "plants" || b.shape === "cross" || b.shape === "carpet" || b.shape === "layer") return "plants";
  if (b.cat === "wood") return "wood";
  if (b.cat === "function") return "function";
  if (b.shape === "cube") return "terrain";
  return "shapes";
}

/** Pure function. Panels shown for a group. */
const panelsFor = group => group.startsWith("items_") ? ["held", "icon"] : group === "derived" ? ["3q", "held", "icon"] : ["3q", "close", "held", "icon"];

/** Query. Every unit, in registry order. */
function allUnits() {
  const out = [];
  for (const it of items.slice(1)) {
    const group = groupOf(it), panels = panelsFor(group);
    out.push({item: it, group, panels, open: false, label: it.key});
    if (KINDS.has(it.key) && KINDS.get(it.key).moves) out.push({item: it, group, panels, open: true, label: `${it.key} (open)`});
  }
  for (const kind of Object.keys(MOB_KINDS)) out.push({mob: kind, group: "creatures", panels: ["mob3q", "mobside"], open: false, label: `mob:${kind}`});
  return out;
}

/**
 * Query. A world-only unit ("3q" and "close") for a block that no item places (crystal formation pieces, icicle sizes, variants).
 *
 * @param {string} label - "block:<block key>"
 * @returns {object}
 */
function blockUnit(label) {
  const key = label.slice("block:".length), id = ID[key];
  if (id === undefined) throw new Error(`no block ${key}`);
  return {item: {key, kind: "block", block: id, exactBlock: true}, group: "blocks", panels: ["3q", "close"], open: false, label};
}

/** Query. Sheets: units grouped, chunked to what fits one sheet. */
function sheetList() {
  const byGroup = new Map();
  for (const u of allUnits()) { if (!byGroup.has(u.group)) byGroup.set(u.group, []); byGroup.get(u.group).push(u); }
  const sheets = [];
  for (const [group, units] of byGroup) {
    const {cols, rows} = LAYOUT[units[0].panels.length], per = cols * rows;
    for (let i = 0; i < units.length; i += per) sheets.push({name: `${group}_${String(i / per).padStart(2, "0")}`, units: units.slice(i, i + per)});
  }
  return sheets;
}

const SHEETS = sheetList();
window.__realism = {
  errors,
  sheets: () => SHEETS.map(s => ({name: s.name, keys: s.units.map(u => u.label)})),
  render: i => drawSheet(SHEETS[i].units),
  /** Draws a sheet of just the named items (key, "key (open)", "mob:kind", or "block:key" for a block no item places), grouped by panel count of the first. */
  renderKeys: keys => drawSheet(keys.map(k => { const u = k.startsWith("block:") ? blockUnit(k) : allUnits().find(v => v.label === k); if (!u) throw new Error(`no item ${k}`); return u; })),
  counts: () => ({units: allUnits().length, sheets: SHEETS.length, items: items.length - 1, creatures: Object.keys(MOB_KINDS).length}),
};
window.__realismReady = true;
