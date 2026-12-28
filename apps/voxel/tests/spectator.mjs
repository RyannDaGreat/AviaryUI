// Spectator mode without a browser: the movement math, the wheel speed, the player passing through solid rock, no harm, the muted
// actions, the chat names of the mode, the online flag and the save file.
// Run: node tests/spectator.mjs     Exit code 1 when a check fails.
import {SPECTATOR, SPECTATOR_START_SPEED, SPECTATOR_MUTED, NOWHERE, nextSpectatorSpeed, spectatorVelocity, easeVelocity, modeMessage} from "../src/game/spectator.js";
import {Player, PLAYER} from "../src/game/player.js";
import {Input, ACTIONS} from "../src/game/input.js";
import {parseMode} from "../src/game/chatcommands.js";
import {poseFlags} from "../src/game/net/net.js";
import {FLAG, hasFlag} from "../src/game/net/codec.js";
import {ID} from "../src/game/blocks.js";
import {toSaveObject, fromSaveObject} from "../src/game/save.js";

let failed = 0;
const check = (name, ok, info = "") => { console.log(ok ? "ok  " : "FAIL", name, info); if (!ok) failed++; };
const near = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;

// movement math
check("4 wheel notches up double the speed", near(nextSpectatorSpeed(11, 4), 22));
check("4 notches down halve it, and it never reaches 0", near(nextSpectatorSpeed(11, -4), 5.5) && nextSpectatorSpeed(11, -400) > 0);
const ahead = spectatorVelocity(0, 0, {fwd: 1, side: 0, up: 0}, 10);
check("forward looking level goes toward -z at full speed", near(ahead[0], 0) && near(ahead[1], 0) && near(ahead[2], -10), JSON.stringify(ahead));
const upward = spectatorVelocity(0, Math.PI / 2, {fwd: 1, side: 0, up: 0}, 10);
check("forward looking straight up climbs", near(upward[1], 10), JSON.stringify(upward));
const diag = spectatorVelocity(0, 0, {fwd: 1, side: 1, up: 1}, 10);
check("three keys together are not faster", near(Math.hypot(...diag), 10), JSON.stringify(diag));
check("the velocity eases (frame-rate independent)", near(easeVelocity([0, 0, 0], [10, 0, 0], 2)[0], 10, 1e-3) && easeVelocity([10, 0, 0], [0, 0, 0], 0)[0] === 10);
check("the mode message names the key", modeMessage(SPECTATOR, {spectator: "KeyN"}).includes(", N leaves"));

// a player inside solid stone: a world that is stone everywhere
const stoneWorld = {getBlock: () => ID.stone, minY: -1024, terrain: {}};
globalThis.window ??= new EventTarget(); globalThis.document ??= new EventTarget();  // Input listens on both; node has neither
const input = new Input(new EventTarget(), {canCapture: () => false});
input.dispose();  // only the action state is used here: no listeners
const p = new Player();
p.mode = SPECTATOR; p.teleport(0.5, 40, 0.5); p.yaw = 0; p.pitch = 0;
input.press("forward");
const emitted = [];
for (let i = 0; i < 40; i++) p.update(0.05, stoneWorld, input, {glider: false, emit: (t, d) => emitted.push(t)});
check("a spectator flies through solid stone", p.body.z < -15, `z ${p.body.z.toFixed(2)} after 2 s at ${SPECTATOR_START_SPEED} blocks/s`);
check("and does not fall", near(p.body.y, 40), `y ${p.body.y}`);
check("and nothing happened to the body (no step, land, hurt or swim events)", emitted.length === 0, emitted.join(","));
check("a spectator is never hurt", p.hurt(50, () => {}) === false && p.health === PLAYER.maxHealth);
check("health, hunger and breath stay full", p.hunger === PLAYER.maxHunger && p.breath === PLAYER.maxBreath);
input.releaseAction("forward");
for (let i = 0; i < 40; i++) p.update(0.05, stoneWorld, input, {glider: false, emit: () => {}});
check("letting go stops the flight", Math.hypot(p.body.vx, p.body.vy, p.body.vz) < 0.01);
input.press("jump");
const y0 = p.body.y;
for (let i = 0; i < 20; i++) p.update(0.05, stoneWorld, input, {glider: false, emit: () => {}});
check("Space goes straight up", p.body.y > y0 + 5 && near(p.body.x, 0.5, 1e-3), `y ${y0.toFixed(1)} -> ${p.body.y.toFixed(1)}`);
input.releaseAction("jump");

// muted actions
input.muted = new Set(SPECTATOR_MUTED);
input.press("attack"); input.press("use"); input.press("inventory"); input.press("forward");
check("mine, place and the pack read as not pressed", !input.isDown("attack") && !input.wasPressed("use") && !input.wasPressed("inventory"));
check("movement still reads", input.isDown("forward"));
check("the spectator key and the mode key are not muted", !SPECTATOR_MUTED.includes("spectator") && !SPECTATOR_MUTED.includes("mode"));
check("the spectator key is bound to N and no other action uses N", ACTIONS.filter(a => a.key === "KeyN").map(a => a.id).join() === "spectator");
check("no item drop is near NOWHERE", Math.hypot(NOWHERE[0] - 3, NOWHERE[1] - 70, NOWHERE[2] + 4) === Infinity);

// chat, online, save
check("/gamemode spectator, sp and 3 pick spectator", ["spectator", "sp", "3", "Spectator"].every(t => parseMode(t) === SPECTATOR));
check("a spectator's pose carries the spectator flag", hasFlag(poseFlags(p, {swing: 0, eat: 0}), FLAG.spectator));
p.mode = "creative";
check("a creative player's does not", !hasFlag(poseFlags(p, {swing: 0, eat: 0}), FLAG.spectator));
const snap = {name: "Ghost", seed: "penguin", extras: [], mode: SPECTATOR, time: 0.3, player: {x: 1, y: -20, z: 2, spectatorSpeed: 31.1},
  inventory: {slots: [], armor: [], selected: 0}, edits: new Map(), containers: [], zips: []};
const back = fromSaveObject(JSON.parse(JSON.stringify(toSaveObject(snap))));
check("a saved world keeps spectator mode and the speed", back.mode === SPECTATOR && back.player.spectatorSpeed === 31.1, `${back.mode} ${back.player.spectatorSpeed}`);

console.log(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
