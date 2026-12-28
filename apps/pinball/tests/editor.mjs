// Checks the editor's pure logic: geometry, tools, history. Run: node tests/editor.mjs
import assert from "node:assert/strict";
import {normalizeTable} from "../src/game/table.js";
import {newTable} from "../src/game/tables/template.js";
import {partShapes, partHandles, dragHandle, pickPart, hitDistance, translatePart, partBounds, fitViewport, zoomAbout, snap, insertPoint, removePoint, nextId, boxesOverlap, boxFrom} from "../src/ui/editor/geometry.js";
import {TOOLS, makePart, twoPoints, toolById} from "../src/ui/editor/tools.js";
import {createHistory} from "../src/ui/editor/history.js";
import {PART_FIELDS, visibleFields} from "../src/ui/editor/fields.js";
import {World} from "../src/game/physics.js";

let checks = 0;
const ok = (condition, message) => { checks++; assert.ok(condition, message); };

// every part type has shapes, handles, and a field list; dragging every handle to its own spot changes nothing
const table = normalizeTable(newTable());
for (const tool of TOOLS.filter(t => t.mode !== "select")) {
  const points = tool.mode === "point" ? [[200, 300]] : tool.mode === "two" ? [[150, 300], [210, 330]] : [[100, 300], [160, 340], [230, 330]];
  const part = makePart(tool, points, table);
  ok(partShapes(part).length > 0, `${tool.id} has shapes`);
  ok(PART_FIELDS[part.type], `${tool.id} has fields`);
  for (const handle of partHandles(part)) {
    if (handle.key.startsWith("mid:")) continue;
    const moved = dragHandle(part, handle.key, handle.x, handle.y);
    for (const [key, value] of Object.entries(part)) {
      if (typeof value === "number") ok(Math.abs(moved[key] - value) < 1e-6, `${tool.id}.${handle.key} keeps ${key}`);
    }
  }
  const first = partHandles(part)[0];
  ok(hitDistance(part, first.x, first.y) <= 30, `${tool.id}: its first handle is on or near it`);
  const built = normalizeTable({...table, parts: [...table.parts, part]});
  new World(built);  // every tool's part builds a world without throwing
  ok(visibleFields(part).every(f => f.key in part), `${tool.id}: every shown field exists on the part`);
}

// picking: a click on a bumper finds it, a click far away finds nothing, a decor text does not steal from a bumper
const bumper = makePart(toolById("bumper"), [[100, 100]], table);
const text = {...makePart(toolById("decor"), [[100, 100]], table), id: "decor9"};
ok(pickPart([bumper, text], 100, 100, 3)?.type === "bumper", "bumper beats decor");
ok(pickPart([bumper], 400, 400, 3) === undefined, "empty space picks nothing");

// moving and bounds
ok(translatePart(bumper, 5, 5).x === 105, "translate");
ok(JSON.stringify(partBounds(bumper)) === JSON.stringify([100 - bumper.r, 100 - bumper.r, 100 + bumper.r, 100 + bumper.r]), "bounds");

// path editing
const wall = makePart(toolById("wall"), [[0, 0], [10, 0]], table);
ok(insertPoint(wall, 0, [5, 5]).pts.length === 3, "insert point");
ok(removePoint(wall, 0).pts.length === 2, "a wall keeps two points");
ok(nextId([{id: "post1"}, {id: "post3"}], "post") === "post2", "next id fills the gap");

// view math
const vp = fitViewport(600, 1100, 520, 1050, 25);
ok(Math.abs(vp.zoom - 1.0) < 0.01 && Math.abs(vp.panX - 40) < 1, "fit viewport");
const z = zoomAbout({zoom: 1, panX: 0, panY: 0}, 2, 100, 100);
ok(z.panX === -100 && z.zoom === 2, "zoom about a point");
ok(snap(24, 10) === 20 && snap(24, 0) === 24, "snap");
ok(boxesOverlap([0, 0, 5, 5], [4, 4, 9, 9]) && !boxesOverlap([0, 0, 5, 5], [6, 6, 9, 9]), "box overlap");
ok(JSON.stringify(boxFrom([9, 1], [3, 7])) === JSON.stringify([3, 1, 9, 7]), "box from corners");
ok(JSON.stringify(twoPoints([0, 0], [0, 1], 5)) === JSON.stringify([[0, 0], [60, 0]]), "a click makes a default-length part");

// history
const h = createHistory("a");
ok(h.push("b") && !h.push("b"), "history ignores a repeat");
ok(h.undo() === "a" && h.canRedo() && h.redo() === "b", "undo and redo");
h.undo(); h.push("c");
ok(!h.canRedo() && h.current() === "c", "a new edit drops redo");

console.log(`ALL OK (${checks} checks)`);
