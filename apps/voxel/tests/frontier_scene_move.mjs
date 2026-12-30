// The household move on the road (wayfarers.js): the load comes only from what the sim records, and the log line reaches both towns. Usage: node apps/voxel/tests/frontier_scene_move.mjs
import {householdLoad, loadText, crateBoxes, doingText, unloadState, carriedCrate, cartFits, cartStop, cutPath} from "../src/game/frontier/world/wayfarers.js";
import {liveLine} from "../src/game/frontier/world/storyview.js";

let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };

const who = [{name: "Ada Stone", mind: {tools: 40}, income: {coin: 12}}, {name: "Bo Stone", mind: {tools: 0}, income: {coin: 5}}, {name: "Cy Stone"}];
const load = householdLoad(who);
check("householdLoad: tools of the one who owns them, coin of the two who hold some, nothing for a member the sim says nothing of", load.map(l => l.what + ":" + l.owner).join() === "tools:Ada Stone,coin:Ada Stone,coin:Bo Stone");
check("householdLoad: a household the sim records as owning nothing carries nothing", householdLoad([{name: "Di", mind: {tools: 0}, income: {coin: 0}}]).length === 0);
check("loadText: the card says what the sim records", loadText(load) === "1 set of tools and 17 coin" && loadText([]) === "nothing the sim records them owning");
check("crateBoxes: a box and a lid per crate, no limit, a seventh crate on a second layer", crateBoxes(Array(13).fill("#7a7e88")).length === 26 && crateBoxes(Array(7).fill("#7a7e88")).at(-2).at[1] > crateBoxes(["#7a7e88"])[0].at[1]);
check("doingText: arriving, a moving household carries its things in", doingText({moving: false, night: false, stop: null, arrived: 3, move: true}, "Dunfell", 1, true) === "carries their things into their new home");
check("unloadState: before arriving everything is on the cart, nobody walks", JSON.stringify(unloadState(3, 2, -1)) === '{"onCart":3,"walkers":[]}');
check("unloadState: the first crate is in the first carrier's arms half way to the door after 4 seconds", JSON.stringify(unloadState(3, 2, 2)) === '{"onCart":2,"walkers":[{"member":0,"crate":0,"u":0.5,"carrying":true}]}');
check("unloadState: the carrier walks back empty-handed, the second crate goes to the second carrier, the cart empties in the end", (() => { const s = unloadState(3, 2, 6); return s.walkers[0].carrying === false && s.walkers[0].u === 0.5 && s.walkers[1].member === 1 && unloadState(3, 2, 60).onCart === 0 && unloadState(3, 2, 60).walkers.length === 0; })());
const lane = (x, z) => z >= 0 && z <= 2 && x < 8;
check("cartFits: a lane three cells wide takes the cart, one cell does not", cartFits((x, z) => z >= 0 && z <= 2, [5.5, 1.5]) && !cartFits((x, z) => z === 1, [5.5, 1.5]));
check("cartStop: the cart stops where the lane is still wide, and never nearer the wall than that", cartStop(lane, [[0.5, 1.5], [9.5, 1.5]]).s === 6 && cartFits(lane, cartStop(lane, [[0.5, 1.5], [9.5, 1.5]]).pts.at(-1)));
check("cartStop: a lane too narrow everywhere has no stop", cartStop((x, z) => z === 1, [[0.5, 1.5], [9.5, 1.5]]) === null);
check("cutPath: cuts round a corner", JSON.stringify(cutPath([[0, 0], [10, 0], [10, 10]], 15)) === "[[0,0],[10,0],[10,5]]");
check("carriedCrate: a box and its lid", carriedCrate("#e0b030").length === 2);
const e = {kind: "moved", day: 5, town: 2, index: 9, actors: [3, 4], text: "The Stone household (2) moved from Ashglade to Dunfell to find work", data: {from: 0}};
check("liveLine: the move carries both towns, so the log of the old town shows it too", liveLine(e).town === 2 && liveLine(e).from === 0);
check("liveLine: other events name no second town", liveLine({kind: "born", day: 5, town: 0, index: 9, actors: [3, 1, 2], text: "x"}).from === null);

if (failed) { console.log(failed + " FAILED"); process.exit(1); }
console.log("all move checks pass");
