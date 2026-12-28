/**
 * Parameter specs: the one description of every instrument and effect parameter. The audio engine reads values by these
 * keys, the inspector draws a knob, switch or menu per spec, automation maps 0..1 through them, and demo songs set them.
 *
 * Spec fields:
 *   key, label, group (panel section), kind: "number" | "int" | "enum" | "bool" | "sample" | "track",
 *   min, max (number/int), curve: "lin" | "exp" (exp: min > 0, equal knob travel per octave/decade),
 *   default, unit ("Hz", "s", "dB", "st", "ct", "%", "x", ""), options (enum).
 *   automatable: numeric params are, unless `automatable: false`.
 * Ranges are knob travel, not arbitrary limits: a knob needs two ends. Each range covers the musically useful span;
 * hard technical caps carry a comment.
 */

/** Waveforms an OscillatorNode can play without a custom table. */
const WAVES = ["saw", "square", "triangle", "sine"];

/** Built-in synthesized drum kit and one-shots: the `sample` values a sampler accepts besides user samples ("user:<id>"). */
export const KIT_SAMPLES = [
  "kick-punch", "kick-deep", "kick-909", "kick-lofi", "kick-dnb",
  "snare-tight", "snare-fat", "snare-lofi", "snare-dnb", "clap", "rim", "snap",
  "hat-closed", "hat-open", "hat-pedal", "shaker", "ride", "crash",
  "tom-low", "tom-mid", "tom-high", "conga", "cowbell", "perc-wood",
  "vinyl", "riser", "impact", "reverse-crash",
];

/** Tempo-synced note lengths for delays and LFOs, as text; noteLengthBeats converts them. */
export const SYNC_LENGTHS = ["1/32", "1/16", "1/16d", "1/8t", "1/8", "1/8d", "1/4t", "1/4", "1/4d", "1/2", "1/1", "2/1"];

/**
 * Pure function. Length of a synced note value in quarter-note beats ("d" dotted = ×1.5, "t" triplet = ×2/3).
 *
 * Examples:
 *     >>> noteLengthBeats("1/8")   // 0.5
 *     >>> noteLengthBeats("1/8d")  // 0.75
 *     >>> noteLengthBeats("1/4t")  // 0.6666666666666666
 *     >>> noteLengthBeats("2/1")   // 8
 */
export function noteLengthBeats(text) {
  const match = /^(\d+)\/(\d+)([dt]?)$/.exec(text);
  if (!match) throw new Error(`Not a note length: ${text}`);
  const base = 4 * Number(match[1]) / Number(match[2]);
  return match[3] === "d" ? base * 1.5 : match[3] === "t" ? base * 2 / 3 : base;
}

const n = (key, label, group, min, max, def, extra = {}) => ({key, label, group, kind: "number", min, max, default: def, curve: "lin", unit: "", ...extra});
const e = (key, label, group, options, def) => ({key, label, group, kind: "enum", options, default: def});
const b = (key, label, group, def) => ({key, label, group, kind: "bool", default: def});
const i = (key, label, group, min, max, def, extra = {}) => ({key, label, group, kind: "int", min, max, default: def, unit: "", ...extra});
const time = (key, label, group, def, max = 10) => n(key, label, group, 0.001, max, def, {curve: "exp", unit: "s"});
const freq = (key, label, group, def, min = 20, max = 20000) => n(key, label, group, min, max, def, {curve: "exp", unit: "Hz"});
const level = (key, label, group, def) => n(key, label, group, 0, 1, def, {unit: "%"});
const gainDb = (key, label, group, def = 0) => n(key, label, group, -18, 18, def, {unit: "dB"});

/** WebSurge (the Surge XT synth): macros per preset (Surge's n_customcontrollers), the preset a new channel starts with, and the synth's own parameter indices that automation can move. */
export const WEBSURGE_MACROS = 8;
export const WEBSURGE_DEFAULT_PRESET = "Factory/Pads/Bell Pad";
export const WEBSURGE_PARAMS = {cutoff: 308, resonance: 309};  // scene A, filter 1 (the order of Surge's parameter list, from the engine's metadata)
/** Value of a WebSurge macro or filter knob that means "not touched: keep the preset's own value". */
export const WEBSURGE_UNTOUCHED = 0.5;

