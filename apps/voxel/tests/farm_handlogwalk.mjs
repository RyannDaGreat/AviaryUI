// The farmer's hand-log trips walk to a standable spot beside a log drop, never "onto" the drop's cell at the cell's own y (farm6; main's finding from body11: 82 of the 172 refused errands
// of a 24 day Glenrock run were "walk onto X,42,Z" with y = the ground block's own level, a target inside solid ground: "no way through the blocks to the place").
// Run: node tests/farm_handlogwalk.mjs
import assert from "node:assert/strict";
import fs from "node:fs";
import {nearDrop} from "../src/game/frontier/world/pitdig.js";
import {standLevels} from "../src/game/frontier/world/walk.js";

const GROUND_Y = 42, SOLID = 17, AIR = 0, LEAVES = SOLID, DROP_X = 5, DROP_Z = 5, BLOCK_RANGE = 8;
/** A flat world: solid up to and including GROUND_Y, air above, except one leaf block over the drop's column at the second level above the ground: one block of room, no standing level in that column (the Glenrock tree pockets, body11's finding). */
const world = {getBlock: (x, y, z) => (y <= GROUND_Y ? SOLID : x === DROP_X && z === DROP_Z && y === GROUND_Y + 2 ? LEAVES : AIR)};
const dropCell = {x: DROP_X, y: GROUND_Y + 1, z: DROP_Z};

assert.equal(standLevels(world, DROP_X, DROP_Z, GROUND_Y, GROUND_Y + 1).length, 0, "W0 no body can stand in the drop's own column: a walk onto its cell is refused");
const spot = nearDrop(world)(dropCell)[0].walk({body: {x: DROP_X + BLOCK_RANGE, z: DROP_Z}});
assert.ok(spot, "W1 a standable spot is found beside the drop");
assert.equal(spot.y, GROUND_Y + 1, "W2 the feet are on top of the ground");
assert.ok(Math.floor(spot.x) !== DROP_X || Math.floor(spot.z) !== DROP_Z, "W2b the spot is outside the covered column");

const text = fs.readFileSync(new URL("../src/game/frontier/world/fieldwork.js", import.meta.url), "utf8");
const handLogLine = text.split("\n").find(l => l.includes("handLogSteps({"));
assert.ok(handLogLine?.includes("nearDrop("), `W3 fieldwork.js's hand logs walk by the stand rule: ${handLogLine?.trim()}`);
assert.ok(!/handLogSteps\(\{[^)]*onto: work\.onto/.test(text), "W4 no hand-log trip walks onto the drop's own cell");
console.log("handlogwalk ok");
process.exit(0);
