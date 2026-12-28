// The Fleet Anchorage (fleet/): the carrier, its berth and the planes, checked without a browser on generated worlds of the universe seed.
// - the pure helpers do what their docstring examples say
// - the carrier model: every id is a real block, hangar and quarters are open, every ladder has a wall, the island rooms connect
// - the generated site: water round the ship, the deck, the hull's waterline, the bridge, the quarters dry under the waterline
// - the flight model: a takeoff roll, a climb, a stall, a plane type per registry row, a built plane with a pilot console
// - the atlas row, region and world profile are registered
// Run: node tests/fleet.mjs     (exit code 1 on a failure)
import {LiteWorld} from "./lite_world.mjs";
import {ID, blocks} from "../src/game/blocks.js";
import {SEA} from "../src/game/constants.js";
import {LIFT, ANCHORAGE, ANCHORAGES, SHIP, DECK_SLOTS, NAVAL_SLOTS, CREW_POSTS, nearestAnchorage, slotsFor, shipSlotsFor, nextPost} from "../src/game/fleet/place.js";
import {carrierModel, deckHalfWidth, hullHalfWidth, AIR} from "../src/game/fleet/carrier.js";
import {bedHeight} from "../src/game/fleet/site.js";
import {transportBlocks, pilotHint, PlaneController, PLANES, planeType, planeStep, damagedType, DAMAGE, usesClimbKeys, buildPlane, approachBy, fighterBlocks, bomberBlocks, attackJetBlocks, stealthBlocks, seaplaneBlocks, heliBlocks, heliStep} from "../src/game/fleet/plane.js";
import {deckSlots, Fleet, overPad} from "../src/game/fleet/runtime.js";
import {bearing, formationSlot, ringRoute, PlaneBrain} from "../src/game/fleet/ai.js";
import {AIR_MISSIONS, AirMissions, MissionError, missionSnapshot, findShore} from "../src/game/fleet/missions.js";
import {noseDir, rayPointDistance, sideOf, steerToward, lockTarget, Missiles, MISSILE, STEALTH_SHARE, Shells, SHELL, ballisticPitch, hurtShip} from "../src/game/fleet/combat.js";
import {SHIPS, shipType, shipStep, hullHalf, ShipController, gunboatBlocks, destroyerBlocks, landingCraftBlocks} from "../src/game/fleet/ship.js";
import {deckZone, deckSpeed, serviceDeck} from "../src/game/fleet/deck.js";
import {MARINE_KIND, inRange} from "../src/game/fleet/marines.js";
import {liftVelocity, onPlatform, LiftController, buildLift, LIFT_TOP, LIFT_BOTTOM} from "../src/game/fleet/lift.js";
import {flightFeel, FEEL} from "../src/game/fleet/feel.js";
import {muzzleCell} from "../src/game/fleet/combat.js";
import {TOW, towPoint, hitch} from "../src/game/fleet/plane.js";
import {Chute, CHUTE, canopyPoints, canopyFall} from "../src/game/fleet/chute.js";
import {hurtPlane} from "../src/game/fleet/combat.js";
import {headingDegrees, headingText, radarContacts, flightInfo, craftColour, RADAR_RANGE} from "../src/game/fleet/hud.js";
import {loadable, unloadPoint, loadCargo, unloadCargo} from "../src/game/fleet/cargo.js";
import {Ages} from "../src/game/ages/manager.js";
import {BASES, RUNWAY, APRON, APRON_SLOTS, FOOTPRINT, CREW_POSTS as BASE_POSTS, GUN_POSTS} from "../src/game/fleet/base_place.js";
import {baseSlots, placeBase, nearestHome, BaseGuns} from "../src/game/fleet/baseops.js";
import {inDisc, rectTarget} from "../src/game/fleet/base_site.js";
import {DepthCharges, DEPTH, depthHarm} from "../src/game/fleet/depth.js";
import {submarineBlocks, DIVE_DEPTH, DIVE_WATER} from "../src/game/fleet/ship.js";
import {ShipBrain, canDive} from "../src/game/fleet/shipai.js";
import {Bombs} from "../src/game/fleet/combat.js";
import {AGES} from "../src/game/ages/catalog.js";
import {placeById, FIXED_SITES} from "../src/game/universe/index.js";
import {REGIONS, layoutProblems} from "../src/game/universe/regions.js";

const SEED = "penguin";
let failures = 0;
const near = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;
const check = (ok, what) => { if (!ok) { failures++; console.log(`FAIL ${what}`); } else console.log(`ok   ${what}`); };

// ---------- pure helpers ----------
check(deckHalfWidth(0) === 19 && deckHalfWidth(100) === 0 && deckHalfWidth(86) < deckHalfWidth(72), "deckHalfWidth");
check(hullHalfWidth(0, 8) === 17 && hullHalfWidth(0, -8) < hullHalfWidth(0, 0), "hullHalfWidth");
check(bedHeight(0) === SEA && bedHeight(100) === SEA - 12, "bedHeight");
check(approachBy(0, 10, 3) === 3 && approachBy(9, 10, 3) === 10, "approachBy");
check(planeType("fighter").name === "Fighter", "planeType");
check(deckSlots(ANCHORAGE).length === DECK_SLOTS.length && deckSlots(ANCHORAGE)[0].x === ANCHORAGE.x + DECK_SLOTS[0].u, "deckSlots");
check(nearestAnchorage(1500, 1300).id === "carrier" && nearestAnchorage(-1800, 0).id === "carrier_west", "nearestAnchorage");
const SPAN = {fighter: 7, bomber: 8, attack_jet: 7, stealth_jet: 8, helicopter: 6, transport_heli: 5};
check(DECK_SLOTS.filter(s => !s.onWater).every(s => SPAN[s.type] && Math.abs(s.v) + SPAN[s.type] <= SHIP.halfDeck), "every deck slot has its wings on the deck");
check(DECK_SLOTS.filter(s => s.onWater).every(s => s.type === "seaplane" && Math.abs(s.v) + 8 < ANCHORAGE.berthV) && deckSlots(ANCHORAGE).filter(s => s.type === "seaplane").every(s => s.y === SEA + 1), "seaplane slots lie on the water inside the berth");
check(["fighter", "attack_jet", "stealth_jet", "seaplane", "helicopter", "transport_heli", "bomber", "vtol_jet", "biplane", "glider", "blimp"].every(k => k in PLANES) && Object.keys(PLANES).length === 11, "the plane registry: " + Object.keys(PLANES).join());
for (const [name, type] of Object.entries(PLANES)) for (const team of ["player", "enemy"]) {
  const list = type.blocks(team), at = (x, y, z) => list.find(c => c[0] === x && c[1] === y && c[2] === z);
  check(list.every(c => c[3] === 0 || blocks[c[3]]) && at(...type.pilot)?.[3] === ID.pilot_seat && type.thrusters.every(t => at(...t)?.[3] === ID.ship_thruster) && !at(Math.floor(type.stand[0]), type.stand[1], Math.floor(type.stand[2])) && type.probes.length >= 5, `${name} (${team}): every id is a block, the console and the thrusters stand in their cells, the pilot's place is free`);
}
check(bomberBlocks().some(c => c[3] === ID.pilot_seat) && bomberBlocks().filter(c => c[3] === ID.ship_thruster).length === 4 && PLANES.bomber.salvo === 3, "a bomber has a console, four thrusters and a salvo of three");

// ---------- the other jets ----------
const hasKit = list => list.some(c => c[3] === ID.pilot_seat) && list.filter(c => c[3] === ID.ship_thruster).length === 4;
for (const [name, make] of [["attack_jet", attackJetBlocks], ["stealth_jet", stealthBlocks], ["seaplane", seaplaneBlocks]]) {
  check(hasKit(make("player")) && hasKit(make("enemy")), `${name}: a pilot console and four thrusters, in both team palettes`);
  check(PLANES[name].blocks === make && PLANES[name].nose === 9, `${name}: registered with its builder`);
}
check(attackJetBlocks().filter(c => c[1] === -1 && c[3] === ID.tile_white).length === 8, "an attack jet hangs eight white missile cells under its wings");
check(!stealthBlocks().some(c => c[1] >= 4 && c[0] === 0) && stealthBlocks().filter(c => c[3] === ID.hull_plate).length === 0, "a stealth jet has no tall fin and no light hull");
check(!seaplaneBlocks().some(c => c[1] === -1 && c[3] === ID.hull_dark && Math.abs(c[0]) < 3) && seaplaneBlocks().filter(c => c[1] === -1).length === 20, "a seaplane has two pontoons of ten cells and no wheels");
check(PLANES.seaplane.floats && PLANES.stealth_jet.stealth && PLANES.attack_jet.ordnance === "missile" && PLANES.attack_jet.hp > PLANES.fighter.hp, "type flags: floats, stealth, ordnance");
check(JSON.stringify(steerToward([0, 0, -100], [0, 0, -50], 0.1)) === JSON.stringify([0, 0, -100]) && Math.abs(Math.hypot(...steerToward([0, 0, -100], [-50, 0, 0], 0.5)) - 100) < 1e-6 && steerToward([0, 0, -100], [-50, 0, 0], 0.5)[0] < -40, "steerToward turns by at most the step and keeps the speed");
const fake = (x, z, team, type = "fighter") => ({pos: [x, 100, z], controller: {team, type, dying: false, yaw: 0, pitch: 0}});
const shooter = fake(0, 0, "ally"), seen = fake(0, -300, "enemy"), ghost = fake(0, -300, "enemy", "stealth_jet"), behind = fake(0, 300, "enemy");
check(lockTarget([shooter, behind], shooter) === null && lockTarget([shooter, seen, behind], shooter) === seen, "lockTarget: only the cone ahead");
check(lockTarget([shooter, ghost], shooter) === null && lockTarget([shooter, fake(0, -MISSILE.range * STEALTH_SHARE * 0.9, "enemy", "stealth_jet")], shooter) !== null, "lockTarget: a stealth plane is found only at 40% of the range");
check(lockTarget([shooter, fake(0, -100, "ally")], shooter) === null, "lockTarget: never a friend");

