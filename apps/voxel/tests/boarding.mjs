// Boarding a boat or a sled (owner msg 290: "I don't get in the boats"): reeds, grass and flowers on a shore have no collision box and must not hide a boat
// from the crosshair, while a solid block in the line of sight still does. Real input in a browser found it: a tuft of long grass between the player and the
// boat took the click (and the hint) from the boat.
// Run: node tests/boarding.mjs     Exit code 1 when a check fails.
globalThis.self = {postMessage() {}};
globalThis.Worker = class { constructor() { this.onmessage = null; } addEventListener() {} postMessage() {} terminate() {} };
const {World} = await import("../src/game/world.js");
const {ID} = await import("../src/game/blocks.js");
const {Boats} = await import("../src/game/boats/index.js");
const {Sleds} = await import("../src/game/sleds/index.js");

let failed = 0;
const check = (name, ok, info = "") => { console.log(ok ? "ok  " : "FAIL", name, info); if (!ok) failed++; };

/** A world of air with the given cells filled: `cells` maps "x,y,z" to a block id. */
const worldOf = cells => Object.assign(Object.create(World.prototype), {minY: 0, getBlock: (x, y, z) => cells[`${x},${y},${z}`] ?? 0});
const EYE = [0.5, 1.6, 0.5], DIR = [1, 0, 0];

check("firstSolidT: nothing in the way is Infinity", worldOf({}).firstSolidT(EYE, DIR, 5) === Infinity);
check("firstSolidT: long grass is passed", worldOf({"2,1,0": ID.grass_tall}).firstSolidT(EYE, DIR, 5) === Infinity);
check("firstSolidT: two plants in a row are both passed", worldOf({"2,1,0": ID.grass_tall, "3,1,0": ID.grass_tall}).firstSolidT(EYE, DIR, 5) === Infinity);
const wall = worldOf({"2,1,0": ID.grass_tall, "4,1,0": ID.oak_planks}).firstSolidT(EYE, DIR, 6);
check("firstSolidT: a plank wall behind the grass is found at its face", Math.abs(wall - 3.5) < 1e-6, `${wall}`);
check("firstSolidT: a wall past the range is not seen", worldOf({"4,1,0": ID.oak_planks}).firstSolidT(EYE, DIR, 3) === Infinity);

/** The manager `aim` reads: a list of hulls at known places and a world. A boat 4 blocks east of the eye, its water surface at y 1.2. */
const BOAT = {state: {x: 4.5, z: 0.5, yaw: 0}, y: 1.2};
const boats = world => Object.assign(Object.create(Boats.prototype), {list: [BOAT], g: {world}});
check("a boat in the open is aimed at", boats(worldOf({})).aim(EYE, DIR) !== null);
check("a boat behind long grass is aimed at", boats(worldOf({"2,1,0": ID.grass_tall})).aim(EYE, DIR) !== null);
check("a boat behind reeds and a flower is aimed at", boats(worldOf({"2,1,0": ID.grass_tall, "3,1,0": ID.grass_tall})).aim(EYE, DIR) !== null);
check("a boat behind a plank wall is not aimed at", boats(worldOf({"2,1,0": ID.oak_planks})).aim(EYE, DIR) === null);
check("a boat past the reach is not aimed at", boats(worldOf({})).aim([-5, 1.6, 0.5], DIR) === null);

const SLED = {state: {x: 4.5, z: 0.5, yaw: 0}, y: 1.2, shape: {length: 2.2, width: 1, height: 0.5}};
const sleds = world => Object.assign(Object.create(Sleds.prototype), {list: [SLED], g: {world}});
const sledAim = world => { try { return sleds(world).aim(EYE, DIR); } catch (e) { return e; } };
check("a sled in the open is aimed at", sledAim(worldOf({})) !== null && !(sledAim(worldOf({})) instanceof Error), String(sledAim(worldOf({}))));
check("a sled behind long grass is aimed at", sledAim(worldOf({"2,1,0": ID.grass_tall}))?.sled === SLED);
check("a sled behind a plank wall is not aimed at", sledAim(worldOf({"2,1,0": ID.oak_planks})) === null);

console.log(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
