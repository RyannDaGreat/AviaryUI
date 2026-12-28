// Demo "Channel intro": a ten-second synthwave channel ident on the "Neon sting" music. A hyperspace rush builds
// through the intro bar, a white flash lands on the drop into a synthwave grid, the logo pops in with a keyframed
// scale and spin under a magenta glow, a gold shimmer (the light sweep) runs over the tagline, chromatic aberration
// spikes on every downbeat, and a glitch cut on the final hit settles into the end card.

import {demoProject, addGenerator, addMusic, addMediaClip, addTitle, addClip, fx, transition, keys, transform, pushIn, sectionMarkers, checked} from "./kit.js";

const LOGO_FONT = {font: "Orbitron", weight: 900};
const MAGENTA = [1, 0.3, 0.8], CYAN = [0.35, 0.85, 1];
const FLASH = 0.5;  // seconds of the white dip: its peak sits exactly on the drop
const GLITCH = 0.3;  // seconds of the glitch cut into the end card, centred on the final hit
const HIT_ABERRATION = 16, BEAT_ABERRATION = 8, REST_ABERRATION = 1.5;  // px of colour fringing on the big hits, the bar lines, and between
const FADE = 0.6;  // seconds of the fade to black and of the music fade

/**
 * Near-pure function (new ids). Builds the project.
 *
 * @returns {object} Project
 *
 * @example buildChannelIntro().name // "Channel intro"
 */
export function buildChannelIntro() {
  const {project, track} = demoProject("Channel intro", ["Finish", "Tagline", "Logo", "Light", "Background"], ["Music"]);
  const {media: music, plan} = addMusic(project, "neon-sting", {duration: 10});
  const [intro, drop, outro] = plan.sections;
  const end = plan.duration, bar = plan.bar, beat = plan.beat;

  const rush = addGenerator(project, "hyperspace", {tint: [0.7, 0.6, 1], nebula: [0.6, 0.12, 0.7], streaks: 1.4, speed: 1.6});
  const grid = addGenerator(project, "synthwave", {gridColor: [1, 0.2, 0.85], sunTop: [1, 0.85, 0.35], sunBottom: [1, 0.2, 0.55], glow: 1.3, speed: 1.4});
  const card = addGenerator(project, "liquidGradient", {color1: [0.32, 0.04, 0.38], color2: [0.04, 0.03, 0.16], color3: [0.08, 0.2, 0.55], color4: [0.55, 0.08, 0.32], warp: 1.4, grain: 0.3, speed: 0.6}, {name: "End card"});
  const swirl = addGenerator(project, "particleSwirl", {colorInner: [1, 0.65, 0.95], colorOuter: [0.35, 0.5, 1], density: 0.8, trails: 2, core: 0.6, speed: 0.8});

  // Background: rush -> flash on the drop -> grid -> glitch on the final hit -> end card
  const flashAt = drop.start - FLASH / 2, glitchAt = outro.start - GLITCH / 2;
  addMediaClip(project, track.Background, rush, 0, flashAt, {transform: pushIn(flashAt, {from: 1, to: 1.35})});
  addMediaClip(project, track.Background, grid, flashAt, glitchAt - flashAt, {
    transition: transition("dipWhite", FLASH), transform: pushIn(glitchAt - flashAt, {from: 1.0, to: 1.1}),
  });
  addMediaClip(project, track.Background, card, glitchAt, end - glitchAt, {transition: transition("glitch", GLITCH, {intensity: 1.4}, "linear")});

  // Light: the particle swirl breathes over everything, quieter under the logo
  addMediaClip(project, track.Light, swirl, 0, end, {
    blend: "screen",
    opacity: keys([[0, 0], [intro.end - beat, 0.95], [drop.start + beat, 0.4], [outro.start, 0.4], [outro.start + beat, 0.85]]),
    transform: transform({scale: keys([[0, 0.6, "linear"], [end, 1.6]]), rotation: keys([[0, 0, "linear"], [end, 75]])}),
  });

  // Logo: a tracked-out "presents" line in the intro, then the logo pops on the drop and punches on each bar
  addTitle(project, track.Logo, "tracking", {text: "PENGUIN SUITE PRESENTS", font: "Futura PT Book", size: 46, letterSpacing: 0.45, inDuration: 1.2, outDuration: 0.3}, beat / 2, intro.end - beat / 2);
  const local = t => t - drop.start;
  const punches = plan.barTimes.filter(t => t > drop.start && t < outro.start).flatMap(t => [[local(t) - 0.02, 1, "linear"], [local(t), 1.06, "expoOut"], [local(t) + beat, 1]]);
  addTitle(project, track.Logo, "pop", {text: "POLAR PULSE", ...LOGO_FONT, size: 168, letterSpacing: 0.06, shadow: 0.75, accent: MAGENTA, inDuration: 0.5, outDuration: 0.01}, drop.start, end - drop.start, {
    transform: transform({
      scale: keys([[0, 1.3, "expoOut"], [0.7, 1], ...punches, [local(outro.start), 1, "expoOut"], [local(outro.start) + bar / 2, 0.78]]),
      rotation: keys([[0, -16, "expoOut"], [0.8, 0]]),
      y: keys([[local(outro.start), 0, "expoOut"], [local(outro.start) + bar / 2, -90]]),
    }),
    effects: [fx("glow", {threshold: 0.35, radius: 46, intensity: 1.8, tint: MAGENTA})],
  });

  // Tagline: the gold shimmer (light sweep) through the drop, a neon sign on the end card
  addTitle(project, track.Tagline, "shimmer", {text: "fresh tutorials every friday", size: 72, shadow: 0.6, y: 0.665, inDuration: 1, outDuration: 0.5}, drop.start + bar / 2, glitchAt - drop.start - bar / 2);
  addTitle(project, track.Tagline, "neon", {text: "see you inside", size: 104, y: 0.66, color: [0.9, 0.97, 1], accent: CYAN, inDuration: 0.9, outDuration: 0.01}, outro.start + beat / 2, end - outro.start - beat / 2, {
    effects: [fx("glow", {threshold: 0.4, radius: 30, intensity: 1.2, tint: CYAN})],
  });

  // Finish: vignette, grain, aberration spikes on the downbeats, fade from and to black
  const spike = (t, amount) => [[t - 0.01, REST_ABERRATION, "linear"], [t, amount, "expoOut"], [t + beat * 0.8, REST_ABERRATION]];
  const spikes = plan.barTimes.filter(t => t > 0).flatMap(t => spike(t, t === drop.start || t === outro.start ? HIT_ABERRATION : BEAT_ABERRATION));
  addClip(project, {trackId: track.Finish, kind: "adjustment", name: "Finish", start: 0, duration: end, effects: [
    fx("aberration", {amount: keys([[0, REST_ABERRATION], ...spikes])}),
    fx("vignette", {amount: 0.5, radius: 0.8, softness: 0.5}),
    fx("grain", {amount: 0.07, size: 1.4}),
    fx("grade", {exposure: keys([[0, -6, "easeOut"], [beat, 0], [end - FADE, 0, "easeIn"], [end, -8]]), contrast: 1.08, saturation: 1.1}),
  ]});

  addMediaClip(project, track.Music, music, 0, end, {volume: keys([[end - FADE, 1, "easeIn"], [end, 0]])});
  project.markers = sectionMarkers(plan);
  return checked(project);
}
