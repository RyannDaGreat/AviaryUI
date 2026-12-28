/**
 * The cue table of the annex's devices: every event of a button, bridge, lift, door, pad, field, cube or solved chamber is one named cue here that
 * plays its sound and makes its sparks together (see effects/cues.js). The runtime only says `labCue(game, "button_down", at, {kind})`; what that
 * sounds and looks like lives here and in sfx.js. Every cue is a Command (it plays sounds and adds particles). tests/lab_cues.mjs calls every cue and checks that it asked for a sound that exists.
 */
import {hear, ringBurst, makeCue} from "../effects/cues.js";

/** Glow colours (0..1 each, above 1 for a bloom): the orange and green of the buttons, the cyan of light, the gold of a solved chamber, the red of a refusal. */
const GLOW = {orange: [1.6, 0.85, 0.3], green: [0.5, 1.6, 0.8], cyan: [0.7, 1.7, 2.0], gold: [2.0, 1.6, 0.7], red: [2.0, 0.4, 0.25], dust: [0.55, 0.55, 0.6]};
/** Unit vectors. */
const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1];
/** Sparks: how many fly off a pressed button, and a bridge's emitter or end cap. */
const BUTTON_SPARKS = 10, EMITTER_SPARKS = 26, END_SPARKS = 34;
/** The view widens by this many degrees (game.js kickFov) when a launch pad throws you. */
const PAD_FOV_KICK = 6;
/** Sparks of a solved chamber, scattered round you. */
const SOLVED_SPARKS = 40;

/**
 * Query. The juice (meshes) of the annex.
 *
 * @param {object} g - game
 * @returns {import("./juice.js").LabJuice}
 */
const juiceOf = g => g.testlab.juice;

/**
 * Pure function. A unit vector along the two ground axes of a bridge's direction [dx, dz].
 *
 * @param {number[]} dir - [dx, dz]
 * @returns {number[]} [x, y, z]
 *
 * @example flat([1, 0]) // [1, 0, 0]
 */
export const flat = ([dx, dz]) => [dx, 0, dz];

