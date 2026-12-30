/**
 * Town work and life: sounds the Frontier's residents (and anyone else) make at work and at home, every one a CC0 field recording
 * (samples/SOURCES.md, section "Town sounds"), cut, faded and levelled by agents/.scratchpad/sfx2/tools/build_town.py into the "town"
 * and "townbed" atlases (samples/town.js). The groups are decoded at audio start; a play that comes while one is still decoding waits for it
 * (samples.js waitFor). There is no synthesized stand-in, because a made-up stand-in is what the owner did not want to hear.
 *
 * Call: game.sound(name, x, y, z, {volume}). How many copies may sound together near the player and how far each carries: sfx/mix.js.
 *
 *   town_scythe     IMPACT: a scythe or sickle cuts through stalks (one per stroke, at the stroke's contact)
 *   town_sow        a handful of seed thrown on the soil (one per throw)
 *   town_fish_flop  a caught fish flaps as it comes out of the water and lands (once per catch; two quick flaps)
 *   town_reel       a line is reeled in (when the fisher pulls in)
 *   town_tree_fall  a felled tree cracks and crashes down (once, when it starts to fall; about 4 to 7 s long)
 *   town_paper      a sheet is lifted, turned or pressed (paper making, writing, reading a notice)
 *   town_lute       one plucked lute note (at each strum of the play_lute act; the take picks the note)
 *   town_hearth     a fire crackling in a hearth or oven          } beds, 3.5 to 4 s long: while the place should be heard,
 *   town_sizzle     food frying in a pan                         } call again every TOWN_BED_REPEAT seconds (the takes
 *   town_stew       a pot bubbling                               } swell in and fade out, so two overlapping takes cross-fade)
 *   town_crowd      people talking in a room or a market         }
 *
 * Also played from recordings here (they were synthesized; their callers, range and reverb are unchanged):
 *   town_bell         one stroke of a town's tower bell, heard from far (alive/farsounds.js)
 *   caravan_bell      a caravan's bell, shaken twice
 *   bst_wolf_howl     a wolf howling (the "beasts" atlas, as the rest below; bestiary/wild.js, at night)
 *   bst_bear_roar     a grizzly's roar (bear warn and strike)
 *   bst_lion_roar     a lion's roar (lion, sabretooth and the big meat-eating dinosaurs strike)
 *   bst_lion_growl    a big cat's growl (their warn)
 *   mob_bigcat_roar   a tiger's roar (leopard strike)
 *   mob_bigcat_growl  a big cat's growl
 *   bst_hippo_bellow  a hippo's grunting bellow (hippo warn; the horned and armoured dinosaurs strike)
 * And door_open, door_close now play the recorded wood door (SAME_AS).
 *
 * Retaken (RETAKEN): hammer_tap, dig_stone, page_flip, oven_roar, crate_thump were recorded already, but some of their takes were at
 * fault (a ringing anvil take, late strikes, gravel hiss with no strike, a click, a rumble with no fire, rattles of six hits). Their good
 * takes, trimmed to the strike, and a few clean takes of near sounds are the "retake" atlas; they play as the base takes did (playTake).
 */
import {playLayer, playTake, sampleOf, waitFor} from "./samples.js";
import {layerReady} from "./guns.js";

/** Seconds between calls of a bed so that its takes (3.5 to 4 s, with 0.25 s swell and 0.4 s fade) overlap into one unbroken sound. */
export const TOWN_BED_REPEAT = 3.2;
/** Seconds between the two flaps of a caught fish, and between the two shakes of a caravan's bell (as alive/sounds.js VAN_SHAKES). */
const FLAP_GAP = 0.32, SHAKE_GAP = 0.16;
/** Level of the second flap and the second shake against the first. */
const SECOND_G = 0.75;
/** Low-pass range of a hit (Hz, a new corner each play): the same take never sounds twice the same. */
const HIT_LP = [6500, 12000];
/** Sounds played whole and unfiltered: beds, the felled tree and the tower bell (their tails are the sound). */
const WHOLE = new Set(["town_hearth", "town_sizzle", "town_stew", "town_crowd", "town_tree_fall", "town_bell"]);
/**
 * Sound name -> the layer of samples/town.js it plays. The town sounds play the layer of their own name; the others are older sounds of
 * the game (alive/sounds.js, bestiary/sounds.js, cats/sounds.js, synthesized) now played from recordings, keeping their range and reverb.
 */
const LAYER_OF = {
  town_bell: "bell_tower", caravan_bell: "bell_caravan",
  bst_wolf_howl: "beast_wolf_howl", bst_bear_roar: "beast_bear_roar", bst_lion_roar: "beast_lion_roar", bst_lion_growl: "beast_growl",
  mob_bigcat_roar: "beast_tiger_roar", mob_bigcat_growl: "beast_growl", bst_hippo_bellow: "beast_hippo",
};

/** Seconds into each take of town_tree_fall (samples/town.js, in order) at which the trunk hits the ground: the rise of the crash, read from the recordings' loudness (6.9 s take: 4.5 s, 4.05 s take: 2.8 s). */
export const TREE_CRASH_AT = [4.55, 2.85];

/**
 * Pure function. How to play the felled tree so that its crash lands `land` seconds after the call (the tree's fall: workfx.js FALL_SECONDS): a take is picked and the play is delayed, or
 * starts that far into the take, so the crash is on the landing frame whichever take plays.
 *
 * @param {number} land - seconds from the call to the trunk hitting the ground
 * @param {() => number} rand - uniform in [0, 1)
 * @returns {{take: number, at: number, from: number}} take index, seconds to wait before it starts, seconds of it to skip
 * @example treeFallPlay(3, () => 0) // {take: 0, at: 0, from: 1.5499999999999998} (the 4.55 s crash is brought forward by skipping the creaking)
 * @example treeFallPlay(3, () => 0.9) // {take: 1, at: 0.15000000000000002, from: 0} (the 2.85 s crash waits a moment)
 */
