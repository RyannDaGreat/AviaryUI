/**
 * Shared data shapes of Penguin Audio (JSDoc typedefs only; no runtime code).
 *
 * Every time position and length is an integer count of samples at the project's sample rate, so edits are sample
 * accurate. Audio arrays are immutable once made: an edit makes new Float32Arrays (or subarray views) and never writes
 * into an existing one, so undo snapshots can share them.
 *
 * @typedef {Float32Array[]} Channels  One Float32Array per channel (1 = mono, 2 = stereo [left, right]), all the same length.
 *
 * @typedef {object} Clip  A piece of audio placed on a track.
 * @property {string} id
 * @property {string} name
 * @property {number} start      Timeline position of the clip's first sample (samples, >= 0)
 * @property {Channels} channels The clip's audio
 * @property {number} gain       Linear clip gain (1 = unchanged)
 * @property {number} fadeIn     Fade-in length in samples from the clip start (0 = none)
 * @property {number} fadeOut    Fade-out length in samples before the clip end (0 = none)
 *
 * @typedef {object} EnvelopePoint  One point of a track's volume envelope; linear interpolation between points.
 * @property {number} t  Timeline position (samples)
 * @property {number} v  Linear gain at that position (0..1; 1 = unchanged, drawn at the top of the lane)
 *
 * @typedef {object} Track
 * @property {string} id
 * @property {string} name
 * @property {number} color      Index into the track colour palette (0..7)
 * @property {number} volume     Track fader in dB (0 = unchanged)
 * @property {number} pan        -1 (left) .. 1 (right)
 * @property {boolean} mute
 * @property {boolean} solo
 * @property {'wave'|'spectrum'|'both'} view
 * @property {number} height     Height in whole squares (rows of the track header)
 * @property {Clip[]} clips      Sorted by start, never overlapping
 * @property {EnvelopePoint[]} envelope  Sorted by t; empty = flat 1
 *
 * @typedef {object} Label  A labelled region (start === end for a point label).
 * @property {string} id
 * @property {number} start  samples
 * @property {number} end    samples
 * @property {string} text
 *
 * @typedef {object} Project
 * @property {number} version     File format version (1)
 * @property {string} name
 * @property {number} sampleRate  Hz; every clip is at this rate
 * @property {Track[]} tracks
 * @property {Label[]} labels
 *
 * @typedef {object} EffectParam  One control of an effect's panel.
 * @property {string} key
 * @property {string} label       Short, shown in the panel
 * @property {'number'|'select'|'bool'} [type]  default 'number'
 * @property {number} [min]
 * @property {number} [max]
 * @property {number} [step]
 * @property {string} [unit]      'dB', 'Hz', 'ms', '%', 's', 'x', 'st'
 * @property {number|string|boolean} default
 * @property {{value: string, label: string}[]} [options]  for 'select'
 *
 * @typedef {object} EffectContext  Extra inputs some effects need.
 * @property {Channels|null} [noiseProfile]  A noise sample picked by the user (Noise reduction)
 * @property {Channels|null} [control]       The mix of the unselected tracks over the same range (Auto duck)
 *
 * @typedef {object} Effect
 * @property {string} id
 * @property {string} name
 * @property {string} icon        Iconify mdi name, e.g. "mdi:volume-high"
 * @property {string} group       'Volume' | 'EQ & filters' | 'Dynamics' | 'Restoration' | 'Space' | 'Time & pitch' | 'Fades'
 * @property {EffectParam[]} params
 * @property {(channels: Channels, sampleRate: number, params: object, context: EffectContext) => Promise<Channels>} apply
 *   Returns new arrays. Same length as the input, except effects that change duration (tempo change).
 */

export {};
