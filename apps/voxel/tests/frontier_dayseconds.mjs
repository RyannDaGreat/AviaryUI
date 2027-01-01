// One game day is 720 s everywhere it is written down. The near side imports it (travel.js from weather/model.js); the farm numbers file and the sim's goods table must agree.
// farm/numbers.js and farm/uses.js keep a copy on purpose (they cannot import the weather model without a cycle through game.js), so this test guards them against drift.
// Run: node tests/frontier_dayseconds.mjs   (seconds)
import assert from "node:assert/strict";
import {DAY_SECONDS as GAME} from "../src/game/weather/model.js";
import {DAY_SECONDS as TRAVEL} from "../src/game/frontier/world/travel.js";
import {DAY_SECONDS as FARM} from "../src/game/farm/numbers.js";
import {DAY_SECONDS as SIM} from "../src/game/frontier/v9/goods_table.js";

assert.equal(TRAVEL, GAME, "travel.js has the game's day length");
assert.equal(FARM, GAME, "farm/numbers.js has the game's day length");
assert.equal(SIM, GAME, "the sim's goods table has the game's day length");
console.log("1 passed, day =", GAME, "s");
