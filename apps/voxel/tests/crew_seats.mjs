// The crews you can see (vehicles/seats.js, seatdata.js, owner msg 295: "Why is the tank operating itself and shooting at me? There's no gnome inside of it."):
// every machine that somebody drives or flies has seats with a visible gnome in each held seat, hands on the controls, head turning to targets; a parked, wrecked or player-driven machine shows nobody
// and does nothing by itself; the crew jumps out of a beaten vehicle and a falling plane.
// Usage: node apps/voxel/tests/crew_seats.mjs   (exit code 1 when a check fails)
import * as THREE from "three";
import {SEATS, mechSeats, turretSeat, NECK_TURN} from "../src/game/vehicles/seatdata.js";
import {GRIPS, crewCount, lookTarget, seatLook, headYawTo, crewKind, seatFigure, addSeats, ejectCrew, wrap} from "../src/game/vehicles/seats.js";
import {VEHICLES} from "../src/game/vehicles/models.js";
import {buildVehicle} from "../src/game/vehicles/drive.js";
import {PLANES} from "../src/game/fleet/plane.js";
import {SHIPS} from "../src/game/fleet/ship.js";
import {PlaneBrain} from "../src/game/fleet/ai.js";

let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };

/* ---------- the data: every machine has seats ---------- */
const machines = [...Object.keys(VEHICLES), ...Object.keys(PLANES), ...Object.keys(SHIPS), "car", "airship", "balloon"];
check("every vehicle, plane, ship and the street car, airship and balloon has seats", machines.every(k => SEATS[k]?.length >= 1), machines.filter(k => !SEATS[k]).join(" "));
check("every crewed fighting machine has a driver or pilot first", Object.keys({...VEHICLES, ...PLANES, ...SHIPS}).every(k => ["driver", "pilot", "helmsman"].includes(SEATS[k][0].role)));
const seatOk = s => s.at.length === 3 && s.at.every(Number.isFinite) && ["sit", "stand"].includes(s.pose) && s.grip in GRIPS && (s.pose === "stand" || s.seat !== undefined);
check("every seat has a point, a pose, a grip and (a sitter) a cushion height", machines.every(k => SEATS[k].every(seatOk)));
check("armed machines have a gunner seat", ["tank", "jeep", "helicopter", "blimp", "gunboat", "destroyer", "mech1", "mech2", "mech3"].every(k => SEATS[k].some(s => s.role === "gunner")));
check("a tank gunner stands in the turret's hatch, the hatch is in the spec", SEATS.tank[1].on === "turret" && VEHICLES.tank.turret.hatch.half.length === 2);
check("walkers get a hatch of their own and a gunner in it", [1, 2, 3].every(t => mechSeats(t)[1].on === "turret" && VEHICLES[`mech${t}`].turret.hatch.at.length === 2));
check("the gunner's feet stand inside the turret (under the rim top) and the head comes out over it", (t => { const s = turretSeat(t); return s.at[1] < t.body[1] && s.at[1] + 0.85 > t.body[1]; })(VEHICLES.tank.turret));

/* ---------- pure helpers ---------- */
check("crewCount: crew, brain, wreck, nobody", crewCount({crew: {size: 2}}, 2) === 2 && crewCount({crew: {size: 3}}, 2) === 2 && crewCount({brain: {}}, 2) === 2 && crewCount({brain: {}, dying: true}, 2) === 0 && crewCount({crew: {size: 2}, wrecked: true}, 2) === 0 && crewCount({}, 2) === 0 && crewCount({brain: {}, crewGone: true}, 2) === 0);
check("lookTarget: an alert crew aims, a pilot hunts, else nothing", lookTarget({crew: {alert: 2, target: [1, 2, 3]}}).join() === "1,2,3" && lookTarget({crew: {alert: 0, target: [1, 2, 3]}}) === null && lookTarget({brain: {target: {pos: [4, 5, 6]}}}).join() === "4,5,6" && lookTarget({}) === null);
check("seatLook: team colours differ per seat, the crew's own looks win", seatLook("enemy", 3, 0).tunic !== seatLook("ally", 3, 0).tunic && seatLook("enemy", 0, 0, [{hat: "#000"}]).hat === "#000");
check("headYawTo: ahead 0, left positive, held inside the neck's turn", headYawTo([0, 0, 0], [0, 0, -9], 0) === 0 && Math.abs(headYawTo([0, 0, 0], [-9, 0, 0], 0) - NECK_TURN) < 1e-9 && Math.abs(headYawTo([0, 0, 0], [0, 0, 9], 0)) === NECK_TURN && Math.abs(headYawTo([0, 0, 0], [-9, 0, 0], Math.PI / 2)) < 1e-9);
check("crewKind", crewKind("enemy") === "bandit_rifleman" && crewKind("ally") === "marine" && crewKind("player") === "gnome");
check("wrap", Math.abs(wrap(4) - (4 - 2 * Math.PI)) < 1e-9);