// ---------- ships ----------
check(Object.keys(SHIPS).join() === "gunboat,destroyer,landing_craft,submarine", "the ship registry: " + Object.keys(SHIPS).join());
for (const [name, make] of [["gunboat", gunboatBlocks], ["destroyer", destroyerBlocks], ["landing_craft", landingCraftBlocks]]) {
  const cells = make("player"), t = SHIPS[name], ids = cells.every(c => c[3] === 0 || blocks[c[3]]);
  const [px, py, pz] = t.pilot, seat = cells.find(c => c[0] === px && c[1] === py && c[2] === pz);
  check(ids && seat?.[3] === ID.pilot_seat && make("enemy").length === cells.length && cells.every(c => c[1] >= -1), `${name}: real block ids, a pilot console at its cell, both palettes, nothing under the keel row`);
  const zs = cells.filter(c => c[3] !== 0).map(c => c[2]);
  check(t.probes.every(([x, z]) => z >= Math.min(...zs) - 1 && z <= Math.max(...zs) + 1) && cells.some(c => c[1] === 0 && c[3] === ID.hull_floor), `${name}: probes lie within the hull's length, and it has a deck`);
}
check(hullHalf(-13, 13, 3) === 0 && hullHalf(0, 13, 3) === 3 && hullHalf(13, 13, 3) === 2, "hullHalf: a pointed bow, the full beam amidships");
check(shipStep({yaw: 0, speed: 0, throttle: 1}, {throttle: 0, turn: 0}, SHIPS.gunboat, 1).speed === SHIPS.gunboat.accel, "shipStep: a gunboat gains its acceleration in a second");
let sh = {yaw: 0, speed: 0, throttle: 0};
for (let t = 0; t < 30; t += 0.1) sh = shipStep(sh, {throttle: 1, turn: 0}, SHIPS.destroyer, 0.1);
check(Math.abs(sh.speed - SHIPS.destroyer.top) < 0.01 && sh.vel[2] < -SHIPS.destroyer.top + 0.01, "a destroyer reaches its top speed with full throttle");
const slowTurn = shipStep({yaw: 0, speed: 0, throttle: 0}, {throttle: 0, turn: 0, aim: {yaw: 1, pitch: 0}}, SHIPS.destroyer, 1), fastTurn = shipStep({yaw: 0, speed: SHIPS.destroyer.top, throttle: 1}, {throttle: 0, turn: 0, aim: {yaw: 1, pitch: 0}}, SHIPS.destroyer, 1);
check(slowTurn.yaw > 0 && fastTurn.yaw > slowTurn.yaw * 3, "a ship turns slowly when it hardly moves and at full rate at speed");
const reach = (pitch, dist) => { const v = SHELL.speed, t = 2 * v * Math.sin(pitch) / SHELL.gravity; return v * Math.cos(pitch) * t; };
check(Math.abs(reach(ballisticPitch(150, 0, SHELL.speed, SHELL.gravity), 150) - 150) < 0.5 && ballisticPitch(1e6, 0, SHELL.speed, SHELL.gravity) === Math.PI / 4, "ballisticPitch: the arc lands on a target at the same height");
// the berth water holds every naval slot: every hull probe stands on loaded water at sea level
{
  const w = new LiteWorld(SEED, ANCHORAGES.map(a => ({kind: "carrier", x: a.x, z: a.z, reach: a.reach}))), liquid = id => !!blocks[id]?.liquid;
  let dry = 0;
  for (const a of ANCHORAGES) for (const s of NAVAL_SLOTS) for (const [lx, lz] of SHIPS[s.type].probes) {
    const x = a.x + s.u + lz, z = a.z + s.v - lx; // the ship faces +x: its local z runs along -x... (bow at -z points to +x), so local (lx, lz) is world (+(-lz), +lx)
    void x; void z;
    if (!liquid(w.getBlock(Math.floor(a.x + s.u - lz), SEA, Math.floor(a.z + s.v + lx)))) dry++;
  }
  check(dry === 0 && NAVAL_SLOTS.every(s => Math.abs(s.v) + 4 < ANCHORAGE.berthV), `every naval slot lies on water inside the berth (${dry} dry probes)`);
}
// a ship under way: it sails on a fake sea, stops at the shore, and is held at the sea level
{
  const sea = {minY: 0, getBlock: (x, y) => y === SEA ? (x < 40 ? ID.water_8 : ID.sand) : y < SEA ? ID.stone : 0};
  const c = new ShipController({type: "gunboat", yaw: -Math.PI / 2, team: "ally"});
  const asm = {pos: [0, SEA + 1, 0], vel: [0, 0, 0], manager: {world: sea, g: {particles: null, assemblies: {helm: null}}}, toWorld: p => p};
  c.keys = {throttle: 1, turn: 0, fire: 0};
  for (let t = 0; t < 8; t += 0.05) { c.update(0.05, asm); asm.pos = asm.pos.map((v, i) => v + asm.vel[i] * 0.05); }
  check(asm.pos[0] > 20 && asm.pos[0] < 40 && Math.abs(asm.pos[1] - (SEA + 1)) < 0.5, `a gunboat sails east to the shore at x = 40 and stops there (x ${asm.pos[0].toFixed(1)})`);
  check(c.blockedAt(sea, 39, SEA + 1, 0, -Math.PI / 2) && !c.blockedAt(sea, 5, SEA + 1, 0, -Math.PI / 2), "blockedAt: water under every probe, or blocked");
}
// a shell arcs and lands: it hurts a ship of the other side near the splash and spares its own
{
  const mk = (x, z, team) => ({kind: "warship", pos: [x, SEA + 1, z], vel: [0, 0, 0], controller: {team, hp: 100, dying: false, startDying() { this.dying = true; }}});
  const shooter = mk(0, 0, "ally"), enemy = mk(0, -120, "enemy"), friend = mk(0, -121, "player"), splashes = [];
  const g = {assemblies: {list: [shooter, enemy, friend]}, particles: {add() {}, burst: (...a) => splashes.push(a)}, sound() {}, rayShot: () => null, explode() {}, player: {body: {x: 500, y: 0, z: 0}}, hurtPlayer() {}};
  const shells = new Shells(g), gun = {damage: 40, blast: 4}, pitch = ballisticPitch(120, -3, SHELL.speed, SHELL.gravity); // the muzzle is 3 blocks over the target
  shells.fire(shooter, [0, SEA + 4, 0], [0, Math.sin(pitch), -Math.cos(pitch)], gun);
  for (let t = 0; t < 6 && shells.list.length; t += 0.02) shells.update(0.02);
  check(shells.list.length === 0 && splashes.length >= 2 && enemy.controller.hp < 100 && friend.controller.hp === 100, `a shell splashes near the enemy ship and spares the friendly one (enemy hp ${enemy.controller.hp.toFixed(0)})`);
  hurtShip(enemy, 1000);
  check(enemy.controller.dying, "a ship out of health starts to sink");
}

// the helicopter: a hover, a climb, forward flight, a slide, and a door gun that follows the look
const HELI = PLANES.helicopter, still = {throttle: 0, turn: 0, boost: 0};
check(heliBlocks().some(c => c[3] === ID.pilot_seat) && heliBlocks().filter(c => c[3] === ID.ship_thruster).length === 2 && heliBlocks("enemy").length === heliBlocks().length, "a helicopter has a pilot console and two thrusters in both palettes");
check(JSON.stringify(heliStep({yaw: 0, speed: 0, throttle: 0, vy: 0}, still, HELI, false, 1).vel) === "[0,0,0]", "no keys: a helicopter hovers");
const climbStep = heliStep({yaw: 0, speed: 0, throttle: 0, vy: 0}, {...still, climb: 1}, HELI, false, 1);
check(climbStep.vel[1] === HELI.climb && heliStep({yaw: 0, speed: 0, throttle: 0, vy: 9}, {...still, climb: -1}, HELI, true, 1).vel[1] === 0, "climb raises it at the climb rate, and a landed one cannot sink");
let h = {yaw: 0, speed: 0, throttle: 0, vy: 0};
for (let t = 0; t < 6; t += 0.1) h = heliStep(h, {...still, throttle: 1}, HELI, false, 0.1);
check(near(h.speed, HELI.top, 0.5) && h.vel[2] < -HELI.top * 0.9 && Math.abs(h.vel[0]) < 1e-6, `W flies it forward (${h.speed.toFixed(1)} blocks per second toward -z)`);
const slide = heliStep({yaw: 0, speed: 0, throttle: 0, vy: 0}, {...still, turn: 1, aim: {yaw: 0, pitch: 0}}, HELI, false, 1);
check(slide.vel[0] === -HELI.strafe && Math.abs(slide.vel[2]) < 1e-6, "A slides it to the left (-x when facing north)");
const turnTo = heliStep({yaw: 0, speed: 0, throttle: 0, vy: 0}, {...still, aim: {yaw: 1, pitch: 0.2}}, HELI, false, 0.1);
check(turnTo.yaw > 0 && turnTo.yaw < HELI.turn * 0.1 + 1e-9 && turnTo.pitch === 0, "the body turns toward the look at the turn rate and stays level");
let back = {yaw: 0, speed: 0, throttle: 0, vy: 0};
for (let t = 0; t < 6; t += 0.1) back = heliStep(back, {...still, throttle: -1}, HELI, false, 0.1);
check(back.speed < 0 && back.speed > -HELI.top * 0.45, `S backs it slowly (${back.speed.toFixed(1)})`);

// a missile chases a plane that flies away across a clear sky; flares decoy it
function missileRun(decoyRoll) {
  const mk = (x, z, team) => ({kind: "plane", pos: [x, 100, z], vel: [0, 0, 0], disposed: false, toWorld: p => [x + p[0], 100 + p[1], z + p[2]], controller: {team, type: "fighter", dying: false, yaw: 0, pitch: 0, hp: 60, missileClock: 0, flareClock: 0, startDying() { this.dying = true; }, damaged() {}}});
  const shooter = mk(0, 0, "ally"), target = mk(0, -300, "enemy"), blasts = [], said = [];
  const g = {assemblies: {list: [shooter, target], helm: null}, fleet: {planes: () => [shooter, target]}, particles: {add() {}, burst() {}}, sound() {}, say: t => said.push(t),
    rayShot: () => null, explode: (x, y, z, r) => blasts.push([x, y, z, r])};
  const missiles = new Missiles(g), real = Math.random;
  Math.random = () => decoyRoll;
  missiles.fire(shooter);
  const fired = missiles.list.length, again = missiles.fire(shooter);
  for (let t = 0; t < 8; t += 0.05) { target.pos[2] -= 40 * 0.05; missiles.update(0.05); target.controller.flareClock = Math.max(0, target.controller.flareClock - 0.05); }
  Math.random = real;
  return {fired, again, blasts, hp: target.controller.hp, left: missiles.list.length};
}
const hitRun = missileRun(0.99);
check(hitRun.fired === 1 && hitRun.again === false, "a plane launches one missile, and the reload clock holds the next");
check(hitRun.hp === 60 - MISSILE.damage && hitRun.blasts.length === 1 && hitRun.left === 0, `a missile chases a plane flying away at 40 b/s and hits it (hp ${hitRun.hp}, ${hitRun.blasts.length} blast)`);
const flareRun = missileRun(0);
check(flareRun.hp === 60 && flareRun.blasts.length === 0, "the flares decoy the missile (the dice came up in their favour)");

