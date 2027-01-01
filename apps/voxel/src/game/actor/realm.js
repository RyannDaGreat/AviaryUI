/**
 * The realm of an actor in the running game: the game's own world, simulation, drops, chests and bodies, so an Actor on it changes the very world the player
 * plays in, and its blocks, drops and chests are the player's. (A headless test builds a realm from Maps instead: actor.js says what a realm holds.)
 */
import {soundOf} from "../combat.js";
import {blocks, TILE_COLOR} from "../blocks.js";
import {throwChips} from "../effects/chips.js";
import {hexRgb} from "../color.js";
import {foodKind} from "../sfx/bodykinds.js";
import {doorsOfGame} from "./doors.js";
import {CastShows} from "./castshow.js";
import {Arrows} from "./arrows.js";
import {ARROW_LOOK} from "../military/arrowflight.js";
import * as THREE from "three";
import {asHolder} from "./holder.js";
import {realRules} from "../farm/flock.js";
import {SWING_SOUND_VOLUME, sparedReason} from "../mobwork.js";
import {kilnFire, kilnsOf, tickKilnFire} from "./kilnfire.js";

/** Chips (count, speed) thrown when a block breaks and when one is placed: the player's (interact.js). */
const BREAK_CHIPS = [12, 3.2], PLACE_CHIPS = [3, 1.4];
/** Strength of the splash of a pail poured or scooped (interact.js PAIL_SPLASH). */
const PAIL_SPLASH = 0.3;
/** What an arrow that hits a creature throws up and how loud it is: the player's (military/guns.js hitMob): blood colour when the kind names none, specks, volume. */
const ARROW_BLOOD = [0.85, 0.16, 0.12], ARROW_BLOOD_COUNT = 5, ARROW_HIT_VOLUME = 0.6;

/** Pure function (given the block). Colour of the chips of a block, as interact.js `chipColor`. @example chipRgb(blocks[1]) // [r, g, b] in 0..1 */
const chipRgb = def => hexRgb(TILE_COLOR[def.tileNames[2] ?? def.tileNames[0]] ?? def.color);

/** The bobbers of the fishing actors of a game, made on first use. */
const shows = new WeakMap();
const showsOf = g => { if (!shows.has(g)) shows.set(g, new CastShows(g)); return shows.get(g); };

/** The flight of the arrows the villagers loose in a game, made on first use (the same flight as the player's, military/arrowflight.js). */
const flights = new WeakMap();
const arrowsOf = g => { if (!flights.has(g)) flights.set(g, new Arrows(realmOfGame(g))); return flights.get(g); };

/**
 * Command (untested: it needs the running game). The picture of an arrow in flight: the player's own arrow shape (ARROW_LOOK) in the gun effects' group, turned the way it flies.
 *
 * @param {object} g - the Game
 */
const arrowViewOf = g => {
  const meshes = new Map(), [color, ...size] = ARROW_LOOK;
  return {
    add: p => { const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), new THREE.MeshBasicMaterial({color})); g.military.guns.fx.group.add(mesh); meshes.set(p, mesh); mesh.position.set(...p.pos); },
    move: p => { const mesh = meshes.get(p); mesh.position.set(...p.pos); mesh.lookAt(p.pos[0] + p.vel[0], p.pos[1] + p.vel[1], p.pos[2] + p.vel[2]); },
    remove: p => { const mesh = meshes.get(p); g.military.guns.fx.group.remove(mesh); mesh.geometry.dispose(); mesh.material.dispose(); meshes.delete(p); },
  };
};

