// A builder gets up to a roof by a ladder, and a route can be asked to end at a level. Run: node tests/frontier_ladder.mjs
import {ladderSites, topRung, ladderId} from "../src/game/frontier/world/ladder.js";
import {findRoute} from "../src/game/frontier/world/walk.js";
import {skyClear} from "../src/game/frontier/world/crew.js";
import {RouteCache} from "../src/game/frontier/world/routecache.js";
import {ID} from "../src/game/blocks.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };

check(topRung(48) === 46 && topRung(48.5) === 47, "the highest rung is one block under the feet at the top, a hop under a stand");
check(ladderId([0, 1]) === ID.ladder_n && ladderId([1, 0]) === ID.ladder_w, "a ladder points away from its wall");

const ground = 40, wall = {getBlock: (x, y, z) => (y < ground || (x === 5 && y < 48) ? 1 : 0)};
const open = {span: 2, groundAt: () => ground, avoid: new Set(), sky: () => true};
const sites = ladderSites(wall, {at: [4.5, 3.5], y: 48}, open);
check(sites.length > 0 && sites[0].x === 4 && sites[0].z === 3 && sites[0].dir.join() === "1,0" && sites[0].g === 40 && sites[0].c === 46, "a ladder site beside the wall, nearest the stand first: rungs 40 to 46");
check(ladderSites(wall, {at: [4.5, 3.5], y: 48}, {...open, avoid: new Set(["4,43,3"])}).every(s => !(s.x === 4 && s.z === 3)), "no rung in a cell a block of the work is still to fill");
check(ladderSites({getBlock: (x, y) => (y < ground ? 1 : 0)}, {at: [4.5, 3.5], y: 48}, open).length === 0, "no wall, no ladder");
check(ladderSites(wall, {at: [4.5, 3.5], y: 48}, {...open, sky: () => false}).length === 0, "no ladder that ends inside a room");
check(skyClear({getBlock: (x, y) => (y < 40 ? 1 : 0)}, 3, 40, 3) && !skyClear({getBlock: (x, y) => (y < 40 || y === 44 ? 1 : 0)}, 3, 40, 3), "a stand under a roof is not in the open air");

const roofed = {getBlock: (x, y, z) => (y < 40 || (x >= 2 && x <= 4 && y === 43 && z === 0) ? 1 : 0)}, from = {x: 0.5, y: 40, z: 0.5};
check(findRoute(roofed, from, [3.5, 0.5], {goalY: 40}).complete, "a goal on the floor under a roof is reached at the floor");
check(!findRoute(roofed, from, [3.5, 0.5], {goalY: 44}).complete, "a goal on the roof, four blocks up, is not reached from the floor");
check(RouteCache.key({x: 0, y: 40, z: 0}, [1, 2, 44]) !== RouteCache.key({x: 0, y: 40, z: 0}, [1, 2, 40]), "a kept route has the level of its goal in its key");
process.exit(failed ? 1 : 0);