// ---------- the carrier model ----------
const model = carrierModel(), {cells} = model;
let counts = new Map();
for (const id of cells) if (id) counts.set(id, (counts.get(id) ?? 0) + 1);
check([...counts.keys()].every(id => id === AIR || blocks[id]), "every model cell is a real block");
console.log(`     ${cells.reduce((n, id) => n + (id && id !== AIR ? 1 : 0), 0)} solid cells, ${counts.get(AIR)} open cells`);
const {deckH} = SHIP;
check(model.at(0, 0, deckH) === ID.tile_white || model.at(0, 0, deckH) === ID.hull_dark, "the deck is there");
check(model.at(0, 0, deckH + 1) === 0, "open sky over the runway");
check(model.at(-30, 0, 5) === AIR && model.at(-30, 0, 2) === ID.hull_floor, "the hangar is open over its floor");
check(model.at(-40, 0, -2) === AIR && model.at(-40, 0, -4) === ID.hull_floor, "the quarters are open below the waterline");
check(model.at(-30, 0, -9) === 0, "outside the hull is not the ship");

/** Every ladder cell needs a solid wall behind it (the checker's rule): ladder_n points to -v, so its wall is at +v; s, e, w likewise. */
const BEHIND = {[ID.ladder_n]: [0, 1], [ID.ladder_s]: [0, -1]};
let bad = 0, ladders = 0;
for (let h = SHIP.keelH; h <= SHIP.hMax; h++) for (let v = -SHIP.halfV; v <= SHIP.halfV; v++) for (let u = -SHIP.halfU; u <= SHIP.halfU; u++) {
  const b = BEHIND[model.at(u, v, h)];
  if (!b) continue;
  ladders++;
  const wall = model.at(u + b[0], v + b[1], h);
  if (!wall || wall === AIR || !blocks[wall].solid) bad++;
}
check(ladders > 30 && bad === 0, `${ladders} ladder cells, ${bad} without a wall`);
// the island ladder reaches the bridge floor's level and the hatches reach the deck
check(model.at(2, 18, 21) === ID.ladder_n && model.at(-70, -12, deckH) === ID.ladder_s && model.at(-50, -9, -3) === ID.ladder_s, "ladders reach the bridge, the deck and the quarters");

// ---------- the generated site ----------
const extras = ANCHORAGES.map(a => ({kind: "carrier", x: a.x, z: a.z, reach: a.reach}));
const world = new LiteWorld(SEED, extras), at = (u, v, h) => world.getBlock(ANCHORAGE.x + u, SEA + h, ANCHORAGE.z + v);
check(at(0, 0, deckH) === ID.tile_white || at(0, 0, deckH) === ID.hull_dark, "world: the deck is drawn");
check(at(0, 0, deckH + 1) === 0, "world: open sky over the deck");
check(at(0, 28, 0) === ID.water_8 && at(0, -45, 0) === ID.water_8, "world: water round the ship");
check(at(0, 0, -5) === ID.hull_dark && at(0, 0, 2) === ID.hull_floor, "world: the hull and the hangar floor");
check(at(-30, -2, 5) === 0 && at(-30, 0, 2) === ID.hull_floor, "world: the hangar is open air over its floor");
check(at(-40, 0, -2) === 0, "world: the quarters under the waterline are dry (air, not water)");
check(at(8, 15, SHIP.hMax) === ID.hull_lit, "world: the radar mast's light");
check(at(2, 18, 21) === ID.ladder_n, "world: the ladder up the island");
const bow = at(95, 0, 5);
check(bow === ID.hull_plate, `world: bow plates (${bow})`);
// the whole berth is inside the plan's rect
const site = FIXED_SITES.find(s => s.kind === "carrier");
check(site && site.x === ANCHORAGE.x && site.reach === ANCHORAGE.reach, "the atlas holds the fixed carrier site");
check(placeById("carrier").name === "Aircraft Carrier", "the atlas row");
check(layoutProblems(REGIONS).length === 0, `region layout: ${layoutProblems(REGIONS).join("; ") || "sound"}`);

// ---------- the flight model ----------
const FIGHTER = PLANES.fighter, none = {throttle: 0, turn: 0, boost: 0};
let s = {yaw: 0, pitch: 0, speed: 0, throttle: 0};
for (let t = 0; t < 4; t += 0.05) s = planeStep(s, {...none, throttle: 1}, FIGHTER, true, 0.05);
check(s.speed > FIGHTER.stall, `a ground roll passes the stall speed in 4 seconds (${s.speed.toFixed(1)})`);
const up = planeStep({...s, pitch: 0.4}, {...none, throttle: 1, aim: {yaw: 0, pitch: 0.4}}, FIGHTER, true, 0.1);
check(up.vel[1] > 0, "past the stall speed the nose lifts and the plane climbs");
const slow = planeStep({yaw: 0, pitch: 0, speed: 3, throttle: 0}, {...none, aim: {yaw: 0, pitch: 0.5}}, FIGHTER, false, 0.1);
check(slow.vel[1] < 0 && slow.pitch < 0.1, "a plane under the stall sinks and drops its nose");
const turn = planeStep({yaw: 0, pitch: 0, speed: 60, throttle: 1}, {...none, throttle: 1, aim: {yaw: 1, pitch: 0}}, FIGHTER, false, 0.1);
check(turn.yaw > 0 && turn.yaw < 0.2, `the nose turns toward the look at the plane's rate (${turn.yaw.toFixed(3)})`);
const jet = fighterBlocks();
check(jet.some(c => c[3] === ID.pilot_seat) && jet.filter(c => c[3] === ID.ship_thruster).length === 4, "a fighter has a pilot console and four thrusters");
check(blocks[ID.pilot_seat].helm === true, "the pilot console is a helm block");

// ---------- guns, bombs and brains (pure parts) ----------
check(near(noseDir(Math.PI / 2, 0)[0], -1) && near(noseDir(0, Math.PI / 2)[1], 1), "noseDir");
check(rayPointDistance([0, 0, 0], [0, 0, -1], 10, [0.5, 0, -5]) === 0.5 && rayPointDistance([0, 0, 0], [0, 0, -1], 10, [0, 0, 5]) === Infinity, "rayPointDistance");
check(sideOf("ally") === "friend" && sideOf("player") === "friend" && sideOf("enemy") === "enemy", "sideOf");
check(near(bearing([0, 0, 0], [0, 0, -10]).dist, 10) && near(bearing([0, 0, 0], [-10, 0, 0]).yaw, Math.PI / 2), "bearing: yaw 0 faces -z, a target to -x is yaw +90 degrees");
check(JSON.stringify(formationSlot(0, [0, 50, 0], 0).map(Math.round)) === "[-15,50,14]" && formationSlot(1, [0, 50, 0], 0)[0] === 15, "formationSlot");
check(PLANES.fighter.hp > 0 && PLANES.fighter.nose === 9, "a fighter has health and a nose");
const enemy = fighterBlocks("enemy"), friend = fighterBlocks("player");
check(enemy.length === friend.length && enemy.some(c => c[3] === ID.hull_olive) && !friend.some(c => c[3] === ID.hull_olive), "raiders are olive, friends are slate");

// ---------- deck systems: catapult, arrestor wires, crew service ----------
const A = ANCHORAGE, DECK_Y = SEA + SHIP.deckH + 1;
const zoneAt = (u, v, y = DECK_Y) => deckZone(A.x + u, y, A.z + v);
check(zoneAt(-80, 3).onDeck && !zoneAt(-80, 3, DECK_Y + 30).onDeck && !zoneAt(0, 30).onDeck && !zoneAt(150, 0).onDeck, "deckZone: on the deck, not in the air, not past the edge");
check(near(deckSpeed(zoneAt(-80, 3), 0, 1, 24, 0.5), 19) && deckSpeed(zoneAt(-80, 3), 30, 1, 24, 0.5) === 30 && deckSpeed(zoneAt(-80, 3), 0, 0.5, 24, 0.5) === 0, "deckSpeed: the catapult pushes at full throttle only, and not past the stall");
check(near(deckSpeed(zoneAt(-10, 3), 30, 0, 24, 0.5), 2.5) && deckSpeed(zoneAt(-10, 3), 30, 1, 24, 0.5) === 30 && deckSpeed(zoneAt(-10, 3, DECK_Y + 30), 30, 0, 24, 0.5) === 30, "deckSpeed: the wires stop a plane with the throttle cut, not one going around, not one in the air");
// a takeoff with the catapult lifts off in a shorter roll than without
const roll = cat => { let s = {yaw: 0, pitch: 0, speed: 0, throttle: 1}, x = 0; for (let i = 0; i < 400 && s.speed < PLANES.fighter.stall; i++) { const sp = cat ? deckSpeed(zoneAt(-90 + x, 3), s.speed, s.throttle, PLANES.fighter.stall, 0.05) : s.speed; s = planeStep({...s, speed: sp}, {throttle: 1, turn: 0, boost: 0}, PLANES.fighter, true, 0.05); x += s.speed * 0.05; } return x; };
check(roll(true) < roll(false) * 0.6, "the catapult shortens the takeoff roll: " + roll(true).toFixed(1) + " vs " + roll(false).toFixed(1));
// crew service: a damaged parked plane near a marine heals; one far from the crew does not; an enemy plane never
const parked = (u, hp, team = "player") => ({kind: "plane", pos: [A.x + u, DECK_Y, A.z - 10], controller: {team, dying: false, landed: true, speed: 0, hp, maxHp: 60, missileClock: 5, flareClock: 5}});
const near1 = parked(-35, 10), far1 = parked(60, 10), foe = parked(-35, 10, "enemy");
const crewGame = {mobs: {list: [{kind: MARINE_KIND, body: {x: A.x - 30, z: A.z - 8}}]}, assemblies: {list: [near1, far1, foe], helm: null}, say() {}};
check(serviceDeck(crewGame, 1) === 1 && near1.controller.hp > 10 && near1.controller.missileClock === 0 && far1.controller.hp === 10 && foe.controller.hp === 10, "serviceDeck: the crew repairs and rearms the plane beside it only");
for (let i = 0; i < 25; i++) serviceDeck(crewGame, 1);
check(near1.controller.hp === 60, "serviceDeck: the repair is capped at full health");

