/**
 * Recordings for the sounds that are not firearms: the portal gun, the arsenal (bow, lance, beam, crank, throws, skips), the toy guns
 * (frost, zap, popper) and thunder. A sci-fi sound keeps its synthesized voice, which is its character (the portal gun's two rising and
 * falling zaps), and gets recorded layers under it for the weight a synth lacks: an energy shot, a whoosh of air, a rift, an electric
 * crackle. A sound with a plain real source (a bow string, a ratchet, a cork, thunder) is the recording alone.
 * The layers are the "arms" and "blast" groups of `samples/layers.js`, decoded the first time a portal gun or a gun is held or a sound
 * here plays; until then the synthesized sound of the name plays alone.
 */
import {layerReady} from "./guns.js";
import {playLayer} from "./samples.js";

/**
 * Designs. synth: level of the synthesized sound of the name (0 = recording only); layers: [layer, at s, level, playLayer options];
 * thump: [Hz, decay s, level] low sine drop; choke: a new play fades the last (held triggers); range: blocks (audio.js `range`).
 * The portal gun's names are agreed with the portal gun code (portalgun/gun.js, portals.js): pgun_fire_a (red), pgun_fire_b (blue),
 * pgun_open, pgun_close, pgun_fizzle, pgun_pass (creatures and items), pgun_enter and pgun_exit (the player walking in and coming out); pgun_hum stays synthesized (a loop under the open portals).
 */
export const HYBRIDS = {
  pgun_fire_a: {synth: 0.8, layers: [["sci_shot", 0, 0.7, {rate: 0.9}], ["sci_whoosh", 0.02, 0.3]], thump: [70, 0.12, 0.45]},
  pgun_fire_b: {synth: 0.8, layers: [["sci_shot", 0, 0.7, {rate: 1.12}], ["sci_whoosh", 0.02, 0.3]], thump: [80, 0.1, 0.4]},
  pgun_open: {synth: 0.7, layers: [["sci_rift", 0, 0.8], ["sci_whoosh", 0, 0.35, {rate: 0.8}]]},
  pgun_close: {synth: 0.8, layers: [["sci_rift", 0, 0.45, {rate: 1.4}]]},
  pgun_pass: {synth: 0.7, layers: [["sci_whoosh", 0, 0.9]]},
  pgun_fizzle: {synth: 0.7, layers: [["zap", 0, 0.8]]},
  ars_lance: {synth: 0.8, layers: [["sci_shot", 0, 0.8, {rate: 0.8}], ["zap", 0, 0.4]], thump: [60, 0.15, 0.5], range: 200},
  ars_beam: {synth: 1, layers: [["zap", 0, 0.35]], choke: true},
  gun_zap: {synth: 0.8, layers: [["zap", 0, 0.9]], thump: [90, 0.06, 0.3]},
  gun_frost: {synth: 0.6, layers: [["ice", 0.02, 0.8]], choke: true},
  gun_popper: {synth: 0.5, layers: [["pop", 0, 1]], thump: [90, 0.08, 0.4]},
  ars_bow: {synth: 0.6, layers: [["bow", 0, 1]]},
  ars_pin: {synth: 0.7, layers: [["imp_wood", 0, 0.9]]},
  ars_skip: {synth: 0.6, layers: [["imp_metal", 0, 0.6, {rate: 1.3}]]},
  ars_tink: {synth: 0.6, layers: [["imp_metal", 0, 0.45, {rate: 1.5}]]},
  ars_heave: {synth: 0.6, layers: [["whoosh", 0, 0.8, {rate: 0.8}]]},
  ars_crank: {synth: 0, layers: [["ratchet", 0, 1]]},
  ars_toss: {synth: 0, layers: [["whoosh", 0, 1]]},
  thunder_near: {synth: 0, layers: [["thunder_close", 0, 1]]},
  lightning_strike: {synth: 0, layers: [["lightning", 0, 1]]},
  // the test facility's devices (testlab/sfx.js, portalgun/sfx.js): a recording of air, a pop or a crackle under the synthesized layers for weight. Only the "arms" group is used, so a facility never decodes the firearms
  pgun_enter: {synth: 0.8, layers: [["sci_whoosh", 0, 0.7, {rate: 1.25}], ["sci_rift", 0.22, 0.3, {rate: 0.7}]]},
  pgun_exit: {synth: 0.8, layers: [["pop", 0, 0.8, {rate: 0.8}], ["sci_whoosh", 0.02, 0.6, {rate: 0.9}]], thump: [90, 0.12, 0.3]},
  lab_bridge_on: {synth: 0.9, layers: [["sci_whoosh", 0.2, 0.55, {rate: 1.2}], ["zap", 0.15, 0.22, {rate: 1.3}]]},
  lab_bridge_off: {synth: 0.9, layers: [["sci_whoosh", 0, 0.5, {rate: 0.9}], ["zap", 0.05, 0.2, {rate: 0.8}]]},
  lab_btn_floor_down: {synth: 0.9, layers: [["pop", 0, 0.55, {rate: 0.6}], ["ratchet", 0.02, 0.2, {rate: 1.3}]]},
  lab_btn_cube_down: {synth: 0.9, layers: [["pop", 0, 0.7, {rate: 0.5}]]},
  lab_btn_coop_down: {synth: 0.95, layers: [["pop", 0, 0.5, {rate: 0.7}], ["ratchet", 0.02, 0.15, {rate: 1.5}]]},
  lab_lift_depart: {synth: 0.9, layers: [["ratchet", 0, 0.5, {rate: 0.7}], ["pop", 0.02, 0.6, {rate: 0.5}]]},
  lab_lift_arrive: {synth: 0.9, layers: [["pop", 0.38, 0.8, {rate: 0.5}], ["ratchet", 0.36, 0.4, {rate: 0.6}]]},
  lab_gate: {synth: 0.9, layers: [["ratchet", 0, 0.5, {rate: 0.7}], ["sci_rift", 0.1, 0.35, {rate: 0.8}]]},
  lab_door_open: {synth: 0.9, layers: [["whoosh", 0, 0.4, {rate: 0.7}], ["pop", 0, 0.5, {rate: 0.6}]]},
  lab_door_close: {synth: 0.9, layers: [["whoosh", 0, 0.3, {rate: 0.7}], ["pop", 0.34, 0.8, {rate: 0.5}]]},
  lab_pad: {synth: 0.9, layers: [["pop", 0.02, 0.8, {rate: 0.8}], ["whoosh", 0.05, 0.5, {rate: 1.1}]]},
  lab_field: {synth: 0.9, layers: [["zap", 0, 0.7], ["sci_rift", 0.05, 0.4, {rate: 1.1}]]},
  lab_cube_land: {synth: 0.9, layers: [["pop", 0, 0.7, {rate: 0.45}], ["ratchet", 0, 0.2, {rate: 0.7}]]},
};

