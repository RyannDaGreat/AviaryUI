// Checks of the nook maps (finds/treasure.js): a blank Treasure Map read below ground points into a cave nook.
//  - nookSpot picks a nook by hash and skips nooks with no spot;
//  - on the real seed, a spot is found for the nooks (the Places spot) from the surface and from below;
//  - in a stand-in cave: reading makes a deep map with a height, coming near sets a chest on the floor, walking up to it is the find, and the save keeps the deep flag;
//  - a map read on the surface still buries a chest (the older test, tests/treasure.mjs, covers that).
// Run: node tests/caves290_maps.mjs     Exit code 1 when a check fails.
import {Treasure, nookSpot, DEEP_SPREAD, DEEP_FOUND} from "../src/game/finds/treasure.js";
import {ITEM} from "../src/game/items.js";
import {ID} from "../src/game/blocks.js";
import {lootFor} from "../src/game/loot.js";
import {unpackTarget} from "../src/game/finds/registry.js";
import {NOOKS} from "../src/game/deep/biomes/nooks.js";
import {createTerrain} from "../src/game/terrain.js";
import {findBiomeSpot} from "../src/game/deep/places.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };

/* the pure choice */
const two = [{id: "a"}, {id: "b"}];
check("nookSpot: the spot of a nook, whole cell", nookSpot("penguin", 0, 0, 0, two, () => ({x: 4.5, y: -80, z: 7.5})).x === 4);
check("nookSpot: skips a nook with no spot", nookSpot("penguin", 0, 0, 0, two, n => n.id === "b" ? {x: 1.5, y: -9, z: 2.5} : null).nook === "b");
check("nookSpot: null when no nook has one", nookSpot("penguin", 0, 0, 0, two, () => null) === null);
const picks = new Set(Array.from({length: 40}, (_, n) => nookSpot("penguin", 10, 20, n, two, nook => ({x: 0, y: 0, z: 0, id: nook.id})).nook));
check("nookSpot: different maps start at different nooks", picks.size === 2);
check("nookSpot: the same inputs give the same nook", nookSpot("penguin", 3, 4, 5, NOOKS, () => ({x: 0, y: 0, z: 0})).nook === nookSpot("penguin", 3, 4, 5, NOOKS, () => ({x: 0, y: 0, z: 0})).nook);

/* the real seed: every nook has a spot to point at */
const terrain = createTerrain("penguin");
const missing = NOOKS.filter(b => !findBiomeSpot(terrain, 0, 0, b)).map(b => b.id);
check("on the seed, every nook has a standing spot", missing.length === 0, missing.join());

/* a stand-in cave: solid rock with a room, floor at FLOOR_Y */
const FLOOR_Y = -200, ROOM = 12, edits = new Map(), key = (x, y, z) => `${x},${y},${z}`;
const solid = (x, y, z) => !(Math.abs(x - 100) <= ROOM && Math.abs(z - 100) <= ROOM && y > FLOOR_Y && y < FLOOR_Y + 6);
const world = {
  terrain: {surfaceY: () => 40},
  column: () => ({ready: true}),
  getBlock: (x, y, z) => edits.get(key(x, y, z)) ?? (solid(x, y, z) ? ID.stone : 0),
  setBlock: (x, y, z, id) => { edits.set(key(x, y, z), id); return 0; },
};
const said = [], sounds = [], bursts = [];
const game = {world, seed: "penguin", containers: new Map(), say: m => said.push(m), sound: n => sounds.push(n), particles: {burst: (...a) => bursts.push(a)}, player: {body: {x: 0, y: FLOOR_Y + 1, z: 0}, eyeHeight: 1.6}};
const treasure = new Treasure(game);
treasure.nookSpotFor = () => ({x: 100, y: FLOOR_Y + 1, z: 100, nook: "stand_in"}); // the stand-in world has no nooks to ask
const stack = {id: ITEM.treasure_map, n: 1};
game.player.body.y = FLOOR_Y + 11; // reading from 10 blocks above the nook's floor: the line says how far down
treasure.use(stack);
const at = unpackTarget(stack.dur), t = treasure.list[0];
check("read below ground: a deep map with the spot's height", t?.deep === true && t.y === FLOOR_Y + 1 && at.x === 100 && at.z === 100, JSON.stringify(t));
check("the line says how far down and to look for a cave", /about 10 blocks lower. Go down underground/.test(said.at(-1)) && /cave/.test(said.at(-1)), said.at(-1));
treasure.update(1);
check("far away nothing is set", t.state === "drawn" && edits.size === 0);
game.player.body.x = 100 - 40; game.player.body.z = 100; game.player.body.y = FLOOR_Y + 1;
treasure.update(1);
check("coming near sets a chest on the floor at the X", t.state === "buried" && world.getBlock(t.x, t.y, t.z) === ID.vault_chest && t.y === FLOOR_Y + 1 && world.getBlock(t.x, t.y - 1, t.z) === ID.stone, JSON.stringify(t));
check("the chest holds the treasure table's loot", JSON.stringify(game.containers.get(key(t.x, t.y, t.z))) === JSON.stringify(lootFor("penguin", t.x, t.y, t.z, "treasure")));
treasure.update(1);
check("not found while you are far from it", t.state === "buried");
game.player.body.x = t.x + 0.5 + DEEP_FOUND - 0.5; game.player.body.z = t.z + 0.5;
treasure.update(1);
check("walking up to it is the find: chime, gold, a line", t.state === "found" && sounds.includes("guide_page") && bursts.length === 1 && /found the chest/.test(said.at(-1)), said.at(-1));
const saved = JSON.parse(JSON.stringify(treasure.toJSON()));
check("save and load keep the deep flag", new Treasure(game, saved).list[0].deep === true && JSON.stringify(new Treasure(game, saved).toJSON()) === JSON.stringify(treasure.toJSON()));
check("an old save entry (five fields) loads as a surface map", new Treasure(game, {list: [[7, 1, 2, null, "drawn"]]}).list[0].deep === false);
treasure.use(stack);
check("a found deep map says so", /already/.test(said.at(-1)));
check("DEEP_SPREAD is a real reach", DEEP_SPREAD >= 1);

if (failed) { console.log(`${failed} checks FAILED`); process.exit(1); }
console.log("all nook map checks passed");