/* ---------- a figure: two meshes, hands in front of the body, sitting low ---------- */
const lit = new THREE.MeshBasicMaterial({vertexColors: true});
const handZ = (fig, name) => 0;
void handZ;
for (const [kind, seat] of [["tank driver", SEATS.tank[0]], ["jeep driver", SEATS.jeep[0]], ["pilot", SEATS.fighter[0]], ["helicopter gunner", SEATS.helicopter[1]]]) {
  const fig = seatFigure(seat, seatLook("enemy", 1, 0), lit), meshes = [];
  fig.group.traverse(o => { if (o.isMesh) meshes.push(o); });
  check(`${kind}: one body mesh and one head mesh (two draw calls)`, meshes.length === 2 && fig.head.children.length === 1);
  fig.group.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(fig.group);
  check(`${kind}: the figure sits at its seat and has the size of a gnome`, box.min.y >= seat.at[1] - 0.05 && box.max.y - box.min.y > 0.9 && box.max.y - box.min.y < 2.3, `${(box.max.y - box.min.y).toFixed(2)} tall`);
}
{ // hands forward: the figure with a "wheel" grip reaches farther toward -z than the same figure with arms hanging
  const reach = grip => { const f = seatFigure({...SEATS.tank[0], grip}, {}, lit); f.group.rotation.y = 0; f.group.position.set(0, 0, 0); return new THREE.Box3().setFromObject(f.group).min.z; };
  check("a gripping figure reaches forward (arms out toward the controls)", reach("wheel") < reach("lap") - 0.05 || reach("wheel") < -0.3, `${reach("wheel").toFixed(2)} vs ${reach("lap").toFixed(2)}`);
}
{ // the head turns about the neck: rotating the pivot moves the head's mesh but not the body
  const fig = seatFigure(SEATS.tank[0], {}, lit);
  const headBox = () => new THREE.Box3().setFromObject(fig.head).getCenter(new THREE.Vector3());
  fig.group.updateMatrixWorld(true); const before = headBox().x;
  fig.head.rotation.y = 1; fig.group.updateMatrixWorld(true);
  check("the head is a pivot at the neck (turning it keeps it above the body)", Math.abs(headBox().x - before) < 0.15);
}

/* ---------- crews appear in held seats only ---------- */
/** A machine stand-in: the pieces addSeats touches. */
function machine(kind, controller, helm = false) {
  const parts = [], g = {assemblies: {helm: null}, finds: {people: {lightAt: () => 0.8}}, mobs: {list: [], spawn: (k, x, y, z) => { const m = {kind: k, body: {x, y, z, vx: 0, vy: 0, vz: 0}, health: 10}; g.mobs.list.push(m); return m; }}, damageMob: () => {}};
  const asm = {kind, controller, parts, time: 0, vel: [0, 0, 0], pos: [0, 0, 0], manager: {g}, addPart: (o, update) => parts.push({object: o, update}), toWorld: p => [...p], dirToWorld: d => [...d]};
  if (helm) g.assemblies.helm = asm;
  return {asm, g, step: (dt = 0.05) => parts.forEach(p => p.update(dt, asm)), holder: () => parts[0].object};
}
const shownCount = m => m.asm.seatState.figs?.filter(f => f.group.visible).length ?? 0;
{
  const empty = machine("jeep", {yaw: 0}); addSeats(empty.asm, "jeep"); empty.step();
  check("a parked jeep shows nobody and builds nothing", shownCount(empty) === 0 && empty.asm.seatState.figs === null);
  const crewed = machine("jeep", {yaw: 0, crew: {size: 2, alert: 0, target: [0, 0, 0]}}); addSeats(crewed.asm, "jeep"); crewed.step();
  check("an enemy-crewed jeep shows two figures", shownCount(crewed) === 2 && crewed.asm.controller.crewShown === 2);
  crewed.asm.controller.crew = {size: 1, alert: 0, target: [0, 0, 0]}; crewed.step();
  check("with one crew member only the driver shows", shownCount(crewed) === 1);
  crewed.asm.controller.crew = null; crewed.step();
  check("when the crew is gone the figures go", shownCount(crewed) === 0);
  const mine = machine("jeep", {yaw: 0, crew: {size: 2}}, true); addSeats(mine.asm, "jeep"); mine.step();
  check("the vehicle you drive shows no figures", shownCount(mine) === 0);
  const pilot = machine("fighter", {yaw: 0, brain: {}}); addSeats(pilot.asm, "fighter"); pilot.step();
  check("an AI-flown fighter shows its pilot", shownCount(pilot) === 1);
  pilot.asm.controller.dying = true; pilot.step();
  check("a falling plane shows no pilot (he bailed out)", shownCount(pilot) === 0);
  const sub = machine("submarine", {yaw: 0, brain: {}, submerged: false}); addSeats(sub.asm, "submarine"); sub.step();
  check("a surfaced submarine shows its helmsman and its deck gunner", shownCount(sub) === 2);
  sub.asm.controller.submerged = true; sub.step();
  check("a diving submarine takes its deck gunner below", shownCount(sub) === 1);
  const heli = machine("helicopter", {yaw: 0, brain: {target: {pos: [-30, 0, 0]}}}); addSeats(heli.asm, "helicopter"); heli.step(1); heli.step(1);
  const pilotHead = heli.asm.seatState.figs[0].head.rotation.y;
  check("the crew's heads turn to the target", pilotHead > 0.5, `pilot head ${pilotHead.toFixed(2)} rad`);
}

