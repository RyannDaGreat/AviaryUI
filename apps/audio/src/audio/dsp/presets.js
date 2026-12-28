/**
 * Named settings for effects: PRESETS[effectId] is a list of {name, params}; a preset sets only the parameters it names
 * (the others return to their defaults). Parameter keys are those of the effect in effects.js.
 */

const REVERB_COMMON = {dryDb: 0, width: 100};

/** @type {Record<string, {name: string, params: object}[]>} */
export const PRESETS = {
  amplify: [{name: "Louder, 6 dB", params: {gainDb: 6}}, {name: "Quieter, 6 dB", params: {gainDb: -6}}, {name: "Slightly quieter, 3 dB", params: {gainDb: -3}}],
  normalize: [{name: "Peak at -1 dB", params: {targetDb: -1}}, {name: "Peak at -3 dB", params: {targetDb: -3}}, {name: "Full scale", params: {targetDb: 0}}],
  equalizer: [
    {name: "Voice clarity", params: {eq62: -6, eq125: -2, eq250: -2, eq2k: 2, eq4k: 3, eq8k: 1}},
    {name: "Bass boost", params: {eq31: 6, eq62: 6, eq125: 4, eq250: 2}},
    {name: "Air", params: {eq8k: 3, eq16k: 5}},
    {name: "Telephone", params: {eq31: -24, eq62: -24, eq125: -24, eq250: -12, eq1k: 3, eq2k: 3, eq4k: -6, eq8k: -18, eq16k: -24}},
    {name: "Smile", params: {eq31: 5, eq62: 4, eq125: 2, eq1k: -2, eq2k: -2, eq4k: 2, eq8k: 4, eq16k: 5}},
  ],
  highpass: [{name: "Remove rumble", params: {freq: 80, rolloff: "24"}}, {name: "Voice, 120 Hz", params: {freq: 120, rolloff: "24"}}, {name: "Steep, 200 Hz", params: {freq: 200, rolloff: "48"}}],
  lowpass: [{name: "Telephone, 3.4 kHz", params: {freq: 3400, rolloff: "24"}}, {name: "Warm, 6 kHz", params: {freq: 6000, rolloff: "12"}}, {name: "Muffled, 1 kHz", params: {freq: 1000, rolloff: "24"}}],
  notch: [{name: "50 Hz hum", params: {freq: 50, q: 30, harmonics: 4}}, {name: "60 Hz hum", params: {freq: 60, q: 30, harmonics: 4}}],
  compressor: [
    {name: "Voice", params: {thresholdDb: -22, ratio: 3.5, attackMs: 8, releaseMs: 120, kneeDb: 8, autoMakeup: true}},
    {name: "Gentle", params: {thresholdDb: -18, ratio: 2, attackMs: 20, releaseMs: 200, kneeDb: 10, autoMakeup: true}},
    {name: "Heavy", params: {thresholdDb: -30, ratio: 8, attackMs: 3, releaseMs: 80, kneeDb: 3, autoMakeup: true}},
  ],
  limiter: [{name: "Safe ceiling", params: {ceilingDb: -1}}, {name: "Loud", params: {inputGainDb: 6, ceilingDb: -0.5, releaseMs: 30}}],
  gate: [{name: "Voice", params: {thresholdDb: -45, attackMs: 5, holdMs: 80, releaseMs: 150, reductionDb: -30}}, {name: "Hard gate", params: {thresholdDb: -35, attackMs: 1, holdMs: 20, releaseMs: 40, reductionDb: -80}}],
  noisereduction: [{name: "Light", params: {reductionDb: 8, sensitivity: 1.5}}, {name: "Strong", params: {reductionDb: 24, sensitivity: 3}}],
  reverb: [
    {name: "Small room", params: {...REVERB_COMMON, roomSize: 30, damping: 60, wetDb: -10, preDelayMs: 5, width: 80}},
    {name: "Hall", params: {...REVERB_COMMON, roomSize: 80, damping: 40, wetDb: -6, preDelayMs: 25}},
    {name: "Cathedral", params: {...REVERB_COMMON, roomSize: 100, damping: 30, wetDb: -3, preDelayMs: 40}},
  ],
  echo: [{name: "Slapback", params: {delayMs: 120, decay: 25, mix: 60}}, {name: "Quarter note, 120 bpm", params: {delayMs: 500, decay: 45, mix: 50}}, {name: "Dub", params: {delayMs: 375, decay: 70, mix: 60}}],
  pitch: [{name: "Octave up", params: {semitones: 12}}, {name: "Octave down", params: {semitones: -12}}, {name: "Up a fifth", params: {semitones: 7}}, {name: "Down a semitone", params: {semitones: -1}}],
  tempo: [{name: "10% faster", params: {percent: 10}}, {name: "10% slower", params: {percent: -10}}, {name: "Double speed", params: {percent: 100}}],
  speed: [{name: "Tape slow-down", params: {percent: -30}}, {name: "Tape speed-up", params: {percent: 30}}],
  autoduck: [{name: "Podcast bed", params: {amountDb: -14, thresholdDb: -35, fadeDownMs: 300, fadeUpMs: 800, paddingMs: 200}}, {name: "Subtle", params: {amountDb: -8}}],
  tone: [{name: "A 440 Hz", params: {freq: 440}}, {name: "1 kHz test tone", params: {freq: 1000}}, {name: "Sub bass, 50 Hz", params: {freq: 50}}],
};
