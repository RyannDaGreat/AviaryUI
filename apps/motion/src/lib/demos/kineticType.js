// Demo "Kinetic type": fifteen seconds of words hitting the beats of "Pulse house". A count-in on the build, slams and
// flips on the drops, one slow outlined word on the break, then a word per beat with glitch cuts between them.
// Motion-design generators sit behind it under a wave warp, the background changes on each section with a glitch
// cut, and chromatic aberration spikes on every beat of the drops.

import {demoProject, addGenerator, addMusic, addMediaClip, addTitle, addClip, fx, transition, keys, transform, sectionMarkers, checked} from "./kit.js";

const BIG = {font: "Bebas Neue", weight: 400};
const YELLOW = [1, 0.85, 0.2], PINK = [1, 0.3, 0.6], CYAN = [0.3, 0.95, 1];
const GLITCH = 0.24;  // seconds of each background glitch cut, centred on the section's downbeat
const WORD_GLITCH = 0.12;  // seconds of the glitch between per-beat words
const PUNCH = 1.18;  // scale a per-beat word lands at before settling to 1
const BEAT_ABERRATION = 12, REST_ABERRATION = 1;  // px of colour fringing on a drop beat and between
const FADE = 0.5;  // seconds

/**
 * Pure function. Scale keys that punch to `peak` on a clip's first frame and settle by `settle` seconds.
 *
 * @param {number} peak
 * @param {number} settle
 * @returns {{keys: Array}}
 *
 * @example punch(1.2, 0.3).keys.map(key => key.v) // [1.2, 1]
 */
export const punch = (peak, settle) => keys([[0, peak, "expoOut"], [settle, 1]]);

/**
 * Near-pure function (new ids). Builds the project.
 *
 * @returns {object} Project
 *
 * @example buildKineticType().name // "Kinetic type"
 */
