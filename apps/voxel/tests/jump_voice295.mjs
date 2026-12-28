// A jump has no voice (owner playtest, msg 267: "people noise plays on every jump", "voices cannot decide what they sound like"): the player's jump event names the surface it leaves,
// the game plays that surface's step as a hard push (sound/footsteps.js jumpSound), and the body voice table has no jump grunt. Wood and grass give different sounds, as they should.
// Run: node apps/voxel/tests/jump_voice295.mjs   (exit code 1 on failure)
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {Player} from "../src/game/player.js";
import {ID} from "../src/game/blocks.js";
import {jumpSound, stepSound} from "../src/game/sound/footsteps.js";
import {JUMP_SHARE} from "../src/game/sfx/body.js";

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };
const DT = 1 / 60;

/** Command (allocates). Jumps once from a floor of `floor` and returns the "jump" events the player emitted. */
function jumpFrom(floor) {
  const world = {getBlock: (x, y, z) => (y < 40 ? floor : 0), minY: -64}, p = new Player(), events = [], input = {isDown: a => a === "jump", wasPressed: () => false};
  p.mode = "survival"; p.teleport(0.5, 40, 0.5);
  for (let i = 0; i < 30; i++) p.update(DT, world, input, {glider: false, emit: (type, data) => events.push({type, data})});
  return events.filter(e => e.type === "jump");
}

test("the jump event names the surface the player leaves", () => {
  const [stone] = jumpFrom(ID.stone), [grass] = jumpFrom(ID.grass);
  assert.ok(stone && grass, "a jump event each");
  assert.equal(stone.data.material, "stone"); assert.equal(grass.data.material, "grass");
});
test("a jump sounds like a hard push on that surface: the step of it, louder and higher, never a voice", () => {
  const how = {foot: 0, u: 0.5}, step = stepSound("grass", {...how, sprint: true, sneak: false}), j = jumpSound("grass", how);
  assert.equal(j.name, "step_grass"); assert.ok(j.volume > step.volume && j.pitch > step.pitch);
  assert.notEqual(jumpSound("wood", how).name, j.name);
  assert.equal(jumpSound(undefined, how).name, "step_stone");
});
test("the body voice table has no jump grunt, and nothing asks the game for the old `jump` effect", () => {
  assert.equal(JUMP_SHARE, 0);
  const game = readFileSync(new URL("../src/game/game.js", import.meta.url), "utf8");
  assert.ok(!/this\.sound\("jump"/.test(game), "game.js still plays the jump effect");
});
console.log(`${passed} tests passed`);
