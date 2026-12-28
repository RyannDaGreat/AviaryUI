// Demo start checker without a browser: generates the columns around each demo's start with the real terrain generator and runs the checks of
// src/game/startcheck.js. A start with no height is settled on open ground by the game's own search (src/game/spawn.js); the player then falls onto the
// ground like in the game. Demos built from scripted edits (waterworks) or at runtime (beams, airship, sky island arrival) are left to tests/demos.cjs.
// Run: node tests/demos_node.mjs [id ...]     Exit code 1 when a demo fails.
import {DEMOS} from "../src/game/demos.js";
import {blocks} from "../src/game/blocks.js";
import {PLAYER} from "../src/game/player.js";
import {findOpenGround} from "../src/game/spawn.js";
import {checkDemoStart} from "../src/game/arrival.js";
import {LiteWorld, landY} from "./lite_world.mjs";
import {universeExtras} from "../src/game/universe/index.js";

/** The renderer's camera: vertical field of view in degrees (render.js) and the aspect of the 1280 x 720 test window. */
const FOV = 75, ASPECT = 1280 / 720;

/** The most a start may fall before it counts as "started in mid-air" (the browser checker uses the same number). */
const MAX_SETTLE_FALL = 1.5;

const wanted = process.argv.slice(2);
let failed = 0, checked = 0;
for (const demo of DEMOS) {
  if (wanted.length && !wanted.includes(demo.id)) continue;
  const spec = demo.spec;
  if (spec.edits || spec.airship || spec.build || spec.districts === false) { console.log("skip", demo.id.padEnd(16), "(built from edits or at runtime: browser run)"); continue; }
  const p = spec.player ?? {}, world = new LiteWorld(spec.seed, universeExtras(spec.seed, spec.extras), spec.era); // the world as the game runs it: every fixed site of the universe
  if (p.x === undefined && p.spawn === undefined) { console.log("skip", demo.id.padEnd(16), "(the start is the world's default spawn: browser run)"); continue; }
  let [x, y, z] = [p.x, p.y, p.z];
  if (y === undefined) [x, y, z] = findOpenGround(world, Math.floor(x), Math.floor(z));
  const ground = p.flying ? y : landY(world, x, y, z), problems = [];
  if (y - ground > MAX_SETTLE_FALL) problems.push(`starts ${(y - ground).toFixed(1)} blocks above the ground (falls on the first steps)`);
  const r = checkDemoStart({getBlock: (a, b, c) => world.getBlock(a, b, c), blocks, feet: [x, Math.max(ground, p.flying ? y : -Infinity), z], eyeHeight: PLAYER.eye, yaw: p.yaw ?? 0, pitch: p.pitch ?? 0, flying: !!p.flying, subject: demo.subject, fov: FOV, aspect: ASPECT});
  problems.push(...r.problems);
  checked++;
  if (problems.length) failed++;
  console.log(problems.length ? "FAIL" : "ok  ", demo.id.padEnd(16), problems.join("; "), JSON.stringify({pos: [x, ground, z].map(v => +v.toFixed(1)), yaw: p.yaw ?? 0, ahead: r.ahead, subject: r.subject}));
}
console.log(`${checked - failed}/${checked} checked demos pass`);
process.exit(failed ? 1 : 0);
