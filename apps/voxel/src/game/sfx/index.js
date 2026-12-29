/**
 * The generative sound effect library of Penguin Voxel. Registers a few hundred effects into the table of `audio.js` in one call, all
 * synthesized at play time (or rendered once into a cache); no recordings.
 *
 *   registerSfxLibrary(sfx, {tone, noise, grains, modal, vox, perc, gate})   // audio.js, once at load
 *
 * Files: `materials.js` (dig, break, place, step, land, hit for 20 materials), `items.js`, `doors.js`, `machines.js`, `creatures.js`,
 * `ui.js`, `sky.js` (fireworks, portals, thunder, rain), `world.js` (chimes, bells, water, furniture), `wire.js` (creature footsteps,
 * glider wind, thunder and firework helpers), `prims.js` (FM, Karplus-Strong, bubbles, ratchets, render cache), `vary.js` (variety helpers).
 * `materials.js materialOfDef(def)` maps a block definition to its material name.
 *
 * How another agent calls a sound: `game.sound("name", x, y, z, {volume, pitch, size, intensity, delay})` (position optional).
 */
import {registerMaterials} from "./materials.js";
import {registerItemSfx} from "./items.js";
import {registerDoorSfx} from "./doors.js";
import {registerMachineSfx} from "./machines.js";
import {registerCreatureSfx} from "./creatures.js";
import {registerUiSfx} from "./ui.js";
import {registerSkySfx} from "./sky.js";
import {registerWorldSfx} from "./world.js";
import {registerRailSfx} from "../rails/sfx.js";
import {registerLabSfx} from "../testlab/sfx.js";
import {registerSignalSfx} from "../signals/sfx.js";
import {registerLiminalSfx} from "../liminal/sounds.js";
import {registerTardisSfx} from "../tardis/sounds.js";
import {registerSpookSfx} from "../liminal/spooksounds.js";
import {registerPortalGunSfx} from "../portalgun/sfx.js";
import {registerGateSfx} from "../gates/sfx.js";
import {registerDungeonSfx} from "../dungeons/sounds.js";
import {registerElevatorSfx} from "../elevator/sfx.js";
import {registerCrewSfx} from "../tardis/crewsfx.js";
import {registerGunSfx} from "./guns.js";
import {registerArmsSfx} from "./arms.js";
import {registerWaterSfx} from "./water.js";
import {registerWorkshopSfx} from "./workshop.js";
import {registerBodySfx} from "./body.js";
import {registerTownSfx} from "./town.js";
import {makePrims} from "./prims.js";
import {SFX_TRIMS} from "./trims.js";

/** Names registered by the library, by group, filled by `registerSfxLibrary` (the dev page and the tests read it). */
export const SFX_GROUPS = {};

/**
 * Command. Registers every effect of the library.
 *
 * @param {Function} sfx - audio.js `sfx(name, run, wet, trim)`; a name already in the table is replaced
 * @param {{tone: Function, noise: Function, grains: Function, modal: Function, vox: Function, perc: Function, gate: Function}} base - audio.js voices and envelopes
 * @returns {string[]} the names registered
 */
export function registerSfxLibrary(sfx, base) {
  const P = {...base, ...makePrims(base)};
  const names = [];
  const group = g => (name, run, wet = 0, trim = 1, extra = {}) => {
    sfx(name, run, wet, SFX_TRIMS[name] ?? trim, extra);
    (SFX_GROUPS[g] ??= []).push(name);
    names.push(name);
  };
  registerMaterials(group("material"), P, P.blips);
  registerItemSfx(group("item"), P);
  registerDoorSfx(group("door"), P);
  registerMachineSfx(group("machine"), P);
  registerCreatureSfx(group("creature"), P);
  registerUiSfx(group("ui"), P);
  registerSkySfx(group("sky"), P);
  registerWorldSfx(group("world"), P);
  registerRailSfx(group("rail"), P); // carts, lifts, boosters, switches (rails/sfx.js)
  registerLabSfx(group("lab"), P); // the test facility: SADOS's voice, buttons, gates, pads, lifts, fields (testlab/sfx.js)
  registerSignalSfx(group("signal"), P); // note block instruments (signals/sfx.js)
  registerTardisSfx(group("tardis"), P); // the Tardis: the wheeze of leaving and arriving, the hum, the lever, the doors (tardis/sounds.js)
  registerLiminalSfx(group("liminal"), P); // the Yellow Rooms and the dead mall (liminal/sounds.js)
  registerSpookSfx(group("liminal"), P); // the Backrooms creatures: static, creaks, breath, knocks (liminal/spooksounds.js)
  registerPortalGunSfx(group("portalgun"), P); // shots, opening, fizzle, hum, passing through (portalgun/sfx.js)
  registerGateSfx(group("gate"), P); // chevrons, the horizon opening, the hum, closing (gates/sfx.js)
  registerDungeonSfx(group("dungeon"), P); // traps, tells, levers, relics, ambiences of the dungeons (dungeons/sounds.js)
  registerElevatorSfx(group("elevator"), P); // the lift: buttons, motor, doors, the arrival chime (elevator/sfx.js)
  registerCrewSfx(group("tardis"), P); // K9's voice: beeps, chirps, hurt, power down, the nose gun (tardis/crewsfx.js)
  return names;
}

/**
 * Command. Registers the layered sounds (sfx/guns.js: gun shots, explosions, reload parts, impacts; sfx/arms.js: portal gun, arsenal, thunder;
 * sfx/body.js: eating, the player's voice; sfx/town.js: town work and life). Runs after the recorded takes are registered, so a
 * layered sound falls back to the recording (or the synthesized sound) of its name until its layers are decoded.
 *
 * @param {Function} sfx - audio.js `sfx(name, run, wet, trim, extra)`
 * @param {object} base - audio.js voices and envelopes
 * @param {object} table - audio.js SFX table
 */
export function registerLayeredSfx(sfx, base, table) {
  const P = {...base, ...makePrims(base)};
  const group = (name, run, wet = 0, trim = 1, extra = {}) => { sfx(name, run, wet, trim, extra); (SFX_GROUPS.weapon ??= []).push(name); };
  registerGunSfx(group, P, table);
  registerArmsSfx(group, P, table); // portal gun, arsenal, toy guns, thunder (sfx/arms.js)
  registerWaterSfx(sfx, table); // splashes and drips (sfx/water.js)
  registerWorkshopSfx(sfx, table); // crafting stations and the anvil (sfx/workshop.js)
  registerBodySfx(sfx, table); // eating by food, the penguin's voice by cause (sfx/body.js)
  registerTownSfx((name, ...rest) => { sfx(name, ...rest); (SFX_GROUPS.town ??= []).push(name); }, table); // town work and life (scythe, seed, fish, tree fall, lute, hearth, crowd), and the bells and animal calls now played from recordings (sfx/town.js)
}