export function buildKineticType() {
  const {project, track} = demoProject("Kinetic type", ["Finish", "Caption", "Words", "Overlay", "Background"], ["Music"]);
  const {media: music, plan} = addMusic(project, "pulse-house", {seed: 2, duration: 15.5});
  const [intro, build, drop1, pause, drop2, outro] = plan.sections;
  const end = plan.duration, bar = plan.bar, beat = plan.beat;
  const wave = (amplitude, speed = 1.5) => fx("wave", {amplitude, frequency: 3, speed});

  // Background: a new generator per section, glitch-cut on each downbeat, all under a wave warp.
  // [section start, scene, wave amplitude px, exposure EV (busy scenes sit darker under the words)]
  const scenes = [
    [intro.start, addGenerator(project, "liquidGradient", {color1: [0.5, 0.05, 0.4], color2: [0.06, 0.04, 0.25], color3: [0.05, 0.35, 0.6], color4: [0.9, 0.25, 0.3], warp: 1.6, speed: 1.4}), 14, 0],
    [drop1.start, addGenerator(project, "kaleidoscope", {segments: 10, hue: 0.55, speed: 1.6}), 26, -0.35],
    [pause.start, addGenerator(project, "gradient", {colorA: [0.03, 0.02, 0.1], colorB: [0.35, 0.08, 0.45], angle: 60, radial: true, drift: 1, grain: 0.4}), 0, 0],
    [drop2.start, addGenerator(project, "hyperspace", {tint: [1, 0.55, 0.85], nebula: [0.7, 0.1, 0.4], streaks: 1.6, speed: 2.2}), 20, -0.3],
    [outro.start, addGenerator(project, "synthwave", {gridColor: [0.3, 0.9, 1], sunTop: [1, 0.9, 0.4], sunBottom: [1, 0.3, 0.6], glow: 1.4, speed: 2}), 8, 0],
  ];
  const cut = i => i === 0 ? 0 : scenes[i][0] - GLITCH / 2;
  scenes.forEach(([, scene, warp, exposure], i) => {
    const start = cut(i), duration = (i + 1 < scenes.length ? cut(i + 1) : end) - start;
    addMediaClip(project, track.Background, scene, start, duration, {
      transition: i ? transition("glitch", GLITCH, {intensity: 1.5}, "linear") : null,
      transform: transform({scale: keys([[0, 1.08, "linear"], [duration, 1.18]])}),
      effects: [wave(warp), fx("grade", {contrast: 1.12, saturation: 1.15, exposure})],
    });
  });
  // The break: soft bokeh over the dark gradient
  addMediaClip(project, track.Overlay, addGenerator(project, "bokeh", {colorA: [1, 0.55, 0.8], colorB: [0.5, 0.6, 1], density: 1.2, size: 1.3, speed: 0.6}),
    pause.start, pause.end - pause.start, {blend: "screen", opacity: keys([[0, 0], [beat, 0.9], [bar - beat, 0.9], [bar, 0]])});

  // Words
  const word = (preset, look, start, duration, fields = {}) => addTitle(project, track.Words, preset, {...BIG, shadow: 0.5, ...look}, start, duration, fields);
  word("tracking", {text: "TURN IT UP", font: "Futura PT Medium", size: 96, letterSpacing: 0.3, inDuration: 1.2, outDuration: 0.25}, beat / 2, intro.end - beat / 2);
  ["THREE", "TWO", "ONE", "GO"].forEach((text, i) => word("pop", {text, size: i === 3 ? 360 : 280, accent: YELLOW, color: i === 3 ? YELLOW : [1, 1, 1], inDuration: 0.12, outDuration: 0.04},
    build.start + i * bar / 4, bar / 4, {transform: transform({scale: punch(PUNCH, beat * 0.8), rotation: [-4, 3, -2, 0][i]})}));
  word("slam", {text: "WORDS\nTHAT HIT", size: 230, accent: YELLOW, inDuration: beat * 3, outDuration: 0.15}, drop1.start, bar);
  word("flip", {text: "ON EVERY BEAT", font: "Space Grotesk", weight: 700, size: 150, accent: PINK, inDuration: beat * 2, outDuration: 0.2}, drop1.start + bar, bar, {
    transition: transition("glitch", WORD_GLITCH, {intensity: 1}, "linear"),
    transform: transform({scale: keys([[0, 1, "linear"], [bar, 1.12]]), rotation: -3}),
  });
  word("outline", {text: "breathe", font: "Playfair Display", weight: 700, italic: true, size: 210, accent: [1, 0.75, 0.85], inDuration: bar * 0.6, outDuration: beat}, pause.start, pause.end - pause.start, {
    transform: transform({scale: keys([[0, 0.92, "linear"], [pause.end - pause.start, 1.04]])}),
  });
  const beatWords = [["pop", "CUT", YELLOW], ["glitch", "SLAM", CYAN], ["pop", "GLITCH", PINK], ["glitch", "WARP", YELLOW]];
  beatWords.forEach(([preset, text, colour], i) => word(preset, {text, size: 330, color: colour, accent: colour, inDuration: 0.1, outDuration: 0.04},
    drop2.start + i * beat, beat, {
      transition: i ? transition("glitch", WORD_GLITCH, {intensity: 1.2}, "linear") : null,
      transform: transform({scale: punch(PUNCH, beat * 0.7), rotation: [-3, 2, -2, 3][i]}),
    }));
  word("split", {text: "KINETIC TYPE", font: "Futura PT Medium", size: 150, letterSpacing: 0.12, subtitle: "set to the beat", accent: CYAN, inDuration: beat * 2, outDuration: 0.2},
    drop2.start + bar, bar, {transition: transition("glitch", WORD_GLITCH, {intensity: 1.2}, "linear")});
  word("wipe", {text: "MADE IN PENGUIN MOTION", font: "Inter", weight: 800, size: 104, accent: PINK, inDuration: beat * 2, outDuration: beat}, outro.start + beat / 2, outro.end - outro.start - beat);

  // Caption: a monospace readout through the drops
  const caption = (text, start, duration) => addTitle(project, track.Caption, "typewriter", {text, size: 34, align: "left", x: 0.05, y: 0.92, shadow: 0.6, accent: CYAN, inDuration: 0.6, outDuration: 0.2}, start, duration);
  caption(`124 bpm · drop 1`, drop1.start + beat, bar * 2 - beat * 2);
  caption(`124 bpm · drop 2`, drop2.start + beat, bar * 2 - beat * 2);

  // Finish: aberration on every drop beat, a fade at both ends
  const dropBeats = plan.beatTimes.filter(t => (t >= drop1.start && t < drop1.end) || (t >= drop2.start && t < drop2.end));
  const spikes = dropBeats.flatMap(t => [[t - 0.01, REST_ABERRATION, "linear"], [t, BEAT_ABERRATION, "expoOut"], [t + beat * 0.7, REST_ABERRATION]]);
  addClip(project, {trackId: track.Finish, kind: "adjustment", name: "Finish", start: 0, duration: end, effects: [
    fx("aberration", {amount: keys([[0, REST_ABERRATION], ...spikes])}),
    fx("vignette", {amount: 0.45, radius: 0.8, softness: 0.5}),
    fx("grain", {amount: 0.05, size: 1.4}),
    fx("grade", {exposure: keys([[0, -6, "easeOut"], [beat, 0], [end - FADE, 0, "easeIn"], [end, -8]])}),
  ]});

  addMediaClip(project, track.Music, music, 0, end, {volume: keys([[end - FADE, 1, "easeIn"], [end, 0]])});
  project.markers = sectionMarkers(plan);
  return checked(project);
}
