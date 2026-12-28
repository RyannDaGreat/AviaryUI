// Spawn points leave with their chunk column (mobs.js dropSpawnPoints): spawnPointsNear scans them all, so they may not pile up as the player travels
// (a 50 minute flight over 25 km left 5000 of them). A point comes back when its column is made again; a killed one stays dead.
// Run: node tests/spawn_points.mjs     (exit code 1 on a failure)
import * as THREE from "three";
import {Mobs} from "../src/game/mobs.js";

let failed = 0;
const check = (name, ok, info = "") => { console.log(ok ? "ok  " : "FAIL", name, info); if (!ok) failed++; };
const mobs = new Mobs(new THREE.Scene(), {}, {sound: () => {}, drop: () => {}, particles: {add: () => {}, burst: () => {}}, shoot: () => {}, hurtPlayer: () => {}});
const near = {kind: "gnome", x: 4.5, y: 10, z: 5.5}, same = {kind: "gnome", x: 9.5, y: 10, z: 2.5}, far = {kind: "gnome", x: 40.5, y: 10, z: -20.5}; // columns (0, 0), (0, 0), (2, -2)
mobs.addSpawnPoints([near, same, far]);
mobs.addSpawnPoints([near]);
check("three points, a repeated one is not added twice", mobs.spawnPoints.size === 3);
mobs.dropSpawnPoints({cx: 0, cz: 0});
check("the points of the column that unloaded are gone, the others stay", mobs.spawnPoints.size === 1 && [...mobs.spawnPoints.values()][0].x === far.x);
mobs.dropSpawnPoints({cx: 0, cz: 0});
check("dropping a column twice, or one without points, changes nothing", mobs.spawnPoints.size === 1 && mobs.spawnKeysByColumn.size === 1);
mobs.addSpawnPoints([near]);
check("the generator reports a point again when its column is made again", mobs.spawnPoints.size === 2);
mobs.clear();
check("clear forgets the index too", mobs.spawnPoints.size === 0 && mobs.spawnKeysByColumn.size === 0);
if (failed) { console.log(`${failed} FAILED`); process.exit(1); }
console.log("all passed");
