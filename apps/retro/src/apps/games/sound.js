/*
  The games' own synthesized sound effects (Web Audio, via the system's tone and noise). Each effect is a list of
  notes in the sfx.js format: {f, t, d, type, gain} for a tone, {noise: true, t, d, freq, gain, q} for a noise burst.
  They obey the system's sound setting and the outer mute, like os.sound.
*/
import {tone, noise} from "../../os/sfx.js";

export const EFFECTS = {
  crack: [{noise: true, d: 0.35, freq: 1800, gain: 0.3, q: 0.6}, {noise: true, t: 0.05, d: 0.5, freq: 400, gain: 0.35, q: 0.8},
    {f: 70, d: 0.5, type: "sine", gain: 0.3}],
  win: [{f: 523.25, d: 0.12, type: "square", gain: 0.06}, {f: 659.25, t: 0.1, d: 0.12, type: "square", gain: 0.06},
    {f: 783.99, t: 0.2, d: 0.12, type: "square", gain: 0.06}, {f: 1046.5, t: 0.3, d: 0.35, type: "square", gain: 0.06}],
  fish: [{f: 880, d: 0.06, type: "square", gain: 0.05}, {f: 1320, t: 0.05, d: 0.1, type: "square", gain: 0.05}],
  gate: [{f: 1046.5, d: 0.08, type: "triangle", gain: 0.12}, {f: 1568, t: 0.07, d: 0.18, type: "triangle", gain: 0.1}],
  thud: [{noise: true, d: 0.2, freq: 300, gain: 0.35, q: 0.7}, {f: 90, d: 0.25, type: "sine", gain: 0.25}],
  splash: [{noise: true, d: 0.45, freq: 1200, gain: 0.2, q: 0.5}, {f: 300, d: 0.3, type: "sine", gain: 0.08}],
  puff: [{noise: true, d: 0.18, freq: 2500, gain: 0.12, q: 0.5}],
  jump: [{f: 300, d: 0.25, type: "triangle", gain: 0.1}, {f: 600, t: 0.05, d: 0.2, type: "triangle", gain: 0.08}],
  growl: [{f: 82, d: 0.5, type: "sawtooth", gain: 0.06}, {f: 87, t: 0.05, d: 0.45, type: "sawtooth", gain: 0.05}],
  chomp: [{noise: true, d: 0.08, freq: 600, gain: 0.3}, {noise: true, t: 0.18, d: 0.08, freq: 600, gain: 0.3},
    {noise: true, t: 0.36, d: 0.08, freq: 600, gain: 0.3}],
  burp: [{f: 110, d: 0.45, type: "sawtooth", gain: 0.12}, {f: 95, t: 0.1, d: 0.4, type: "square", gain: 0.06}],
  card: [{noise: true, d: 0.03, freq: 4000, gain: 0.07, q: 0.8}],
  bounce: [{f: 220, d: 0.05, type: "triangle", gain: 0.05}],
};

/** Command. Plays one of EFFECTS unless the system's sounds are off or the outer app is muted. */
export function playEffect(os, name) {
  const notes = EFFECTS[name];
  if (!notes) throw new Error(`No game sound named ${name}`);
  if (os.muted || !os.settings.sounds) return;
  for (const note of notes) note.noise ? noise(note) : tone(note);
}
