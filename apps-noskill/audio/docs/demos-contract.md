# Demo sessions contract for Penguin Audio (src/lib/demos/)

Pure JS ES modules, no dependencies, no DOM, runnable in Node 24 and in the browser. Everything is SYNTHESIZED in code (no audio files, no network). Original content only.
Self-contained: do NOT import from `effects.js` (another agent is writing it); write your own small helpers in `src/lib/demos/synth.js` (oscillators, biquad resonator/filters, ADSR, simple reverb/delay, noise with seeded PRNG so output is deterministic, soft clipper...). `src/lib/dsp/fft.js` exists if you need an FFT.

## Exports of `src/lib/demos/index.js`

```js
export const DEMOS = [
  { id, title, tagline, description, icon: 'mic'|'wave'|'broom', build(sr, hooks) -> Promise<DemoSpec> }, ...
];
```
`hooks` optional: `{ progress?(0..1) }`; `await` a microtask/`setTimeout(0)` between heavy sections so UI stays alive when run on the main thread. Total build time must be under ~3 s in Node for each demo at sr=44100.

```js
DemoSpec = {
  name: string,
  notes: string[],                // 4-8 short bullet lines: what the session contains and what to try ("Select the noise-only label region, then Effect > Noise Reduction > Get Noise Profile" etc.)
  tracks: [{
    name: string, color: 0..7,    // palette index
    gainDb: number, pan: -1..1, mute?: bool, solo?: bool,
    view: 'wave' | 'spec' | 'multi',   // 'multi' = waveform and spectrogram stacked
    height?: number,              // px, default 120; 'multi' ~220
    clips: [{
      name: string,
      start: number,              // seconds on timeline
      channels: Float32Array[],   // 1 or 2 channels, same length, at sample rate `sr`
      gain?: number,              // linear clip gain, default 1
      fadeIn?: number, fadeOut?: number,   // seconds, default 0
      env?: [{ t: seconds_from_clip_start, g: linear_gain 0..2 }]   // volume envelope (breakpoints, linear interpolation, sorted by t)
    }]
  }],
  labels: [{ start: seconds, end: seconds, text: string }],   // end === start for point labels
  selection?: { start: seconds, end: seconds },                // initial selection (optional)
  selectTrack?: number,           // index of initially selected track
}
```
Peak level of the final mix of every demo must stay below 0 dBFS (aim for about -3 dBFS peak, sensible loudness, no clipping).

## Required demos (ids)
1. `podcast` "Podcast Intro": duration ~28 s. Tracks: "Host voice" (synthesized formant-speech: glottal pulse/sawtooth source with vibrato + prosody (pitch contour per phrase), through 3-4 resonant formant filters following vowel sequences, with consonant-like noise bursts/fricatives and syllable amplitude envelopes — several phrases (e.g. 3 spoken phrases with pauses; it need not be intelligible but must sound speech-like/rhythmic, "robotic announcer" is OK), mono, a little room); "Music bed" (stereo, ~100 BPM, original loop: chord pad + bass + soft arpeggio + simple kick/hat/snare; 4-6 bars intro at full level, then it must be DUCKED under the voice with a volume envelope on the clip (env breakpoints: ~ -15 dB while the host speaks with ~0.4 s smooth ramps, up again in the gaps/outro) plus a fadeOut at the end; "Jingle stinger" (short bright arpeggio/pluck stinger, stereo, placed at start and again near the end as a second clip); "Sound FX" (a whoosh riser into the first phrase). Labels: Intro, Host, Music bed up, Outro etc. Make it sound like a real produced podcast opener.
2. `sounddesign` "Sound Design Lab": ~20 s. Tracks (use view 'spec' or 'multi' on some so the spectrogram looks beautiful): "Laser sweep" (exponential chirps with FM, stereo with panning movement baked into the audio, short echo), "Impact boom" (pitch-dropping sine + filtered noise burst + sub, long reverb-like tail, stereo), "Engine drone" (detuned saws + slowly sweeping lowpass + amplitude wobble, stereo, long clip with fades), "Glitch bells" (random-pitched FM bell/metallic blips in a rhythmic pattern, stereo wide), "Riser" (noise sweep rising + tone). Clips deliberately offset in time (time-shift candidates), a few clips with envelope/fades, labels at the events (Laser, Boom, Riser, Drop). 
3. `noisy` "Noisy Recording Rescue": ~16 s mono voice-like recording (same kind of formant speech synth as #1 but a different voice/pitch, you may duplicate code into synth.js) containing: 1.8 s of noise-only room tone at the start (so a noise profile can be taken), then ~3 phrases of speech with gaps, plus ARTIFACTS: broadband hiss (about -34 dB RMS relative, so speech-to-noise ~ 20 dB), 50/60 Hz mains hum with harmonics (60,120,180,240 Hz), a few mic pops/clicks, a slow low-frequency rumble, and a loud peak that clips (soft) at one point. Also a second track "Reference (clean)" muted by default containing the clean speech without artifacts so the result can be A/B-compared. Labels: "Noise only (select this for the profile)", "Phrase 1", "Hum", "Click", etc. `selection` = the noise-only region; `selectTrack` = 0.
4. (optional, nice) `beat` "Beat Sketch": ~16 s loop-based drum + bass + lead sketch with several short clips (to show splitting/duplicating/arrangement), labels per section.

## Quality bar
Make it genuinely musical/impressive: proper envelopes (no clicks at clip boundaries), stereo width, sensible mixing levels, fades. Verify in Node (`node test/demos.test.mjs`): each demo builds, spec shape is valid (channel equality, finite values, no NaN), peak < 1, durations, labels in range, noise demo has noise-only region RMS clearly lower than speech and hum present at 60 Hz (check via FFT). Also write a helper `test/dump-demo.mjs <id>` that renders the mix of a demo to a WAV file in /tmp for manual inspection, and print an ASCII spectrogram summary if you want to sanity check content. Spend real effort on how it sounds: use analysis (spectral centroid per section, envelope, peak) since you cannot listen.
