// Demo "Travel montage": a 34-second lo-fi travel film. Ten generated landscapes cut on the bar lines of "Lo-fi drift"
// (two half-bar cuts in the melody for a lift), each with its own transition centred on the beat, a corrective
// per-shot balance, and one shared warm cinematic look on an adjustment track (teal shadows, warm highlights, a
// filmic S-curve). Every shot has a slow keyframed push-in; letterbox, vignette and grain finish it; location
// lower-thirds name each place; it opens and closes on the same sea at sunset.

import {demoProject, addGenerator, addMusic, addMediaClip, addTitle, addClip, fx, transition, keys, pushIn, sectionMarkers, checked} from "./kit.js";

const SCOPE_ASPECT = 2.39;  // anamorphic widescreen: the "cinematic" frame
const LOWER_THIRD_Y = 0.77;  // frame fraction: above the letterbox bar (which starts at about 0.87)
const LOWER_THIRD_IN = 0.35, LOWER_THIRD_TAIL = 0.45;  // seconds after a shot starts / before it ends: clear of transitions
const MUSIC_FADE = 2.6;  // seconds: the last bar rings out under the end title
const DRIFT = 36;  // project pixels a shot drifts sideways during its push-in (alternating direction)

// [bar where the shot starts, generator, params, seed, balance grade, transition into it, location, subtitle].
// Balance grades are corrective: they bring each scene to the same exposure and warmth before the shared look.
const SHOTS = [
  [0, "oceanSunset", {sunHeight: 0.1, haze: 0.45, waves: 0.8}, 1, {temperature: 0.05}, null, null, null],
  [2, "mountainFlyover", {haze: 0.4, speed: 0.7}, 1, {temperature: 0.28, exposure: -0.12, contrast: 1.28, gammaY: -0.04}, ["blurDissolve", 0.8, {radius: 50}], "Halvard Ridge", "2,140 m · first light"],
  [3, "desertDunes", {heat: 0.6, speed: 0.8}, 1, {saturation: 0.92, temperature: -0.04}, ["push", 0.45, {direction: "left", blur: 0.7}], "The Amber Erg", "day 4 · 41 °C"],
  [4, "mistyForest", {rays: 1.4, haze: 0.55}, 1, {contrast: 1.4, temperature: 0.24, exposure: -0.2, gammaY: -0.08, saturation: 1.2}, ["crossfade", 0.7], "Fjellskog Pines", "the long valley"],
  [5, "underwater", {caustics: 1.2, rays: 1.2}, 1, {temperature: 0.12, tint: 0.04, saturation: 0.95}, ["zoom", 0.5, {strength: 1.2}], "Coral Shelf", "12 m below"],
  [6, "aurora", {intensity: 1.3}, 1, {exposure: 0.15, saturation: 1.05}, ["wipe", 0.6, {angle: 25, softness: 0.25}], "Kirkefjord", "69° north · midnight"],
  [7, "citySkyline", {haze: 0.4}, 1, {exposure: 0.12}, ["push", 0.35, {direction: "up", blur: 0.7}], null, null],
  [7.5, "neonRain", {rain: 1.2}, 1, {exposure: 0.1}, ["slide", 0.3, {direction: "left", blur: 0.8}], null, null],
  [8, "mountainFlyover", {haze: 0.75, speed: 0.45}, 5, {temperature: 0.4, exposure: -0.08, contrast: 1.25, gammaY: -0.04}, ["iris", 0.6, {softness: 0.12}], "Above the cloud line", "Halvard Ridge, east face"],
  [9, "mistyForest", {rays: 2.4, haze: 0.7}, 4, {contrast: 1.38, temperature: 0.3, exposure: -0.22, gammaY: -0.08, saturation: 1.15}, ["crossfade", 0.8], "Morning in the pines", "the last stretch"],
  [10, "oceanSunset", {sunHeight: 0.0, haze: 0.6, waves: 0.7}, 2, {temperature: 0.08, exposure: -0.05}, ["dipBlack", 1.0], null, null],
];