export function treeFallPlay(land, rand) {
  const take = Math.min(TREE_CRASH_AT.length - 1, Math.floor(rand() * TREE_CRASH_AT.length)), crash = TREE_CRASH_AT[take];
  return land >= crash ? {take, at: land - crash, from: 0} : {take, at: 0, from: crash - land};
}

/**
 * Pure function. The layer plays of one call of a town sound: [layer, seconds after the call, level, low-pass Hz or 0].
 *
 * @param {string} name - a town sound name
 * @param {() => number} rand - uniform in [0, 1)
 * @returns {Array<[string, number, number, number]>}
 * @example townPlays("town_fish_flop", () => 0.5) // [["town_fish_flop", 0, 1, 9250], ["town_fish_flop", 0.32, 0.75, 9250]]
 * @example townPlays("town_crowd", () => 0.5) // [["town_crowd", 0, 1, 0]]
 * @example townPlays("caravan_bell", () => 0.5) // [["bell_caravan", 0, 1, 9250], ["bell_caravan", 0.16, 0.75, 9250]]
 */
export function townPlays(name, rand) {
  const layer = LAYER_OF[name] ?? name, lp = WHOLE.has(name) ? 0 : HIT_LP[0] + (HIT_LP[1] - HIT_LP[0]) * rand();
  if (name === "town_fish_flop") return [[layer, 0, 1, lp], [layer, FLAP_GAP, SECOND_G, lp]];
  if (name === "caravan_bell") return [[layer, 0, 1, lp], [layer, SHAKE_GAP, SECOND_G, lp]];
  return [[layer, 0, 1, lp]];
}

/** Every town sound name (the layers of samples/town.js). */
export const TOWN_SOUNDS = ["town_scythe", "town_sow", "town_fish_flop", "town_reel", "town_tree_fall", "town_paper", "town_lute", "town_hearth", "town_sizzle", "town_stew", "town_crowd"];
/** The older sounds now played from recordings (bells and animal calls). */
export const RECORDED_OLD = Object.keys(LAYER_OF);
/**
 * Generic names that other code calls -> the recorded sound they now play. door_open and door_close (the old one-cell door, assembly
 * doors, story and liminal doors) were registered with the synthesized wood door (sfx/doors.js) but never got its recorded takes.
 */
export const SAME_AS = {door_open: "door_wood_open", door_close: "door_wood_close"};
/**
 * Recorded sounds of the base library (samples/index.js) -> their retaken layer of samples/town.js and the low-pass range of a play (Hz, a
 * new corner each play; null = none): the ranges of the old recipes, so only the takes change.
 */
export const RETAKEN = {
  hammer_tap: ["retake_hammer_tap", null], dig_stone: ["retake_dig_stone", [5000, 9000]], page_flip: ["retake_page_flip", null],
  oven_roar: ["retake_oven_roar", null], crate_thump: ["retake_crate_thump", null],
};
/** The atlas group of the retaken layers (samples/town.js). */
const RETAKE_GROUP = "retake";

/**
 * Command. Registers the town sounds, the recorded older sounds and the retaken sounds (after the recorded takes, as the other layered
 * sounds: sfx/index.js registerLayeredSfx). An older or retaken sound keeps the reverb, range and mix row of the entry it replaces.
 *
 * @param {Function} sfx - `sfx(name, run, wet, trim, extra)`
 * @param {object} table - audio.js SFX table (the earlier sounds)
 */
export function registerTownSfx(sfx, table) {
  const run = name => v => {
    if (!layerReady(v, LAYER_OF[name] ?? name)) return; // the group is being decoded: audio.js makes this play again once it is (samples.js waitFor)
    if (name === "town_tree_fall" && v.o.land !== undefined) { // the call says when the trunk lands: time the crash to it, at the recording's own speed
      const {take, at, from} = treeFallPlay(v.o.land, v.rand);
      playLayer(v, name, {take, at, from, rate: 1 / v.pitch, jit: 0});
      return;
    }
    for (const [layer, at, g, lp] of townPlays(name, v.rand)) playLayer(v, layer, {at, g, lp: lp || undefined});
  };
  for (const name of TOWN_SOUNDS) sfx(name, run(name), 0.15);
  for (const name of RECORDED_OLD) {
    const {run: synthesized, wet, trim, ...extra} = table[name]; // keep range (a bell is heard far) and the rest of the synthesized entry
    sfx(name, run(name), wet, 1, extra);
  }
  for (const [name, same] of Object.entries(SAME_AS)) {
    const {run: recorded, wet, trim, ...extra} = table[same]; // the whole entry of the recorded name: its takes, with its synthesized fallback
    sfx(name, recorded, wet, trim, extra);
  }
  for (const [name, [layer, lp]] of Object.entries(RETAKEN)) {
    const {run: oldTakes, wet, trim, ...extra} = table[name]; // the base recorded entry: its range and mix row stay
    sfx(name, v => {
      const entry = sampleOf(layer);
      if (entry) return playTake(v, name, {...entry, lp}); // level spread, intensity and size as the base takes
      if (!waitFor(v, RETAKE_GROUP)) oldTakes(v); // decoded at audio start (EAGER_GROUPS); a play before that waits for it
    }, wet, 1, extra);
  }
}