// ---------- air missions (a fake fleet and game) ----------
check(JSON.stringify(ringRoute([0, 0], 100, 4, 50).map(p => p.map(Math.round))) === "[[100,50,0],[0,50,100],[-100,50,0],[0,50,-100]]", "ringRoute");
check(missionSnapshot("dogfight", {wave: 2, down: 3, total: 5, lap: 0}, 0).progress === "wave 2 of 3, 3 of 5 down" && missionSnapshot("escort", {wave: 0, down: 1, total: 2, lap: 0.5}, 2).progress === "lap 50%, 1 raider down", "missionSnapshot");
const routeBrain = new PlaneBrain({role: "route", anchor: [0, 0, 0], route: [[0, 50, -100], [100, 50, -100]]});
const routeAsm = {pos: [0, 50, 0]};
const goal1 = routeBrain.followRoute(routeAsm); routeAsm.pos = [0, 50, -95]; routeBrain.followRoute(routeAsm);
check(goal1.slow > 0 && routeBrain.leg === 1 && !routeBrain.done, "route brain: flies to a waypoint, then the next");
routeAsm.pos = [100, 50, -100]; routeBrain.followRoute(routeAsm);
check(routeBrain.done, "route brain: done after the last waypoint");
globalThis.document = {createElement: () => ({style: {}, remove() {}}), body: {appendChild() {}}};
const said = [], given = [];
const fakeCraft = () => ({dead: false, controller: {dying: false}});
const missionGame = {player: {body: {x: A.x, y: 100, z: A.z}, dead: false}, say: s => said.push(s), canvas: {parentElement: {appendChild() {}}}, inventory: {add: (id, n) => { given.push([id, n]); return 0; }}, drops: {spawn() {}}, assemblies: {remove: a => { a.dead = true; }}};
const fakeFleet = {g: missionGame, launched: 0, launchRaiders(n) { this.launched += n; return Array.from({length: n}, fakeCraft); }};
const air = new AirMissions(fakeFleet);
air.start("dogfight");
check(air.active === "dogfight" && fakeFleet.launched === AIR_MISSIONS.dogfight.waves[0], "mission: dogfight starts with its first wave");
let threw = false; try { air.start("escort"); } catch (e) { threw = e instanceof MissionError; }
check(threw, "mission: a second mission is refused while one runs");
air.step(1); check(fakeFleet.launched === 2, "mission: the next wave waits until the wave is down");
for (const w of AIR_MISSIONS.dogfight.waves) { air.run.craft.forEach(a => { a.controller.dying = true; }); air.step(1); }
check(air.active === null && given.length === AIR_MISSIONS.dogfight.reward.length && said.some(s => s.startsWith("Mission complete")) && fakeFleet.launched === 9, "mission: three waves down ends it with the reward");
air.start("dogfight"); missionGame.player.dead = true; air.step(1);
check(air.active === null && said.at(-1).startsWith("Mission failed") && given.length === AIR_MISSIONS.dogfight.reward.length, "mission: dying fails it with no reward");
missionGame.player.dead = false; missionGame.player.body.x = A.x + 5000;
threw = false; try { air.start("dogfight"); } catch (e) { threw = e instanceof MissionError; }
check(threw && air.active === null, "mission: it will not start far from a carrier");

// a plane that falls faster than a step's gap is cut at the deck, so it lands and does not hang above it
const slab = {getBlock: (x, y) => y <= 41 ? ID.stone : 0};
const lander = new PlaneController({type: "fighter"});
const cut = lander.touchdown(slab, 0, 42.5, 0, -1.2);
check(Math.abs(42.5 + cut - 41.9) < 0.05, "touchdown: a fast fall is cut at the surface (" + (42.5 + cut).toFixed(3) + ")");
check(lander.touchdown(slab, 0, 60, 0, -1.2) === -1.2, "touchdown: a fall in clear air is not cut");

// beach assault and rescue on a fake shore: flat land two blocks over the sea
const shoreWorld = {topY: () => SEA + 2, getBlock: (x, y) => y <= SEA + 2 ? ID.stone : 0};
const shore = findShore(shoreWorld, [A.x, A.z], 60, 95);
check(shore && shore[1] === SEA + 3 && Math.hypot(shore[0] - A.x, shore[2] - A.z) >= 59 && findShore({topY: () => SEA, getBlock: () => ID.stone}, [A.x, A.z], 60, 95) === null, "findShore: flat low land is found, a sea-level plain is not");
const shoreMobs = {list: [], spawn(kind, x, y, z) { const m = {kind, health: 10, removed: false, body: {x, y, z}}; this.list.push(m); return m; }, remove(m) { m.removed = true; this.list.splice(this.list.indexOf(m), 1); }};
const shoreSaid = [], shoreGiven = [];
const shoreGame = {player: {body: {x: A.x, y: 100, z: A.z}, dead: false}, say: s => shoreSaid.push(s), canvas: {parentElement: {appendChild() {}}}, inventory: {add: (id, n) => { shoreGiven.push([id, n]); return 0; }}, drops: {spawn() {}}, assemblies: {remove() {}}, world: shoreWorld, mobs: shoreMobs};
const shoreFleet = {g: shoreGame, sailed: null, ships: () => [{controller: {type: "landing_craft", team: "ally"}}]};
const beach = new AirMissions(shoreFleet);
beach.start("beach");
check(beach.run.foes.length === AIR_MISSIONS.beach.foes.length && beach.run.phase === "board", "beach: the pirates are on the shore and the first step is the landing craft");
shoreFleet.sailed = {controller: {type: "landing_craft"}}; beach.step(1);
check(beach.run.phase === "sail", "beach: boarding the landing craft is the next step");
shoreFleet.sailed = null; shoreGame.player.body.x = beach.run.spot[0]; shoreGame.player.body.z = beach.run.spot[2]; beach.step(1);
check(beach.run.phase === "clear", "beach: stepping ashore at the beach is the last step");
beach.run.foes.forEach(m => { m.health = 0; }); beach.step(1);
check(beach.active === null && shoreGiven.length === AIR_MISSIONS.beach.reward.length && shoreMobs.list.length === 0, "beach: every pirate down ends it with the reward");
const noCraft = new AirMissions({...shoreFleet, ships: () => []}); let noCraftThrew = false;
shoreGame.player.body.x = A.x; shoreGame.player.body.z = A.z;
try { noCraft.start("beach"); } catch (e) { noCraftThrew = e instanceof MissionError; }
check(noCraftThrew && noCraft.active === null && shoreMobs.list.length === 0, "beach: it will not start without the landing craft, and leaves nothing behind");
const rescue = new AirMissions(shoreFleet);
rescue.start("rescue");
const pilotMob = rescue.run.pilot;
check(rescue.run.phase === "go" && pilotMob.kind === "marine" && shoreMobs.list.length === 1 + AIR_MISSIONS.rescue.foes.length, "rescue: a pilot and his guards stand on the shore");
shoreGame.player.body.x = pilotMob.body.x; shoreGame.player.body.z = pilotMob.body.z; rescue.step(1);
check(rescue.run.phase === "pickup", "rescue: near the pilot the step is to pick him up");
pilotMob.bst = {squad: true}; shoreMobs.list.push({kind: "marine", bst: {squad: true}, health: 10}); rescue.step(1);
check(rescue.run.phase === "home" , "rescue: a recruited pilot makes the way home the step");
shoreGame.player.body.x = A.x; shoreGame.player.body.z = A.z; rescue.step(1);
check(rescue.active === null && shoreGiven.length === AIR_MISSIONS.beach.reward.length + AIR_MISSIONS.rescue.reward.length, "rescue: back at the carrier with the pilot ends it with the reward");

// the squad goes with the player between worlds (ages/manager.js carries raw.crew like the pack)
const squadRaw = {mode: "survival", player: {health: 20, hunger: 20, saturation: 5}, inventory: [], crew: {order: "hold", crew: [{hue: "marine:1", health: 5}]}};
const fresh = Ages.prototype.freshSpec.call({homeSeed: "penguin"}, AGES[0], squadRaw);
check(fresh.crew === squadRaw.crew, "ages: a world the player has never visited starts with the squad");
const wrapped = Ages.prototype.wrap.call({id: AGES[0].id, homeSpec: {player: {}, crew: null}, saved: {}, run: null}, squadRaw);
check(wrapped.crew === squadRaw.crew && wrapped.ages[AGES[0].id].crew === squadRaw.crew, "ages: a save made in another world keeps the squad");

