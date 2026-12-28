/**
 * The convoy of Dustroad Convoy (route.js "convoy", step kind `escort`): three Vanguard supply trucks that drive east along the road while it is clear. A truck is a creature (`fr_truck`,
 * not hostile, never despawned while the mission runs). It halts at the line `convoy.stopAt` (a distance before the nearest enemy post ahead that is still up, or when you are too far
 * behind it) and drives on when the way is open, so the player clears the ambushes and the trucks follow. Enemy soldiers shoot trucks like any Vanguard unit (soldiers.js).
 * The Convoy object spawns the trucks, keeps `stopAt` up to date and reports how many live and how far the lead has come; the runtime (steps3.js) reads it.
 */
import {blk} from "../enemies/kit.js";
import {entry, steer, drive, heading} from "../bestiary/kit.js";
import {ALLY_ROWS, kindOf} from "./loadouts.js";
import {centreZ} from "./route.js";
import {CONVOY} from "./act3.js";
import {ARMOUR_KNOCK} from "./machines.js";

const ROW = ALLY_ROWS.find(r => r.id === "truck");
export const TRUCK_KIND = kindOf(ROW);
/** A truck halts this many blocks before an enemy post ahead, and when the player is farther than WAIT_FOR blocks from it. Seconds between looks at the road ahead. */
const HOLD_BEFORE = 70, WAIT_FOR = 55, LOOK_EVERY = 0.5;
/** A post this many blocks or less from the road's middle can shoot at the trucks and so holds them (the gate walls' towers stand 40 to 52 blocks to the side: none counts). */
const THREAT_SIDE = 30;
/** The trucks park this many blocks past the depot's gate line (world x: the depot's local x plus the origin), however open the road ahead is. */
const PARK_PAST = 6;
/** The road ahead is aimed at this many blocks in front of the truck, so it follows the road's bends. */
const LOOK_AHEAD = 12;
const SOUNDS = {hurt: "foe_hurt", die: "foe_die"};
/** Enemy fire hurts a truck this many times as much as the same shot would hurt the player (a truck has 160 health against the player's 20: soldiers.js `aimedAt`). */
const TRUCK_HURT_SCALE = 2;

/** Module state read by every truck's brain: the world x it must not pass, and where the Front's local (0, 0) lies in the world [x, z]. Set by Convoy. */
export const convoy = {stopAt: -Infinity, origin: [0, 0]};

/** Pure function. The parts of the truck: a cab with a windscreen, a canvas covered bed, a flat chassis, six wheels and a red cross band on the bed. Faces -z (the creature turns to its heading). */
const truckParts = () => [
  blk("chassis", "root", [2.4, 0.5, 5.8], [0, 0.85, 0], "#3a3e30"),
  blk("cab", "chassis", [2.3, 1.4, 1.7], [0, 0.95, -2.0], "#5a6244"), blk("glass", "cab", [2.0, 0.55, 0.1], [0, 0.2, -0.88], "#9ab8c8"),
  blk("bed", "chassis", [2.4, 1.7, 3.5], [0, 1.1, 0.9], "#6a7250"), blk("canvas", "bed", [2.2, 0.3, 3.4], [0, 1.0, 0], "#7a7e5c"), blk("band", "bed", [2.42, 0.4, 1.0], [0, 0.1, 0], "#e8e8e0"),
  ...[-2.0, 0, 2.0].flatMap((z, i) => [blk(`wheelL${i}`, "root", [0.5, 0.9, 0.9], [-1.25, 0.45, z], "#1e1e20"), blk(`wheelR${i}`, "root", [0.5, 0.9, 0.9], [1.25, 0.45, z], "#1e1e20")]),
  blk("lamp", "chassis", [0.5, 0.2, 0.1], [0, 0.1, -2.95], "#ffe8a0", {glow: true}),
];

/** Query. Whether a truck should drive now: the player is near, the line ahead is open. @param {{body: object}} m @param {number} playerDist */
export const shouldDrive = (x, playerDist) => playerDist < WAIT_FOR && x < convoy.stopAt;

const truck = entry(TRUCK_KIND, {
  def: {name: ROW.name, note: ROW.note, size: [2.6, 2.4], health: ROW.health, speed: ROW.speed, cap: 6, danger: 0, hostile: false, leash: 0, weight: ARMOUR_KNOCK * 2, keepNear: 400, hurtScale: TRUCK_HURT_SCALE, blood: [0.4, 0.4, 0.4], drops: [["medkit", 1, 1, 0.5]], snd: SOUNDS},
  model: truckParts,
  ai(a) {
    const {m, dist} = a, b = m.body;
    m.mission = true; // mobs.js: a mission's creature stays until the mission ends
    const gx = b.x + LOOK_AHEAD, gz = centreZ(gx - convoy.origin[0]) + convoy.origin[1], go = shouldDrive(b.x, dist);
    steer(a, heading(gx - b.x, gz - b.z), go ? ROW.speed : 0);
    a.m.state = go ? "walk" : "idle";
    return drive(a);
  },
  anim(m, {set}) {
    const roll = m.state === "walk" ? m.age * 6 : 0;
    for (let i = 0; i < 3; i++) { set(`wheelL${i}`, roll, 0, 0); set(`wheelR${i}`, roll, 0, 0); }
  },
});