/**
 * Near-pure function (new ids). Builds the project.
 *
 * @returns {object} Project
 *
 * @example buildTravelMontage().name // "Travel montage"
 */
export function buildTravelMontage() {
  const {project, track} = demoProject("Travel montage", ["Finish", "Titles", "Look", "Shots"], ["Music"]);
  const {media: music, plan} = addMusic(project, "lofi-drift", {seed: 2});
  const end = plan.duration, bar = plan.bar;

  // Shots: each transition is centred on its bar line, so the cut lands on the beat
  const starts = SHOTS.map(([atBar, , , , , into]) => atBar * bar - (into ? into[1] / 2 : 0));
  SHOTS.forEach(([, generator, params, seed, balance, into, location, subtitle], i) => {
    const start = starts[i], duration = (starts[i + 1] ?? end) - start;
    const scene = addGenerator(project, generator, params, {seed});
    addMediaClip(project, track.Shots, scene, start, duration, {
      in: seed * 3,  // a different moment of each scene's loop per seed
      transform: pushIn(duration, {from: 1.04, to: 1.12, drift: i % 2 ? DRIFT : -DRIFT}),
      transition: into ? transition(into[0], into[1], into[2] ?? {}) : null,
      effects: [fx("grade", balance)],
    });
    if (location) addTitle(project, track.Titles, "lowerThird", {text: location, subtitle, size: 58, y: LOWER_THIRD_Y, x: 0.075, accent: [1, 0.66, 0.3], shadow: 0.6},
      start + LOWER_THIRD_IN + (into ? into[1] / 2 : 0), duration - LOWER_THIRD_IN - LOWER_THIRD_TAIL - (into ? into[1] / 2 : 0));
  });

  // The look: one warm cinematic grade over every shot
  addClip(project, {trackId: track.Look, kind: "adjustment", name: "Warm look", start: 0, duration: end, effects: [
    fx("grade", {lift: [-0.02, 0.004, 0.035], gamma: [0.025, 0.006, -0.03], gain: [0.07, 0.02, -0.05], contrast: 1.1, pivot: 0.42, saturation: 1.08}),
    fx("curves", {curves: {master: [[0, 0.035], [0.25, 0.2], [0.72, 0.8], [1, 0.97]], r: [[0, 0], [1, 1]], g: [[0, 0], [1, 1]], b: [[0, 0.03], [1, 0.96]]}}),
  ]});

  // Titles: the opening card over the first sunset, the closing card over the last
  const [intro, , , outro] = plan.sections;
  addTitle(project, track.Titles, "cinematic", {text: "THE LONG WAY NORTH", subtitle: "A TRAVEL FILM IN TWELVE BARS", size: 92, y: 0.47}, bar / 4, intro.end - bar / 4 - SHOTS[1][5][1] / 2);
  const closing = outro.start + bar / 2;
  addTitle(project, track.Titles, "split", {text: "UNTIL NEXT TIME", subtitle: "every scene generated · cut to the beat", size: 96, y: 0.46, accent: [1, 0.7, 0.35], inDuration: 1.4, outDuration: 1}, closing, end - closing - bar / 8);

  // Finish: scope letterbox, vignette, grain, and the fade to black
  addClip(project, {trackId: track.Finish, kind: "adjustment", name: "Finish", start: 0, duration: end, effects: [
    fx("vignette", {amount: 0.42, radius: 0.78, softness: 0.55}),
    fx("grain", {amount: 0.085, size: 1.6}),
    fx("letterbox", {aspect: SCOPE_ASPECT}),
    fx("grade", {exposure: keys([[0, -6, "easeOut"], [bar / 2, 0], [end - bar / 2, 0, "easeIn"], [end, -8]])}),
  ]});

  addMediaClip(project, track.Music, music, 0, end, {volume: keys([[end - MUSIC_FADE, 1, "easeIn"], [end, 0]])});
  project.markers = sectionMarkers(plan);
  return checked(project);
}
