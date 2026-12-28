// Hijacking (hijack/index.js, hijack/hand.js; owner R259 "why cant i kill NPC pilots and take their vehicles"): a hostile pilot is driven off (hull low, or a bullet at the seat), the craft stays,
// unattended, glides or settles without teleporting, can be boarded in the air or from the ground, changes to the player's side, keeps its damage, is saved, and answers the controls.
// Run: node apps/voxel/tests/hijack295.mjs   (exit code 1 when a check fails)
import * as THREE from "three";
import {BAIL_SHARE, SEAT_REACH, bails, isCraftController, hostileCrewed, takeable, seatHitIndex, heldSeats, abandon, claim, onBoard, nearestTakeable, takeNearest, AIR_BOARD_REACH, FOOT_BOARD_REACH, SETTLE_SHARE} from "../src/game/hijack/index.js";
import {handHitCraft} from "../src/game/hijack/hand.js";
import {buildPlane, restorePlane, PLANES} from "../src/game/fleet/plane.js";
import {buildShip, restoreWarship} from "../src/game/fleet/ship.js";
import {hurtPlane, hurtShip, sideOf} from "../src/game/fleet/combat.js";
import {buildVehicle} from "../src/game/vehicles/drive.js";
import {hitVehicle} from "../src/game/vehicles/armor.js";
import {Assemblies} from "../src/game/assembly/manager.js";
import {SEA} from "../src/game/constants.js";

let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };
const near = (a, b, e = 1e-6) => Math.abs(a - b) < e;

/** A game stand-in with the pieces hijacking touches: creatures spawn into a list, `say` is logged, the helm is the real Assemblies.takeHelm. */
function makeGame() {
  const said = [], spawned = [], dropped = [];
  const g = {said, spawned, dropped, playTime: 0, renderer: {opaqueMaterial: new THREE.MeshBasicMaterial()}, finds: {people: {lightAt: () => 1}},
    say: m => said.push(m), rayShot: () => null, sound() {}, shakeView() {}, explode() {}, particles: {add() {}, burst() {}}, world: {getBlock: () => 0, raycast: () => null, terrain: {}},
    mobs: {list: [], spawn: (kind, x, y, z) => { const m = {kind, body: {x, y, z, vx: 0, vy: 0, vz: 0}, health: 10}; spawned.push(m); return m; }},
    fleet: {drops: {add: m => dropped.push(m)}}, player: {body: {x: 0, y: 100, z: 0}, seat: null, dead: false, teleport(x, y, z) { Object.assign(this.body, {x, y, z}); }}};
  const A = {g, helm: null, list: [], releaseHelmOnUse() { this.helm = null; }, takeHelm(asm) { return Assemblies.prototype.takeHelm.call(A, asm); }, add(asm) { asm.manager = {g, world: g.world}; this.list.push(asm); return asm; }};
  g.assemblies = A;
  return g;
}
const brain = () => ({think() {}});
/** An enemy plane in the air with a pilot (a stand-in brain), added to the game. */
function raider(g, type = "fighter", {y = 120, speed = 50} = {}) {
  const asm = buildPlane({x: 10, y, z: 10, state: {type, team: "enemy"}});
  g.assemblies.add(asm);
  Object.assign(asm.controller, {brain: brain(), landed: false, speed, throttle: 0.8, crewShown: 1});
  asm.name = "Raider"; asm.owner = "fleet"; asm.mission = false;
  return asm;
}
/** Steps a plane's controller and moves it by its velocity, like the assembly does; returns the largest single move. */
function fly(asm, seconds, dt = 0.05) {
  let worst = 0, dying = false;
  for (let t = 0; t < seconds; t += dt) {
    const before = [...asm.pos];
    asm.controller.update(dt, asm);
    for (let i = 0; i < 3; i++) asm.pos[i] += asm.vel[i] * dt;
    worst = Math.max(worst, Math.hypot(...asm.pos.map((v, i) => v - before[i])));
    dying ||= asm.controller.dying;
  }
  return {worst, dying};
}

/* ---------- pure rules ---------- */
check("bails: at the share of the hull", bails(18, 60) && !bails(19, 60) && BAIL_SHARE === 0.3);
check("isCraftController / hostileCrewed / takeable", isCraftController({brain: null}) && !isCraftController({crew: null}) && hostileCrewed({team: "enemy", brain: {}}) && !hostileCrewed({team: "enemy", brain: null}) && !hostileCrewed({team: "player", brain: {}})
  && takeable({brain: null, crewGone: true}) && !takeable({brain: null, crewGone: true, dying: true}) && !takeable({brain: {}, crewGone: false}));
check("seatHitIndex: a bullet at the chest of a sitter hits, a far one misses, a standing chest is higher", seatHitIndex([{at: [0, 10, 0], pose: "sit"}], [0.5, 10.5, 0.5]) === 0
  && seatHitIndex([{at: [0, 10, 0], pose: "sit"}], [SEAT_REACH + 1, 10.5, 0]) === -1 && seatHitIndex([{at: [0, 10, 0], pose: "sit"}, {at: [3, 10, 0], pose: "stand"}], [3, 11, 0]) === 1);

