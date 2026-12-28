/**
 * Sound recipes for what the player does and feels: jumps, flying, grapple, hurt, death, level up, crafting, coins, pickups, food, summons, teleport.
 * Recipe tables are data (see sfx_terrain.js).
 */
import {O, N, seq, rep, bell} from "./synth.js";

const MAJOR_ARP = [523.25, 659.25, 783.99, 1046.5];  // C5 E5 G5 C6

/** Recipes by sfx key. Keys: jump jump2 wing rocket hook tink player_hurt death teleport levelup craft coin pickup eat drink summon. */
export const PLAYER = {
  jump: [O({freq: 260, to: 520, dur: 0.12, gain: 0.3}), O({type: "triangle", freq: 130, to: 260, dur: 0.1, gain: 0.15})],
  jump2: [O({freq: 400, to: 800, dur: 0.14, gain: 0.3}), N({dur: 0.07, type: "highpass", freq: 3000, gain: 0.15})],
  wing: [N({dur: 0.12, attack: 0.04, type: "bandpass", freq: 700, to: 300, q: 0.8, gain: 0.14})],
  rocket: [N({dur: 0.2, attack: 0.02, type: "lowpass", freq: 900, gain: 0.18, color: "brown"}), O({type: "sawtooth", freq: 70, dur: 0.18, gain: 0.08, filter: {type: "lowpass", freq: 300}})],
  hook: [N({dur: 0.1, type: "bandpass", freq: 1500, q: 2, gain: 0.25}), O({freq: 300, to: 900, dur: 0.1, gain: 0.2}), bell(1800, {at: 0.08, dur: 0.15, gain: 0.1})],
  tink: [bell(2400, {dur: 0.12, gain: 0.18})],
  player_hurt: [O({type: "triangle", freq: 330, to: 150, dur: 0.2, gain: 0.4}), O({type: "square", freq: 220, to: 90, dur: 0.15, gain: 0.1, filter: {type: "lowpass", freq: 900}}), N({dur: 0.08, type: "bandpass", freq: 1200, q: 1.5, gain: 0.2})],
  death: [O({type: "sawtooth", freq: 330, to: 55, dur: 1.2, gain: 0.25, filter: {type: "lowpass", freq: 1400, to: 200}}), O({type: "triangle", freq: 220, to: 41, dur: 1.4, gain: 0.3}), N({dur: 0.8, type: "lowpass", freq: 800, to: 120, gain: 0.25, color: "brown"})],
  teleport: [O({freq: 300, to: 1800, dur: 0.35, gain: 0.25}), O({type: "triangle", freq: 450, to: 2700, dur: 0.35, gain: 0.12}), bell(2400, {at: 0.3, dur: 0.3, gain: 0.1}), N({dur: 0.3, attack: 0.1, type: "highpass", freq: 4000, gain: 0.1})],
  levelup: [seq(MAJOR_ARP, 0.08, {type: "triangle", dur: 0.4, gain: 0.25}), seq(MAJOR_ARP, 0.08, {dur: 0.5, gain: 0.1, detune: 5}), bell(2093, {at: 0.32, dur: 0.6, gain: 0.12})],
  craft: [rep(2, 0.11, (i, at) => [bell(1300 + i * 200, {at, dur: 0.18, gain: 0.16}), N({at, dur: 0.02, type: "highpass", freq: 4000, gain: 0.2})]), bell(2000, {at: 0.25, dur: 0.35, gain: 0.1})],
  coin: [bell(1760, {dur: 0.12, gain: 0.16}), bell(2349, {at: 0.07, dur: 0.4, gain: 0.16})],
  pickup: [O({freq: 600, to: 1200, dur: 0.08, gain: 0.25})],
  eat: rep(3, 0.12, (i, at) => N({at, dur: 0.06, type: "bandpass", freq: 1500 - i * 200, q: 1.2, gain: 0.3})),
  drink: rep(3, 0.13, (i, at) => [O({at, freq: 300, to: 150, dur: 0.09, gain: 0.25}), N({at, dur: 0.08, type: "bandpass", freq: 600, q: 2, gain: 0.12})]),
  summon: [O({type: "sawtooth", freq: 100, to: 400, dur: 0.7, gain: 0.15, attack: 0.1, filter: {type: "lowpass", freq: 300, to: 1800}}), O({freq: 50, dur: 0.7, gain: 0.35, attack: 0.1}), bell(1600, {at: 0.5, dur: 0.5, gain: 0.12}), N({dur: 0.6, attack: 0.3, type: "highpass", freq: 5000, gain: 0.08})],
};
