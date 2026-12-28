/* Editor state and edits: the level being edited, its undo history, the current tool, layer, brush and selection.
   Painting mutates the level's layer arrays in place during a stroke (fast on large levels) and bumps `version` so views
   redraw; each finished stroke is one undo step. */

import {createLevel, cellAt, resizeLevel, LAYERS} from "../game/level.js";
import {EMPTY, TILE_BY_CODE} from "../game/tiles.js";
import {ENTITY_BY_TYPE} from "../game/entities.js";
import {cloneLevel, createHistory, record, undo as undoStep, redo as redoStep} from "../game/history.js";
import {linePoints, rectBetween, floodIndices, entityAt, placeEntity, entityInside} from "../game/tools.js";

export const TOOLS = [
  {id: "paint", label: "Paint", icon: "mdi:brush", key: "B"},
  {id: "rect", label: "Rectangle", icon: "mdi:rectangle-outline", key: "R"},
  {id: "fill", label: "Fill", icon: "mdi:format-color-fill", key: "F"},
  {id: "erase", label: "Erase", icon: "mdi:eraser", key: "E"},
  {id: "pick", label: "Pick", icon: "mdi:eyedropper", key: "I"},
  {id: "select", label: "Select and move", icon: "mdi:cursor-default-outline", key: "V"},
];

export class Editor {
  level = $state.raw(createLevel());
  version = $state(0);  // bumped on every change to the level, so views redraw
  history = $state.raw(createHistory());
  tool = $state("paint");
  layer = $state("main");
  brush = $state({kind: "tile", id: "#"});  // the palette item painted: {kind: "tile"|"entity", id}
  selectedId = $state(null);
  hover = $state(null);  // {x, y} tile under the pointer, or null
  lastHover = null;  // the last tile the pointer was over (Play from here, when the pointer is on a button)
  rectPreview = $state(null);  // {x0, y0, x1, y1} while dragging the rectangle tool
  dirty = $state(false);
  fileHandle = null;  // where Save writes back to (File System Access API)
  stroke = null;  // the stroke in progress: {before, label, last: {x, y}, erase, start, moving}

  /** Command. Marks the level changed for views. */
  touch() { this.version += 1; }

  /** Query. The selected entity, or null. */
  get selected() {
    void this.version;
    return this.level.entities.find(e => e.id === this.selectedId) ?? null;
  }

  /** Command. Replaces the level (new, opened or demo) and clears history. */
  load(level, handle = null) {
    this.level = level; this.history = createHistory(); this.selectedId = null; this.dirty = false;
    this.fileHandle = handle; this.touch();
  }

  /** Command. Shows another workspace tab's level with its own history (switching level tabs). */
  swapIn({level, history, handle, dirty}) {
    this.level = level; this.history = history; this.selectedId = null; this.dirty = dirty;
    this.fileHandle = handle; this.stroke = null; this.rectPreview = null; this.touch();
  }

  /** Command. Starts a new blank level. */
  newLevel() { this.load(createLevel()); }

  /** Command. Records an undo step for a change made by `change()`, which mutates or replaces this.level. */
  edit(label, change) {
    const before = cloneLevel(this.level);
    change();
    this.history = record(this.history, before, label);
    this.dirty = true; this.touch();
  }

  /** Command. Undo the last edit. */
  undo() {
    const result = undoStep(this.history, this.level);
    if (!result) return false;
    this.level = result.level; this.history = result.history; this.dirty = true; this.dropMissingSelection(); this.touch();
    return true;
  }

  /** Command. Redo the last undone edit. */
  redo() {
    const result = redoStep(this.history, this.level);
    if (!result) return false;
    this.level = result.level; this.history = result.history; this.dirty = true; this.dropMissingSelection(); this.touch();
    return true;
  }

  /** Command. Forgets a selection whose entity no longer exists (after undo). */
  dropMissingSelection() {
    if (!this.level.entities.some(e => e.id === this.selectedId)) this.selectedId = null;
  }

  /** Command. Sets one cell of the current layer (no history: strokes record once). */
  setCell(x, y, code, layer = this.layer) {
    if (x < 0 || y < 0 || x >= this.level.width || y >= this.level.height) return;
    this.level.layers[layer][y * this.level.width + x] = code;
  }

  /** Command. Removes the entity covering a tile, if any. Returns whether one was removed. */
  eraseEntityAt(x, y) {
    const hit = entityAt(this.level, x, y);
    if (!hit) return false;
    this.level = {...this.level, entities: this.level.entities.filter(e => e !== hit)};
    if (hit.id === this.selectedId) this.selectedId = null;
    return true;
  }

  /** Command. Applies the brush (or the eraser) at one cell during a stroke. */
  applyAt(x, y, erase) {
    if (erase) { if (!this.eraseEntityAt(x, y)) this.setCell(x, y, EMPTY); return; }
    if (this.brush.kind === "tile") this.setCell(x, y, this.brush.id);
  }

  /**
   * Command. Pointer pressed on a tile. button: 0 primary, 2 secondary (erases with paint, rect and fill).
   */
  strokeStart(x, y, button) {
    const erase = this.tool === "erase" || button === 2;
    const before = cloneLevel(this.level);
    this.stroke = {before, label: erase ? "Erase" : TOOLS.find(t => t.id === this.tool).label, last: {x, y}, start: {x, y}, erase, moving: null, changed: false};
    if (this.tool === "pick" && !erase) { this.pick(x, y); this.stroke = null; return; }
    if (this.tool === "select" && !erase) { this.selectAt(x, y); return; }
    if (this.tool === "rect") { this.rectPreview = rectBetween(x, y, x, y, this.level.width, this.level.height); return; }
    if (this.tool === "fill" && !erase) { this.fillAt(x, y); return; }
    if (!erase && this.brush.kind === "entity") { this.placeAt(x, y); return; }
    this.applyAt(x, y, erase); this.stroke.changed = true; this.touch();
  }