/** Instrument types: label, short description, specs. */
export const INSTRUMENTS = {
  synth: {
    label: "Subtractive synth", icon: "mdi:sine-wave",
    specs: [
      e("wave1", "Wave 1", "Oscillators", WAVES, "saw"),
      e("wave2", "Wave 2", "Oscillators", WAVES, "saw"),
      i("osc2Semi", "Osc 2 semi", "Oscillators", -24, 24, 0, {unit: "st"}),
      n("osc2Detune", "Detune", "Oscillators", -100, 100, 7, {unit: "ct"}),
      level("oscMix", "Osc mix", "Oscillators", 0.5),
      i("unison", "Unison", "Oscillators", 1, 7, 1),  // voices per oscillator per note: 7 × 2 oscillators × polyphony is the CPU ceiling
      n("spread", "Spread", "Oscillators", 0, 100, 15, {unit: "ct"}),
      level("sub", "Sub", "Oscillators", 0),
      level("noise", "Noise", "Oscillators", 0),
      e("filterType", "Filter", "Filter", ["lowpass", "highpass", "bandpass"], "lowpass"),
      freq("cutoff", "Cutoff", "Filter", 4000),
      n("resonance", "Reso", "Filter", 0, 24, 1, {unit: "Q"}),
      n("filterEnv", "Env amt", "Filter", 0, 8, 0, {unit: "oct"}),
      level("keyTrack", "Key track", "Filter", 0.5),
      time("fA", "Attack", "Filter env", 0.005), time("fD", "Decay", "Filter env", 0.3), level("fS", "Sustain", "Filter env", 0), time("fR", "Release", "Filter env", 0.3),
      time("aA", "Attack", "Amp env", 0.005), time("aD", "Decay", "Amp env", 0.3), level("aS", "Sustain", "Amp env", 0.8), time("aR", "Release", "Amp env", 0.25),
      n("lfoRate", "LFO rate", "LFO", 0.05, 20, 4, {curve: "exp", unit: "Hz"}),
      n("lfoCutoff", "To cutoff", "LFO", 0, 4, 0, {unit: "oct"}),
      n("lfoPitch", "Vibrato", "LFO", 0, 100, 0, {unit: "ct"}),
      i("octave", "Octave", "Voice", -3, 3, 0),
      n("glide", "Glide", "Voice", 0, 1, 0, {unit: "s"}),
      b("mono", "Mono", "Voice", false),
      level("gain", "Gain", "Voice", 0.8),
    ],
  },
  fm: {
    label: "FM synth", icon: "mdi:waveform",
    specs: [
      e("algorithm", "Algorithm", "Operators", ["stack", "parallel", "pair"], "stack"),  // stack: 3→2→1; parallel: 2→1 and 3→1; pair: 2→1 plus 3 heard on its own
      n("ratio1", "Ratio 1", "Operators", 0.5, 16, 1, {curve: "exp", unit: "x"}),
      n("ratio2", "Ratio 2", "Operators", 0.25, 16, 2, {curve: "exp", unit: "x"}),
      n("ratio3", "Ratio 3", "Operators", 0.25, 16, 3, {curve: "exp", unit: "x"}),
      n("index2", "Index 2", "Operators", 0, 20, 3),
      n("index3", "Index 3", "Operators", 0, 20, 0),
      level("feedback", "Feedback", "Operators", 0),
      time("mA", "Attack", "Mod env", 0.001), time("mD", "Decay", "Mod env", 0.4), level("mS", "Sustain", "Mod env", 0.2), time("mR", "Release", "Mod env", 0.3),
      time("aA", "Attack", "Amp env", 0.002), time("aD", "Decay", "Amp env", 0.6), level("aS", "Sustain", "Amp env", 0.6), time("aR", "Release", "Amp env", 0.4),
      freq("cutoff", "Cutoff", "Tone", 18000),
      n("lfoPitch", "Vibrato", "Tone", 0, 100, 0, {unit: "ct"}),
      i("octave", "Octave", "Voice", -3, 3, 0),
      level("gain", "Gain", "Voice", 0.8),
    ],
  },
  sampler: {
    label: "Sampler", icon: "mdi:file-music-outline",
    specs: [
      {key: "sample", label: "Sample", group: "Sample", kind: "sample", default: "kick-punch"},
      i("tune", "Tune", "Sample", -24, 24, 0, {unit: "st"}),
      n("fine", "Fine", "Sample", -100, 100, 0, {unit: "ct"}),
      level("start", "Start", "Sample", 0),
      b("reverse", "Reverse", "Sample", false),
      b("oneShot", "One-shot", "Sample", true),  // plays to the end, ignoring note length (drums)
      time("attack", "Attack", "Envelope", 0.001, 2), time("release", "Release", "Envelope", 0.05, 5),
      freq("cutoff", "Cutoff", "Tone", 20000),
      n("resonance", "Reso", "Tone", 0, 24, 0.7, {unit: "Q"}),
      level("gain", "Gain", "Tone", 0.8),
    ],
  },
  voice: {
    label: "Penguin Voice", icon: "mdi:microphone-variant",
    specs: [
      n("formantShift", "Size", "Voice", -8, 8, 0, {unit: "st"}),  // moves every formant: negative is a bigger voice, positive a smaller one
      level("brightness", "Bright", "Voice", 0.5),
      level("breath", "Breath", "Voice", 0.1),
      level("ring", "Ring", "Voice", 0.3),  // the singer's formant near 2.8 kHz
      level("rough", "Rough", "Voice", 0.3),  // jitter and shimmer of the pulses
      level("dynamics", "Dynamics", "Voice", 0.5),  // how much louder notes also get brighter
      n("vibDepth", "Depth", "Vibrato", 0, 100, 35, {unit: "ct"}),
      n("vibRate", "Rate", "Vibrato", 2, 9, 5.6, {unit: "Hz"}),
      n("vibDelay", "Delay", "Vibrato", 0, 1, 0.25, {unit: "s"}),
      n("port", "Glide", "Phrasing", 0, 0.5, 0.07, {unit: "s"}),  // pitch slide between joined notes
      level("lead", "Lead", "Phrasing", 1),  // how much of a syllable's consonants sit before the beat
      n("consSpeed", "Consonants", "Phrasing", 0.4, 4, 1, {curve: "exp", unit: "x"}),
      level("scoop", "Scoop", "Phrasing", 0.3),
      level("tune", "Tuning", "Phrasing", 0.6),  // first formant follows high pitches
      level("drift", "Drift", "Phrasing", 1),
      i("octave", "Octave", "Voice", -3, 3, 0),
      level("gain", "Gain", "Voice", 0.8),
    ],
  },
  websurge: {
    label: "WebSurge", icon: "mdi:sawtooth-wave",
    specs: [
      {key: "patch", label: "Preset", group: "Preset", kind: "patch", default: WEBSURGE_DEFAULT_PRESET},  // an id from the WebSurge catalog: "Factory/Pads/Bell Pad"
      {key: "tweaks", label: "Edits", group: "Preset", kind: "tweaks", default: null},  // {[Surge parameter index]: 0..1} edits made in the WebSurge window, on top of the preset
      i("octave", "Octave", "Voice", -3, 3, 0),
      level("gain", "Gain", "Voice", 0.8),
      // The next ones are only sent to the synth once they leave 0.5 (the preset's own values stay otherwise): they exist so automation can move them.
      ...Array.from({length: WEBSURGE_MACROS}, (_, index) => level(`macro${index + 1}`, `Macro ${index + 1}`, "Macros", WEBSURGE_UNTOUCHED)),
      level("cutoff", "Cutoff", "Filter 1", WEBSURGE_UNTOUCHED), level("resonance", "Reso", "Filter 1", WEBSURGE_UNTOUCHED),
    ],
  },
  bass808: {
    label: "808 bass", icon: "mdi:speaker",
    specs: [
      time("decay", "Decay", "Body", 1.2, 6),
      i("pitchDrop", "Drop", "Body", 0, 24, 12, {unit: "st"}),
      time("dropTime", "Drop time", "Body", 0.04, 0.3),
      level("click", "Click", "Body", 0.3),
      level("drive", "Drive", "Tone", 0.3),
      freq("cutoff", "Cutoff", "Tone", 1200, 60, 12000),
      n("glide", "Glide", "Voice", 0, 0.5, 0.06, {unit: "s"}),  // overlapping notes slide (mono)
      i("octave", "Octave", "Voice", -3, 3, 0),
      level("gain", "Gain", "Voice", 0.7),
    ],
  },
};

