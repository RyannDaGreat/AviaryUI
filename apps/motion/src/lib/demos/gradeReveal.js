// Demo "Grade before/after": two flat, washed-out "camera log" scenes, each graded by an adjustment clip that is
// revealed across the frame by a slow wipe transition (from the ungraded picture below it), to "Horizon swell". The
// labels say which side is which while the wipe passes; the wipe lands as the music builds.

import {demoProject, addGenerator, addMusic, addMediaClip, addTitle, addClip, fx, transition, keys, pushIn, sectionMarkers, checked} from "./kit.js";

const REVEAL = 2.2;  // seconds the grade takes to wipe across the frame
const LABEL = {size: 44, y: 0.1, shadow: 0.7, inDuration: 0.5, outDuration: 0.4};
const MUSIC_FADE = 1.5;  // seconds
const DISSOLVE = 1;  // seconds of the dissolve between the two scenes, centred on the middle bar line

// A flat "log" look: lifted blacks, low contrast and saturation (what a camera records before grading)
const FLAT = {liftY: 0.12, contrast: 0.72, saturation: 0.55, gainY: -0.08};

/**
 * Near-pure function (new ids). Builds the project.
 *
 * @returns {object} Project
 *
 * @example buildGradeReveal().name // "Grade before/after"
 */
export function buildGradeReveal() {
  const {project, track} = demoProject("Grade before/after", ["Log label", "Graded label", "Grade", "Shots"], ["Music"]);
  const {media: music, plan} = addMusic(project, "horizon-swell", {seed: 1, duration: 16});
  const end = plan.duration, bar = plan.bar, half = end / 2;

  // Scenes: two "log" shots, crossfaded at the middle bar line
  const forest = addGenerator(project, "mistyForest", {rays: 1.8, haze: 0.6});
  const dunes = addGenerator(project, "desertDunes", {heat: 0.8, haze: 0.55, speed: 0.6});
  addMediaClip(project, track.Shots, forest, 0, half - DISSOLVE / 2, {transform: pushIn(half - DISSOLVE / 2), effects: [fx("grade", FLAT)]});
  addMediaClip(project, track.Shots, dunes, half - DISSOLVE / 2, half + DISSOLVE / 2, {in: 6, transition: transition("crossfade", DISSOLVE), transform: pushIn(half + DISSOLVE / 2, {drift: 40}), effects: [fx("grade", FLAT)]});

  // Grades: each wipes in from the ungraded picture one bar into its scene
  const grade = (name, start, duration, params, curves, fields = {}) => addClip(project, {trackId: track.Grade, kind: "adjustment", name, start, duration, ...fields,
    transition: transition("wipe", REVEAL, {angle: 0, softness: 0.03}, "smooth"),
    effects: [fx("grade", params), fx("curves", {curves: {master: curves, r: [[0, 0], [1, 1]], g: [[0, 0], [1, 1]], b: [[0, 0], [1, 1]]}}), fx("vignette", {amount: 0.4, radius: 0.8, softness: 0.5})]});
  grade("Moody forest", bar, half - bar + DISSOLVE / 2, {liftY: -0.14, lift: [-0.035, 0.01, 0.035], gamma: [-0.02, 0.025, 0], gain: [0.14, 0.04, -0.06], contrast: 1.5, pivot: 0.42, saturation: 1.45, tint: 0.06},
    [[0, 0], [0.22, 0.16], [0.7, 0.78], [1, 1]], {opacity: keys([[half - bar - DISSOLVE / 2, 1], [half - bar + DISSOLVE / 2, 0]])});  // fades with the dissolve out of its scene
  grade("Golden dunes", half + bar, half - bar, {liftY: -0.11, lift: [-0.02, 0, 0.04], gain: [0.1, 0.03, -0.06], gamma: [0.03, 0, -0.03], contrast: 1.4, pivot: 0.42, saturation: 1.45, temperature: 0.2, exposure: -0.05},
    [[0, 0], [0.25, 0.18], [0.72, 0.82], [1, 1]]);

  // Labels: while a wipe passes, "Graded" names the left (graded) side and "Camera log" the right; then "Graded" stays
  for (const [start, scene] of [[0, "forest"], [half, "dunes"]]) {
    const wiped = start + bar + REVEAL;
    addTitle(project, track["Log label"], "lowerThird", {...LABEL, text: "Camera log", subtitle: `${scene} · flat`, x: 0.76, align: "left", accent: [0.7, 0.7, 0.7]}, start + 0.3, wiped - start - 0.3);
    addTitle(project, track["Graded label"], "lowerThird", {...LABEL, text: "Graded", subtitle: "wheels · curves · saturation", x: 0.06, align: "left", accent: [1, 0.66, 0.3]}, start + bar + REVEAL * 0.3, half - bar - REVEAL * 0.3 - 0.4);
  }

  addMediaClip(project, track.Music, music, 0, end, {volume: keys([[end - MUSIC_FADE, 1, "easeIn"], [end, 0]])});
  project.markers = sectionMarkers(plan);
  return checked(project);
}
