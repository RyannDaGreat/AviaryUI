/**
 * Sounds of the underground biomes (deep/biomes/), built from the voices of audio.js. Every id starts with `ug_`.
 */
import {registerFloodedSfx} from "./sounds_flooded.js";
import {registerCrystalSfx} from "./sounds_crystal.js";
import {registerGlowcapSfx} from "./sounds_glowcap.js";
import {registerBasaltSfx} from "./sounds_basalt.js";
import {registerOssuarySfx} from "./sounds_ossuary.js";
import {registerElementalSfx} from "./sounds_elemental.js";
import {registerFossilSfx} from "./sounds_fossil.js";
import {registerSilkSfx} from "./sounds_silk.js";
import {registerGeodeSfx} from "./sounds_geode.js";
import {registerRimeSfx} from "./sounds_rime.js";
import {registerFallsSfx} from "./sounds_falls.js";
import {registerCathedralSfx} from "./sounds_cathedral.js";
import {registerGlowwormSfx} from "./sounds_glowworm.js";
import {registerDrownedSfx} from "./sounds_drowned.js";
import {registerClockworkSfx} from "./sounds_clockwork.js";
import {registerVentSfx} from "./sounds_vents.js";
import {registerEmberSfx} from "./sounds_ember.js";
import {registerAshSfx} from "./sounds_ash.js";
import {registerSpringSfx} from "./sounds_springs.js";
import {registerGlassSfx} from "./sounds_glass.js";
import {registerHallSfx} from "./sounds_hall.js";
import {registerFieldSfx} from "./sounds_field.js";

/**
 * Command. Adds the underground sounds to the sound table.
 *
 * @param {Function} sfx - audio.js `sfx(name, run, wet)`
 * @param {{tone: Function, noise: Function, grains: Function, modal: Function}} voices
 */
export function registerUndergroundSfx(sfx, voices) {
  const {tone, noise, grains} = voices;
  registerFloodedSfx(sfx, voices); // the Still Cenote and the Root Mat (sounds_flooded.js)
  registerCrystalSfx(sfx, voices); // the Vein Terraces and the Salt Bed (sounds_crystal.js)
  registerGlowcapSfx(sfx, voices); // the Moon Meadow and the Hanging Caps (sounds_glowcap.js)
  registerBasaltSfx(sfx, voices); // the Ember Orchard and the Column Hall (sounds_basalt.js)
  registerOssuarySfx(sfx, voices); // the Skeleton and the Necromancer of the Ossuary (sounds_ossuary.js)
  registerElementalSfx(sfx, voices); // the Fire Elemental (sounds_elemental.js)
  registerFossilSfx(sfx, voices); // the Giant Trilobite of the Fossil Gallery (sounds_fossil.js)
  registerSilkSfx(sfx, voices); // the Silk Warren (sounds_silk.js)
  registerGeodeSfx(sfx, voices); // the Crystal Geode Hall (sounds_geode.js)
  registerRimeSfx(sfx, voices); // Rime Hollows (sounds_rime.js)
  registerFallsSfx(sfx, voices); // Falls Reach (sounds_falls.js)
  registerCathedralSfx(sfx, voices); // the organ and the Drowned Bishop of the Flooded Cathedral (sounds_cathedral.js)
  registerGlowwormSfx(sfx, voices); // the Glowworm Queen (sounds_glowworm.js)
  registerDrownedSfx(sfx, voices); // the moray and the cave anglerfish (sounds_drowned.js)
  registerClockworkSfx(sfx, voices); // the Clockwork Ruins (sounds_clockwork.js)
  registerVentSfx(sfx, voices); // the vents and the Cinder Hopper of the Cinder Shoals (sounds_vents.js)
  registerEmberSfx(sfx, voices); // the heart of the Rib Halls, the Ember Spires updrafts and the cinder bat (sounds_ember.js)
  registerAshSfx(sfx, voices); // the ash storm's gusts and the ash wraith of the Ash Plains (sounds_ash.js)
  registerSpringSfx(sfx, voices); // the Old Gusher and the scald of the Sinter Terraces (sounds_springs.js)
  registerGlassSfx(sfx, voices); // the glass harp and the glass creatures of the Glass Hollows (sounds_glass.js)
  registerHallSfx(sfx, voices); // the glyph plinths, the sarcophagus and the guardians of the Column Hall (sounds_hall.js)
  registerFieldSfx(sfx, voices); // the geodes of the Geode Field and the gardener of the Crystal Garden (sounds_field.js)
  // ash ox: a low, slow lowing
  sfx("ug_ox_low", v => { tone(v, {f: 78, f1: 64, glide: 0.9, a: 0.12, d: 1.1, g: 0.35, type: "sawtooth", vib: [4, 3], filt: ["lowpass", 380, 1]}); noise(v, {color: "brown", a: 0.2, d: 0.9, g: 0.1, filt: [["lowpass", 300, 0.7]]}); }, 0.2);
  // dune worm: the tell is a growing grind under the ground, the breach a burst of ash and a roar
  sfx("ug_worm_rumble", v => { grains(v, {n: 18, span: 1.0, f: 70, q: 2, type: "lowpass", gd: 0.07, g: 0.45, jit: 0.2, color: "brown"}); tone(v, {f: 34, f1: 52, glide: 1, a: 0.5, d: 1, g: 0.4, type: "sawtooth", filt: ["lowpass", 140, 1]}); }, 0.25);
  // fire minnow: a thin sizzle; magma eel: a long hiss for the tell, a wet burst for the leap
  sfx("ug_minnow_sizzle", v => noise(v, {a: 0.02, d: 0.35, g: 0.12, filt: [["highpass", 5200, 0.7]]}), 0.1);
  sfx("ug_eel_hiss", v => { noise(v, {a: 0.15, d: 0.9, g: 0.3, filt: [["bandpass", 3200, 0.9, 1800]]}); tone(v, {f: 70, f1: 90, glide: 0.9, a: 0.3, d: 0.7, g: 0.2, type: "sawtooth", filt: ["lowpass", 260, 1]}); }, 0.25);
  sfx("ug_eel_breach", v => { noise(v, {a: 0.005, d: 0.5, g: 0.5, filt: [["lowpass", 1400, 0.8]]}); tone(v, {f: 180, f1: 90, glide: 0.4, d: 0.5, g: 0.35, type: "sawtooth", filt: ["lowpass", 700, 1]}); }, 0.3);
  sfx("ug_worm_burst", v => { noise(v, {a: 0.005, d: 0.6, g: 0.5, filt: [["bandpass", 900, 0.8, 600]]}); tone(v, {f: 120, f1: 60, glide: 0.5, d: 0.6, g: 0.4, type: "sawtooth", filt: ["lowpass", 500, 1]}); }, 0.3);
}
