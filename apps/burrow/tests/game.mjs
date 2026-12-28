/**
 * Game core test (Node, no DOM): player physics on a generated world, mining, placing, crafting, liquids, drops, save and load round trip.
 * Run from apps/burrow: `node tests/game.mjs`. Exits 1 on the first failed check.
 */
import {generateWorld} from "../src/game/world/gen/index.js";
import {Game} from "../src/game/core/game.js";
import {craft, listRecipes, nearbyStations} from "../src/game/core/crafting.js";
import {saveWorld, loadWorld, restoreGame} from "../src/game/core/save.js";
import {T, TILES} from "../src/game/data/tiles.js";
import {RECIPES} from "../src/game/data/recipes.js";
import {DT, TILE, LIQ} from "../src/game/consts.js";

let failed = 0;
/** Command. Print a check result; count failures. */
function check(name, ok, detail = "") {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  " + detail : ""}`);
  if (!ok) failed++;
}

/** Command. Run n fixed steps. */
const run = (game, n) => { for (let i = 0; i < n; i++) game.update(DT); };

console.log("generating tiny world...");
const t0 = performance.now();
const world = generateWorld({seed: 7, size: "tiny"});
console.log(`generated ${world.width}x${world.height} in ${((performance.now() - t0) / 1000).toFixed(1)} s`);

const game = new Game(world, {seed: 7});
game.spawner.update = () => {};  // monsters knock the player around; these checks test the player and the tiles alone (tests/creatures.mjs covers the spawner)
const p = game.player;
run(game, 120);
check("player lands on the ground at spawn", p.onGround, `y=${p.y.toFixed(1)}`);
check("player has the starter kit", p.inv.has("flint_pick") && p.inv.has("torch", 10));

const x0 = p.x;
p.input.right = true;
run(game, 90);
p.input.right = false;
check("player walks right", p.x > x0 + 50, `dx=${(p.x - x0).toFixed(1)}`);

p.input.jump = true; run(game, 10); p.input.jump = false;
check("player jumps", p.vy < 0 || !p.onGround);
run(game, 120);

// mine the tile under the feet with the pick through the item-use path
const feetY = Math.floor((p.y + p.h + 1) / TILE);
let tx = Math.floor((p.x + p.w / 2) / TILE), ty = feetY;
for (const x of [tx, Math.floor(p.x / TILE), Math.floor((p.x + p.w) / TILE)]) if (world.get(x, feetY) !== 0 && TILES[world.get(x, feetY)].kind === "block") { tx = x; break; }
const below = world.get(tx, ty);
check("a solid tile is under the player", below !== 0, TILES[below].key);
p.selected = p.inv.slots.findIndex(s => s?.id === "flint_pick");
p.input.aimX = (tx + 0.5) * TILE; p.input.aimY = (ty + 0.5) * TILE; p.input.use1 = true;
run(game, 240);
p.input.use1 = false;
check("the pick breaks the tile", world.get(tx, ty) === 0 || world.get(tx, ty) !== below);
run(game, 60);
check("a drop appeared or was picked up", game.drops.length > 0 || p.inv.count("dirt") + p.inv.count("stone") + p.inv.count("sand") + p.inv.count("snow") + p.inv.count("mud") > 0);

// placing
p.inv.add("dirt", 20);
p.selected = p.inv.slots.findIndex(s => s?.id === "dirt");
const px = tx + 2, py = ty - 2;
world.setTile(px, py, 0);
p.input.aimX = (px + 0.5) * TILE; p.input.aimY = (py + 0.5) * TILE; p.input.use1 = true;
run(game, 30);
p.input.use1 = false;
check("placing a block works", world.get(px, py) === T.dirt || world.get(px, py) !== 0, TILES[world.get(px, py)].key);

// crafting from hand: workbench needs wood
for (const key of ["hazel_wood"]) p.inv.add(key, 20);
p.discovered.add("hazel_wood");
const bench = RECIPES.find(r => r.out === "workbench");
check("a workbench recipe exists", !!bench);
check("the workbench is craftable by hand", craft(game, bench));
check("the workbench is in the pack", p.inv.has("workbench"));
check("recipe list is not empty", listRecipes(game).length > 0, `${listRecipes(game).length} listed`);
check("stations near the player include hand", nearbyStations(game).stations.has("hand"));

// liquids
const wx = tx + 6, wy = ty - 8;
for (let dy = 0; dy < 3; dy++) for (let dx = -1; dx <= 1; dx++) { world.setTile(wx + dx, wy + dy, 0); world.setLiquid(wx + dx, wy + dy, 255, LIQ.WATER); }
const before = world.liq.reduce((a, b) => a + b, 0);
run(game, 600);
const after = world.liq.reduce((a, b) => a + b, 0);
check("liquid conserves volume (within 2%)", Math.abs(after - before) / before < 0.02, `before=${before} after=${after}`);

// explosion breaks tiles
const bx = tx + 10, by = ty + 2;
game.explode(bx * TILE, by * TILE, 3, 50, {tiles: true, owner: "player"});
check("an explosion clears a hole", world.get(bx, by) === 0);

// death and respawn
game.killPlayer("test");
check("player is dead", p.dead);
run(game, 60 * 5);
check("player respawns after the timer", !p.dead && p.hp > 0);

// save and load round trip
const bytes = await saveWorld(game);
const loaded = await loadWorld(bytes);
check("world file round trip keeps the cells", loaded.world.hash() === world.hash(), `${(bytes.length / 1e6).toFixed(2)} MB`);
const game2 = new Game(loaded.world, {empty: true});
const dropped = restoreGame(game2, loaded.state);
check("restore keeps the pack", game2.player.inv.has("workbench") && dropped.length === 0, `dropped=${dropped}`);

console.log(failed ? `${failed} check(s) FAILED` : "all checks passed");
process.exit(failed ? 1 : 0);
