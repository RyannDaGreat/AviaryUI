/**
 * The airbase at run time (base_place.js has the layout, base_site.js the ground): the garrison and its crew, the friends' planes after the capture, and the
 * anti-air guns. An enemy garrison holds the base until `/mission capture` (missions.js) shoots it down and clears the crew; then the base is the player's: the same
 * apron slots and posts fill with friendly planes and marines, a biplane tug waits at the head of the runway with a glider hitched behind it, a blimp floats on the south
 * field, and the guns turn on enemy raiders. The garrison is made once per visit (keys in `Fleet.garrison`), as the enemy carrier group's is; `Fleet.captured` is not saved.
 */
import {PLANE_KIND, buildPlane, planeType, hitch} from "./plane.js";
import {MARINE_KIND, randomLookKey} from "./marines.js";
import {sideOf, shoot} from "./combat.js";
import {nearestAnchorage, nextPost} from "./place.js";
import {BASES, APRON_SLOTS, FRIEND_EXTRAS, CREW_POSTS, GUN_POSTS, GUN_HEIGHT, BASE_YAW, toWorld, nearestBase} from "./base_place.js";

/** The base is made when the player is within this many blocks (flat) of its middle (the pad is 100 and the world loads about 150 round the player). */
const BASE_NEAR = 300;
/** A slot counts as taken when a plane is this close (blocks) to it. */
const SLOT_TAKEN = 8;
/** What the garrison's crew is made of (the posts name marines and pilots): the pirates of the bestiary. */
const ENEMY_CREW = {marine: "pirate", pilot: "pirate_gunner"};
/** An anti-air gun fires at a plane within AA_RANGE blocks of the base (the base's pad is 100 wide: the guns cover the approach), once every GUN_EVERY seconds; bullet spread in radians. */
const AA_RANGE = 260, GUN_EVERY = 1, GUN_SPREAD = 0.07;

/**
 * Pure function. The home (a carrier or a base: anything with x, z) nearest to a point.
 * @example nearestHome(-1300, -640).id // "airbase"
 * @example nearestHome(1500, 1300).id // "carrier"
 */
export function nearestHome(x, z) {
  const a = nearestAnchorage(x, z), b = nearestBase(x, z);
  return Math.hypot(b.x - x, b.z - z) < Math.hypot(a.x - x, a.z - z) ? b : a;
}

/**
 * Pure function. The slots a base fills: world position (x, z the plane's middle, y one over the pad), type, and the key of the slot.
 * @param {{id: string, x: number, z: number, L: number}} base
 * @returns {{x: number, y: number, z: number, type: string, key: string}[]}
 * @example baseSlots({id: "b", x: 0, z: 0, L: 40})[0] // {x: -80, y: 41, z: -20, type: "fighter", key: "b/plane/0"}
 */
export const baseSlots = base => APRON_SLOTS.map((s, i) => { const [x, z] = toWorld(base, s.u, s.v); return {x, y: base.L + 1, z, type: s.type, key: `${base.id}/plane/${i}`}; });

/** Command. Makes a plane at a slot: the world there must be loaded. @returns {object|null} the plane assembly, or null when the ground is not loaded */
function makePlane(game, slot, team, name) {
  if (!game.world.getBlock(Math.floor(slot.x), slot.y - 1, Math.floor(slot.z))) return null;
  const asm = buildPlane({x: slot.x - 0.5, y: slot.y, z: slot.z - 0.5, yaw: BASE_YAW, state: {type: slot.type, team}});
  asm.owner = "fleet";
  asm.name = name ?? asm.name;
  asm.netKey = `base/${Math.round(slot.x)},${Math.round(slot.z)}`; // the same plane on every machine online (net/vehicles.js)
  return game.assemblies.add(asm);
}

/** Query. Whether a plane stands within SLOT_TAKEN of a slot. */
const planeAt = (game, slot) => game.assemblies.list.some(a => a.kind === PLANE_KIND && Math.hypot(a.pos[0] - slot.x, a.pos[2] - slot.z) < SLOT_TAKEN);

/** Command. The enemy garrison's planes (once each) or, after the capture, the friends' planes on the apron. @returns {number} made */
function placePlanes(game, base) {
  const fleet = game.fleet, friend = fleet.captured.has(base.id);
  let made = 0;
  for (const slot of baseSlots(base)) {
    if (!friend && fleet.garrison.has(slot.key)) continue;
    if (planeAt(game, slot)) continue;
    const asm = makePlane(game, slot, friend ? "player" : "enemy", friend ? undefined : `Enemy ${planeType(slot.type).name}`);
    if (!asm) continue;
    if (!friend) { asm.mission = true; fleet.garrison.add(slot.key); } // not a raid plane: the raid manager leaves it alone
    made++;
  }
  return made;
}