/**
 * Command. Plays one hybrid: the synthesized sound at its level (through a gain node in front of the voice), the layers, the thump.
 *
 * @param {object} v - the voice (audio.js play)
 * @param {object} d - a HYBRIDS design
 * @param {Function} synth - the synthesized run of the name, or null
 * @param {{tone: Function}} P - synthesis voices
 */
export function playHybrid(v, d, synth, {tone}) {
  const body = v.chokeOut ?? v.out;
  if (synth && d.synth > 0) {
    const level = v.k.ctx.createGain(), out = v.out;
    level.gain.value = d.synth; level.connect(body);
    v.out = level; synth(v); v.out = out;
  }
  for (const [key, at, g, o] of d.layers) playLayer(v, key, {...o, at, g, out: body});
  if (d.thump) tone(v, {f: d.thump[0], f1: d.thump[0] * 0.5, glide: d.thump[1], d: d.thump[1], g: d.thump[2], to: body});
}

/**
 * Command. Registers the hybrids over the synthesized sounds of the same names (registered earlier into `table`).
 *
 * @param {Function} sfx - `sfx(name, run, wet, trim, extra)`
 * @param {object} P - synthesis voices
 * @param {object} table - audio.js SFX table
 */
export function registerArmsSfx(sfx, P, table) {
  for (const [name, d] of Object.entries(HYBRIDS)) {
    const old = table[name], synth = old?.run ?? null;
    const extra = {...(d.range ? {range: d.range} : {}), ...(d.choke ? {choke: name} : {})};
    sfx(name, v => (layerReady(v, d.layers[0][0]) ? playHybrid(v, d, synth, P) : synth?.(v)), old?.wet ?? 0.2, old?.trim ?? 1, extra);
  }
}