// ---------- the transport helicopter and its cargo ----------
const tb = transportBlocks();
check(tb.some(c => c[3] === ID.pilot_seat) && tb.filter(c => c[3] === ID.ship_thruster).length === 2 && tb.every(c => c[3] !== undefined) && PLANES.transport_heli.bay === 1 && PLANES.transport_heli.unarmed, "transport helicopter: a console, two thrusters, a bay of one, unarmed");
const tcells = new Set(tb.filter(c => c[3]).map(c => c.slice(0, 3).join()));
check([-2, -1, 0, 1, 2].every(x => [1, 2, 3].every(y => !tcells.has(x + "," + y + ",6"))) && [1, 2, 3].every(y => !tcells.has("3," + y + ",0")), "transport helicopter: the rear ramp and the side doors are open");
check(pilotHint(PLANES.fighter).startsWith("Pilot: W adds throttle") && pilotHint(PLANES.helicopter).includes("door gun") && pilotHint(PLANES.transport_heli).includes("jeep"), "pilotHint: each kind of plane has its own");
check(loadable([{pos: [10, 40, 0]}, {pos: [100, 40, 0]}, {pos: [5, 90, 0]}], null, [0, 40, 0], 2).length === 1 && loadable([{pos: [10, 40, 0]}, {pos: [5, 40, 0]}], null, [0, 40, 0], 1)[0].pos[0] === 5, "loadable: near, level, not driven, nearest first, up to the room");
check(unloadPoint([0, 40, 0], 0, 0)[2] === 10 && near(unloadPoint([0, 40, 0], Math.PI / 2, 0)[0], 10), "unloadPoint: behind the plane");
const jeepA = {pos: [8, 42, 0], kind: "jeep", toJSON() { return {kind: "jeep", pos: this.pos, quat: [0, 0, 0, 1], controller: {fuel: 1}}; }};
const restored = [], cargoGame = {military: {vehicles: {all: [jeepA], driven: null}}, assemblies: {remove: a => { a.gone = true; cargoGame.military.vehicles.all = cargoGame.military.vehicles.all.filter(v => v !== a); }, kinds: new Map([["jeep", json => restored.push(json)]])}};
const hold = [], cargoPlane = {pos: [0, 42, 0], controller: {yaw: 0}};
check(loadCargo(cargoGame, cargoPlane, hold, 1) === 1 && jeepA.gone && hold.length === 1 && loadCargo(cargoGame, cargoPlane, hold, 1) === 0, "loadCargo: the jeep leaves the world into the hold, and the bay holds one");
check(unloadCargo(cargoGame, cargoPlane, hold) === 1 && hold.length === 0 && restored[0].controller.centre[2] === 10 && restored[0].controller.fuel === 1, "unloadCargo: the jeep comes back behind the plane with its state");

// ---------- the enemy carrier group ----------
const ENEMY = ANCHORAGES.find(a => a.enemy);
check(ENEMY && ENEMY.id === "carrier_enemy" && ANCHORAGES.filter(a => a.enemy).length === 1 && nearestAnchorage(ENEMY.x + 50, ENEMY.z).id === "carrier_enemy", "the enemy carrier group is one anchorage far from the others");
check(slotsFor({}).length === DECK_SLOTS.length && slotsFor(ENEMY).every(s => !s.onWater && s.type !== "transport_heli") && slotsFor(ENEMY).length === DECK_SLOTS.length - 3, "slotsFor: the enemy deck has no seaplanes and no transport");
check(shipSlotsFor({}).length === NAVAL_SLOTS.length && !shipSlotsFor(ENEMY).some(s => s.type === "landing_craft") && deckSlots(ENEMY).length === slotsFor(ENEMY).length, "shipSlotsFor: the enemy berth has no landing craft");
const parkedFoe = {kind: "plane", pos: [ENEMY.x - 80, 42, ENEMY.z], controller: {team: "enemy", brain: null, landed: true, dying: false}};
const awayFoe = {kind: "plane", pos: [ENEMY.x + 900, 42, ENEMY.z], controller: {team: "enemy", brain: null, landed: true, dying: false}};
const scrambleFleet = {scrambleClock: 0, planes: () => [awayFoe, parkedFoe], g: {player: {body: {x: ENEMY.x, z: ENEMY.z}}, say() {}}};
Fleet.prototype.scramble.call(scrambleFleet);
check(parkedFoe.controller.brain?.role === "raider" && awayFoe.controller.brain === null && scrambleFleet.scrambleClock > 0, "scramble: the parked plane near the player takes off as a raider, the far one stays");
Fleet.prototype.scramble.call(scrambleFleet);
check(Object.is(awayFoe.controller.brain, null), "scramble: one plane per period");
// the assault mission
const units = [{controller: {dying: false}, dead: false}, {controller: {dying: false}, dead: false}, {controller: {dying: false}, dead: false}];
const assaultGiven = [], assaultSaid = [];
const assaultGame = {player: {body: {x: ENEMY.x, y: 100, z: ENEMY.z}, dead: false}, say: s => assaultSaid.push(s), canvas: {parentElement: {appendChild() {}}}, inventory: {add: (id, n) => { assaultGiven.push([id, n]); return 0; }}, drops: {spawn() {}}, assemblies: {remove() { throw new Error("an assault must not remove the garrison"); }}};
const assaultFleet = {g: assaultGame, populated: 0, populate() { this.populated++; }, garrisonUnits: () => units.filter(u => !u.dead && !u.controller.dying)};
const assault = new AirMissions(assaultFleet);
assault.start("assault");
check(assault.active === "assault" && assaultFleet.populated === 1 && assault.run.total === 3, "assault: it makes the garrison and counts its units");
units[0].controller.dying = true; assault.step(1);
check(assault.run.down === 1 && assault.active === "assault", "assault: a unit down is counted");
units[1].dead = true; units[2].controller.dying = true; assault.step(1);
check(assault.active === null && assaultGiven.length === AIR_MISSIONS.assault.reward.length, "assault: every unit down ends it with the reward");
assaultGame.player.body.x = ENEMY.x + 2000; let farThrew = false;
try { assault.start("assault"); } catch (e) { farThrew = e instanceof MissionError; }
check(farThrew, "assault: it will not start away from the enemy group");
assaultGame.player.body.x = ENEMY.x; units.forEach(u => { u.dead = true; }); let doneThrew = false;
try { assault.start("assault"); } catch (e) { doneThrew = e instanceof MissionError; }
check(doneThrew && assault.active === null, "assault: a destroyed group cannot be assaulted again");

// ---------- the hangar elevator ----------
const cm = carrierModel(), midU = (LIFT.u0 + LIFT.u1) >> 1;
check([LIFT.bottomH, 5, SHIP.deckH].every(h => cm.at(midU, 0, h) === AIR) && cm.at(midU, 0, LIFT.bottomH - 1) !== 0 && cm.at(midU, 0, LIFT.bottomH - 1) !== AIR, "elevator shaft: open from the platform's lowest plate to the deck, with a floor under it");
check(cm.at(LIFT.u0 - 1, 0, SHIP.deckH) === ID.concrete_yellow && cm.at(midU, LIFT.half + 1, SHIP.deckH) === ID.concrete_yellow && cm.at(LIFT.u1 + 5, 0, SHIP.deckH) !== AIR, "elevator shaft: a yellow rim on the deck, deck all round");
check(cm.at(LIFT.u0 - 1, 0, LIFT.bottomH + 2) === AIR && cm.at(LIFT.u0, 0, LIFT.bottomH + 2) === AIR, "elevator shaft: it opens into the hangar's bow end");
check(liftVelocity(10, 1, 0.1, 2, 20) === 4 && liftVelocity(10, -1, 0.1, 2, 20) === -4 && near(liftVelocity(19.9, 1, 0.1, 2, 20), 1) && liftVelocity(20, 1, 0.1, 2, 20) === 0 && liftVelocity(20, 0, 0.1, 2, 20) === 0, "liftVelocity: speed, stops at both ends");
check(deckSlots(ANCHORAGE).filter(s => overPad(ANCHORAGE, s)).map(s => s.type).join() === "helicopter" && deckSlots(ANCHORAGE).filter(s => overPad(ANCHORAGE, s)).every(s => Math.abs(s.z - ANCHORAGE.z) + 3 <= LIFT.half), "overPad: only the helicopter's slot is over the elevator, and its skids are on the platform");
check(onPlatform([5, 3], [4, 0]) && !onPlatform([30, 3], [4, 0]), "onPlatform");
const liftAsm = buildLift({x: 1000, z: 2000}), parkedOn = {kind: "plane", dead: false, pos: [1000 + LIFT.u0 + 11, LIFT_TOP, 2004], controller: {landed: true, brain: null}, setPose(p) { this.pos = p; }}, parkedOff = {kind: "plane", dead: false, pos: [1000, LIFT_TOP, 2000], controller: {landed: true, brain: null}, setPose(p) { this.pos = p; }};
liftAsm.manager = {list: [parkedOn, parkedOff, liftAsm]};
check(liftAsm.pos[1] === LIFT_TOP && liftAsm.pos[0] === 1000 + LIFT.u0 && SHIP.deckH + SEA === LIFT_TOP && LIFT.bottomH + SEA === LIFT_BOTTOM, "buildLift: the platform starts flush with the deck");
liftAsm.controller.keys.dir = -1; liftAsm.controller.update(0.5, liftAsm); liftAsm.pos[1] += liftAsm.vel[1] * 0.5;
check(near(liftAsm.pos[1], LIFT_TOP - 2) && near(parkedOn.pos[1], LIFT_TOP - 2) && parkedOff.pos[1] === LIFT_TOP, "LiftController: the platform goes down and the plane on it rides, the one off it stays");
liftAsm.controller.keys.dir = 0; liftAsm.controller.update(0.5, liftAsm);
check(liftAsm.vel[1] === 0 && liftAsm.controller.carry.length === 0, "LiftController: with no key it stops and lets the plane go");

// ---------- the cockpit instruments ----------
check(headingDegrees(0) === 0 && headingDegrees(Math.PI / 2) === 270 && headingDegrees(-Math.PI / 2) === 90 && headingDegrees(Math.PI) === 180 && headingDegrees(-0.001) === 0, "headingDegrees: north, west, east, south");
check(headingText(90) === "090 E" && headingText(350) === "350 N" && headingText(225) === "225 SW", "headingText");
const eye0 = [0, 50, 0], blip = (pos, yaw) => radarContacts([{pos, colour: "#fff"}], eye0, yaw)[0];
check(near(blip([0, 50, -350], 0).y, 0.5) && near(blip([350, 50, 0], 0).x, 0.5) && near(blip([350, 50, 0], -Math.PI / 2).y, 0.5) && near(blip([0, 50, 350], 0).y, -0.5), "radarContacts: ahead, right, turned, behind");
check(Math.hypot(blip([0, 50, -5000], 0).x, blip([0, 50, -5000], 0).y) === 1 && blip([0, 90, -100], 0).above && !blip([0, 10, -100], 0).above, "radarContacts: far ones sit on the rim, above and below are told apart");
const reading = {speed: 30, top: 60, ground: 120, sea: 150, vy: 0, yaw: 0, throttle: 0.5, hp: 30, maxHp: 60, landed: false, stalling: false, rotor: false, fire: false, wing: 0, dying: false, takeoff: 24};
const keyName = a => a;
check(flightInfo(reading, keyName).goal === "" && flightInfo(reading, keyName).rows.length === 5 && flightInfo(reading, keyName).rows[4][2] === 0.5, "flightInfo: calm flight has no warning, five rows, the hull bar is the health share");
check(flightInfo({...reading, stalling: true}, keyName).goal.startsWith("STALL") && flightInfo({...reading, ground: 20, vy: -12}, keyName).goal === "PULL UP" && flightInfo({...reading, ground: 20, vy: 0}, keyName).goal === "", "flightInfo: stall and the ground");
check(flightInfo({...reading, fire: true}, keyName).goal.startsWith("ENGINE FIRE") && flightInfo({...reading, wing: -1}, keyName).goal.startsWith("Left wing lost") && flightInfo({...reading, dying: true, fire: true}, keyName).goal.startsWith("Going down"), "flightInfo: fire, a lost wing, going down (in order of urgency)");
check(flightInfo({...reading, landed: true, speed: 0}, keyName).goal.includes("24") && flightInfo({...reading, landed: true, rotor: true}, keyName).goal.startsWith("Hold jump"), "flightInfo: landed says how to take off");
check(flightInfo({...reading, ground: null}, keyName).rows[1][1] === "150 over the sea" && craftColour("enemy", false) !== craftColour("ally", false) && RADAR_RANGE > 0, "flightInfo: no ground loaded reads the sea height; craftColour");

