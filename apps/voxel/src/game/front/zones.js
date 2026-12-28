/**
 * The zone design of the Front (owner msg 295, R24: "What's the point of riding a car if it doesn't give me any extra defense ... Why should I interact with any of them? Call of Duty is not
 * like this"). Every zone gives a fast car a reason to stop: tire spikes across the road, a checkpoint with a wooden vehicle gate, anti-tank guns in the passes, a shut gate that needs a
 * switch. And a camp with food between missions, about one per act. Plain data and pure functions (pieces.js, draw_zones.js, zones_rt.js, steps and tests read them): no DOM, no three.js.
 *
 * Glossary: spikes = a strip across the whole corridor that bursts the tires of a wheeled vehicle; checkpoint = a wall across the whole corridor with a wooden gate for vehicles and a
 * 2 block gap for people on foot; gate = a plate gate that fills the gap of a gate wall (pieces.js gateWall) until its switch is pressed or it is blown; switch = the lever post in a guarded
 * bunker off the road that opens a gate; pit stop = a rest camp with food and medicine crates; ram = a vehicle breaking a soft block at speed.
 */

/** Spike strips: x of the strip's west edge. The strip is SPIKES_DEPTH blocks deep and as wide as the corridor. */
export const SPIKE_XS = [118, 666, 1634, 4325];
export const SPIKES_DEPTH = 4;

/** Checkpoints: x of the wall. Wall thickness (blocks), height, the vehicle gate's half width (blocks either side of the road's middle) and height, the pedestrian gap (dz of its two cells). */
export const CHECKPOINT_XS = [605, 2262, 5600];
export const CHECKPOINT = {thick: 2, up: 3, gateHalf: 4, gateUp: 4, footGap: [6, 7]};
/** Who guards a checkpoint (the north, south and middle post); the jungle one uses the jungle's own soldiers, so the mission's typical soldier stays on the health curve (tests/front_balance.mjs). */
const GUARDS = {default: ["rifleman", "trooper", "rifleman"], 2262: ["poacher", "poacher", "poacher"]};

/** Anti-tank gun pits: x, dz (blocks off the road's middle) and the escort's kind (mixed so the mission's typical soldier stays on the health curve). */
export const ATGUN_SITES = [{x: 1120, dz: -15, guard: "trooper"}, {x: 1235, dz: 14, guard: "rifleman"}];

/** Shut gates: the gate wall's x (pieces.js gateWall), and where its switch post stands (x, dz) on the player's side of the gate. The gate fills dz -GATE.half..GATE.half, GATE.up blocks over the road. `guards` (optional) are the switch post's three soldiers, as for GUARDS. */
export const GATE = {half: 5, up: 6, thick: 1};
export const GATES = [
  {id: "compound", x: 1340, switchAt: {x: 1306, dz: 34}, name: "the compound gate"},
  {id: "launch", x: 2840, switchAt: {x: 2822, dz: -34}, name: "the silo gate", guards: ["launchguard", "launchguard", "rifleman"]},
  {id: "ironhold", x: 6020, switchAt: {x: 6000, dz: 34}, name: "the outer gate of Ironhold"},
  {id: "lifeline", x: 6490, switchAt: {x: 6470, dz: -34}, name: "the camp gate"},
];

/** Pit stops: x and dz of the camp's middle. One per act, between two missions: the bridge approach, the river camp, the canyon's west bank, the road between the extraction flag and Kestrel Field. */
export const PITSTOPS = [{x: 686, dz: 28}, {x: 2335, dz: 26}, {x: 4275, dz: -28}, {x: 6886, dz: 28}];

/** Ramming: a wheeled vehicle at this speed (blocks per second) or more breaks a soft block in front of it and loses RAM_LOSS of its speed; a tank breaks them at any speed. */
export const RAM_SPEED = 7, RAM_LOSS = 0.4;
/** Soft blocks a ram breaks (block keys). Hull plates, plate gates and brick are hard: they need a blast or the switch. */
export const SOFT_KEYS = ["oak_planks", "sandbag_olive", "sandbag_tan", "razor_wire"];

/** The hull of a vehicle (points, the same for every kind) and what hurts it: an anti-tank shell that lands on it, a ram. A vehicle at 0 hull does not move. */
export const HULL = {max: 100, shell: 38, tankShell: 22, ram: 6};
/** Spikes: the share of its top speed a vehicle with burst tires can reach. */
export const FLAT_SPEED_SHARE = 0.3;
/** Anti-tank gun: a shell that lands within this many blocks of the vehicle's middle hits it. */
export const SHELL_HIT_RADIUS = 4.5;

/**
 * Pure function. The landmark rows the zone design adds to pieces.js LANDMARKS: spikes with a nest behind them, checkpoints with their guards, anti-tank guns, the shut gates with their switch
 * posts and the pit stops. A row is {kind, x, dz, level?, posts}.
 * @example zonePieces().filter(p => p.kind === "spikes").length // 4
 * @example zonePieces().filter(p => p.kind === "gate").length // 4
 */
export function zonePieces() {
  const guard = (dx, dz, id) => [dx, dz, 1, id];
  return [
    ...SPIKE_XS.flatMap(x => [{kind: "spikes", x: x + 2, dz: 0, level: true, posts: []}, {kind: "nest", x: x + 22, dz: 12, posts: [[0, -1, 1, "rifleman"], [0, 1, 1, "trooper"]]}]),
    ...CHECKPOINT_XS.map(x => ({kind: "checkpoint", x, dz: 0, level: true, posts: [guard(4, -9, (GUARDS[x] ?? GUARDS.default)[0]), guard(4, 9, (GUARDS[x] ?? GUARDS.default)[1]), guard(6, 0, (GUARDS[x] ?? GUARDS.default)[2])]})),
    ...ATGUN_SITES.map(({x, dz, guard}) => ({kind: "atgunpit", x, dz, posts: [[0, 0, 1, "atgun"], [-1, dz > 0 ? -4 : 4, 1, guard]]})),
    ...GATES.flatMap(g => [{kind: "gate", x: g.x, dz: 0, level: true, posts: []}, {kind: "switchpost", x: g.switchAt.x, dz: g.switchAt.dz, posts: [[-3, -3, 1, (g.guards ?? GUARDS.default)[0]], [-3, 3, 1, (g.guards ?? GUARDS.default)[1]], [3, 0, 1, (g.guards ?? GUARDS.default)[2]]]}]),
    ...PITSTOPS.map(({x, dz}) => ({kind: "pitstop", x, dz, posts: []})),
  ];
}

/**
 * Pure function. Whether x lies in a spike strip's depth (the strip a vehicle's middle is over).
 * @example onSpikes(119) // true
 * @example onSpikes(130) // false
 */
export const onSpikes = x => SPIKE_XS.some(sx => x >= sx + 2 && x < sx + 2 + SPIKES_DEPTH);

/**
 * Pure function. The next speed limit (blocks per second) of a vehicle: its top speed, cut by burst tires and by hull damage (half speed at the least hull, none at 0).
 * @param {number} top - the vehicle's top speed @param {{hull: number, flat: boolean}} z - its zone state
 * @example maxSpeed(15, {hull: 100, flat: false}) // 15
 * @example maxSpeed(15, {hull: 100, flat: true}) // 4.5
 * @example maxSpeed(15, {hull: 0, flat: false}) // 0
 * @example maxSpeed(10, {hull: 50, flat: false}) // 7.5
 */
export const maxSpeed = (top, z) => (z.hull <= 0 ? 0 : top * (z.flat ? FLAT_SPEED_SHARE : 1) * (0.5 + 0.5 * z.hull / HULL.max));
