// Treasure map checks that need no browser (finds/treasure.js): the spot picker on real terrain, the burial rule, the whole life of a map on a
// stand-in world (draw, come near, chest buried and filled, dig, found), saving, the loot table and the item.
// Usage: node apps/voxel/tests/treasure.mjs   (exit code 1 when a check fails)
import {createTerrain} from "../src/game/terrain.js";
import {ID, blocks} from "../src/game/blocks.js";
import {ITEM, items, recipes} from "../src/game/items.js";
import {SEA} from "../src/game/constants.js";
import {lootFor} from "../src/game/loot.js";
import {unpackTarget} from "../src/game/finds/registry.js";
import {Treasure, treasureSpot, burialY, offsetsWithin, SPOT_DISTANCE, DEPTH, MIN_ABOVE_SEA} from "../src/game/finds/treasure.js";
import {allows, HOME} from "../src/game/universe/profiles.js";

let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// ---------- pure parts ----------
const any = () => true;
check("the same inputs give the same spot", same(treasureSpot("penguin", 5, 9, 0, any), treasureSpot("penguin", 5, 9, 0, any)));
check("a second map read at the same place differs", !same(treasureSpot("penguin", 5, 9, 0, any), treasureSpot("penguin", 5, 9, 1, any)));
const dists = [0, 1, 2, 3, 4, 5, 6, 7].map(n => { const s = treasureSpot("penguin", 0, 0, n, any); return Math.hypot(s.x, s.z); });
check("spots lie within the ring", dists.every(d => d >= SPOT_DISTANCE[0] - 1 && d <= SPOT_DISTANCE[1] + 1), dists.map(Math.round).join(" "));
check("no good land: no spot", treasureSpot("penguin", 0, 0, 0, () => false) === null);
check("burial: whole ground gives the chest depth below the top", burialY(y => y <= 40, () => true, 40, DEPTH) === 40 - DEPTH);
check("burial: a hollow above the chest refuses", burialY(y => y <= 40 && y !== 39, () => true, 40, DEPTH) === null);
check("burial: air beside the chest refuses", burialY(y => y <= 40, (s, y) => y !== 37, 40, DEPTH) === null);
const ring = offsetsWithin(6);
check("offsets start at the X and grow outward", same(ring[0], [0, 0]) && ring.every((c, i) => i === 0 || Math.hypot(...c) >= Math.hypot(...ring[i - 1]) - 1e-9) && ring.length === 169);

// ---------- real terrain: land is found from many places ----------
const missing = [];
for (const seed of ["penguin", "fresh", "river"]) {
  const terrain = createTerrain(seed), game = {world: {terrain}, seed};
  const t = new Treasure(game);
  for (const [x, z] of [[0, 0], [300, -200], [-900, 450], [1500, 1500]]) {
    const s = treasureSpot(seed, x, z, 0, (px, pz) => t.spotOk(px, pz));
    if (!s) missing.push(`${seed} ${x},${z}`);
    else if (!(terrain.surfaceY(s.x, s.z) >= SEA + MIN_ABOVE_SEA)) missing.push(`wet ${seed} ${s.x},${s.z}`);
  }
}
check("spots are found on dry land from many starts", missing.length === 0, missing.join("; "));

