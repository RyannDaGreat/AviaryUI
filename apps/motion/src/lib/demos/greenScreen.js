// Demo "Green-screen composite": a dancing penguin and a spinning gem, both shot on green, keyed with the chroma key
// over generated scenes to "Pocket pop". The penguin slides in on the verse, the gem drops in with a bounce and bobs
// under a glow, and on the chorus the background wipes from the aurora shore to a sunset sea while the penguin's
// colour-match grade swings from cool to warm with it, so the keyed subject always sits in its light.

import {demoProject, addGenerator, addMusic, addMediaClip, addTitle, addClip, fx, transition, keys, transform, sectionMarkers, checked} from "./kit.js";

const GEM_COLOUR = [1, 0.4, 0.75];
const WIPE = 0.6;  // seconds of the background wipe, centred on the chorus downbeat
const OFFSTAGE_X = -1400;  // project pixels: the penguin starts fully left of the frame
const MUSIC_FADE = 1.2;  // seconds

// The penguin's colour match to each background: cool and dim under the aurora, warm and bright at sunset
const MATCH_AURORA = {exposure: -0.3, temperature: -0.32, tint: 0.04, gain: [-0.05, 0.02, 0.07], lift: [0, 0.015, 0.03], saturation: 0.85};
const MATCH_SUNSET = {exposure: -0.05, temperature: 0.36, tint: -0.03, gain: [0.08, 0.02, -0.06], lift: [0.025, 0.005, -0.01], saturation: 1.05};

/**
 * Pure function. Keyframes that move every listed grade param from one look to another between two clip times.
 *
 * @param {object} from - Grade params
 * @param {object} to - Grade params (same keys)
 * @param {number} t0
 * @param {number} t1
 * @returns {object} Grade params, each a two-key track
 *
 * @example gradeShift({exposure: -0.3}, {exposure: 0}, 6, 7).exposure.keys.map(key => key.v) // [-0.3, 0]
 */
export const gradeShift = (from, to, t0, t1) => Object.fromEntries(Object.keys(from).map(key => [key, keys([[t0, from[key]], [t1, to[key]]])]));

/**
 * Pure function. Keys for a gentle float: up and down by `height` once per `period`, from t0 to t1.
 *
 * @param {number} base - Resting value
 * @param {number} height - Amplitude
 * @param {number} period - Seconds per full bob
 * @param {number} t0
 * @param {number} t1
 * @returns {Array<[number, number, string]>}
 *
 * @example bob(0, 20, 2, 0, 2) // [[0, 0, "easeInOut"], [1, -20, "easeInOut"], [2, 0, "easeInOut"]]
 */
export function bob(base, height, period, t0, t1) {
  const count = Math.floor((t1 - t0) / (period / 2));
  return Array.from({length: count + 1}, (_, i) => [t0 + i * period / 2, base - (i % 2) * height, "easeInOut"]);
}

/**
 * Near-pure function (new ids). Builds the project.
 *
 * @returns {object} Project
 *
 * @example buildGreenScreen().name // "Green-screen composite"
 */