export const ALLY_ENTRIES = {[TRUCK_KIND]: truck};

/**
 * Pure function. The world position {x, y, z} of the post a spawn key names ("kind:x,y,z").
 * @example postAt("fr_trooper:1234,45,-67") // {x: 1234, y: 45, z: -67}
 */
export const postAt = key => { const [x, y, z] = key.split(":")[1].split(",").map(Number); return {x, y, z}; };

/**
 * Pure function. The world x of the soldier posts in a list of spawn keys ("fr_trooper:1234,45,67": kind, then the rounded x, y, z of the post), sorted.
 * @example postXs(["fr_trooper:1234,45,67", "fr_sniper:1200,44,3"]) // [1200, 1234]
 */
export const postXs = keys => keys.map(k => postAt(k).x).sort((p, q) => p - q);

/**
 * Pure function. The line a convoy must not pass: HOLD_BEFORE blocks before the first post that is still up and lies ahead of `leadX` (Infinity when none).
 * @param {{x: number, up: boolean}[]} posts - world x of each post and whether it is still held @param {number} leadX
 * @example stopLine([{x: 100, up: false}, {x: 300, up: true}], 120) // 230
 * @example stopLine([{x: 100, up: false}], 50) // Infinity
 */
export const stopLine = (posts, leadX) => {
  let first = Infinity;
  for (const p of posts) if (p.up && p.x > leadX - 4 && p.x < first) first = p.x;
  return first - HOLD_BEFORE;
};

export class Convoy {
  /** @param {object} g - the game @param {{gen: object, origin: number[]}} site @param {(x0: number, x1: number) => string[]} keysOf - the runtime's soldier keys of a stretch @param {(key: string) => boolean} isDown */
  constructor(g, site, keysOf, isDown) {
    this.g = g; this.site = site; this.isDown = isDown; this.clock = 0;
    const [ox, oz] = site.origin; // only the posts that can reach the road hold the trucks (a gate tower far off to the side does not)
    this.keys = keysOf(CONVOY.start, CONVOY.depot).map(k => ({key: k, ...postAt(k)})).filter(p => Math.abs(p.z - oz - centreZ(p.x - ox)) <= THREAT_SIDE);
    convoy.origin = site.origin;
    convoy.stopAt = -Infinity;
  }

  /** Query. The live trucks. */
  trucks() { return this.g.mobs.list.filter(o => o.kind === TRUCK_KIND && !o.removed && o.health > 0); }

  /** Command. Makes the convoy: the trucks in a line along the road, the first one furthest east. Mutates the creature list. @returns {number} how many were made */
  spawn() {
    const {gen, origin} = this.site, mobs = this.g.mobs;
    for (let i = 0; i < CONVOY.trucks; i++) {
      const lx = CONVOY.start - i * CONVOY.gap * 1.5, lz = Math.round(centreZ(lx)), y = gen.groundAt(lx, lz) + 1, x = lx + origin[0] + 0.5, z = lz + origin[1] + 0.5;
      const m = mobs.spawn(TRUCK_KIND, x, y, z, {home: [x, z]});
      m.mission = true;
    }
    return CONVOY.trucks;
  }

  /** Command. One frame: every LOOK_EVERY seconds, moves the stop line to just before the nearest enemy post ahead of the lead truck. @param {number} dt */
  update(dt) {
    this.clock -= dt;
    if (this.clock > 0) return;
    this.clock = LOOK_EVERY;
    const trucks = this.trucks();
    const leadX = trucks.length ? Math.max(...trucks.map(t => t.body.x)) : this.g.player.body.x;
    convoy.stopAt = Math.min(stopLine(this.keys.map(k => ({x: k.x, up: !this.isDown(k.key)})), leadX), CONVOY.depot + this.site.origin[0] + PARK_PAST);
  }

  /** Query. The world x the trucks do not pass (-Infinity before the first look). */
  get stopAt() { return convoy.stopAt; }

  /** Query. How far (local x) the furthest truck has come, or -Infinity with none left. */
  leadX() { const t = this.trucks(); return t.length ? Math.max(...t.map(o => o.body.x)) - this.site.origin[0] : -Infinity; }

  /** Command. Removes every truck (the mission ended or restarts). */
  clear() { for (const t of this.trucks()) this.g.mobs.remove(t); convoy.stopAt = -Infinity; }
}
