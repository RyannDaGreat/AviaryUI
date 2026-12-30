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

/** Chips (count, speed) thrown when a block breaks and when one is placed: the player's (interact.js). */
const BREAK_CHIPS = [12, 3.2], PLACE_CHIPS = [3, 1.4];
/** Strength of the splash of a pail poured or scooped (interact.js PAIL_SPLASH). */
const PAIL_SPLASH = 0.3;

/** Pure function (given the block). Colour of the chips of a block, as interact.js `chipColor`. @example chipRgb(blocks[1]) // [r, g, b] in 0..1 */
const chipRgb = def => hexRgb(TILE_COLOR[def.tileNames[2] ?? def.tileNames[0]] ?? def.color);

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
  fish: (g, {x, y, z}) => g.sound("fish_catch", x + 0.5, y + 0.5, z + 0.5),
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
    crateSlots: (x, y, z) => g.crateSlots(x, y, z),
    hooks: {broke: (def, x, y, z, harvest) => { g.silk.onBreak(def, x, y, z); g.cracks.onBreak(def, x, y, z, harvest); }},
    fx: event => { const f = FX[event.name]; if (!f) throw new Error(`no look for actor event ${event.name}`); f(g, event); },
  };
}