/** Command. After the capture: the biplane tug with its glider at the head of the runway, and the blimp. @returns {number} made */
function placeExtras(game, base) {
  const fleet = game.fleet;
  if (!fleet.captured.has(base.id)) return 0;
  let made = 0;
  const [tx, tz] = toWorld(base, FRIEND_EXTRAS.tug.u, FRIEND_EXTRAS.tug.v), tug = {x: tx, y: base.L + 1, z: tz, type: "biplane"};
  if (!planeAt(game, tug)) {
    const tugAsm = makePlane(game, tug, "player");
    if (tugAsm) {
      const glider = buildPlane({x: tx, y: base.L + 1, z: tz, yaw: BASE_YAW, state: {type: "glider", team: "player"}});
      glider.owner = "fleet";
      game.assemblies.add(glider);
      hitch(glider, tugAsm);
      made += 2;
    }
  }
  const [bx, bz] = toWorld(base, FRIEND_EXTRAS.blimp.u, FRIEND_EXTRAS.blimp.v), blimp = {x: bx, y: base.L + 1, z: bz, type: "blimp"};
  if (!planeAt(game, blimp) && makePlane(game, blimp, "player")) made++;
  return made;
}

/** Command. The crew of the posts: pirates once (the garrison, kept in `Fleet.baseCrew` for the mission), marines after the capture. @returns {number} made */
function placeCrew(game, base) {
  const fleet = game.fleet, friend = fleet.captured.has(base.id), p = game.player.body, y = base.L + 1;
  let made = 0;
  for (const [i, post] of CREW_POSTS.entries()) {
    const [x, z] = toWorld(base, post.u, post.v), beat = toWorld(base, nextPost(CREW_POSTS, i).u, nextPost(CREW_POSTS, i).v), key = `${base.id}/crew/${post.u},${post.v}`;
    if (Math.hypot(p.x - x, p.z - z) > 100 || !game.world.getBlock(Math.floor(x), y - 1, Math.floor(z))) continue; // the crew is made when the post is near (the marines' keepNear is 130)
    if (friend) {
      if (game.mobs.list.some(m => m.kind === MARINE_KIND && m.home?.[0] === x && m.home?.[1] === z)) continue;
      game.mobs.spawn(MARINE_KIND, x, y, z, {home: [x, z], variant: {hue: randomLookKey(post.kind)}}).beat = beat;
    } else {
      if (fleet.garrison.has(key)) continue;
      fleet.garrison.add(key);
      const pirate = game.mobs.spawn(ENEMY_CREW[post.kind], x, y, z, {home: [x, z]});
      pirate.beat = beat; // an enemy post's crew walks its beat as well (only marines read it: the pirates' own brains ignore it)
      fleet.baseCrew.set(key, pirate);
    }
    made++;
  }
  return made;
}

/**
 * Command. Makes what is missing at the bases near the player: planes, crew and (after the capture) the friends' extras. A slot whose ground is not loaded yet is left for the next look.
 * @param {object} game @returns {number} made
 */
export function placeBase(game) {
  const b = game.player.body;
  return BASES.filter(base => Math.hypot(b.x - base.x, b.z - base.z) < BASE_NEAR).reduce((n, base) => n + placePlanes(game, base) + placeExtras(game, base) + placeCrew(game, base), 0);
}

/** Anti-air guns: one gun fires every GUN_EVERY / (guns) seconds, in turn, at the nearest plane of the other side within AA_RANGE of it. Enemy guns hold the base; friendly ones after the capture. */
export class BaseGuns {
  /** @param {object} fleet - the Fleet runtime (runtime.js) */
  constructor(fleet) { this.fleet = fleet; this.clock = 0; this.turn = 0; }

  /** Command. Called every frame. @param {number} dt */
  update(dt) {
    this.clock -= dt;
    if (this.clock > 0) return;
    this.clock = GUN_EVERY / GUN_POSTS.length;
    const g = this.fleet.g, p = g.player.body, base = nearestBase(p.x, p.z);
    if (Math.hypot(p.x - base.x, p.z - base.z) > BASE_NEAR) return;
    const team = this.fleet.captured.has(base.id) ? "ally" : "enemy", post = GUN_POSTS[this.turn++ % GUN_POSTS.length];
    const [x, z] = toWorld(base, post.u, post.v), from = [x, base.L + GUN_HEIGHT, z];
    let best = null, bestD = AA_RANGE;
    for (const pl of this.fleet.planes()) {
      if (sideOf(pl.controller.team) === sideOf(team) || pl.controller.landed) continue;
      const d = Math.hypot(pl.pos[0] - from[0], pl.pos[1] - from[1], pl.pos[2] - from[2]);
      if (d < bestD) { best = pl; bestD = d; }
    }
    if (!best) return;
    const v = [best.pos[0] - from[0], best.pos[1] - from[1], best.pos[2] - from[2]], len = Math.hypot(...v);
    shoot(g, {controller: {team}}, from, v.map(c => c / len + (Math.random() - 0.5) * 2 * GUN_SPREAD));
  }
}
