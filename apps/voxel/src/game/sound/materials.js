/**
 * Acoustic materials: how every block treats sound. Used by the ray scan (reverb: absorption per bounce) and by occlusion
 * (loss and muffling for sound passing through a block). Tables are indexed by block id and built once from the block registry.
 *
 *   absorb  share of sound energy a surface soaks up per bounce (0 = mirror, 1 = nothing comes back)
 *   damp    extra loss of high frequencies per bounce (0..1); soft things (snow, leaves, cloth) eat the highs
 *   loss    dB lost by sound that passes through one block of it (occlusion)
 *   muffle  octaves the low-pass cutoff drops for sound passing through one block (occlusion)
 *   natural 1 for rock, soil and crystal (rough caves), 0 for things people built
 */
import {blocks} from "../blocks.js";

/** Class names; the index is the value stored in the class table. 0 is "air": nothing there to hit. */
export const CLASS_NAMES = ["air", "stone", "built", "wood", "glass", "metal", "crystal", "dirt", "sand", "gravel", "snow", "leaves", "grass", "cloth", "water", "mud", "bone", "hush"];
export const CLASS = Object.fromEntries(CLASS_NAMES.map((name, i) => [name, i]));

/**
 * Acoustic constants per class. The absorb values are higher than the textbook figures for bare rock on purpose: a block
 * world has rough surfaces, props and air loss that a smooth box model does not, and without this every stone room would ring for seconds.
 */
export const ACOUSTICS = {
  air: {absorb: 1, damp: 0, loss: 0, muffle: 0, natural: 0},
  stone: {absorb: 0.1, damp: 0.1, loss: 18, muffle: 2.2, natural: 1},
  built: {absorb: 0.12, damp: 0.05, loss: 16, muffle: 2, natural: 0},
  wood: {absorb: 0.14, damp: 0.15, loss: 8, muffle: 1.2, natural: 0},
  glass: {absorb: 0.05, damp: 0.03, loss: 3, muffle: 0.4, natural: 0},
  metal: {absorb: 0.05, damp: 0.03, loss: 16, muffle: 2, natural: 0},
  crystal: {absorb: 0.06, damp: 0.04, loss: 9, muffle: 1.2, natural: 1},
  dirt: {absorb: 0.25, damp: 0.3, loss: 14, muffle: 2.2, natural: 1},
  sand: {absorb: 0.3, damp: 0.35, loss: 12, muffle: 2, natural: 1},
  gravel: {absorb: 0.18, damp: 0.2, loss: 12, muffle: 2, natural: 1},
  snow: {absorb: 0.7, damp: 0.6, loss: 6, muffle: 1.2, natural: 1},
  leaves: {absorb: 0.5, damp: 0.5, loss: 1.5, muffle: 0.3, natural: 1},
  grass: {absorb: 0.3, damp: 0.35, loss: 13, muffle: 2.2, natural: 1},
  cloth: {absorb: 0.6, damp: 0.55, loss: 5, muffle: 1.2, natural: 0},
  water: {absorb: 0.03, damp: 0, loss: 0, muffle: 0, natural: 1},
  mud: {absorb: 0.3, damp: 0.3, loss: 12, muffle: 2, natural: 1},
  bone: {absorb: 0.12, damp: 0.1, loss: 10, muffle: 1.5, natural: 1},
  hush: {absorb: 0.97, damp: 0.9, loss: 30, muffle: 3.5, natural: 0}, // Hush Moss (sundries/): soaks up nearly all sound, so a lined room has no echo and walls of it keep noise in
};

/** Block keys of stone-sounding blocks that people built (smooth, regular, reflective). */
const BUILT_KEY = /brick|tile|plaster|pillar|marble|polished|slab|column|cut_|paving/;

/**
 * Pure function. The acoustic class name of a block definition.
 *
 * @param {{key: string, sound: string, liquid: ?string}} b - block definition
 * @returns {string} a key of ACOUSTICS
 * @example classNameOf({key: "stone", sound: "stone", liquid: null}) // "stone"
 * @example classNameOf({key: "stone_brick", sound: "stone", liquid: null}) // "built"
 * @example classNameOf({key: "water_8", sound: "liquid", liquid: "water"}) // "water"
 * @example classNameOf({key: "oak_leaves", sound: "leaves", liquid: null}) // "leaves"
 */
export function classNameOf(b) {
  if (b.acoustic) return b.acoustic; // a block that names its own class (Hush Moss)
  if (b.liquid === "water") return "water";
  if (b.liquid === "lava") return "stone";
  if (b.sound === "liquid") return "water";
  if (b.sound === "stone") return BUILT_KEY.test(b.key) ? "built" : "stone";
  return b.sound in ACOUSTICS ? b.sound : "stone";
}

/**
 * Query. Builds the per-block lookup tables from the block registry.
 *
 * @returns {{solid: Uint8Array, liquid: Uint8Array, cls: Uint8Array, absorb: Float32Array, damp: Float32Array, loss: Float32Array, muffle: Float32Array, natural: Uint8Array,
 *   absorbByClass: Float32Array, dampByClass: Float32Array, naturalByClass: Uint8Array}} solid: 1 for blocks that block sound and rays; liquid: 1 for water
 */
export function buildTables() {
  const n = blocks.length, t = {
    solid: new Uint8Array(n), liquid: new Uint8Array(n), cls: new Uint8Array(n), absorb: new Float32Array(n), damp: new Float32Array(n),
    loss: new Float32Array(n), muffle: new Float32Array(n), natural: new Uint8Array(n),
    absorbByClass: Float32Array.from(CLASS_NAMES, c => ACOUSTICS[c].absorb), dampByClass: Float32Array.from(CLASS_NAMES, c => ACOUSTICS[c].damp),
    naturalByClass: Uint8Array.from(CLASS_NAMES, c => ACOUSTICS[c].natural),
  };
  for (const b of blocks) {
    if (b.id === 0) continue;
    const name = classNameOf(b), a = ACOUSTICS[name];
    t.cls[b.id] = CLASS[name];
    t.solid[b.id] = b.solid ? 1 : 0;
    t.liquid[b.id] = b.liquid === "water" ? 1 : 0;
    t.absorb[b.id] = a.absorb; t.damp[b.id] = a.damp; t.loss[b.id] = a.loss; t.muffle[b.id] = a.muffle; t.natural[b.id] = a.natural;
  }
  return t;
}