/** What the game shows and plays for each thing an actor does (actor.js `fx`): the player's own sounds and chips. */
const FX = {
  break: (g, {id, x, y, z}) => { g.sound(`break_${soundOf(id)}`, x + 0.5, y + 0.5, z + 0.5); throwChips(g.particles, x, y, z, chipRgb(blocks[id]), soundOf(id), ...BREAK_CHIPS); },
  place: (g, {id, x, y, z}) => { g.sound(`place_${soundOf(id)}`, x + 0.5, y + 0.5, z + 0.5); throwChips(g.particles, x, y, z, chipRgb(blocks[id]), soundOf(id), ...PLACE_CHIPS); },
  till: (g, {x, y, z}) => { g.sound("hoe_till", x + 0.5, y + 0.5, z + 0.5); g.particles.chips(x, y, z, [0.35, 0.26, 0.18], 8, 2); },
  break_tool: (g, {x, y, z}) => g.sound("tool_break", x + 0.5, y + 0.5, z + 0.5),
  sow: (g, {x, y, z}) => g.sound("seed_sow", x + 0.5, y, z + 0.5),
  water: (g, {x, y, z}) => g.sound("can_pour", x + 0.5, y + 1, z + 0.5),
  craft: (g, {x, y, z}) => g.sound("craft", x, y, z),
  pour: (g, {x, y, z, fluid}) => { g.sound(fluid === "lava" ? "lava_bubble" : "bucket_pour", x + 0.5, y + 0.5, z + 0.5); if (fluid === "water" && g.settings.fxSplash) g.fx.water.splash(x + 0.5, y + 0.9, z + 0.5, PAIL_SPLASH); },
  scoop: (g, {x, y, z, fluid}) => { g.sound("bucket_fill", x + 0.5, y + 0.5, z + 0.5); if (fluid === "water" && g.settings.fxSplash) g.fx.water.splash(x + 0.5, y + 0.9, z + 0.5, PAIL_SPLASH); },
  door: (g, {x, y, z, open}) => g.sound(open ? "door_open" : "door_close", x + 0.5, y + 0.5, z + 0.5),
  give: (g, {x, y, z}) => g.sound("gnome_trade", x, y + 1, z), // the sound of a trade, as the player's own (game.js trade)
  cast: (g, {who, cast}) => showsOf(g).start(who, cast),
  reel: (g, {who, caught}) => showsOf(g).end(who, caught),
  strike: (g, {x, y, z, weapon}) => { if (weapon) g.sound("sword_swing", undefined, undefined, undefined, {volume: SWING_SOUND_VOLUME}); g.sound(weapon ? "sword_hit_flesh" : "impact_flesh", x, y, z); }, // the player's blow (interact.js)
  shoot: (g, {x, y, z, sfx}) => g.sound(sfx, x, y, z), // the bow's own sound (weapons/bows.js sfx)
  arrow_hit: (g, {x, y, z, mob}) => { g.particles.burst([x, y, z], mob.def?.blood ?? ARROW_BLOOD, ARROW_BLOOD_COUNT, 2.6, 0.07, 0.5, 8); g.sound("impact_flesh", x, y, z, {volume: ARROW_HIT_VOLUME}); }, // as military/guns.js hitMob
  drop: g => g.sound("drop_item"),
  eat: (g, {x, y, z, key}) => g.sound(`eat_${foodKind(key)}`, x, y, z),
};

/**
 * Query (untested: it needs the running game; only syntax and imports are checked in node). The realm of an actor in a running game. Reads the game's world, sim, drops and chests at the moment of each use (they are replaced with a new world).
 *
 * @param {object} g - the Game
 * @returns {object} see actor.js
 */
export function realmOfGame(g) {
  return {
    get world() { return g.world; },
    get sim() { return g.sim; },
    get drops() { return g.drops; },
    get containers() { return g.containers; },
    bodies: () => [g.player.body, ...g.mobs.list.map(m => m.body)],
    rng: () => Math.random(),
    doors: doorsOfGame(g),
    get felling() { return g.felling; },
    get mobs() { return g.mobs; }, // the creatures: a swing goes through mobs.hurt, as the player's
    spares: sparedReason, // a resident of the Frontier is not struck or shot, as the player's click does not strike one
    get farm() { return g.farm; }, // the farm work on a creature (farm/runtime.js use)
    get realRules() { return realRules(g); }, // the real rules of farming (farm/numbers.js WORLD_RULES): grain is seed
    asHolder: (actor, fn) => asHolder(g, actor, fn), // the farm code spends the held item and speaks: for one call, the actor's hand
    crateSlots: (x, y, z) => g.crateSlots(x, y, z),
    hooks: {broke: (def, x, y, z, harvest) => { g.silk.onBreak(def, x, y, z); g.cracks.onBreak(def, x, y, z, harvest); }},
    get arrows() { return arrowsOf(g); }, // the villagers' arrows in the air
    rayShot: (o, d, l) => g.rayShot(o, d, l), // the player's shot ray: blocks and vehicles
    arrowView: arrowViewOf(g),
    get kilns() { return kilnsOf(g); }, // the fires of the kilns (kilnfire.js), used while the switch kilnFire is on
    tick: dt => { showsOf(g).update(dt); arrowsOf(g).update(dt); if (kilnFire.enabled) tickKilnFire(g, dt); }, // the bobbers of fishing actors fly, bob and bite (castshow.js); the arrows fly (arrows.js)
    fx: event => { const f = FX[event.name]; if (!f) throw new Error(`no look for actor event ${event.name}`); f(g, event); },
  };
}
