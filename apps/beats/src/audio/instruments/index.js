/**
 * Instrument classes by type (the keys of specs.js INSTRUMENTS).
 */
import {Synth} from "./synth.js";
import {FM} from "./fm.js";
import {Sampler} from "./sampler.js";
import {Bass808} from "./bass808.js";
import {Voice} from "./voice.js";
import {WebSurge} from "./websurge.js";

export const INSTRUMENT_CLASSES = {synth: Synth, fm: FM, sampler: Sampler, bass808: Bass808, voice: Voice, websurge: WebSurge};

/**
 * Command. Create an instrument of a type.
 *
 * @param {BaseAudioContext} context
 * @param {{type: string, params: object}} instrument
 * @param {{bank: Map<string, AudioBuffer>, rootPitch: number}} env
 * @returns {import("./instrument.js").Instrument}
 */
export function createInstrument(context, instrument, env) {
  const Class = INSTRUMENT_CLASSES[instrument.type];
  if (!Class) throw new Error(`Unknown instrument type: ${instrument.type}`);
  return new Class(context, instrument.params, env);
}