/* ---------- the real vehicles: every kind builds its crew and the tank has its hatch ---------- */
{
  const game = {renderer: {opaqueMaterial: new THREE.MeshBasicMaterial()}, playTime: 0, assemblies: {helm: null}, finds: {people: {lightAt: () => 1}}, world: {getBlock: () => 0}};
  for (const kind of Object.keys(VEHICLES)) {
    const asm = buildVehicle(game, {kind, centre: [0, 5, 0], state: {crew: {kind: "bandit_rifleman", size: 2}}});
    asm.manager = {g: game, world: game.world};
    asm.parts.forEach(p => p.update(0.05, asm));
    const seats = asm.seatState, visible = seats.figs.filter(f => f.group.visible).length;
    check(`${kind}: an enemy-crewed one shows ${seats.seats.length >= 2 ? 2 : seats.seats.length} figures`, visible === Math.min(2, seats.seats.length) && asm.controller.crewShown === visible, `${visible} shown`);
    if (VEHICLES[kind].turret) check(`${kind}: the gunner is parented to the turret, the lid is open while he stands`, seats.figs[1].group.parent === asm.controller.turretPivot && asm.controller.hatchLid !== undefined);
    const bare = buildVehicle(game, {kind, centre: [0, 5, 0]});
    bare.manager = {g: game, world: game.world};
    bare.parts.forEach(p => p.update(0.05, bare));
    check(`${kind}: an empty one shows nobody`, bare.seatState.figs === null);
  }
}

/* ---------- an empty vehicle does nothing by itself ---------- */
{
  const game = {renderer: {opaqueMaterial: new THREE.MeshBasicMaterial()}, playTime: 0, assemblies: {helm: null}, finds: {people: {lightAt: () => 1}}, sound() {}, particles: {add() {}, burst() {}}, say() {},
    world: {getBlock: (x, y) => (y < 5 ? 1 : 0), terrain: {}, raycast: () => null}, player: {body: {x: 0, y: 5, z: -20}, dead: false}, projectiles: {fire() { fired++; }}};
  let fired = 0;
  const asm = buildVehicle(game, {kind: "tank", centre: [0.5, 5, 0.5]}); asm.manager = {g: game, world: game.world};
  const c = asm.controller, start = [...c.centre];
  for (let i = 0; i < 100; i++) asm.controller.update(0.05, asm);
  check("an empty tank sits still: no throttle, no shell, no turret turning, no machine gun", c.speed === 0 && !c.fire && !c.mgFire && c.keys.fwd === 0 && c.keys.turn === 0 && c.centre.join() === start.join() && fired === 0 && c.turretYaw === c.yaw);
  const planeBrainless = {brain: null}; check("a plane without a brain has nothing flying it", crewCount(planeBrainless, 1) === 0);
  check("a brain gives a plane its crew only while the pilot is aboard", crewCount({brain: new PlaneBrain({role: "raider", anchor: [0, 0, 0]})}, 1) === 1 && crewCount({brain: {}, crewGone: true}, 1) === 0);
}

/* ---------- the crew jumps out ---------- */
{
  const m = machine("tank", {yaw: 0, crew: {size: 2}, crewShown: 2, turretPivot: new THREE.Group()}); addSeats(m.asm, "tank"); m.asm.vel = [0, 0, -5];
  const out = ejectCrew(m.asm, m.g, {kind: "bandit_rifleman", count: 2});
  check("ejectCrew spawns one creature per seat, up and out, keeping some of the speed", out.length === 2 && out.every(o => o.body.vy >= 5) && out.every(o => o.body.vz < 0 || Math.abs(o.body.vx) > 1) && m.asm.controller.crewGone === true);
  m.asm.controller.crew = {size: 2}; m.step();
  check("after the crew left, nobody shows (even if a crew object lingers)", shownCount(m) === 0);
}

console.log(failed ? `${failed} check(s) FAILED` : "all checks passed");
process.exit(failed ? 1 : 0);