// ---------- flight feel and the damage model ----------
const fighter = PLANES.fighter, cruise = {yaw: 0, pitch: 0, speed: 60, throttle: 1}, noKeys = {throttle: 1, turn: 0, boost: 0};
let climb = {yaw: 0, pitch: 0, speed: 70, throttle: 1, stalled: false}, climbTime = 0, firstStall = null;
for (; climbTime < 12; climbTime += 0.05) { climb = {...climb, ...planeStep(climb, {...noKeys, aim: {yaw: 0, pitch: 1.15}}, fighter, false, 0.05)}; if (climb.stalled && firstStall === null) firstStall = climbTime; }
check(firstStall !== null && firstStall > 1 && firstStall < 8, "flight feel: a vertical climb at full throttle bleeds its speed and stalls after " + (firstStall ?? 0).toFixed(1) + " s");
let gentle = {yaw: 0, pitch: 0.6, speed: 70, throttle: 1};
for (let t = 0; t < 5; t += 0.05) gentle = {...gentle, ...planeStep(gentle, {...noKeys, aim: {yaw: 0, pitch: 0.6}}, fighter, false, 0.05)};
check(gentle.speed > 60 && !gentle.stalled, "flight feel: a gentle climb (34 degrees) holds the speed for 5 s (" + gentle.speed.toFixed(0) + ")");
check(planeStep({...cruise, speed: 25, stalled: true}, noKeys, fighter, false, 0.01).stalled && !planeStep({...cruise, speed: 25, stalled: false}, noKeys, fighter, false, 0.01).stalled && !planeStep({...cruise, speed: 30, stalled: true}, noKeys, fighter, false, 0.01).stalled, "stall: a stalled plane needs 20% over the stall speed to fly again");
const winged = planeStep({...cruise, wing: 1}, noKeys, fighter, false, 1), whole = planeStep(cruise, noKeys, fighter, false, 1);
check(near(winged.yaw, -DAMAGE.wingYaw) && near(whole.vel[1] - winged.vel[1], DAMAGE.wingSink) && planeStep({...cruise, wing: 1}, noKeys, fighter, true, 1).yaw === 0, "a lost wing: yaws toward its side and sinks (not on the ground)");
check(damagedType(fighter, {fire: false, wing: 0}) === fighter && damagedType(fighter, {fire: true, wing: 0}).top < fighter.top && damagedType(fighter, {fire: true, wing: 0}).boost === 1 && damagedType(fighter, {fire: false, wing: -1}).stall > fighter.stall && fighter.top === 70, "damagedType: a fire slows, a lost wing stalls sooner, the registry stays whole");
check(usesClimbKeys(PLANES.helicopter) && !usesClimbKeys(fighter), "usesClimbKeys");
const dmgSays = [], dmgGame = {assemblies: {helm: null}, say: m => dmgSays.push(m), particles: null, sound() {}, shakeView() {}, explode() {}};
const hit = (type, ...amounts) => { const a = buildPlane({x: 0, y: 100, z: 0, state: {type}}); a.manager = {g: dmgGame, world: null}; for (const n of amounts) hurtPlane(a, n); return a; };
check(!hit("fighter", 20).controller.fire && hit("fighter", 20, 14).controller.fire && !hit("fighter", 20, 14).controller.dying, "damage: an engine catches fire under 45% of the health");
check(hit("fighter", 40).controller.wing !== 0 && hit("fighter", 40).controller.fire && hit("fighter", 20, 12).controller.wing === 0 && hit("helicopter", 70).controller.wing === 0, "damage: one big hit under 40% tears a wing off (small hits and helicopters keep theirs)");
const torn = hit("fighter"); torn.controller.loseWing(torn, -1);
check(torn.blockAt(-6, 0, 1) === 0 && torn.blockAt(6, 0, 1) !== 0 && torn.blockAt(2, 1, 0) !== 0 && torn.controller.wing === -1, "loseWing: every block outside the fuselage on that side is gone, the other wing and the fuselage stay");
torn.controller.hp = torn.controller.maxHp; torn.controller.fire = true; torn.controller.mend(torn);
check(torn.blockAt(-6, 0, 1) !== 0 && torn.controller.wing === 0 && !torn.controller.fire, "mend: the wing is built again and the fire is out");
const bomb = hit("bomber"); bomb.controller.loseWing(bomb, 1);
check(bomb.blockAt(5, 0, 0) === 0 && bomb.blockAt(3, 1, 0) !== 0 && bomb.blockAt(-5, 0, 0) !== 0, "loseWing: the bomber's fuselage is 3 wide, its wings start at 4");
const burning = hit("fighter", 40), fc = burning.controller; fc.wing = 0; fc.hp = 20; fc.pitch = -0.5; fc.speed = 60; fc.landed = false;
fc.tendFire(1, burning); const hp1 = fc.hp;
check(fc.fire && near(hp1, 20 - fc.maxHp * DAMAGE.fireBleed) && (fc.tendFire(1, burning), !fc.fire), "tendFire: it burns hull away and a dive of 1.5 s puts it out");
const lastHull = hit("fighter", 40), sc = lastHull.controller; sc.wing = 0; sc.hp = 0.5; sc.tendFire(1, lastHull);
check(sc.dying, "tendFire: a fire that burns the last hull sends the plane down");
const landedFire = hit("fighter", 40); landedFire.controller.landed = true; landedFire.controller.hp = 40; landedFire.controller.tendFire(1, landedFire); landedFire.controller.tendFire(1, landedFire);
check(!landedFire.controller.fire, "tendFire: standing on the ground puts the fire out");
const pilotInput = held => ({isDown: a => held.includes(a)}), pc = new PlaneController({type: "fighter"});
pc.drive(0.5, pilotInput(["jump"])); const half = pc.wantsBail; pc.drive(0.5, pilotInput(["jump"])); const full = pc.wantsBail; pc.drive(0.1, pilotInput([]));
check(!half && full && !pc.wantsBail, "bail-out keys: hold jump 0.8 s; letting go starts over");
const hc = new PlaneController({type: "helicopter"}); hc.drive(1, pilotInput(["jump"]));
check(!hc.wantsBail && (hc.drive(1, pilotInput(["jump", "sneak"])), hc.wantsBail), "bail-out keys: a helicopter needs jump and sneak together (jump climbs)");
const dc = new PlaneController({type: "fighter"}); dc.dying = true; dc.drive(1, pilotInput(["forward", "attack", "jump"]));
check(dc.keys.throttle === 0 && !dc.keys.fire && dc.wantsBail, "a dying plane takes no orders but the bail-out");

check(flightFeel(2, 1).bank === FEEL.bankMax && near(flightFeel(-0.5, 0.5).bank, -0.15) && flightFeel(0, 0).bank === 0 && flightFeel(0, 3).fov === FEEL.fov && flightFeel(0, -1).fov === 0, "flightFeel: the view banks into a turn (clamped) and widens with speed");