/** Mixer insert effects: label, specs. Slots per mixer track are a list (no fixed count). */
export const EFFECTS = {
  eq: {
    label: "EQ", icon: "mdi:equalizer",
    specs: [
      freq("lowCut", "Low cut", "Cuts", 20), freq("highCut", "High cut", "Cuts", 20000),  // at the range ends the cut is off
      gainDb("lowGain", "Low", "Low shelf"), freq("lowFreq", "Freq", "Low shelf", 120, 30, 500),
      gainDb("midGain", "Mid", "Mid bell"), freq("midFreq", "Freq", "Mid bell", 1000, 150, 8000), n("midQ", "Q", "Mid bell", 0.3, 8, 1, {curve: "exp"}),
      gainDb("highGain", "High", "High shelf"), freq("highFreq", "Freq", "High shelf", 6000, 1500, 16000),
    ],
  },
  compressor: {
    label: "Compressor", icon: "mdi:arrow-collapse-vertical",
    specs: [
      n("threshold", "Thresh", "Dynamics", -60, 0, -18, {unit: "dB"}),
      n("ratio", "Ratio", "Dynamics", 1, 20, 4, {curve: "exp", unit: ":1"}),
      time("attack", "Attack", "Dynamics", 0.005, 0.5), time("release", "Release", "Dynamics", 0.15, 1.5),
      n("knee", "Knee", "Dynamics", 0, 30, 6, {unit: "dB"}),
      n("makeup", "Makeup", "Dynamics", -12, 24, 0, {unit: "dB"}),
      {key: "sidechain", label: "Sidechain", group: "Sidechain", kind: "track", default: ""},  // mixer track id that keys the gain reduction, "" = own input
    ],
  },
  reverb: {
    label: "Reverb", icon: "mdi:waves",
    specs: [
      n("decay", "Decay", "Space", 0.2, 12, 2.2, {curve: "exp", unit: "s"}),
      n("predelay", "Predelay", "Space", 0, 0.2, 0.02, {unit: "s"}),
      freq("damping", "Damping", "Space", 6000, 500, 16000),
      level("width", "Width", "Space", 1),
      level("mix", "Mix", "Mix", 0.3),
    ],
  },
  delay: {
    label: "Delay", icon: "mdi:repeat",
    specs: [
      e("time", "Time", "Echo", SYNC_LENGTHS, "1/8d"),
      n("feedback", "Feedback", "Echo", 0, 0.95, 0.4, {unit: "%"}),  // at 1 and above the echoes never die away and grow without bound
      b("pingpong", "Ping-pong", "Echo", true),
      freq("tone", "Tone", "Echo", 5000, 500, 16000),
      level("mix", "Mix", "Mix", 0.25),
    ],
  },
  distortion: {
    label: "Distortion", icon: "mdi:flash",
    specs: [
      e("mode", "Mode", "Drive", ["soft", "hard", "fold", "crush"], "soft"),
      level("drive", "Drive", "Drive", 0.4),
      i("bits", "Bits", "Crush", 1, 16, 8),  // 16 bits is the WAV output's own depth; more changes nothing
      i("downsample", "Downsample", "Crush", 1, 32, 1, {unit: "x"}),
      freq("tone", "Tone", "Mix", 12000, 500, 20000),
      level("mix", "Mix", "Mix", 1),
    ],
  },
  filter: {
    label: "Filter", icon: "mdi:tune-vertical",
    specs: [
      e("filterType", "Type", "Filter", ["lowpass", "highpass", "bandpass", "notch"], "lowpass"),
      freq("cutoff", "Cutoff", "Filter", 20000),
      n("resonance", "Reso", "Filter", 0, 20, 1, {unit: "Q"}),
      e("lfoSync", "LFO rate", "LFO", SYNC_LENGTHS, "1/4"),
      n("lfoDepth", "LFO depth", "LFO", 0, 4, 0, {unit: "oct"}),
      level("mix", "Mix", "Mix", 1),
    ],
  },
  chorus: {
    label: "Chorus", icon: "mdi:vector-combine",
    specs: [
      n("rate", "Rate", "Chorus", 0.05, 5, 0.6, {curve: "exp", unit: "Hz"}),
      n("depth", "Depth", "Chorus", 0, 20, 4, {unit: "ms"}),
      level("width", "Width", "Chorus", 1),
      level("mix", "Mix", "Mix", 0.4),
    ],
  },
};

