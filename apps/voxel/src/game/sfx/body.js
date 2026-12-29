/**
 * The player's body: eating by kind of food, the penguin's voice by cause, footsteps and landings by surface. Every sound here is a
 * recording put through one shared chain (agents/plans/sound_palette.md): cut to one action, band-limited, lightly saturated, levelled
 * to its family's loudness. The
 * voice is a human effort resynthesised smaller (pitch x1.5, formants x1.12) so that it is one small creature. The recordings are layers
 * of the "body" group (`samples/layers.js`), decoded when the sound engine starts; until then the older sound of the same name plays.
 */
import {levelFor, playLayer} from "./samples.js";
import {layerReady} from "./guns.js";

/** Seconds into the eating animation where the three bites land (hand.js EAT_KEYS, a 1 s animation), and the swallow after them. */
const BITES = [0.36, 0.58, 0.8], SWALLOW_AT = 0.94;
/** Level of the swallow against the bites. */
const SWALLOW_G = 0.45;

/**
 * Somebody else eating (`eat_soft`: Frontier residents, village gnomes, workers at a break): ONE bite of the player's own soft-food
 * recordings, not the squelch takes the name had before (owner, 2026-12-29: residents eating made "the most disgusting, nasty, awful
 * noises"; the player's eating "was just fine"). How often it sounds, how many copies together and how far it carries: sfx/mix.js.
 */
const OTHER_BITES = ["bite_bread", "bite_chewy"];
/** Low-pass range of another's bite (Hz, a new corner each bite): heard from across a table, not from inside the mouth. */
const OTHER_LP = [3500, 6000];

const BITE_LAYER = {crunchy: "bite_crunchy", juicy: "bite_juicy", chewy: "bite_chewy", bread: "bite_bread", soup: "sip"};

/**
 * One choke group for the whole voice: one throat says one thing at a time (a fall that hurts sends the landing "oof" and the fall cry in
 * the same frame; the cry cuts the oof, and death cuts a hurt).
 */
const VOICE_CHOKE = "player_voice";
/** Low-pass corner of the hurt cry under water (the voice through water and a closed beak). */
const DROWN_LP = 900;
/**
 * Voice sounds: name -> [layer, play options, trim]. `trim`: level correction (1 when missing). A jump has NO voice: a human grunt on a penguin's hop sounded wrong (owner
 * playtest, msg 267; R287 "people noise every time you jump"), and cutting it to one in ten (ace98ee56) only made it rare. A jump is the push of the feet: game.js plays the
 * step sound of the surface it leaves (`jump` event). JUMP_SHARE is the share of jumps that voice anything: none.
 */
export const JUMP_SHARE = 0;
const VOICE = {hurt: ["vo_hurt", {}], hurt_big: ["vo_hurt_big", {}], hurt_fall: ["vo_fall", {}], hurt_drown: ["vo_hurt", {lp: DROWN_LP}],
  hurt_burn: ["vo_hurt_big", {}], land_hard: ["vo_land", {}], die: ["vo_die", {}]};

/**
 * Footstep layer of each block material: [layer, rate]. Materials without their own recording borrow the nearest one; brittle hard
 * floors (ice, glass, crystal) take stone played higher, bone takes wood played higher. Cloth and mushroom keep their older sounds.
 */
const STEP_LAYER = {grass: ["fs_grass", 1], stone: ["fs_stone", 1], wood: ["fs_wood", 1], gravel: ["fs_gravel", 1], sand: ["fs_sand", 1], snow: ["fs_snow", 1],
  dirt: ["fs_dirt", 1], metal: ["fs_metal", 1], water: ["fs_water", 1], liquid: ["fs_water", 1], leaves: ["fs_leaves", 1], mud: ["fs_mud", 1],
  brick: ["fs_stone", 0.95], lava: ["fs_stone", 0.9], clay: ["fs_dirt", 0.95], ice: ["fs_stone", 1.15], glass: ["fs_stone", 1.25], crystal: ["fs_stone", 1.3],
  bone: ["fs_wood", 1.2]};
/**
 * A landing is both feet coming down at once, slower and heavier than a step: the step of the surface played lower and louder, the
 * second foot a moment after. [delay s, rate factor, level].
 */
const LAND_FEET = [[0, 0.8, 2.2], [0.035, 0.86, 1.4]];

/**
 * Command. Plays one eating: three bites timed to the animation and a swallow.
 *
 * @param {object} v - the voice (audio.js `play`)
 * @param {string} bite - layer of one bite
 */
function playEating(v, bite) {
  for (const at of BITES) playLayer(v, bite, {at});
  playLayer(v, "swallow", {at: SWALLOW_AT, g: SWALLOW_G});
}

/**
 * Command. Registers eating by kind (`eat_<kind>`, plus `eat` as chewy and `drink`), another's bite (`eat_soft`) and the voice sounds. Each falls back to the
 * sound of its name registered before (or, for new names, to `eat` and `hurt`) until the body group is decoded.
 *
 * @param {Function} sfx - `sfx(name, run, wet, trim, extra)`
 * @param {object} table - audio.js SFX table (the earlier sounds)
 */
export function registerBodySfx(sfx, table) {
  const fallbackOf = (name, alt) => (table[name] ?? table[alt])?.run ?? (() => {});
  for (const [kind, bite] of Object.entries(BITE_LAYER)) {
    const old = fallbackOf(`eat_${kind}`, "eat");
    sfx(`eat_${kind}`, v => (layerReady(v, bite) ? playEating(v, bite) : old(v)), 0.1);
  }
  const eat = fallbackOf("eat");
  sfx("eat", v => (layerReady(v, "bite_chewy") ? playEating(v, "bite_chewy") : eat(v)), 0.1);
  sfx("eat_soft", v => { // until the body group is decoded nothing plays: the old fallbacks are the squelch and a synthesized blip
    const layer = v.pick(OTHER_BITES);
    if (layerReady(v, layer)) playLayer(v, layer, {g: levelFor(undefined, v.rand), lp: v.r(...OTHER_LP)});
  }, 0.1);
  const drink = fallbackOf("drink");
  sfx("drink", v => (layerReady(v, "sip") ? (playLayer(v, "sip"), playLayer(v, "swallow", {at: 0.3, g: SWALLOW_G})) : drink(v)), 0.1);
  for (const [mat, [layer, rate]] of Object.entries(STEP_LAYER)) {
    const step = fallbackOf(`step_${mat}`), land = fallbackOf(`land_${mat}`, "land");
    sfx(`step_${mat}`, v => (layerReady(v, layer) ? playLayer(v, layer, {rate}) : step(v)), table[`step_${mat}`]?.wet ?? 0.2);
    sfx(`land_${mat}`, v => {
      if (!layerReady(v, layer)) return land(v);
      const level = levelFor(v.o.intensity, v.rand); // a short drop lands softer (the fall distance, game.js)
      for (const [at, r, g] of LAND_FEET) playLayer(v, layer, {at, rate: rate * r, g: g * level});
    }, table[`land_${mat}`]?.wet ?? 0.2);
  }
  for (const [name, [layer, {share = 1, lp}, trim = 1]] of Object.entries(VOICE)) {
    const old = fallbackOf(name, "hurt");
    sfx(name, v => {
      if (!layerReady(v, layer)) old(v);
      else if (v.rand() < share) playLayer(v, layer, {lp, out: v.chokeOut});
    }, 0.15, trim, {choke: VOICE_CHOKE});
  }
}
