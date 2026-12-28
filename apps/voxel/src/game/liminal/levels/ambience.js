/**
 * Continuous sound of a Backrooms level, built from a plain description (a "drone spec") with the audio kit (audio.js noiseBand, addLfo) on
 * the ambience bus, like the Yellow Rooms' hum (../hum.js). Every level has its own spec, so no two levels sound alike: wind and a deep
 * rumble for the cliffs, a far lounge murmur for the hotel, machinery and drips for the stacks. Main thread only (Web Audio).
 *
 * A drone spec: {tones: [[Hz, gain, wobbleHz?]], bands: [{color, type, f, q?, g, wobble?: [hz, depth], sweep?: [hz, depth]}]}.
 *   tones: steady oscillators (sine unless `wave` is given), each with a slow level wobble.
 *   bands: filtered noise beds (audio.js noiseBand), each with an optional level LFO ([rate Hz, depth in gain]) and an optional `sweep` ([rate Hz, depth in Hz]) of the filter frequency (wind).
 */
import {noiseBand, addLfo} from "../../audio.js";

/** Time constant of level changes in seconds (no zipper noise). */
const LEVEL_TAU = 0.6;
/** Share of a tone's gain its slow wobble moves, and the wobble rate when a tone gives none. */
const WOBBLE_DEPTH = 0.3, WOBBLE_RATE = 0.06;

/**
 * Command. Builds a drone on the ambience bus. Silent until `set` is called.
 *
 * @param {{ctx: AudioContext, kit: object, bus: object, now: Function}} I - audio.js internals
 * @param {{tones?: Array, bands?: object[], wave?: string}} spec - see the top of the file
 * @returns {{set: (level: number) => void, dispose: () => void}}
 */
export function createDrone(I, spec) {
  const {ctx, kit, bus} = I, t = I.now(), stops = [], out = ctx.createGain();
  out.gain.value = 0; out.connect(bus.amb);
  for (const [f, g, wobble = WOBBLE_RATE] of spec.tones ?? []) {
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = spec.wave ?? "sine"; osc.frequency.value = f; gain.gain.value = g;
    osc.connect(gain); gain.connect(out); osc.start(t);
    addLfo(kit, stops, gain.gain, wobble, g * WOBBLE_DEPTH, t);
    stops.push(osc);
  }
  for (const b of spec.bands ?? []) {
    const n = noiseBand(kit, stops, out, t, {color: b.color, type: b.type, f: b.f, q: b.q, g: b.g});
    if (b.wobble) addLfo(kit, stops, n.out.gain, b.wobble[0], b.wobble[1], t);
    if (b.sweep) addLfo(kit, stops, n.flt.frequency, b.sweep[0], b.sweep[1], t);
  }
  return {
    set(level) { out.gain.setTargetAtTime(level, I.now(), LEVEL_TAU); },
    dispose() { for (const s of stops) s.stop(); out.disconnect(); },
  };
}