  /** Command. Pointer moved to another tile during a stroke. */
  strokeMove(x, y) {
    const s = this.stroke;
    if (!s || (s.last.x === x && s.last.y === y)) return;
    if (this.tool === "rect") { this.rectPreview = rectBetween(s.start.x, s.start.y, x, y, this.level.width, this.level.height); s.last = {x, y}; return; }
    if (s.moving) { this.moveSelected(x - s.last.x, y - s.last.y); s.last = {x, y}; return; }
    if (this.tool === "select" || this.tool === "fill" || this.tool === "pick") return;
    if (!s.erase && this.brush.kind === "entity") { s.last = {x, y}; this.placeAt(x, y); return; }
    for (const [px, py] of linePoints(s.last.x, s.last.y, x, y)) this.applyAt(px, py, s.erase);
    s.last = {x, y}; s.changed = true; this.touch();
  }

  /** Command. Pointer released: finish the rectangle, record the undo step. */
  strokeEnd() {
    const s = this.stroke;
    if (!s) return;
    if (this.tool === "rect" && this.rectPreview) {
      const r = this.rectPreview;
      for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) this.applyAt(x, y, s.erase);
      this.rectPreview = null; s.changed = true;
    }
    if (s.changed) { this.history = record(this.history, s.before, s.label); this.dirty = true; this.touch(); }
    this.stroke = null;
  }

  /** Command. Places the brush's entity at a tile (keeps it inside the level). */
  placeAt(x, y) {
    const type = this.brush.id;
    const probe = {type, x, y, width: ENTITY_BY_TYPE[type].props.find(p => p.key === "width")?.default};
    if (!entityInside(probe, this.level.width, this.level.height)) return;
    const {entities, placed} = placeEntity(this.level, type, x, y);
    if (!placed) return;
    this.level = {...this.level, entities};
    this.selectedId = placed.id;
    this.stroke && (this.stroke.changed = true);
    this.touch();
  }

  /** Command. Flood fills from a tile on the current layer with the brush tile. */
  fillAt(x, y) {
    if (this.brush.kind !== "tile") return;
    const cells = this.level.layers[this.layer];
    if (cells[y * this.level.width + x] === this.brush.id) return;
    for (const i of floodIndices(cells, this.level.width, this.level.height, x, y)) cells[i] = this.brush.id;
    this.stroke.changed = true; this.touch();
  }

  /** Command. The pick tool: takes the entity or tile under the pointer as the brush. */
  pick(x, y) {
    const hit = entityAt(this.level, x, y);
    if (hit) { this.brush = {kind: "entity", id: hit.type}; this.selectedId = hit.id; this.tool = "paint"; return; }
    for (const layer of [this.layer, ...LAYERS]) {
      const code = cellAt(this.level, layer, x, y);
      if (code !== EMPTY && TILE_BY_CODE[code]) { this.brush = {kind: "tile", id: code}; this.layer = layer; this.tool = "paint"; return; }
    }
  }

  /** Command. The select tool: selects the entity under the pointer and starts dragging it. */
  selectAt(x, y) {
    const hit = entityAt(this.level, x, y);
    this.selectedId = hit?.id ?? null;
    if (hit) this.stroke.moving = true;
    this.stroke.label = "Move";
  }

  /** Command. Moves the selected entity by whole tiles (stays inside the level). */
  moveSelected(dx, dy) {
    const e = this.selected;
    if (!e) return;
    const moved = {...e, x: e.x + dx, y: e.y + dy};
    if (!entityInside(moved, this.level.width, this.level.height)) return;
    this.level = {...this.level, entities: this.level.entities.map(x => (x === e ? moved : x))};
    if (this.stroke) this.stroke.changed = true;
    this.touch();
  }

  /** Command. Changes one prop of the selected entity (one undo step). */
  setProp(key, value) {
    const e = this.selected;
    if (!e || e[key] === value) return;
    this.edit(`Set ${key}`, () => {
      const changed = {...e, [key]: value};
      this.level = {...this.level, entities: this.level.entities.map(x => (x === e ? changed : x))};
    });
  }

  /** Command. Deletes the selected entity. */
  deleteSelected() {
    const e = this.selected;
    if (!e) return;
    this.edit("Delete", () => { this.level = {...this.level, entities: this.level.entities.filter(x => x !== e)}; });
    this.selectedId = null;
  }

  /** Command. Changes a level setting (name, theme, music, timeLimit). */
  setSetting(key, value) {
    if (this.level[key] === value) return;
    this.edit(`Set ${key}`, () => { this.level = {...this.level, [key]: value}; });
  }

  /** Command. Resizes the level (anchored bottom-left). */
  resize(width, height) {
    if (width === this.level.width && height === this.level.height) return;
    this.edit("Resize", () => { this.level = resizeLevel(this.level, width, height); });
    this.dropMissingSelection();
  }

  /** Command. Clears one layer. */
  clearLayer(layer) {
    this.edit(`Clear ${layer}`, () => { this.level.layers[layer].fill(EMPTY); });
  }
}