// ---------- biplane, glider, VTOL, blimp ----------
const glideRun = (type, seconds, pitch, speed0) => { let st = {yaw: 0, pitch, speed: speed0, throttle: 0, stalled: false}, y = 0, d = 0; for (let t = 0; t < seconds; t += 0.05) { st = {...st, ...planeStep(st, {throttle: 0, turn: 0, boost: 0, aim: {yaw: 0, pitch}}, type, false, 0.05)}; y += st.vel[1] * 0.05; d += -st.vel[2] * 0.05; } return {y, d, speed: st.speed, stalled: st.stalled}; };
const glide = glideRun(PLANES.glider, 20, -0.06, 34);
check(glide.d / -glide.y > 12 && glide.d / -glide.y < 40 && !glide.stalled, "glider: a shallow dive glides about " + (glide.d / -glide.y).toFixed(0) + " blocks for each one it sinks, and holds its speed (" + glide.speed.toFixed(0) + ")");
const levelGlide = glideRun(PLANES.glider, 30, 0, 34);
check(levelGlide.stalled || levelGlide.speed < 25, "glider: held level it slows and stalls (" + levelGlide.speed.toFixed(0) + ")");
const rolling = planeStep({yaw: 0, pitch: 0, speed: 20, throttle: 0}, {throttle: 0, turn: 0, boost: 0}, PLANES.glider, true, 1);
check(near(rolling.speed, 20 * 0.95 - PLANES.glider.roll) && !PLANES.glider.rotor, "glider: on the ground it rolls to a stop");
const hover = (type, climb) => planeStep({yaw: 0, pitch: 0, speed: 0, throttle: 0}, {throttle: 0, turn: 0, boost: 0, climb}, type, false, 0.1);
check(hover(PLANES.vtol_jet, 1).vel[1] === 12 && hover(PLANES.vtol_jet, -1).vel[1] === -7 && hover(PLANES.vtol_jet, 0).vel[1] < -10 && hover(PLANES.fighter, 1).vel[1] < -10 && !hover(PLANES.vtol_jet, 1).stalled, "VTOL: the lift jets climb and sink it at a standstill; a fighter ignores them and falls");
check(usesClimbKeys(PLANES.vtol_jet) && usesClimbKeys(PLANES.blimp) && PLANES.blimp.twin && PLANES.blimp.rotor && PLANES.blimp.hp > PLANES.bomber.hp && PLANES.biplane.stall < PLANES.fighter.stall && PLANES.biplane.turn > PLANES.fighter.turn, "type flags: VTOL and blimp use the climb keys, the blimp is twin-gun and tough, the biplane lifts off slow and turns tight");
check(pilotHint(PLANES.glider).includes("tows you") && pilotHint(PLANES.vtol_jet).includes("lift jets") && pilotHint(PLANES.blimp).startsWith("Airship"), "pilotHint: the new types say what is different");
check(JSON.stringify(muzzleCell({nose: 9}, 0)) === "[-2.5,1.5,-12]" && muzzleCell(PLANES.blimp, 1)[0] === 3.5, "muzzleCell: wing guns by default, the type's own when it has them");
check(blimpEnvelope() > 600 && blimpEnvelope() < 3000, "blimp: a hollow balloon of " + blimpEnvelope() + " cells");
function blimpEnvelope() { return PLANES.blimp.blocks("player").length; }
// the tow
const tugA = buildPlane({x: 0, y: 100, z: 0, state: {type: "biplane"}}), gliderA = buildPlane({x: 0, y: 100, z: 50, state: {type: "glider"}});
const towGame = {assemblies: {helm: null}, say: m => dmgSays.push(m)};
for (const a of [tugA, gliderA]) a.manager = {g: towGame, world: null};
hitch(gliderA, tugA);
check(near(gliderA.pos[2], 0 + 7 + TOW.rope + 6) && gliderA.pos[1] === 100 && tugA.controller.towing === gliderA && gliderA.controller.tug === tugA && JSON.stringify(towPoint({tail: 7}, {nose: 6})) === "[0,0,25]", "hitch: the glider hangs behind the tug's tail on the rope");
tugA.vel = [0, 5, -30]; tugA.pos = [0, 120, -300];
gliderA.controller.followTug(0.05, gliderA);
check(gliderA.vel[1] > 5 + 10 && gliderA.vel[2] < -30 + 0 && gliderA.controller.speed === tugA.controller.speed && gliderA.controller.yaw === tugA.controller.yaw, "followTug: pulled toward its place with the tug's own speed added");
let g1 = gliderA.controller; g1.keys = {...g1.keys, bomb: 1};
g1.update(0.05, gliderA);
check(g1.tug === null && tugA.controller.towing === null && gliderA.vel !== undefined, "Q lets go of the rope: both planes are free");
hitch(gliderA, tugA); tugA.controller.dying = true; gliderA.controller.followTug(0.05, gliderA);
check(gliderA.controller.tug === null, "a tug that is going down lets the glider go");
const towField = [0, 40, 0], tugBrain = new PlaneBrain({role: "tow", anchor: towField}), tugPlane = buildPlane({x: 40, y: 100, z: 0, state: {type: "biplane"}}), glid2 = buildPlane({x: 0, y: 100, z: 50, state: {type: "glider"}});
for (const a of [tugPlane, glid2]) a.manager = {g: towGame, world: null};
hitch(glid2, tugPlane);
const lowGoal = tugBrain.tow(tugPlane, tugPlane.controller);
check(lowGoal.slow === TOW.speed && lowGoal.pitch <= 0.3 && tugPlane.controller.towing === glid2 && !tugBrain.finished(tugPlane), "tow brain: it climbs gently at tow speed while the glider is on");
tugPlane.pos = [40, 40 + TOW.height, 0]; tugBrain.tow(tugPlane, tugPlane.controller);
check(tugPlane.controller.towing === null && glid2.controller.tug === null, "tow brain: at the release height it lets the glider go");
check(tugBrain.tow(tugPlane, tugPlane.controller).pitch < 0 && (tugPlane.pos = [10, 60, 0], tugBrain.finished(tugPlane)) && (tugPlane.pos = [10, 200, 0], !tugBrain.finished(tugPlane)), "tow brain: a free tug flies down to the field and is finished there");

// ---------- the parachute ----------
check(canopyPoints([0, 10, 0], 0).length === 12 && canopyPoints([0, 10, 0], 0)[0][1] === 13.4 && canopyFall(-30, true) === -CHUTE.sink && canopyFall(-30, false) === -30 && canopyFall(2, true) === 2, "chute: canopy ring and the fall under it");
const jumpPlane = buildPlane({x: 100, y: 300, z: 100, state: {type: "fighter"}}); jumpPlane.vel = [0, 0, -50];
const jumper = {body: {x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, onGround: false}, dead: false, fallDistance: 7, teleport(x, y, z) { Object.assign(this.body, {x, y, z, vx: 0, vy: 0, vz: 0}); this.fallDistance = 0; }};
const jumpGame = {assemblies: {helm: jumpPlane, releaseHelmOnUse() { this.helm = null; return true; }}, player: jumper, say: m => dmgSays.push(m), particles: {puffs: 0, add() { this.puffs++; }}};
const chute = new Chute(jumpGame), wrong = new Chute({assemblies: {helm: null}});
check(!wrong.bail(jumpPlane) && chute.bail(jumpPlane) && jumpGame.assemblies.helm === null && jumper.body.y > 300 + 5 && near(jumper.body.vz, -50 * CHUTE.keep), "chute: bailing needs the helm; the pilot is put above the plane and keeps most of its speed");
jumper.body.vy = -30; chute.update(0.5);
check(!chute.open && jumper.body.vy === -30, "chute: free fall before the canopy opens");
jumper.fallDistance = 40; chute.update(1);
check(chute.open && jumper.body.vy === -CHUTE.sink && jumper.fallDistance === 0 && jumpGame.particles.puffs === 12, "chute: the canopy opens, slows the fall to a sink, cancels the fall damage and draws the puffs");
jumper.body.onGround = true; chute.update(0.1);
check(!chute.on && dmgSays.includes("You land under the parachute"), "chute: it ends on the ground");

// ---------- the airbase ----------
{
  const HANGAR_TOP = 9, TOWER_TOP = 17, BASE_SPAN = {fighter: 7, attack_jet: 7, bomber: 8, vtol_jet: 7, helicopter: 6}, BASE_LEN = {fighter: 9, attack_jet: 9, bomber: 13, vtol_jet: 9, helicopter: 8};
  const base = BASES[0], baseWorld = new LiteWorld(SEED, [{kind: "airbase", x: base.x, z: base.z, reach: base.reach}]), L = base.L;
  const bat = (u, v, h) => baseWorld.getBlock(base.x + u, L + h, base.z + v);
  check(bat(0, 3, 0) === ID.concrete_dark && bat(0, 0, 0) === ID.tile_white && bat(0, 3, 1) === 0, "airbase: the runway is paved and the sky over it is open");
  check(bat(RUNWAY.u0 + 2, RUNWAY.half, 0) === ID.concrete_yellow && bat(RUNWAY.u1 - 2, -RUNWAY.half, 0) === ID.concrete_yellow, "airbase: the runway's edge lines");
  check(APRON_SLOTS.every(s => bat(s.u, s.v, 0) !== 0 && bat(s.u, s.v, 1) === 0), "airbase: every apron slot has pavement under it and air over it");
  check(bat(-70, -43, 0) !== 0 && bat(-70, -43, 3) === 0 && bat(-70, -52, 3) !== 0 && bat(-70, -43, HANGAR_TOP) !== 0 && bat(-70, -34, 2) === 0, "airbase: a hangar has a floor, a roof and an open front");
  check(bat(0, 17, 5) === 0 && bat(0, 17, TOWER_TOP) !== 0, "airbase: the tower's shaft is hollow and has a cab roof");
  check(BASE_POSTS.every(c => bat(c.u, c.v, 0) !== 0 && bat(c.u, c.v, 1) === 0), "airbase: every crew post has ground and air");
  check(GUN_POSTS.every(g => bat(g.u, g.v, 0) !== 0), "airbase: every gun post has ground");
  check(bat(FOOTPRINT.u1 - 2, 0, 0) !== 0 && baseWorld.getBlock(base.x, L + 1, base.z + 5) === 0, "airbase: the pad is levelled and clear");
  const clash = (a, b, ra, rb) => Math.hypot(a.u - b.u, a.v - b.v) < ra + rb;
  check(APRON_SLOTS.every((s, i) => APRON_SLOTS.every((o, j) => i === j || !clash(s, o, BASE_LEN[s.type], BASE_LEN[o.type]))), "airbase: apron planes do not overlap");
  check(APRON_SLOTS.every(s => s.v - BASE_SPAN[s.type] >= APRON.v0 && s.v + BASE_SPAN[s.type] <= APRON.v1), "airbase: every apron plane's wings are on the apron");
  check(baseSlots({id: "b", x: 0, z: 0, L: 40})[0].x === -80 && baseSlots(base).length === APRON_SLOTS.length, "baseSlots");
  check(nearestHome(-1300, -640).id === "airbase" && nearestHome(1500, 1300).id === "carrier", "nearestHome picks a carrier or the base");
  check(inDisc(1, 1, 0, 0, 3) && !inDisc(3, 3, 0, 0, 3), "inDisc");
  check(missionSnapshot("capture", {down: 3, total: 11}, 5).progress === "3 of 11 down" && "capture" in AIR_MISSIONS, "missionSnapshot: capture");
  check(Math.hypot(base.x, base.z) < 2500, "airbase: inside the old lands");
  // the fake game: the garrison makes once, the capture fills the base with friends, the guns shoot at the right side
  const made = [], mobs = [], fakeAsm = {kind: "plane", list: made};
  const g = {world: baseWorld, assemblies: {list: made, add(a) { made.push(a); return a; }}, mobs: {list: mobs, spawn: (kind, x, y, z, o) => { const m = {kind, x, y, z, home: o.home}; mobs.push(m); return m; }},
    player: {body: {x: base.x, y: L + 1, z: base.z, h: 1.8}}, say() {}};
  g.fleet = {g, garrison: new Set(), captured: new Set(), baseCrew: new Map(), planes: () => made.filter(a => !a.controller.dying)};
  void fakeAsm;
  const first = placeBase(g);
  check(made.length === APRON_SLOTS.length && made.every(a => a.controller.team === "enemy" && a.mission) && g.fleet.baseCrew.size === BASE_POSTS.length && first === made.length + mobs.length, "placeBase: the enemy garrison, once");
  check(placeBase(g) === 0, "placeBase: nothing again while all stand");
  made.length = 0; mobs.length = 0;
  check(placeBase(g) === 0 && made.length === 0, "placeBase: a destroyed garrison does not come back");
  g.fleet.captured.add(base.id);
  placeBase(g);
  const types = made.map(a => a.controller.type);
  check(made.every(a => a.controller.team === "player") && ["fighter", "bomber", "vtol_jet", "biplane", "glider", "blimp"].every(t => types.includes(t)), "placeBase: after the capture the friends' planes (a tug, a glider, a VTOL, a blimp...) stand there");
  const glider = made.find(a => a.controller.type === "glider"), tug = made.find(a => a.controller.type === "biplane");
  check(glider.controller.tug === tug && tug.controller.towing === glider, "placeBase: the glider is hitched behind the tug");
  check(mobs.length === BASE_POSTS.length && mobs.every(m => m.kind === MARINE_KIND), "placeBase: marines at the posts after the capture");
  // the guns
  const shots = [];
  g.rayShot = () => null; g.hurtPlayer = () => {}; g.particles = {burst() {}}; g.military = {fx: {tracer: (from, end) => shots.push({from, end})}}; g.mobs.rayHit = () => null;
  const guns = new BaseGuns(g.fleet);
  const foe = {pos: [base.x, L + 60, base.z], controller: {team: "enemy", landed: false, dying: false}};
  made.push(foe);
  for (let i = 0; i < 10; i++) guns.update(0.5);
  check(shots.length >= GUN_POSTS.length, "BaseGuns: friendly guns shoot an enemy raider overhead (" + shots.length + " shots)");
  shots.length = 0; foe.controller.team = "player"; foe.controller.landed = false;
  g.fleet.captured.clear();
  for (let i = 0; i < 10; i++) guns.update(0.5);
  check(shots.length >= GUN_POSTS.length, "BaseGuns: enemy guns shoot a friendly plane");
  shots.length = 0; foe.controller.landed = true;
  for (let i = 0; i < 10; i++) guns.update(0.5);
  check(shots.length === 0, "BaseGuns: a plane on the ground is not shot at");
}

