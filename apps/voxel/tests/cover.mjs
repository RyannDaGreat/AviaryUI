// Soldier cover (src/game/bestiary/cover.js): the scoring examples of its docstrings, and the world search on a flat field with one wall.
// Run: node tests/cover.mjs     Exit code 1 on a failure.
import {coverScore, pickCover, peekCells, findCover} from "../src/game/bestiary/cover.js";
import {ID} from "../src/game/blocks.js";

let failed = 0;
const eq = (a, b, label) => { if (JSON.stringify(a) !== JSON.stringify(b)) { failed++; console.log("FAIL", label, JSON.stringify(a), "!=", JSON.stringify(b)); } else console.log("ok  ", label); };
const near = (a, b, label) => eq(Math.abs(a - b) < 1e-9, true, `${label} (${a} ~ ${b})`);

near(coverScore({hidden: true, walk: 2, toThreat: 20, peek: false}, "hide", 20), 8.4, "hide: walking costs");
near(coverScore({hidden: true, walk: 2, toThreat: 20, peek: true}, "hide", 20), 10.9, "hide: a peek spot is worth a step");
eq(coverScore({hidden: false, walk: 2, toThreat: 20, peek: true}, "hide", 20), -Infinity, "an exposed cell is never picked");
eq(coverScore({hidden: true, walk: 4, toThreat: 22, peek: false}, "advance", 20), -Infinity, "advance: not nearer");
near(coverScore({hidden: true, walk: 4, toThreat: 14, peek: false}, "advance", 20), 10.4, "advance: nearer");
near(coverScore({hidden: true, walk: 5, toThreat: 30, peek: false}, "retreat", 20), 15, "retreat: farther away");
eq(pickCover([], "hide", 10), null, "no cells, no cover");
eq(pickCover([{id: "a", hidden: true, walk: 6, toThreat: 20, peek: true}, {id: "b", hidden: true, walk: 2, toThreat: 20, peek: false}], "hide", 20).id, "b", "hide: the near one");
eq(pickCover([{id: "a", hidden: true, walk: 3, toThreat: 20, peek: true}, {id: "b", hidden: true, walk: 2, toThreat: 20, peek: false}], "hide", 20).id, "a", "hide: the peek spot wins by a close margin");
eq(peekCells(0, 0, 10, 0), [[0, 1], [0, -1], [0, 2], [0, -2]], "peek cells are sideways of the threat line");
eq(peekCells(5, 5, 0, -3), [[6, 5], [4, 5], [7, 5], [3, 5]], "peek cells, threat along -z");

/** A flat stone field (feet at y = FLOOR) with a set of extra wall cells "x,y,z"; the ray march is fine-stepped (enough for a test). */
const FLOOR = 10;
const fakeWorld = walls => {
  const getBlock = (x, y, z) => (y < FLOOR ? ID.stone : walls.has(`${x},${y},${z}`) ? ID.stone : 0);
  return {getBlock, raycast(o, d, range) {
    for (let t = 0.05; t <= range; t += 0.05) { const x = Math.floor(o[0] + d[0] * t), y = Math.floor(o[1] + d[1] * t), z = Math.floor(o[2] + d[2] * t); if (getBlock(x, y, z) > 0) return {t, id: getBlock(x, y, z)}; }
    return null;
  }};
};
const wall = new Set(); for (const z of [-1, 0, 1]) for (const y of [FLOOR, FLOOR + 1]) wall.add(`6,${y},${z}`);
const world = fakeWorld(wall), soldier = {x: 10.5, y: FLOOR, z: 0.5}, player = {x: -10.5, y: FLOOR, z: 0.5};
const hide = findCover(world, soldier, player, "hide");
eq(hide !== null && hide.spot[0] > 6, true, "hide: a cell on the far side of the wall from the player");
eq(hide?.peek !== null, true, "hide: a peek spot beside the wall");
eq(findCover(world, soldier, {x: 30.5, y: FLOOR, z: 0.5}, "hide")?.spot[0] > 6, false, "hide from a player behind him: the wall is no cover");
eq(findCover(fakeWorld(new Set()), soldier, player, "hide"), null, "an empty field has no cover");

console.log(failed ? `${failed} failed` : "cover: ok");
process.exit(failed ? 1 : 0);