export function buildGreenScreen() {
  const {project, track} = demoProject("Green-screen composite", ["Titles", "Look", "Gem", "Penguin", "Background"], ["Music"]);
  const {media: music, plan} = addMusic(project, "pocket-pop", {seed: 3});
  const [intro, verse, chorus, outro] = plan.sections;
  const end = plan.duration, bar = plan.bar, beat = plan.beat;

  // Background: the aurora shore, wiped to a sunset sea on the chorus
  const shore = addGenerator(project, "aurora", {intensity: 1.5, haze: 0.4, speed: 0.8});
  const sea = addGenerator(project, "oceanSunset", {sunHeight: 0.12, haze: 0.4, waves: 1});
  const wipeAt = chorus.start - WIPE / 2;
  addMediaClip(project, track.Background, shore, 0, wipeAt, {effects: [fx("blur", {radius: 3})]});  // a touch of depth of field behind the subject
  addMediaClip(project, track.Background, sea, wipeAt, end - wipeAt, {in: 4, transition: transition("wipe", WIPE, {angle: 0, softness: 0.15}), effects: [fx("blur", {radius: 3})]});

  // Penguin: keyed, slides in on the verse, takes centre stage on the chorus, colour-matched to each background
  const penguin = addGenerator(project, "penguinGreen", {scarf: [0.95, 0.75, 0.2], spill: 1}, {name: "Dancing penguin"});
  const local = t => t - verse.start, home = -470, stage = 0, aside = 380;  // project px: left of the title, centre stage, clear of the closing lower-third
  addMediaClip(project, track.Penguin, penguin, verse.start, end - verse.start, {
    transform: transform({
      x: keys([[0, OFFSTAGE_X, "expoOut"], [beat * 2, home], [local(chorus.start) - beat, home, "backOut"], [local(chorus.start) + beat, stage],
        [local(outro.start - bar) - beat, stage, "smooth"], [local(outro.start - bar) + beat, aside]]),
      y: keys([[local(chorus.start) - beat, 150, "backOut"], [local(chorus.start) + beat, 120]]),
      scale: keys([[local(chorus.start) - beat, 0.58, "backOut"], [local(chorus.start) + beat, 0.66]]),
      rotation: keys([[0, 8, "expoOut"], [beat * 2, 0]]),
    }),
    effects: [
      fx("chromakey", {similarity: 0.34, smoothness: 0.1, spill: 0.75}),
      fx("grade", gradeShift(MATCH_AURORA, MATCH_SUNSET, local(wipeAt), local(wipeAt + WIPE))),
    ],
  });

  // Gem: keyed, drops in with a bounce, floats, glows
  const gem = addGenerator(project, "gemGreen", {color: GEM_COLOUR, speed: 1.3}, {name: "Spinning gem"});
  const gemStart = verse.start + bar;
  const rest = -250, drop = beat * 2, gemLocal = t => t - gemStart;
  addMediaClip(project, track.Gem, gem, gemStart, end - gemStart, {
    transform: transform({
      x: keys([[gemLocal(chorus.start), 540, "smooth"], [gemLocal(chorus.start) + bar / 2, 640]]),
      y: keys([[0, -900, "bounce"], [drop, rest], ...bob(rest, 26, bar, drop + beat, end - gemStart)]),
      scale: 0.38,
    }),
    effects: [
      fx("chromakey", {similarity: 0.3, smoothness: 0.08, spill: 0.7}),
      fx("glow", {threshold: 0.5, radius: 50, intensity: 1.6, tint: GEM_COLOUR}),
    ],
  });

  // Look: one finishing grade over the composite
  addClip(project, {trackId: track.Look, kind: "adjustment", name: "Look", start: 0, duration: end, effects: [
    fx("grade", {contrast: 1.06, saturation: 1.06, exposure: keys([[0, -6, "easeOut"], [beat, 0], [end - MUSIC_FADE, 0, "easeIn"], [end, -8]])}),
    fx("vignette", {amount: 0.4, radius: 0.8, softness: 0.5}),
    fx("grain", {amount: 0.05, size: 1.3}),
  ]});

  // Titles
  addTitle(project, track.Titles, "split", {text: "SHORE LEAVE", subtitle: "a three-layer composite", size: 120, y: 0.42, accent: [0.4, 1, 0.75]}, beat / 2, intro.end + beat - beat / 2);
  addTitle(project, track.Titles, "slam", {text: "SAME PENGUIN\nNEW WORLD", size: 150, align: "left", x: 0.07, y: 0.24, inDuration: 0.9, outDuration: 0.3}, chorus.start + beat, bar * 1.5);
  addTitle(project, track.Titles, "lowerThird", {text: "Chroma key + colour match", subtitle: "two green-screen layers over generated scenes", size: 54, y: 0.82, accent: GEM_COLOUR},
    outro.start - bar, end - outro.start + bar - beat);

  addMediaClip(project, track.Music, music, 0, end, {volume: keys([[end - MUSIC_FADE, 1, "easeIn"], [end, 0]])});
  project.markers = sectionMarkers(plan);
  return checked(project);
}