// ---------- submarines and depth charges ----------
{
  check(depthHarm(0) === DEPTH.damage && depthHarm(DEPTH.radius / 2) === DEPTH.damage / 2 && depthHarm(DEPTH.radius + 1) === 0, "depthHarm falls in a line to nothing at the radius");
  const cells = submarineBlocks("enemy"), sub = SHIPS.submarine;
  check(cells.some(c => c[3] === ID.pilot_seat && c[0] === sub.pilot[0] && c[1] === sub.pilot[1] && c[2] === sub.pilot[2]), "submarine: the pilot seat is at the registry's pilot cell");
  check(Math.min(...cells.map(c => c[1])) === -3 && cells.some(c => c[1] === 7), "submarine: the hull is four layers deep and the periscope stands seven over the floor");
  check(cells.filter(c => c[1] <= 0).every(c => Math.abs(c[0]) <= 2) && !new Set(cells.map(c => c.slice(0, 3).join())).size !== cells.length, "submarine: a slim hull, no cell twice");
  check(sub.dive && sub.gun && !sub.depth && SHIPS.destroyer.depth && SHIPS.gunboat.depth && !SHIPS.landing_craft.depth, "the registry: only the submarine dives; the destroyer and the gunboat carry depth charges");
  // diving: the hull goes to its depth and comes up again, and fires only on the surface
  const sea = {getBlock: (x, y) => y <= SEA ? ID.water_8 : 0};
  const shots = [], fakeG = {fleet: {shells: {fire() { shots.push(1); }}, depth: new DepthCharges({sound() {}, particles: {burst() {}}, world: sea, assemblies: {list: []}})}, particles: null, assemblies: {helm: null}};
  const subAsm = {pos: [0, SEA + 1, 0], vel: [0, 0, 0], manager: {world: sea, g: fakeG}, toWorld: p => p};
  const sc = new ShipController({type: "submarine", yaw: 0, team: "enemy"});
  sc.submerged = true;
  for (let i = 0; i < 100; i++) { sc.update(0.05, subAsm); subAsm.pos = subAsm.pos.map((v, k) => v + subAsm.vel[k] * 0.05); }
  check(Math.abs(subAsm.pos[1] - (SEA + 1 - DIVE_DEPTH)) < 0.2, "a submarine dives to its depth (" + subAsm.pos[1].toFixed(2) + ")");
  sc.keys.fire = 1; sc.update(0.05, subAsm);
  check(shots.length === 0, "a submerged submarine does not fire");
  sc.submerged = false;
  for (let i = 0; i < 120; i++) { sc.update(0.05, subAsm); subAsm.pos = subAsm.pos.map((v, k) => v + subAsm.vel[k] * 0.05); }
  check(Math.abs(subAsm.pos[1] - (SEA + 1)) < 0.2 && shots.length > 0, "it comes up and fires once it is on the surface");
  // harm: only depth charges reach a submerged hull
  const target = {controller: {hp: 90, dying: false, submerged: true, startDying() { this.dying = true; }}};
  hurtShip(target, 50); check(target.controller.hp === 90, "shells and bullets do nothing to a submerged submarine");
  hurtShip(target, 50, true); check(target.controller.hp === 40, "a depth charge harms it");
  target.controller.submerged = false; hurtShip(target, 10); check(target.controller.hp === 30, "a surfaced submarine takes shell harm");
  // the charge: falls, sinks, goes off near a hostile hull, not near a friend; a bomb into the sea becomes one
  const hits = [], enemy = {kind: "warship", pos: [0, SEA - 4, 0], controller: {team: "enemy", dying: false, submerged: true, hp: 90, startDying() {}}};
  const friend = {kind: "warship", pos: [3, SEA - 4, 0], controller: {team: "ally", dying: false, submerged: false, hp: 90, startDying() {}}};
  const dgame = {sound() {}, particles: {burst: () => hits.push("splash")}, world: sea, assemblies: {list: [enemy, friend]}};
  const dc = new DepthCharges(dgame), dropper = {controller: {team: "ally"}};
  dc.add([0, SEA + 10, 0], [0, 0, 0], dropper);
  for (let i = 0; i < 200 && dc.list.length; i++) dc.update(0.05);
  check(dc.list.length === 0 && enemy.controller.hp < 90 && friend.controller.hp === 90, "a depth charge sinks, goes off near the hostile submarine and spares the friend (hp " + enemy.controller.hp.toFixed(1) + ")");
  const far = {...enemy, pos: [60, SEA - 4, 0], controller: {...enemy.controller, hp: 90}};
  dgame.assemblies.list = [far]; dc.add([0, SEA + 10, 0], [0, 0, 0], dropper);
  for (let i = 0; i < 200 && dc.list.length; i++) dc.update(0.05);
  check(far.controller.hp === 90 && dc.list.length === 0, "a charge that goes off at its fuse far from any hull harms nothing");
  const bg = {...dgame, fleet: {depth: dc}, rayShot: () => null, explode() {}, world: sea}, bombs = new Bombs(bg);
  bombs.list.push({pos: [0, SEA + 0.5, 0], vel: [10, -20, 0], by: dropper, age: 1});
  bombs.update(0.05);
  check(bombs.list.length === 0 && dc.list.length === 1, "a bomb that falls into the sea becomes a depth charge");
  // the brain: a hunter dives where the water is deep and a destroyer drops charges over a submarine
  check(canDive(sea, 0, 0) && !canDive({getBlock: (x, y) => y > SEA - 5 && y <= SEA ? ID.water_8 : 0}, 0, 0), "canDive: deep water needed under the hull (" + DIVE_WATER + " blocks)");
  const ships = [];
  const bgame = {assemblies: {helm: null}, world: sea, player: {body: {x: 500, y: 40, z: 500, h: 1.8}, mode: "creative"}, fleet: {ships: () => ships, planes: () => []}};
  const hunterAsm = {pos: [0, SEA + 1, 0], manager: {g: bgame}, toWorld: p => p};
  const hc = new ShipController({type: "submarine", yaw: 0, team: "enemy"}), hb = new ShipBrain({role: "hunter", anchor: [0, SEA, 0]});
  hc.brain = hb; ships.push({...hunterAsm, controller: hc});
  hb.think(1, hunterAsm, hc);
  check(hc.submerged, "a hunter with no foe runs submerged");
  const dasm = {pos: [0, SEA + 1, 30], manager: {g: bgame}, toWorld: p => p}, dcN = new ShipController({type: "destroyer", yaw: 0, team: "ally"}), db = new ShipBrain({role: "guard", anchor: [0, SEA, 30]});
  dcN.brain = db; ships.push({...dasm, controller: dcN});
  const hunterAsm2 = ships[0]; hunterAsm2.pos = [0, SEA - 4, 0];
  db.think(1, dasm, dcN);
  check(dcN.keys.drop === 0 && dcN.keys.throttle === 1, "a destroyer that hears a submarine turns on it and steams up");
  dasm.pos = [0, SEA + 1, 10]; db.clock = 0; db.think(1, dasm, dcN);
  check(dcN.keys.drop === 1, "and drops a charge once it is over it");
  const snap = missionSnapshot("hunt", {down: 1, total: 2}, 6);
  check(snap.progress === "1 of 2 submarines down" && AIR_MISSIONS.hunt.subs === 2, "missionSnapshot: hunt");
  check(pilotHint === pilotHint && new ShipController({type: "destroyer"}).hint.includes("depth charges") && !new ShipController({type: "landing_craft"}).hint.includes("depth"), "the helm's hint tells of depth charges");
}

// ---------- deck traffic ----------
check(inRange([14, 34], 0) === 14 && inRange([14, 34], 0.5) === 24 && inRange([14, 34], 1) === 34, "inRange");
check(nextPost(CREW_POSTS, 0) === CREW_POSTS[1] && nextPost(CREW_POSTS, CREW_POSTS.length - 1) === CREW_POSTS[0], "nextPost: the beat of each post leads to the next, the last to the first");
check(CREW_POSTS.every((c, i) => Math.hypot(c.u - nextPost(CREW_POSTS, i).u, c.v - nextPost(CREW_POSTS, i).v) < 90), "every beat is a walk on the deck, not a hike (" + CREW_POSTS.length + " posts)");

console.log(failures ? `\n${failures} FAILED` : "\nall ok");
process.exit(failures ? 1 : 0);
