/**
 * Continuous sound of the liminal places, built from the audio kit (audio.js noiseBand, addLfo) on the ambience bus:
 *  - the hum: the ballast hum of fluorescent tubes (120 Hz and its harmonics, each slowly wavering), a thin high tube whine, and a dull room
 *    tone. Its level follows how many lit panels are near; `buzz` adds the crackling, gated buzz of failing tubes.
 *  - the muzak (muzak.js) is separate.
 * Main thread only (Web Audio).
 */
import {noiseBand, addLfo} from "../audio.js";

/** Ballast hum partials: [frequency Hz, gain]. Twice the 60 Hz mains, then its harmonics, quieter as they rise. */
const PARTIALS = [[120, 0.34], [240.4, 0.16], [360.9, 0.07], [481.2, 0.04]];
/** Time constant of level changes in seconds (no zipper noise). */
const LEVEL_TAU = 0.35;
/** Rate (Hz) of the gate that chops the failing-tube buzz into a rattle, and its depth. */
const BUZZ_GATE = 23, BUZZ_DEPTH = 0.5;

/**
 * Command. Builds the hum on the ambience bus. Level 0 until `set` is called.
 *
 * @param {{ctx: AudioContext, kit: object, bus: object, now: Function}} I - audio.js internals
 * @returns {{set: (level: number, buzz: number) => void, dispose: () => void}}
 */
export function createHum(I) {
  const {ctx, kit, bus} = I, t = I.now(), stops = [];
  const out = ctx.createGain(), buzzOut = ctx.createGain();
  out.gain.value = 0; buzzOut.gain.value = 0;
  out.connect(bus.amb); buzzOut.connect(bus.amb);
  for (const [f, g] of PARTIALS) {
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.frequency.value = f; gain.gain.value = g;
    osc.connect(gain); gain.connect(out); osc.start(t);
    addLfo(kit, stops, gain.gain, 0.07 + f / 4000, g * 0.3, t);
    stops.push(osc);
  }
  noiseBand(kit, stops, out, t, {color: "pink", type: "bandpass", f: 6800, q: 9, g: 0.012}); // the thin whine of the tubes
  noiseBand(kit, stops, out, t, {color: "brown", type: "lowpass", f: 180, g: 0.35}); // room tone
  const rattle = noiseBand(kit, stops, buzzOut, t, {color: "white", type: "bandpass", f: 2400, q: 1.6, g: 0.12});
  addLfo(kit, stops, rattle.out.gain, BUZZ_GATE, 0.12 * BUZZ_DEPTH, t);
  const crackle = ctx.createOscillator(), cg = ctx.createGain();
  crackle.type = "sawtooth"; crackle.frequency.value = 120; cg.gain.value = 0.03;
  crackle.connect(cg); cg.connect(buzzOut); crackle.start(t); stops.push(crackle);
  return {
    set(level, buzz) { const now = I.now(); out.gain.setTargetAtTime(level, now, LEVEL_TAU); buzzOut.gain.setTargetAtTime(buzz, now, LEVEL_TAU); },
    dispose() { for (const s of stops) s.stop(); out.disconnect(); buzzOut.disconnect(); },
  };
}