// ---------- a stand-in world: flat ground at GROUND_Y ----------
const GROUND_Y = 40, edits = new Map();
const key = (x, y, z) => `${x},${y},${z}`;
const world = {
  terrain: {surfaceY: () => GROUND_Y},
  column: () => ({ready: true}),
  getBlock: (x, y, z) => edits.get(key(x, y, z)) ?? (y <= GROUND_Y ? ID.dirt : 0),
  setBlock: (x, y, z, id) => { edits.set(key(x, y, z), id); return 0; },
};
const said = [], sounds = [], bursts = [];
const game = {
  world, seed: "penguin", containers: new Map(), say: m => said.push(m), sound: n => sounds.push(n), particles: {burst: (...a) => bursts.push(a)},
  player: {body: {x: 0, y: GROUND_Y + 1, z: 0}, eyeHeight: 1.6},
};
const treasure = new Treasure(game);
treasure.spotOk = () => true; // the stand-in world has no terrain generator to ask
const stack = {id: ITEM.treasure_map, n: 1};
treasure.use(stack);
const at = unpackTarget(stack.dur);
check("reading a blank map writes the spot into it and marks it", !!stack.dur && same(treasure.marks(), [{x: at.x, z: at.z, glyph: "treasure", hollow: false, edge: true}]) && /blocks/.test(said.at(-1)), said.at(-1));
treasure.use(stack);
check("reading it again adds no second mark", treasure.list.length === 1);
treasure.update(1);
check("far away nothing is buried yet", treasure.list[0].state === "drawn" && edits.size === 0);
game.player.body.x = at.x; game.player.body.z = at.z;
treasure.update(1);
const t0 = treasure.list[0];
check("coming near buries a chest DEPTH under the ground", t0.state === "buried" && t0.y === GROUND_Y - DEPTH && world.getBlock(t0.x, t0.y, t0.z) === ID.vault_chest, JSON.stringify(t0));
const slots = game.containers.get(key(t0.x, t0.y, t0.z));
check("the chest holds loot with coins", !!slots && slots.some(s => s && s.id === ITEM.gnome_coin) && same(slots, lootFor("penguin", t0.x, t0.y, t0.z, "treasure")));
treasure.update(1);
check("a sealed chest is not found yet", t0.state === "buried");
game.player.body.x = t0.x + 0.5; game.player.body.z = t0.z + 0.5;
treasure.update(1);
check("standing over it says dig down, once", said.at(-1).includes("Dig down") && (treasure.update(1), said.filter(m => m.includes("Dig down")).length === 1));
for (let y = GROUND_Y; y > t0.y; y--) world.setBlock(t0.x, y, t0.z, 0); // dig a shaft down to the chest
treasure.update(1);
check("an open chest is found: chime, gold, a line, the mark gone", t0.state === "found" && sounds.includes("guide_page") && bursts.length === 1 && said.at(-1).includes("dug up") && treasure.marks().length === 0);
const saved = JSON.parse(JSON.stringify(treasure.toJSON()));
check("save and load keep the state", same(new Treasure(game, saved).toJSON(), treasure.toJSON()));
treasure.use(stack);
check("a dug-up map says so", said.at(-1).includes("already"));

// a map whose spot is water-logged is spent, not left pointing at nothing
const wet = new Treasure({...game, world: {...world, getBlock: () => ID.water_8}, say: m => said.push(m)});
wet.list.push({id: 1, x: 5, z: 5, y: null, state: "drawn"});
game.player.body.x = 5; game.player.body.z = 5;
wet.g.player = game.player; wet.update(1);
check("a spot with no whole ground is spent", wet.list[0].state === "found" && said.at(-1).includes("faded"));

// ---------- the item, the table, the world profile ----------
check("the item exists, stacks 1, with a recipe at the Cartography Table", items[ITEM.treasure_map]?.stack === 1 && recipes.some(r => r.out === "treasure_map" && r.station === "maps"));
check("the recipe's inputs exist", recipes.find(r => r.out === "treasure_map").in.every(([k]) => ITEM[k] !== undefined || k.startsWith("#")));
const rolls = Array.from({length: 40}, (_, i) => lootFor("penguin", i, 20, 7, "treasure").filter(Boolean));
check("every treasure chest holds 4 or more stacks and coins", rolls.every(r => r.length >= 4 && r.some(s => s.id === ITEM.gnome_coin)), `${Math.min(...rolls.map(r => r.length))}..${Math.max(...rolls.map(r => r.length))} stacks`);
check("only the home world holds the treasure table", allows(HOME, "loot:treasure") && !allows("moon", "loot:treasure"));
check("the chest block is a 27 slot container", blocks[ID.vault_chest].container === 27);

process.exit(failed ? 1 : 0);
