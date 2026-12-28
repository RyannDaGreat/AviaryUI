// World file versions: a real 2.1 file (version 1) loads into the tall world with every edit on the same cell; a 2.2 file with
// edits under y = 0 survives a save and load; damaged or unknown files fail with a clear message.
// Run: node tests/save_migrate.mjs     Exit code 1 when a check fails.
import {readFileSync} from "node:fs";
import {fromSaveObject, toSaveObject, migrateSave, SAVE_VERSION} from "../src/game/save.js";
import {cellOf, positionOf} from "../src/game/net/codec.js";
import {colIndex} from "../src/game/constants.js";

let failed = 0;
const check = (name, ok, info = "") => { console.log(ok ? "ok  " : "FAIL", name, info); if (!ok) failed++; };
const throws = (fn, pattern) => { try { fn(); return false; } catch (e) { return pattern.test(e.message); } };

// a real file saved by 2.1.0
const v1 = JSON.parse(readFileSync(new URL("./fixtures/v1-fresh-start.voxel.json", import.meta.url), "utf8"));
check("the fixture is a version 1 file", v1.version === 1);
const spec = fromSaveObject(v1);
const [[key, [index, id]]] = v1.edits;
check("a version 1 edit lands on the same cell", spec.edits.get(key).get(index) === id, `column ${key} cell ${index} -> ${id}`);
const p = positionOf(key, index);
check("that cell is the same block position as in 2.1", p.y >= 0 && p.y < 128 && cellOf(p.x, p.y, p.z).index === index, JSON.stringify(p));
check("the player, pack and finds come through", spec.player.y === v1.player.y && spec.seed === v1.seed && !!spec.finds);
check("migration lifts the version", migrateSave(v1).version === SAVE_VERSION && migrateSave(v1).migratedFrom === 1);

// a 2.2 file: edits under y = 0 and high above the old top
const deepIndex = colIndex(3, -900, 7), highIndex = colIndex(1, 900, 2);
const snap = {name: "Deep", seed: "penguin", extras: [], mode: "creative", time: 0.3, player: {x: 0, y: -899, z: 0},
  inventory: {slots: [], armor: [], selected: 0}, edits: new Map([[5, new Map([[deepIndex, 4], [highIndex, 9]])]]), containers: [], zips: []};
const file = JSON.parse(JSON.stringify(toSaveObject(snap)));
check("a new file is version 2", file.version === 2);
const back = fromSaveObject(file);
check("an edit under y = 0 survives save and load", back.edits.get(5).get(deepIndex) === 4 && deepIndex < 0);
check("an edit above the old top survives save and load", back.edits.get(5).get(highIndex) === 9);
check("a negative cell index maps back to its position", JSON.stringify(positionOf(65536 * 2 + 3, colIndex(3, -900, 7))) === JSON.stringify({x: 35, y: -900, z: 55}));

// bad files
check("a version 1 file with a cell outside 128 layers is refused", throws(() => fromSaveObject({...v1, edits: [[0, [128 * 256, 1]]]}), /damaged edit/));
check("a version 1 Age with a bad cell is refused", throws(() => fromSaveObject({...v1, ages: {kettle: {edits: [[0, [-5, 1]]]}}}), /damaged edit/));
check("an unknown old version is refused", throws(() => fromSaveObject({...v1, version: 0}), /unknown version/));
check("a newer version is refused", throws(() => fromSaveObject({...v1, version: SAVE_VERSION + 1}), /newer version/));
check("a version 2 cell under the world floor is refused", throws(() => fromSaveObject({...file, edits: [[0, [colIndex(0, -5000, 0), 1]]]}), /damaged edit/));

console.log(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
