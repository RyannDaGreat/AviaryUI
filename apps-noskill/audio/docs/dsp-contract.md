# DSP contract for Penguin Audio (src/lib/dsp/effects.js)

Pure JavaScript ES modules, no dependencies, no DOM/Web Audio (must run in Node 24 AND in a browser Web Worker).
Audio = `Float32Array[]` (1 or 2 channels, all same length, samples nominally in [-1, 1]), plus `sr` sample rate (Hz).
`src/lib/dsp/fft.js` already exists (`createFFT(n)`, `hann(n)`); reuse it.

## Exports of `src/lib/dsp/effects.js`

```js
export const EFFECTS;          // object: id -> effect definition (below)
export const EFFECT_ORDER;     // array of ids, menu order
export function runEffect(id, chans, sr, params, hooks) // -> Float32Array[] (NEW arrays; never mutate input)
export function defaultParams(id)                       // -> { key: default, ... }
export function getNoiseProfile(chans, sr)              // -> { fftSize, mean: Float32Array, std: Float32Array, sr }  (see noise reduction)
```
`hooks` is optional: `{ progress?(0..1) }`.

Effect definition:
```js
{ id, name, description,
  lengthMode: 'same' | 'tail' | 'change',   // 'same': output length === input length.
                                            // 'tail': output may be longer (reverb/echo tail); runEffect returns input.length + tail samples when params.tail is true (default true), else same length.
                                            // 'change': length changes (tempo, change speed): ripple edit.
  params: [ { key, label, type:'range'|'checkbox'|'select', min, max, step, default, unit, options?:[{value,label}] } ],
  process(chans, sr, params, hooks) -> Float32Array[] }
```
`runEffect` must fill defaults for missing params and clamp ranges. It must handle empty input (length 0) by returning copies, and mono and stereo.

## Required effects (ids)
1. `amplify` {gainDb -40..40 (0 default 6?), allowClip checkbox default false}. If allowClip false, limit gain so peak <= 1.0 (do NOT hard clip; scale reduces).
2. `normalize` {peakDb -40..0 default -1, removeDC checkbox default true, stereoIndependent checkbox default false}.
3. `eq` {bands: 10 numbers in dB (-24..24), centred at 31,62,125,250,500,1k,2k,4k,8k,16k Hz (use sr-aware clamp below Nyquist*0.95)}. Implemented with cascaded RBJ biquads (peaking; first band low-shelf, last high-shelf). `params.bands` is an array (type:'bands'); default zeros. Also export `eqResponse(bands, sr, freqs: Float32Array) -> Float32Array (dB)` for the UI curve.
4. `compressor` {thresholdDb -60..0 (-18), ratio 1..20 (3), attackMs 0.1..200 (10), releaseMs 10..2000 (150), kneeDb 0..24 (6), makeupDb -12..24 (0), autoMakeup checkbox (true)} - feed-forward, stereo-linked detection (max of channels), log-domain smoothing.
5. `limiter` {ceilingDb -20..0 (-1), releaseMs 1..500 (50), lookaheadMs 0..10 (3)} - look-ahead true-ish limiter: output peak must never exceed ceiling (+0.001 tolerance) - guarantee by final safety pass.
6. `noisegate` {thresholdDb -80..0 (-45), reductionDb 0..80 (40... as attenuation when closed), attackMs 0.1..100 (5), holdMs 0..1000 (80), releaseMs 5..2000 (150)} - envelope follower (RMS/peak mix), stereo-linked.
7. `noisereduction` {profile (object from getNoiseProfile, type:'profile', required), reductionDb 0..48 (12), sensitivity 0..12 (6) in dB above mean noise, smoothing 0..6 bands (3), attackSmooth ms... optional}. STFT-based (fftSize 2048, Hann, 75% overlap, proper overlap-add normalisation). Per-bin threshold T_k = mean_k * 10^(sensitivity/20) (+ std influence ok). Gain per bin = soft gate toward floor 10^(-reductionDb/20) using Wiener-like rule, smoothed across frequency and time (to avoid musical noise). If profile missing, throw Error('Noise profile required'). If profile.sr differs from sr, resample profile bins by interpolation. Must reduce stationary white noise by roughly the requested dB while leaving a loud tone/speech-like signal mostly intact (test this).
8. `reverb` {roomSize 0..100 (60), damping 0..100 (50), wetDb -40..6 (-8), dryDb -40..6 (0), preDelayMs 0..200 (10), stereoWidth 0..100 (100), tail checkbox true}. Freeverb-style (8 combs + 4 allpass per channel, stereo spread), mono input is expanded to stereo output? NO - output channel count equals input channel count unless width>0 and mono: keep mono->mono (sum of L/R wet) for simplicity. Tail length ~ roomSize-dependent up to 4 s (compute until the decay is -60 dB; cap 5 s).
9. `echo` {delayMs 1..2000 (350), decay 0..95 percent (45 → feedback = decay/100), pingPong checkbox false (stereo only), tail checkbox true}. Tail extends until the echoes fall below -60 dB (cap 8 s).
10. `pitchshift` {semitones -12..12 (step 0.1 default 3), cents? not needed, preserveFormants no}. Length preserved ('same'). Implement as WSOLA/phase-vocoder time stretch + resampling. Check pitch accuracy within 3 cents on a sine and no big level change. Must be reasonably clean on voice/music (WSOLA with 20-40ms windows, correlation search; or phase vocoder with phase locking). For stereo, use the SAME alignment for both channels (derive from mono sum) so image is preserved.
11. `tempo` {percent -50..100 (default 20)}: change tempo without changing pitch; output length ≈ input / (1+percent/100). lengthMode 'change'.
12. `changespeed` {percent -50..100 (default 25)}: resample (speed+pitch change together), windowed-sinc or cubic interpolation. lengthMode 'change'.
13. `reverse` {} .
14. `invert` {}.
15. `fadein` {shape select: linear|exponential|logarithmic|scurve (default linear)}, `fadeout` same. Apply over the entire buffer provided (the app passes the selection).
16. `dcremove` {} - high-pass at ~10 Hz or subtract mean (mean subtraction is fine).
17. `silence`? no (app does it). `crossfade`? no.
18. `bassboost`? no. Keep list to above.

Also export helper functions useful to others (named exports): `dbToLin(db)`, `linToDb(lin)`, `resampleLinear/cubic(chan, ratio)`, `timeStretchWSOLA(chans, factor, sr)`, `peakOf(chans)`, `rmsOf(chans)`.

`EFFECT_ORDER`: amplify, normalize, fadein, fadeout, eq, compressor, limiter, noisegate, noisereduction, reverb, echo, pitchshift, tempo, changespeed, reverse, invert, dcremove.

Performance: process 5 minutes of stereo 44.1kHz in a few seconds per effect (avoid per-sample allocation, use typed arrays). Call hooks.progress periodically for the heavy ones.

## Tests
Write `test/dsp.test.mjs` runnable with `node test/dsp.test.mjs` (plain asserts, no framework) verifying each effect (levels, lengths, frequencies via FFT, limiter ceiling, noise reduction attenuation of white noise >= 8 dB with a 440 Hz tone retained within 2 dB, tempo length ratio, pitch shift frequency, reverse identity, etc.). All must pass.
