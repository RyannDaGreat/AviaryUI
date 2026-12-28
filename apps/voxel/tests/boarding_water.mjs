// Boarding a boat from anywhere (owner msg 295: "I went into the boat and I am under the water in the boat ... When I was above the boat and I went into the boat, I stayed above.
// When I was swimming under the boat and I climbed in, I'm out of the boat"). The seat is computed from the boat's pose (boats/seat.js), the same from above, beside and under the
// water, and the pinned player sits upright with the eye above the water: a swimmer boards lying flat (eye 0.4 over the feet) and that used to keep the eye at the surface or under it.
// Run: node tests/boarding_water.mjs     Exit code 1 when a check fails.
globalThis.self = {postMessage() {}};
globalThis.Worker = class { constructor() { this.onmessage = null; } addEventListener() {} postMessage() {} terminate() {} };
const THREE = await import("three");
const {World} = await import("../src/game/world.js");
const {Boats, rayHull} = await import("../src/game/boats/index.js");
const {Boat} = await import("../src/game/boats/boat.js");
const {hullPoint, seatWorld, riderBody, SEAT_EYE, SEAT_LOCAL} = await import("../src/game/boats/seat.js");
const {Player, PLAYER} = await import("../src/game/player.js");
const {SWIM} = await import("../src/game/swim.js");
const {installMobShading} = await import("../src/game/shaders/mob.js");
installMobShading({}, {Q: 1, LCOUNT: 1, SHADOWS: 0});

let failed = 0;
const check = (name, ok, info = "") => { console.log(ok ? "ok  " : "FAIL", name, info); if (!ok) failed++; };
const near = (a, b, eps = 1e-6) => a.every((v, i) => Math.abs(v - b[i]) < eps);

// the pure seat function against the real model: the same point for any pose
const POSES = [
  {x: 3, y: 62, z: -4, yaw: 0, pitch: 0, roll: 0}, {x: -10.5, y: 7.2, z: 33, yaw: 1.1, pitch: 0.1, roll: -0.07}, {x: 0, y: 0, z: 0, yaw: -2.5, pitch: -0.2, roll: 0.15}, {x: 1, y: 2, z: 3, yaw: 3.0, pitch: 0.3, roll: 0.3},
];
const boat = new Boat({x: 0, z: 0});
for (const pose of POSES) {
  const {group, seat} = boat.part;
  boat.state.x = pose.x; boat.state.z = pose.z; boat.state.yaw = pose.yaw; boat.y = pose.y; boat.pitch = pose.pitch; boat.roll = pose.roll;
  boat.placeModel(0, {left: 0, right: 0}, 1, 0); // the game's own placement
  group.updateMatrixWorld(true);
  const model = seat.getWorldPosition(new THREE.Vector3()).toArray();
  check(`seatWorld matches the model at yaw ${pose.yaw}`, near(seatWorld(pose), model), `${seatWorld(pose)} vs ${model}`);
}
check("the model's seat is at SEAT_LOCAL", near(boat.part.seat.position.toArray(), SEAT_LOCAL));
check("level, facing -z: the seat is 0.25 toward the stern, above the water", near(seatWorld({x: 10, y: 5, z: 20, yaw: 0}), [10, 5 + SEAT_LOCAL[1], 20.25]));
check("hullPoint: a quarter yaw turns the stern to +x", near(hullPoint({x: 0, y: 0, z: 0, yaw: Math.PI / 2}, [0, 0, 1]), [1, 0, 0]));
check("hullPoint: a quarter roll turns the left side up", near(hullPoint({x: 0, y: 0, z: 0, yaw: 0, roll: Math.PI / 2}, [-1, 0, 0]), [0, 1, 0]));
check("hullPoint: bow up (pitch) lifts the bow", hullPoint({x: 0, y: 0, z: 0, yaw: 0, pitch: 0.2}, [0, 0, -1])[1] > 0);

// the player: boards from above (standing), beside (treading water) and under (swimming flat, deep) and ends in the same place with the eye above the water
const WATER = 62, standing = () => Object.assign(Object.create(Player.prototype), {
  body: {x: 0, y: WATER + 1, z: 4, h: PLAYER.height, vx: 0, vy: 0, vz: 0}, eyeHeight: PLAYER.eye, flipBlend: 0, swimming: false, swimPhase: 0, seat: null, locked: null, yaw: 0, pitch: 0,
});
const flat = (y, z) => Object.assign(standing(), {swimming: true, swimPhase: 0.25, eyeHeight: SWIM.eye, body: {x: 0.3, y, z, h: SWIM.height, vx: 1, vy: 2, vz: 0}});
const arrivals = {above: standing(), beside: flat(WATER - 0.4, 2), under: flat(WATER - 3, 0.5), "under, deep": flat(WATER - 4, -1)};
const seated = {};
for (const [name, p] of Object.entries(arrivals)) {
  const b = new Boat({x: 0, z: 0, y: WATER}), boats = Object.assign(Object.create(Boats.prototype), {g: {player: p, say() {}, sound() {}}});
  boats.board(b);
  p.step(1 / 60, {getBlock: () => 0, minY: 0}, {isDown: () => false, wasPressed: () => false}, {emit() {}}); // a frame while pinned
  const eyeOverWater = p.eye[1] - WATER;
  seated[name] = [p.body.x, p.body.y, p.body.z, p.eyeHeight, p.body.h];
  check(`${name}: riding, pinned`, boats.riding === b && p.locked !== null && !p.swimming);
  check(`${name}: the eye sits ${SEAT_EYE} over the seat top, above the water`, Math.abs(eyeOverWater - (SEAT_LOCAL[1] + SEAT_EYE)) < 1e-6 && eyeOverWater > 1, `eye ${eyeOverWater.toFixed(3)} over the water`);
}
check("the seated place is the same whatever the player did before", Object.values(seated).every(v => near(v, seated.above)), JSON.stringify(seated));
const body = riderBody({x: 0, y: WATER, z: 0, yaw: 0}, PLAYER.eye);
check("riderBody puts the eye SEAT_EYE over the seat", Math.abs(body.y + PLAYER.eye - (WATER + SEAT_LOCAL[1] + SEAT_EYE)) < 1e-9);

// the aim: the hull can be targeted from under the water, from above and from beside
const at = {x: 0, z: 0, yaw: 0}, dirTo = (from, to) => { const d = to.map((v, i) => v - from[i]), n = Math.hypot(...d); return d.map(v => v / n); };
const MIDDLE = [0, WATER + 0.1, 0];
const world = Object.assign(Object.create(World.prototype), {minY: 0, getBlock: () => 0});
const boatsAim = Object.assign(Object.create(Boats.prototype), {list: [new Boat({x: 0, z: 0, y: WATER})], g: {world}});
for (const [name, eye] of [["from above", [0, WATER + 3, 1.5]], ["from beside", [3, WATER + 1, 0]], ["from straight under", [0, WATER - 3, 0]], ["from under at an angle", [2, WATER - 2.5, 3]], ["from deep under, in reach", [0.5, WATER - 4, 0.5]]]) {
  const dir = dirTo(eye, MIDDLE);
  check(`rayHull ${name}`, rayHull(eye, dir, at, WATER) !== null);
  check(`aim ${name}`, boatsAim.aim(eye, dir) !== null);
}
check("aim: a ray past the hull from under misses", boatsAim.aim([6, WATER - 3, 0], [0, 1, 0]) === null);

console.log(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
