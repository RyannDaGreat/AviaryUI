/**
 * Effect classes by type (the keys of specs.js EFFECTS).
 */
import {Eq} from "./eq.js";
import {Compressor} from "./compressor.js";
import {Reverb} from "./reverb.js";
import {Delay} from "./delay.js";
import {Distortion} from "./distortion.js";
import {Filter} from "./filter.js";
import {Chorus} from "./chorus.js";

export const EFFECT_CLASSES = {eq: Eq, compressor: Compressor, reverb: Reverb, delay: Delay, distortion: Distortion, filter: Filter, chorus: Chorus};

/**
 * Command. Create the audio node group of a project effect.
 *
 * @param {BaseAudioContext} context
 * @param {{type: string, params: object, enabled: boolean}} effect
 * @param {{bpm: number}} env
 * @returns {import("./effect.js").Effect}
 */
export function createEffectNode(context, effect, env) {
  const Class = EFFECT_CLASSES[effect.type];
  if (!Class) throw new Error(`Unknown effect type: ${effect.type}`);
  return new Class(context, effect, env);
}