/* ---------- a pilot beaten out of a fighter ---------- */
{
  const g = makeGame(), asm = raider(g), c = asm.controller;
  hurtPlane(asm, c.maxHp * 0.5);
  check("half the hull gone: the pilot stays at the controls", !!c.brain && !c.crewGone && g.spawned.length === 0);
  hurtPlane(asm, c.maxHp * 0.3); // under BAIL_SHARE
  check("hull down to a third: the pilot bails out (a creature under a canopy), the plane stays, nobody dies", c.crewGone && c.brain === null && g.spawned.length === 1 && g.dropped.length === 1 && !c.dying && c.hp > 0 && !asm.disposed);
  check("the bail-out says so, and the engine fire is out", g.said.some(m => m.includes("bails out")) && !c.fire);
  check("the pilot kind is a hostile creature that fights on, not a corpse", g.spawned[0].kind === "bandit_rifleman" && g.spawned[0].health > 0);
  check("an unattended plane is takeable and shows no crew", takeable(c) && c.keys.throttle === 0 && c.throttle === 0);
  const hpBefore = c.hp, start = [...asm.pos], run = fly(asm, 6);
  check("it glides and sinks without a jump: no step longer than its speed allows, no explosion, no teleport", run.worst < 60 * 0.05 + 1e-6 && !run.dying && asm.pos[1] < start[1] && asm.vel[1] < 0, `largest step ${run.worst.toFixed(2)}, fell ${(start[1] - asm.pos[1]).toFixed(1)}`);
  check("its damage state is kept while it glides", c.hp === hpBefore);
  // boarding in the air, from a helicopter the player flies
  const heli = raider(g, "helicopter", {y: asm.pos[1], speed: 0}); heli.controller.team = "player"; heli.controller.brain = null; heli.controller.crewGone = false;
  heli.pos = [asm.pos[0] + 6, asm.pos[1] + 1, asm.pos[2]];
  g.assemblies.takeHelm(heli);
  const seat = asm.toWorld(PLANES.fighter.stand); Object.assign(g.player.body, {x: seat[0] + 5, y: seat[1], z: seat[2]});
  check("from a helicopter next to it, the C key takes the plane in the air", nearestTakeable(g, [g.player.body.x, g.player.body.y, g.player.body.z], AIR_BOARD_REACH, heli) === asm);
  const released = [];
  heli.controller.release = () => released.push("heli");
  const took = takeNearest(g);
  check("takeNearest: the helm moves to the plane, the helicopter is let go, you are told", took && g.assemblies.helm === asm && released.length === 1 && g.said.some(m => m.startsWith("You took the controls")));
  check("faction flips to the player's side: not hostile any more, no longer the fleet's, named Captured", c.team === "player" && sideOf(c.team) === "friend" && asm.owner === null && asm.name === "Captured Fighter" && !c.crewGone && !c.brain);
  check("a captured plane takes no more of the player's bullets", handHitCraft(g, asm, 5, asm.toWorld(PLANES.fighter.stand)) === false && c.hp === hpBefore);
  // the controls respond
  const keys = new Set(["forward", "attack"]); c.drive(0.05, {isDown: a => keys.has(a)});
  check("the controls respond: forward is throttle, attack is fire", c.keys.throttle === 1 && c.keys.fire === 1);
  keys.delete("attack"); c.drive(0.05, {isDown: a => keys.has(a)}); const before = c.throttle; c.update(0.5, asm);
  check("and the throttle rises", c.throttle > before);
  // saved with the world
  const saved = JSON.parse(JSON.stringify(Assemblies.prototype.toJSON.call({list: [asm], systems: []}).list.map(a => ({kind: a.kind, controller: a.controller, pos: a.pos, quat: a.quat, id: a.id}))));
  check("a hijacked plane is saved (no fleet owner) with its hull and flight", saved.length === 1 && saved[0].controller.team === "player" && saved[0].controller.hp === hpBefore && saved[0].controller.landed === false && saved[0].controller.speed > 0, JSON.stringify(saved[0].controller));
  const back = restorePlane(saved[0], {add: a => a}), bc = back.controller;
  check("and comes back with the same hull, side and speed, still in the air", bc.hp === hpBefore && bc.team === "player" && bc.landed === false && near(bc.speed, c.speed, 1e-9));
}

/* ---------- a bullet at the pilot ---------- */
{
  const g = makeGame(), asm = raider(g, "fighter"), c = asm.controller;
  const away = asm.toWorld([6, 0.5, 6]);
  check("a bullet on the wing tip harms the hull and leaves the pilot", handHitCraft(g, asm, 2, away) && c.hp === c.maxHp - 2 && !!c.brain);
  const seat = heldSeats(asm)[0].at;
  check("heldSeats: the pilot's seat is at the cockpit", Math.hypot(...seat.map((v, i) => v - asm.toWorld(PLANES.fighter.stand)[i])) < 2);
  handHitCraft(g, asm, 1, [seat[0], seat[1] + 0.5, seat[2]]);
  check("a bullet at the cockpit drives the pilot off at once, with the hull nearly whole", c.crewGone && c.hp > c.maxHp * 0.9 && g.spawned.length === 1);
  const friend = raider(g, "fighter"); friend.controller.team = "player";
  check("a plane on your side takes none of your bullets", handHitCraft(g, friend, 50, friend.toWorld([0.5, 1, -1])) === false && friend.controller.hp === friend.controller.maxHp);
}