/** Channel and mixer track parameters outside the instrument: automatable by these keys. */
export const CHANNEL_SPECS = [
  n("volume", "Volume", "Channel", 0, 1.25, 0.8, {unit: "%"}),  // linear amplitude gain; 1.25 ≈ +1.9 dB of headroom, as on a pattern-studio channel
  n("pan", "Pan", "Channel", -1, 1, 0),
];
export const MIXER_SPECS = [
  n("volume", "Volume", "Mixer", 0, 1.25, 0.8, {unit: "%"}),
  n("pan", "Pan", "Mixer", -1, 1, 0),
];

/**
 * Pure function. Default params object for a spec list.
 *
 * Examples:
 *     >>> defaults(EFFECTS.chorus.specs)  // {rate: 0.6, depth: 4, width: 1, mix: 0.4}
 */
export function defaults(specs) {
  return Object.fromEntries(specs.map(spec => [spec.key, spec.default]));
}

/**
 * Pure function. Map a spec's value to knob travel 0..1 (exp specs travel by ratio).
 *
 * Examples:
 *     >>> toNormal({min: 20, max: 20000, curve: "exp"}, 632.5)  // ≈ 0.5
 *     >>> toNormal({min: -1, max: 1, curve: "lin"}, 0)          // 0.5
 */
