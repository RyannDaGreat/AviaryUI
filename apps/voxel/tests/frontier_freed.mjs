// A body flagged "no progress along a route" (bodies.js watchProgress) kept the flag for the rest of its trip: no search clears it (the blocks did not change, findRouteFor waits for a change) and the flag also
// switched the progress watch off. On the page (real=1, v9, town 0) 10 of 14 bodies reported stuck were walking at 4.4 blocks/s or asleep in bed. A body that has gone on must lose the flag; one that has not keeps it.
// Run: node tests/frontier_freed.mjs   Exit code 1 on a failure. The world: flat stone; a flagged body is moved 0.3 blocks (a wiggle against a wall), then 2 blocks (let go).
import assert from "node:assert/strict";
import {Bodies, BLOCK} from "../src/game/frontier/world/bodies.js";
import {BODY} from "../src/game/frontier/world/walk.js";
import {ID} from "../src/game/blocks.js";

const GROUND = 40, FULL_LIGHT = 15, WIGGLE = 0.3, GONE_ON = 2, FAR_GOAL = 30.5;
const world = {getLight: () => ({sky: FULL_LIGHT, block: 0}), getBlock: (x, y, z) => (y < GROUND ? ID.stone : 0), on: () => {}};
const bodies = new Bodies({g: {world, player: {body: {x: 1e6, y: GROUND, z: 1e6, w: 0.6, h: 1.8}}, mobs: {list: []}}, events: [], state: null});
const body = {x: 1.5, y: GROUND, z: 2.5, vx: 0, vy: 0, vz: 0, w: BODY.w, h: BODY.h, onGround: true}, e = {person: {id: 1, name: "Finn Vane"}, town: {id: 0}, mob: {body}};
const st = {route: null, goal: null, since: 0, ref: null, refT: 0, retryAt: 0, noProgress: 3, blocked: {since: 0, version: 0, near: false, kind: "stuck", reason: "no progress along a route", code: BLOCK.NO_PROGRESS, from: [body.x, body.z]}};
const watch = () => bodies.watchProgress(e, st, body, {x: FAR_GOAL, z: 2.5}, FAR_GOAL - body.x, 0.1);

watch();
assert.ok(st.blocked, "a body that has not moved keeps the flag");
body.x += WIGGLE; watch();
assert.ok(st.blocked, "a wiggle of 0.3 blocks keeps the flag");
body.x += GONE_ON; watch();
assert.equal(st.blocked, null, "a body 2 blocks from where it was flagged is let go: the flag is dropped");
assert.equal(st.noProgress, 0, "and its count starts again");
console.log("PASS");