/* ---------- boarding a crewed plane from the ground: the pilot is thrown out first ---------- */
{
  const g = makeGame(), asm = raider(g, "fighter", {y: SEA + 2, speed: 0}), c = asm.controller; c.landed = true;
  g.assemblies.takeHelm(asm);
  check("right click on a crewed enemy plane: the pilot bails, you take it, it is yours", g.spawned.length === 1 && c.team === "player" && c.brain === null && g.assemblies.helm === asm && g.said.at(-1).startsWith("You took the controls"));
  const own = buildPlane({x: 0, y: SEA + 2, z: 0, state: {type: "fighter", team: "player"}}); g.assemblies.add(own); const n = g.said.length;
  g.assemblies.takeHelm(own);
  check("boarding your own plane says only its hint, and changes nothing", g.said.length === n + 1 && !g.said.at(-1).startsWith("You took") && own.controller.team === "player" && g.spawned.length === 1);
}

/* ---------- a helicopter settles ---------- */
{
  const g = makeGame(), asm = raider(g, "helicopter", {y: 150, speed: 0}), c = asm.controller;
  c.landed = false; hurtPlane(asm, c.maxHp * 0.75);
  check("a beaten helicopter's pilot bails out too", c.crewGone && g.spawned.length >= 1 && !c.dying);
  const start = asm.pos[1], run = fly(asm, 5);
  const rate = (start - asm.pos[1]) / 5, climb = PLANES.helicopter.climb;
  check("the unattended helicopter settles at a gentle rate: it neither hovers nor drops like a stone", rate > 0.5 && rate <= climb * SETTLE_SHARE + 1e-6 && run.worst < 1, `${rate.toFixed(2)} blocks per second (best climb ${climb})`);
}

/* ---------- a ship ---------- */
{
  const g = makeGame(), asm = buildShip({x: 0, z: 0, state: {type: "gunboat", team: "enemy"}}); g.assemblies.add(asm); const c = asm.controller;
  Object.assign(c, {brain: brain(), crewShown: 2, speed: 8, throttle: 0.8});
  hurtShip(asm, c.maxHp * 0.8);
  check("a beaten gunboat's crew leaps overboard, the ship stays afloat, unattended", c.crewGone && !c.brain && !c.dying && g.spawned.length === 2 && takeable(c) && c.keys.throttle === 0);
  const hp = c.hp; g.assemblies.takeHelm(asm);
  check("you take the helm: your side, keeps its hull, saved", c.team === "player" && c.hp === hp && asm.owner === null && asm.name === "Captured Gunboat" && c.toJSON().hp === hp && restoreWarship({pos: [0, SEA + 1, 0], quat: [0, 0, 0, 1], controller: c.toJSON()}, {add: a => a}).controller.hp === hp);
}

/* ---------- a ground vehicle with an enemy crew ---------- */
{
  const g = makeGame(); g.player.body = {x: 0, y: 5, z: -20}; g.projectiles = {fire() {}}; g.military = {vehicles: {exit() {}}};
  const asm = buildVehicle(g, {kind: "jeep", centre: [0.5, 5, 0.5], state: {crew: {kind: "bandit_rifleman", size: 2}}}); g.assemblies.add(asm);
  asm.parts.forEach(p => p.update(0.05, asm));
  const c = asm.controller, seats = heldSeats(asm);
  check("the jeep's driver and passenger are two held seats", seats.length === 2 && c.crewShown === 2);
  const wing = asm.toWorld([5, 1, 5]);
  hitVehicle(g, asm, {lx: 1, ly: 1, lz: 1, id: 1, x: 0, y: 0, z: 0}, 0.5, wing);
  check("a bullet far from the seats leaves the crew in", !!c.crew && g.spawned.length === 0);
  const at = [seats[0].at[0], seats[0].at[1] + 0.5, seats[0].at[2]];
  hitVehicle(g, asm, {lx: 1, ly: 1, lz: 1, id: 1, x: 0, y: 0, z: 0}, 0.5, at);
  check("a bullet at the driver: the crew jump out, the jeep stays, empty", c.crew === null && g.spawned.length === 2 && !c.wrecked && c.health > 0 && !asm.disposed);
}

/* ---------- plane and ship types all have what hijacking reads ---------- */
{
  const g = makeGame();
  for (const type of Object.keys(PLANES)) {
    const a = buildPlane({x: 0, y: 100, z: 0, state: {type, team: "enemy"}}); g.assemblies.add(a);
    Object.assign(a.controller, {brain: brain(), landed: false, crewShown: 1});
    check(`${type}: abandon leaves it unattended, takeable and named`, abandon(a, g) && takeable(a.controller) && typeof a.controller.label === "string" && a.controller.label.length > 0);
  }
}

console.log(failed ? `\n${failed} FAILED` : "\nall ok");
process.exit(failed ? 1 : 0);