export function toNormal(spec, value) {
  const t = spec.curve === "exp" ? Math.log(value / spec.min) / Math.log(spec.max / spec.min) : (value - spec.min) / (spec.max - spec.min);
  return Math.min(1, Math.max(0, t));
}

/**
 * Pure function. Map knob travel 0..1 to a spec's value (rounded for int specs).
 *
 * Examples:
 *     >>> fromNormal({min: 20, max: 20000, curve: "exp"}, 0.5)  // ≈ 632.5
 *     >>> fromNormal({min: 1, max: 7, kind: "int"}, 0.5)        // 4
 */
export function fromNormal(spec, t) {
  const value = spec.curve === "exp" ? spec.min * (spec.max / spec.min) ** t : spec.min + t * (spec.max - spec.min);
  return spec.kind === "int" ? Math.round(value) : value;
}

/**
 * Pure function. Short readable text for a spec value ("4.0 kHz", "120 ms", "-6.0 dB", "50%").
 *
 * Examples:
 *     >>> formatValue({unit: "Hz"}, 4000)   // "4.0 kHz"
 *     >>> formatValue({unit: "s"}, 0.12)    // "120 ms"
 *     >>> formatValue({unit: "%"}, 0.5)     // "50%"
 *     >>> formatValue({kind: "bool"}, true) // "On"
 */
export function formatValue(spec, value) {
  if (spec.kind === "bool") return value ? "On" : "Off";
  if (spec.kind === "enum" || spec.kind === "sample" || spec.kind === "track") return String(value);
  if (spec.key === "pan") return Math.abs(value) < 0.005 ? "C" : `${Math.round(Math.abs(value) * 100)}${value < 0 ? "L" : "R"}`;
  switch (spec.unit) {
    case "Hz": return value >= 1000 ? `${(value / 1000).toFixed(1)} kHz` : `${Math.round(value)} Hz`;
    case "s": return value < 1 ? `${Math.round(value * 1000)} ms` : `${value.toFixed(2)} s`;
    case "%": return `${Math.round(value * 100)}%`;
    case "dB": return `${value > 0 ? "+" : ""}${value.toFixed(1)} dB`;
    case "st": case "oct": case "x": case "Q": case "ms": case "ct": case ":1": return `${Number(value.toFixed(2))} ${spec.unit}`;
    default: return spec.kind === "int" ? String(value) : value.toFixed(2);
  }
}

/**
 * Pure function. Find a spec by key in an instrument type, effect type, or the channel/mixer lists.
 *
 * Args:
 *     table ("instrument" | "effect" | "channel" | "mixer"): which list
 *     type (string): instrument or effect type (ignored for channel and mixer)
 *     key (string): param key
 *
 * Examples:
 *     >>> findSpec("instrument", "synth", "cutoff").unit  // "Hz"
 *     >>> findSpec("channel", null, "pan").min            // -1
 */
export function findSpec(table, type, key) {
  const list = table === "instrument" ? INSTRUMENTS[type].specs : table === "effect" ? EFFECTS[type].specs : table === "channel" ? CHANNEL_SPECS : MIXER_SPECS;
  const spec = list.find(each => each.key === key);
  if (!spec) throw new Error(`No ${table} param ${key}${type ? ` on ${type}` : ""}`);
  return spec;
}