/** Cue name -> run. `at` is the place of the sound (null: at the listener); `o` are the options each cue documents. */
export const LAB_CUES = {
  /** A button goes down. o: {kind: "floor" | "cube" | "coop" (sound), cell: [x, y, z], id}. */
  button_down(g, at, {kind, cell, id}) {
    hear(g, `lab_btn_${kind}_down`, at);
    juiceOf(g).cap(id, cell, true);
    g.particles.burst([at[0], at[1] + 0.1, at[2]], GLOW.green, BUTTON_SPARKS, 1.4, 0.05, 0.45, 6);
    ringBurst(g, {c: [at[0], at[1] + 0.06, at[2]], ax: X, bx: Z, a: 0.4, b: 0.4, rgb: GLOW.green, radial: 1.7, count: 14, size: 0.05, life: 0.4});
  },
  /** A button comes up. o: same as button_down. */
  button_up(g, at, {kind, cell, id}) {
    hear(g, `lab_btn_${kind}_up`, at);
    juiceOf(g).cap(id, cell, false);
    g.particles.burst([at[0], at[1] + 0.1, at[2]], GLOW.orange, BUTTON_SPARKS / 2, 0.9, 0.04, 0.3, 5);
  },
  /** An emitter starts building a bridge. o: {dir: [dx, dz]}. at: the emitter's centre. */
  bridge_on(g, at, {dir}) {
    hear(g, "lab_bridge_on", at);
    const d = flat(dir);
    g.particles.burst(at, GLOW.cyan, EMITTER_SPARKS, 3, 0.07, 0.6, 0);
    ringBurst(g, {c: at.map((v, i) => v + d[i] * 0.55), ax: Y, bx: [dir[1], 0, -dir[0]], n: d, a: 0.5, b: 0.5, rgb: GLOW.cyan, radial: 1.4, along: 2.5, count: 18, size: 0.06, life: 0.5});
  },
  /** The bridge reached its far end. at: the last cell's centre. o: {dir}. */
  bridge_end(g, at, {dir}) {
    hear(g, "lab_bridge_end", at);
    const d = flat(dir);
    g.particles.burst(at, GLOW.cyan, END_SPARKS, 3.2, 0.08, 0.7, 2);
    ringBurst(g, {c: at, ax: Y, bx: [dir[1], 0, -dir[0]], n: d, a: 0.7, b: 0.7, rgb: GLOW.cyan, radial: 1.6, along: 1.5, count: 22, size: 0.07, life: 0.55});
  },
  /** The bridge is switched off and runs home. at: the emitter's centre. */
  bridge_off(g, at) {
    hear(g, "lab_bridge_off", at);
    g.particles.burst(at, GLOW.cyan, EMITTER_SPARKS / 2, 2, 0.06, 0.5, 4);
  },
  /** The ambient hum of a bridge, at its nearest cell. o: {volume}. */
  bridge_hum(g, at, {volume}) { hear(g, "lab_bridge_hum", at, {volume}); },

  /** A visitor steps on a lift plate (the doors chime before it leaves). at: the plate's centre. */
  lift_board(g, at) { hear(g, "lab_lift_chime", at); },
  /** A visitor in the room calls the lift. at: where the lift will arrive. */
  lift_call(g, at) { hear(g, "lab_lift_chime", at, {pitch: 1.12}); },
  /** The lift sets off. at: the plate's centre. */
  lift_depart(g, at) { hear(g, "lab_lift_depart", at); },
  /** The motor, a piece at a time. o: {pitch, volume} follow the speed and the point of the trip. */
  lift_run(g, at, {pitch, volume}) { hear(g, "lab_lift_run", at, {pitch, volume}); },
  /** A joint of the shaft goes by. */
  lift_joint(g, at) { hear(g, "lab_lift_joint", at); },
  /** Loose panels. */
  lift_rattle(g, at) { hear(g, "lab_lift_rattle", at); },
  /** Air in the shaft. o: {volume}. */
  lift_wind(g, at, {volume}) { hear(g, "lab_lift_wind", at, {volume}); },
  /** The lift stops. */
  lift_arrive(g, at) {
    hear(g, "lab_lift_arrive", at);
    g.particles.burst([at[0], at[1] + 0.2, at[2]], GLOW.dust, 8, 1.2, 0.06, 0.6, 3);
  },
  /** The shuttle sets off or stops: the same machine, smaller. */
  shuttle_depart(g, at) { hear(g, "lab_lift_depart", at, {volume: 0.6, pitch: 1.2}); },
  shuttle_arrive(g, at) { hear(g, "lab_lift_arrive", at, {volume: 0.6, pitch: 1.2}); },

  /** A chamber gate dissolves. at: its first cell. o: {cells: [[x, y, z], ...]}. */
  gate_open(g, at, {cells}) {
    hear(g, "lab_gate", at);
    for (const [x, y, z] of cells) g.particles.burst([x + 0.5, y + 0.5, z + 0.5], GLOW.cyan, 4, 1.5, 0.06, 0.8, -1);
  },
  /** A door of the co-op wing opens. at: its middle. o: {cells}. */
  door_open(g, at, {cells}) {
    hear(g, "lab_door_open", at);
    for (const [x, y, z] of cells) g.particles.burst([x + 0.5, y + 0.5, z + 0.5], GLOW.cyan, 2, 1, 0.05, 0.5, -1);
  },
  /** A door of the co-op wing shuts. */
  door_close(g, at, {cells}) {
    hear(g, "lab_door_close", at);
    for (const [x, y, z] of cells) g.particles.burst([x + 0.5, y + 0.5, z + 0.5], GLOW.orange, 2, 1, 0.05, 0.4, 2);
  },
  /** A chamber is solved: the fanfare, and gold sparks round the visitor. at: null (it is for the visitor). o: {eye: [x, y, z]}. */
  chamber_solved(g, at, {eye}) {
    hear(g, "lab_solved", at, {volume: 0.7});
    g.particles.burst(eye, GLOW.gold, SOLVED_SPARKS, 2.6, 0.05, 1.4, 2);
  },
  /** A launch pad throws somebody. at: the pad. */
  pad_launch(g, at) {
    hear(g, "lab_pad", at);
    g.kickFov(PAD_FOV_KICK);
    ringBurst(g, {c: [at[0], at[1] + 0.2, at[2]], ax: X, bx: Z, n: Y, a: 0.3, b: 0.3, rgb: GLOW.cyan, radial: 2.4, along: 3, count: 20, size: 0.06, life: 0.45});
  },
  /** A reset field wipes the visitor's gates and cube. at: the visitor. */
  field_zap(g, at) {
    hear(g, "lab_field", at);
    g.particles.burst(at, GLOW.cyan, 30, 3, 0.05, 0.5, 4);
  },
  /** A shot or a fall is refused (SADOS remarks). at: where, or null. */
  refuse(g, at) {
    hear(g, "lab_refuse", at);
    if (at) g.particles.burst(at, GLOW.red, 10, 1.8, 0.05, 0.4, 6);
  },
  /** A cube is picked up. at: the cube's centre. */
  cube_grab(g, at) { hear(g, "lab_cube_grab", at); },
  /** A cube lands. o: {strength: 0..1}, how hard. */
  cube_land(g, at, {strength}) {
    hear(g, "lab_cube_land", at, {volume: 0.25 + 0.75 * strength});
    g.particles.burst([at[0], at[1] - 0.45, at[2]], GLOW.dust, Math.ceil(10 * strength), 1.4 * strength + 0.4, 0.06, 0.5, 5);
  },
  /** A cube is sent back to its hatch. */
  cube_return(g, at) {
    hear(g, "lab_cube_return", at);
    g.particles.burst(at, GLOW.cyan, 18, 2.2, 0.05, 0.5, 3);
  },
};

/** Command. Runs a cue of the annex: `labCue(game, "button_down", [x, y, z], {kind: "cube", cell, id})`. Throws for an unknown name. */
export const labCue = makeCue(LAB_CUES, "testlab cue");
