// The Orbital Station's market (space/orbital.js store room): a keeper of the Space Outfitter stands behind a counter, and he buys Asteroid Ore.
// Run: node tests/station_market.mjs     Exit code 1 when a check fails.
import assert from "node:assert/strict";
import {stationGenerator} from "../src/game/space/orbital.js";
import {rooms, DECK_Y} from "../src/game/space/orbitalPlan.js";
import {allows} from "../src/game/universe/profiles.js";
import {tradesFor} from "../src/game/trades.js";
import {ITEM, items} from "../src/game/items.js";
import {ID} from "../src/game/blocks.js";
import {CS} from "../src/game/constants.js";

const ok = name => console.log("ok", name);
const store = rooms().find(r => r.kind === "store");
const col = stationGenerator().column(Math.floor(store.x / CS), Math.floor(store.z / CS));

{
  const keeper = col.spawns.find(s => s.shop === "spaceoutfit");
  assert.ok(keeper, "a keeper spawn in the store room");
  assert.equal(keeper.kind, "gnome");
  assert.deepEqual([keeper.x, keeper.y, keeper.z], [store.x, DECK_Y + 1, store.z]);
  assert.ok(allows("station", "creature:gnome") && allows("station", "shop:spaceoutfit"), "the station's profile lets him live and trade");
  ok("the store room has a keeper the profile allows");
}
{
  const at = (x, y, z) => col.blocks[((y * CS) + (z - Math.floor(store.z / CS) * CS)) * CS + (x - Math.floor(store.x / CS) * CS)];
  const counterX = store.x - store.dx * 2, benches = [0, 2, 4].filter(k => at(counterX, DECK_Y + 1, store.z + k) === ID.workbench);
  assert.equal(benches.length, 3, "the counter stands between the door and the keeper");
  ok("the counter stands in the room");
}
{
  const trades = tradesFor(1, "spaceoutfit", 0);
  assert.ok(trades.some(o => o.give[0] === "mt_ore" && o.get[0] === "gnome_coin"), `he pays coins for Asteroid Ore: ${JSON.stringify(trades.slice(-4))}`);
  assert.ok(items[ITEM.book_dust] && items[ITEM.book_titan]);
  ok("he pays for Asteroid Ore");
}
console.log("station market checks pass");
