// A farmer's hand-log trip to a trunk the leaves hug (farm7; the real page: "there is no place to stand within reach" at the foot of trees whose leaves start at the foot's own height: a standing body's eye
// is in the level above, every sight line to the trunk passes a leaf, so no spot sees it). The trip breaks the hugging leaves first (leavesAround), as a player would, then walks and breaks the log.
// Run: node tests/farm_handlogleaves.mjs
import assert from "node:assert/strict";
import {blocks, ID} from "../src/game/blocks.js";
import {rulesOf} from "../src/game/nature/felling.js";
import {standSpotFor} from "../src/game/frontier/world/actorwork.js";
import {handLogSteps, leavesAround} from "../src/game/farm/handlogs.js";

const GROUND_Y = 40, TREE_X = 5, TREE_Z = 5, FOOT_Y = GROUND_Y + 1, TRUNK_TOP_Y = FOOT_Y + 2, FAR = 7, rules = rulesOf(blocks);
const cells = new Map(), key = (x, y, z) => `${x},${y},${z}`;
const world = {getBlock: (x, y, z) => cells.get(key(x, y, z)) ?? (y <= GROUND_Y ? ID.grass : 0)};
for (let y = FOOT_Y; y <= TRUNK_TOP_Y; y++) cells.set(key(TREE_X, y, TREE_Z), ID.oak_log);
const foot = {x: TREE_X, y: FOOT_Y, z: TREE_Z}, body = {feet: [TREE_X + FAR + 0.5, FOOT_Y, TREE_Z + 0.5]};
const near = cell => [{label: `walk to within reach of ${cell.x},${cell.y},${cell.z}`, at: cell, walk: a => standSpotFor(world, cell, a.feet, [])}];
const stepsOf = () => handLogSteps({cells: [foot], near, onto: () => [], hug: c => leavesAround(world.getBlock, rules.isLeaf, c)});
const trunkStep = () => stepsOf().find(s => s.label.startsWith("get at the log"));

assert.ok(standSpotFor(world, foot, body.feet, []), "H0 a bare trunk has a spot to stand and see its foot");
assert.deepEqual(trunkStep().steps(body).map(s => s.label), [`walk to within reach of ${foot.x},${foot.y},${foot.z}`], "H1 a bare trunk: just the walk to it");

for (let y = FOOT_Y + 1; y <= TRUNK_TOP_Y; y++) for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) if (dx || dz) cells.set(key(TREE_X + dx, y, TREE_Z + dz), ID.oak_leaves);
assert.equal(standSpotFor(world, foot, body.feet, []), null, "H2 leaves hugging the trunk from the level above its foot: no spot sees the foot (what the page showed)");
const steps = trunkStep().steps(body), leafSteps = steps.filter(s => /break the leaves/.test(s.label));
assert.equal(leafSteps.length, 8, "H3 the 8 leaves round the foot's level above are broken first (those higher up do not stand in the sight line)");
assert.ok(steps.slice(0, -1).every(s => s.optional), "H4 every step that clears a leaf is optional: a leaf out of reach is skipped, not the errand failed");
assert.equal(steps.at(-1).label, `walk to within reach of ${foot.x},${foot.y},${foot.z}`, "H5 then the walk to the trunk");
for (const s of leafSteps) { const [, x, y, z] = /at (-?\d+),(-?\d+),(-?\d+)/.exec(s.label).map(Number); cells.delete(key(x, y, z)); }
assert.ok(standSpotFor(world, foot, body.feet, []), "H6 with those leaves gone a spot sees the foot");
console.log("handlogleaves ok");
process.exit(0);
