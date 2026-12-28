/**
 * Sounds of the annex: SADOS's voice (three short formant syllables the overseer strings together, one per word, at varying pitch, and two more for its name, "Say" "Dos"),
 * and the devices. Every device sound is layered like the Portal Gun's: an attack (the hit or the click), a body (the weight or the motor) and a tail
 * (the ring or the air), each play a little different in pitch. They are played through the cue table (cues.js), never by name from the runtime.
 * Registered once from sfx/index.js.
 *
 *   buttons   lab_btn_{floor,cube,coop}_{down,up}     a heavy plate, a cube's thunk and chime, a bright co-op bell chord
 *   bridges   lab_bridge_{on,end,off,hum}              a charge-up and a zip, the end cap's ping, the retract, the ambient hum
 *   lifts     lab_lift_{chime,depart,run,joint,rattle,wind,arrive}   door chime, latch and spin-up, motor loop, shaft joints, rattle, wind, brake and ding
 *   doors     lab_gate, lab_door_{open,close}          bars of light dissolving; the co-op doors' pneumatic hiss
 *   others    lab_pad, lab_field, lab_refuse, lab_solved, lab_drop, lab_cube_{grab,land,return}
 */

/** Pitch spread of one play (a play is never the same twice): the pitch is multiplied by a number within 1 +- this. */
const SPREAD = 0.04;

/**
 * Command. Moves the voice's pitch by a random amount within 1 +- amount.
 *
 * @param {object} v - audio.js voice
 * @param {number} [amount]
 */
const vary = (v, amount = SPREAD) => { v.pitch *= v.r(1 - amount, 1 + amount); };

/**
 * Command. Adds the annex effects.
 *
 * @param {Function} sfx - audio.js `sfx(name, run, wet, trim)`
 * @param {object} P - voices: tone, noise, grains, modal, vox, fm, cachedRun
 */
export function registerLabSfx(sfx, {tone, noise, grains, modal, vox, fm, cachedRun}) {
  // SADOS: a tidy, slightly dry pulse voice. Three syllables so words do not all sound alike.
  sfx("sados_a", v => vox(v, {f0: [150, 135], wave: "pulse", from: "uh", to: "ae", len: 0.13, g: 0.32, q: 6, a: 0.01}), 0.12);
  sfx("sados_b", v => vox(v, {f0: [140, 160], wave: "pulse", from: "e", to: "uh", len: 0.12, g: 0.32, q: 6, a: 0.01}), 0.12);
  sfx("sados_c", v => vox(v, {f0: [165, 130], wave: "pulse", from: "o", to: "i", len: 0.15, g: 0.3, q: 6, a: 0.01, vib: [9, 0.02]}), 0.12);
  // its name, "Say" and "Dos": an e gliding to i, then a rounder o falling to uh, a touch lower
  sfx("sados_say", v => vox(v, {f0: [150, 158], wave: "pulse", from: "e", to: "i", len: 0.15, g: 0.32, q: 6, a: 0.01}), 0.12);
  sfx("sados_dos", v => vox(v, {f0: [145, 118], wave: "pulse", from: "o", to: "uh", len: 0.17, g: 0.32, q: 6, a: 0.01}), 0.12);

  // ---- buttons: the same press has a different voice on each kind of button ----------------------------------------------------------------------------
  // floor button (a body's weight): a plate going down on its spring, then a small electric hum rising as the light comes on
  sfx("lab_btn_floor_down", v => {
    vary(v);
    noise(v, {a: 0.001, d: 0.02, g: 0.3, filt: [["bandpass", 2200, 1]]});                                   // the click of the contact
    tone(v, {f: 120, f1: 52, glide: 0.1, d: 0.32, g: 0.62});                                                // the plate lands
    modal(v, {f: 190, ratios: [1, 2.4, 4.1], d: 0.3, g: 0.3});                                              // the plate rings
    modal(v, {at: 0.025, f: 1250, ratios: [1, 2.7], d: 0.1, g: 0.12});                                      // the spring
    tone(v, {at: 0.05, type: "triangle", f: 260, f1: 420, glide: 0.18, d: 0.26, g: 0.12});                 // the light comes on
  }, 0.12);
  sfx("lab_btn_floor_up", v => {
    vary(v);
    noise(v, {a: 0.001, d: 0.015, g: 0.2, filt: [["bandpass", 1700, 1.2]]});
    tone(v, {f: 95, f1: 70, glide: 0.07, d: 0.14, g: 0.3});
    modal(v, {f: 240, ratios: [1, 2.4], d: 0.16, g: 0.2});
    tone(v, {type: "triangle", f: 400, f1: 230, glide: 0.14, d: 0.16, g: 0.08});                            // the light goes out
  }, 0.1);
  // cube button (a dead weight): a duller, heavier thunk, then a clear two-note chime: "a cube is a good answer"
  sfx("lab_btn_cube_down", v => {
    vary(v);
    tone(v, {f: 85, f1: 38, glide: 0.12, d: 0.5, g: 0.72});
    noise(v, {a: 0.001, d: 0.06, g: 0.34, filt: [["lowpass", 900, 0.8]]});
    modal(v, {f: 150, ratios: [1, 1.9, 3.7], d: 0.22, g: 0.28});
    modal(v, {at: 0.07, f: 880, ratios: [1, 2.01, 3.02], d: 0.5, g: 0.22});
    modal(v, {at: 0.17, f: 1320, ratios: [1, 2.01, 3.02], d: 0.7, g: 0.2});
  }, 0.25);
  sfx("lab_btn_cube_up", v => {
    vary(v);
    noise(v, {a: 0.002, d: 0.07, g: 0.16, filt: [["bandpass", 700, 1]]});                                   // the cube scrapes off
    tone(v, {f: 110, f1: 60, glide: 0.1, d: 0.2, g: 0.3});
    modal(v, {at: 0.03, f: 660, ratios: [1, 2.01], d: 0.3, g: 0.12});
  }, 0.15);
  // co-op button (made to be pressed by someone else): a bright bell chord, a fifth apart, with a shimmer
  sfx("lab_btn_coop_down", v => {
    vary(v, 0.02);
    tone(v, {f: 100, f1: 55, glide: 0.1, d: 0.3, g: 0.5});
    noise(v, {a: 0.001, d: 0.02, g: 0.22, filt: [["bandpass", 2600, 1]]});
    fm(v, {at: 0.02, f: 660, ratio: 2, index: 2.4, index1: 0.1, d: 0.9, g: 0.17});
    fm(v, {at: 0.02, f: 990, ratio: 2, index: 2, index1: 0.1, d: 0.9, g: 0.14});
    modal(v, {at: 0.06, f: 1980, ratios: [1, 2.32], d: 0.5, g: 0.08, cents: 7});
    grains(v, {n: 10, span: 0.5, at: 0.05, f: 6200, q: 3, gd: 0.01, g: 0.05, jit: 0.4});
  }, 0.4);
  sfx("lab_btn_coop_up", v => {
    vary(v, 0.02);
    tone(v, {f: 90, f1: 60, glide: 0.08, d: 0.16, g: 0.3});
    fm(v, {f: 990, ratio: 2, index: 1.8, index1: 0.1, d: 0.35, g: 0.12});
    fm(v, {at: 0.09, f: 660, ratio: 2, index: 1.8, index1: 0.1, d: 0.5, g: 0.12});
  }, 0.3);

  // ---- light bridges -------------------------------------------------------------------------------------------------------------------------------
  // building out: a click and a charge, then a bright line zipping away (a rising FM sweep over a sweeping hiss) as the hum swells
  sfx("lab_bridge_on", v => {
    vary(v, 0.03);
    noise(v, {a: 0.001, d: 0.04, g: 0.3, filt: [["highpass", 2400, 0.8]]});
    tone(v, {f: 75, f1: 45, glide: 0.2, d: 0.5, g: 0.55});                                                  // the emitter thumps
    tone(v, {type: "sawtooth", f: 160, f1: 440, glide: 0.18, len: 0.22, a: 0.02, r: 0.05, g: 0.1, filt: ["lowpass", 1400, 1]}); // charging
    fm(v, {at: 0.2, f: 420, ratio: 2, index: 5, index1: 0.5, f1: 3400, glide: 0.8, d: 1.0, g: 0.16});      // the line shoots out
    noise(v, {at: 0.2, color: "pink", a: 0.05, d: 0.9, g: 0.2, filt: [["bandpass", 700, 1, 6500]]});        // air tearing along it
    for (const cents of [-9, 0, 10]) tone(v, {type: "sawtooth", at: 0.25, f: 98, len: 1.3, a: 0.7, r: 0.5, g: 0.04, cents, filt: ["lowpass", 560, 1.1, 900]}); // the hum swells
    grains(v, {n: 34, span: 1.1, at: 0.2, f: 5600, q: 3, gd: 0.01, g: 0.07, jit: 0.5});
  }, 0.45);
  // the end cap: the deck locks into place with a bright ping
  sfx("lab_bridge_end", v => {
    vary(v, 0.05);
    modal(v, {f: 1760, ratios: [1, 2.32, 4.1], d: 0.7, g: 0.2, cents: 6});
    tone(v, {f: 140, f1: 70, glide: 0.1, d: 0.2, g: 0.3});
    noise(v, {a: 0.001, d: 0.03, g: 0.18, filt: [["highpass", 3000, 0.7]]});
    grains(v, {n: 14, span: 0.3, f: 6800, q: 3, gd: 0.008, g: 0.07, jit: 0.4});
  }, 0.4);
  // retracting: the line runs home, falling, and the emitter pops
  sfx("lab_bridge_off", v => {
    vary(v, 0.03);
    fm(v, {f: 3000, ratio: 2, index: 4, index1: 0.4, f1: 260, glide: 0.5, d: 0.6, g: 0.15});
    noise(v, {color: "pink", a: 0.01, d: 0.55, g: 0.18, filt: [["bandpass", 5500, 1, 600]]});
    tone(v, {at: 0.42, f: 120, f1: 40, glide: 0.18, d: 0.35, g: 0.5});
    modal(v, {at: 0.44, f: 520, ratios: [1, 2.32], d: 0.3, g: 0.12});
    grains(v, {n: 18, span: 0.5, f: 4800, q: 2, gd: 0.01, g: 0.08, jit: 0.5});
  }, 0.4);
  // the hum that follows a bridge (the emitter, then the nearest part of the deck): played again every few seconds while it is on
  sfx("lab_bridge_hum", cachedRun("lab_bridge_hum", {seconds: 3.6, variants: 3, build: v => {
    for (const cents of [-11, 0, 8]) tone(v, {type: "sawtooth", f: 87.3, len: 3.4, a: 0.6, r: 0.6, g: 0.03, cents, filt: ["lowpass", 480, 1.1, 640]});
    tone(v, {f: 43.65, len: 3.4, a: 0.6, r: 0.6, g: 0.1});
    tone(v, {type: "triangle", f: 698, len: 3.4, a: 0.9, r: 0.9, g: 0.008, vib: [5, 6]});
    noise(v, {color: "pink", len: 3.4, a: 0.8, r: 0.8, g: 0.04, filt: [["bandpass", 1300, 1.6, 1700]]});
    grains(v, {n: 22, span: 3.4, f: 5200, q: 4, gd: 0.014, g: 0.03, jit: 0.5});
  }}), 0.5);

  // ---- lifts and shuttles --------------------------------------------------------------------------------------------------------------------------
  // the door chime: ding, then a lower dong (the lift is leaving)
  sfx("lab_lift_chime", v => {
    vary(v, 0.02);
    modal(v, {f: 1047, ratios: [1, 2.01, 3.0, 4.2], d: 0.9, g: 0.22});
    modal(v, {at: 0.32, f: 784, ratios: [1, 2.01, 3.0, 4.2], d: 1.2, g: 0.22});
    tone(v, {at: 0.32, f: 392, f1: 380, d: 0.7, g: 0.07});
  }, 0.4);
  // leaving: the latch drops out, the brake lets go, the motor spins up under a rising whine
  sfx("lab_lift_depart", v => {
    vary(v);
    noise(v, {a: 0.001, d: 0.05, g: 0.3, filt: [["bandpass", 1800, 1.2]]});
    modal(v, {f: 140, ratios: [1, 2.4, 3.9], d: 0.35, g: 0.45});                                           // the latch
    tone(v, {f: 80, f1: 38, glide: 0.18, d: 0.5, g: 0.55});                                                // the car drops onto its cables
    tone(v, {at: 0.12, type: "sawtooth", f: 46, f1: 96, glide: 1.0, len: 1.1, a: 0.3, r: 0.4, g: 0.2, filt: ["lowpass", 700, 1]});   // the motor spins up
    tone(v, {at: 0.15, type: "square", f: 180, f1: 520, glide: 1.0, len: 1.1, a: 0.4, r: 0.4, g: 0.035, filt: ["bandpass", 600, 3, 1500]}); // the whine
    noise(v, {at: 0.1, color: "brown", len: 1.0, a: 0.3, r: 0.4, g: 0.2, filt: [["lowpass", 520, 0.7]]});
    grains(v, {n: 8, span: 0.8, at: 0.15, f: 1500, q: 3, gd: 0.012, g: 0.1, jit: 0.4});                  // the cables taking up
  }, 0.3);
  // the motor, a 2.4 s piece played over and over while the car moves (pitch and volume follow the speed and the point of the trip)
  sfx("lab_lift_run", cachedRun("lab_lift_run", {seconds: 2.8, variants: 3, build: v => {
    for (const cents of [-7, 0, 6]) tone(v, {type: "sawtooth", f: 82, len: 2.6, a: 0.25, r: 0.25, g: 0.07, cents, filt: ["lowpass", 640, 1.1]});
    tone(v, {f: 41, len: 2.6, a: 0.25, r: 0.25, g: 0.2});
    tone(v, {type: "square", f: 328, len: 2.6, a: 0.3, r: 0.3, g: 0.02, filt: ["bandpass", 700, 4]});
    noise(v, {color: "brown", len: 2.6, a: 0.3, r: 0.3, g: 0.22, filt: [["lowpass", 480, 0.7]]});
    noise(v, {color: "pink", len: 2.6, a: 0.3, r: 0.3, g: 0.05, filt: [["bandpass", 1400, 1.2, 1900]]});
    grains(v, {n: 12, span: 2.6, f: 2600, q: 3, gd: 0.01, g: 0.05, jit: 0.4});
  }}), 0.3);
  // a joint of the shaft going by
  sfx("lab_lift_joint", v => {
    vary(v, 0.06);
    tone(v, {f: 100, f1: 60, glide: 0.07, d: 0.16, g: 0.3});
    modal(v, {f: 170, ratios: [1, 2.7, 5.1], d: 0.14, g: 0.16});
    noise(v, {a: 0.001, d: 0.04, g: 0.18, filt: [["lowpass", 1100, 0.8]]});
  }, 0.2);
  // loose panels in the car
  sfx("lab_lift_rattle", v => {
    vary(v, 0.08);
    grains(v, {n: 16, span: 0.55, f: 1900, q: 3, gd: 0.014, g: 0.2, jit: 0.5, decel: true});
    modal(v, {f: 620, ratios: [1, 2.5, 4.4], d: 0.14, g: 0.1});
    modal(v, {at: 0.2, f: 480, ratios: [1, 2.5, 4.4], d: 0.12, g: 0.08});
  }, 0.2);
  // air in the shaft of a long, fast ride
  sfx("lab_lift_wind", cachedRun("lab_lift_wind", {seconds: 2.8, variants: 3, build: v => {
    noise(v, {color: "pink", len: 2.6, a: 0.5, r: 0.5, g: 0.3, filt: [["bandpass", 380, 0.7, 520]]});
    noise(v, {color: "white", len: 2.6, a: 0.7, r: 0.7, g: 0.07, filt: [["bandpass", 1900, 1.2, 1400]]});
    tone(v, {type: "sine", f: 260, f1: 300, len: 2.6, a: 0.8, r: 0.8, g: 0.03, vib: [3, 12]});
  }}), 0.3, 0.157); // trim: a wind sound, kept under a gale on the ground (sound/windlevel.js; it measured 11 dB over footsteps)
  // arriving: the brake bites, the car settles with a clunk, and the arrival bell rings once
  sfx("lab_lift_arrive", v => {
    vary(v);
    tone(v, {type: "sawtooth", f: 1300, f1: 520, glide: 0.4, len: 0.42, a: 0.05, r: 0.15, g: 0.035, filt: ["bandpass", 1000, 5]});   // the brake squeal
    noise(v, {color: "brown", len: 0.4, a: 0.02, r: 0.2, g: 0.22, filt: [["lowpass", 600, 0.7]]});
    tone(v, {at: 0.38, f: 90, f1: 40, glide: 0.14, d: 0.55, g: 0.7});                                       // the car lands
    noise(v, {at: 0.38, a: 0.001, d: 0.06, g: 0.3, filt: [["lowpass", 1100, 0.8]]});
    modal(v, {at: 0.38, f: 150, ratios: [1, 2.4, 3.9], d: 0.35, g: 0.38});
    modal(v, {at: 0.6, f: 1568, ratios: [1, 2.01, 3.0, 4.2], d: 1.5, g: 0.24});                           // the bell
  }, 0.4);

  // ---- gates and doors -----------------------------------------------------------------------------------------------------------------------------
  // a chamber gate dissolving: the bolts let go, the servos whine up, the bars of light shimmer away and a bell says it is done
  sfx("lab_gate", v => {
    vary(v, 0.03);
    noise(v, {a: 0.001, d: 0.05, g: 0.3, filt: [["bandpass", 1500, 1.1]]});
    modal(v, {f: 170, ratios: [1, 2.4, 3.9], d: 0.45, g: 0.45});                                           // the bolts
    tone(v, {at: 0.05, type: "sawtooth", f: 60, f1: 170, glide: 0.9, len: 1.0, a: 0.1, r: 0.35, g: 0.16, filt: ["lowpass", 800, 1]});
    fm(v, {at: 0.1, f: 480, ratio: 2, index: 4, index1: 0.3, f1: 2600, glide: 0.9, d: 1.0, g: 0.13});      // the bars dissolving
    noise(v, {at: 0.1, color: "pink", a: 0.2, d: 1.0, g: 0.16, filt: [["bandpass", 600, 0.9, 3000]]});
    modal(v, {at: 0.35, f: 660, ratios: [1, 1.5, 2.32, 4.1], d: 1.3, g: 0.16});
    grains(v, {n: 30, span: 0.9, at: 0.15, f: 5800, q: 3, gd: 0.01, g: 0.07, jit: 0.5});
  }, 0.5);
  // the co-op wing's doors: a pneumatic hiss and a hard clunk
  sfx("lab_door_open", v => {
    vary(v);
    noise(v, {a: 0.005, d: 0.4, g: 0.24, filt: [["highpass", 2000, 0.7]]});
    modal(v, {f: 130, ratios: [1, 2.4, 4.1], d: 0.3, g: 0.4});
    tone(v, {at: 0.04, type: "sawtooth", f: 90, f1: 210, glide: 0.4, len: 0.5, a: 0.04, r: 0.2, g: 0.08, filt: ["lowpass", 900, 1]});
    modal(v, {at: 0.45, f: 190, ratios: [1, 2.6], d: 0.2, g: 0.22});
    fm(v, {at: 0.05, f: 700, ratio: 2, index: 3, index1: 0.2, f1: 1800, glide: 0.4, d: 0.5, g: 0.06});
  }, 0.3);
  sfx("lab_door_close", v => {
    vary(v);
    tone(v, {type: "sawtooth", f: 220, f1: 90, glide: 0.35, len: 0.4, a: 0.03, r: 0.15, g: 0.08, filt: ["lowpass", 900, 1]});
    noise(v, {a: 0.005, d: 0.3, g: 0.2, filt: [["highpass", 2400, 0.7]]});
    tone(v, {at: 0.34, f: 100, f1: 45, glide: 0.1, d: 0.4, g: 0.6});                                        // slams home
    modal(v, {at: 0.34, f: 160, ratios: [1, 2.4, 3.9], d: 0.4, g: 0.4});
    noise(v, {at: 0.34, a: 0.001, d: 0.04, g: 0.25, filt: [["lowpass", 1200, 0.8]]});
  }, 0.3);

  // ---- pads, fields, refusals, the fanfare ---------------------------------------------------------------------------------------------------------
  // a launch pad: the spring compresses with a clank, then a rising "boing", a whoosh and a spark of air
  sfx("lab_pad", v => {
    vary(v, 0.06);
    noise(v, {a: 0.001, d: 0.025, g: 0.3, filt: [["bandpass", 1800, 1]]});
    modal(v, {f: 150, ratios: [1, 2.3, 4.6], d: 0.3, g: 0.4});                                              // the clank
    tone(v, {f: 62, f1: 38, glide: 0.2, d: 0.4, g: 0.6});                                                   // the thump
    tone(v, {at: 0.02, f: 170, f1: 860, glide: 0.24, len: 0.34, a: 0.004, r: 0.12, g: 0.26});              // the boing
    tone(v, {at: 0.02, type: "sawtooth", f: 90, f1: 430, glide: 0.24, len: 0.34, a: 0.004, r: 0.12, g: 0.08, filt: ["lowpass", 1600, 1]});
    noise(v, {at: 0.04, color: "pink", a: 0.04, d: 0.5, g: 0.22, filt: [["bandpass", 500, 0.9, 3600]]});   // the whoosh
    grains(v, {n: 14, span: 0.4, at: 0.06, f: 5600, q: 3, gd: 0.01, g: 0.07, jit: 0.4});
  }, 0.3);
  // a reset field wiping your gates: a crackling zap and a downward sweep, then the hum goes quiet
  sfx("lab_field", v => {
    vary(v, 0.05);
    fm(v, {f: 1900, ratio: 1.41, index: 8, f1: 200, glide: 0.5, d: 0.55, g: 0.17, crackle: 0.018});
    noise(v, {a: 0.002, d: 0.3, g: 0.2, filt: [["highpass", 2800, 0.7]]});
    tone(v, {f: 130, f1: 38, glide: 0.2, d: 0.45, g: 0.5});
    noise(v, {at: 0.05, color: "pink", a: 0.02, d: 0.5, g: 0.18, filt: [["bandpass", 3600, 1, 400]]});
    grains(v, {n: 26, span: 0.45, f: 4600, q: 2, gd: 0.006, g: 0.16, jit: 0.6});
    modal(v, {at: 0.1, f: 520, ratios: [1, 2.32, 4.1], d: 0.4, g: 0.1});
  }, 0.4);
  // refused: two falling buzzes with a dull thud under them
  sfx("lab_refuse", v => {
    vary(v, 0.03);
    tone(v, {f: 78, f1: 55, glide: 0.12, d: 0.3, g: 0.5});
    for (const [at, f] of [[0, 196], [0.15, 147]]) {
      tone(v, {at, type: "square", f, len: 0.13, a: 0.004, r: 0.04, g: 0.1, filt: ["lowpass", 900, 1]});
      tone(v, {at, type: "square", f: f * 1.012, len: 0.13, a: 0.004, r: 0.04, g: 0.08, filt: ["lowpass", 900, 1]});
    }
    noise(v, {a: 0.001, d: 0.03, g: 0.18, filt: [["lowpass", 1400, 0.8]]});
  }, 0.12);
  // a chamber solved: a thump, a rising arpeggio of bells, a chord held over a soft pad and a shower of sparkle
  sfx("lab_solved", v => {
    tone(v, {f: 58, f1: 42, glide: 0.4, d: 0.9, g: 0.5});
    [523.25, 659.25, 783.99, 1046.5].forEach((f, k) => {
      fm(v, {at: k * 0.1, f, ratio: 2, index: 2.2, index1: 0.1, d: 0.8, g: 0.16});
      modal(v, {at: k * 0.1, f: f * 2, ratios: [1, 2.32], d: 0.5, g: 0.06});
    });
    for (const [f, g] of [[523.25, 0.14], [659.25, 0.12], [783.99, 0.12], [1046.5, 0.1]]) modal(v, {at: 0.45, f, ratios: [1, 2.01, 3.0], d: 2.0, g, cents: 5});
    for (const cents of [-8, 0, 9]) tone(v, {type: "sawtooth", at: 0.35, f: 261.6, len: 1.8, a: 0.4, r: 0.8, g: 0.025, cents, filt: ["lowpass", 900, 1]});
    grains(v, {n: 40, span: 1.4, at: 0.3, f: 6400, q: 3, gd: 0.012, g: 0.07, jit: 0.5});
  }, 0.5);

  // the weed mat gives way: a rustle of leaves, then wind rising in the shaft as you fall
  sfx("lab_drop", v => { noise(v, {len: 0.35, a: 0.005, r: 0.15, g: 0.22, filt: [["bandpass", 3200, 0.8]]}); noise(v, {at: 0.2, len: 1.6, a: 0.9, r: 0.3, g: 0.2, filt: [["lowpass", 700, 0.7]]}); tone(v, {at: 0.25, type: "sine", f: 420, f1: 180, glide: 1.4, len: 1.4, a: 0.4, r: 0.3, g: 0.05}); }, 0.4);

  // ---- cubes ---------------------------------------------------------------------------------------------------------------------------------------
  // picked up: a magnetic clack and a small lift of hum
  sfx("lab_cube_grab", v => {
    vary(v);
    noise(v, {a: 0.001, d: 0.025, g: 0.25, filt: [["bandpass", 2000, 1.2]]});
    modal(v, {f: 220, ratios: [1, 2.3, 3.7], d: 0.2, g: 0.3});
    fm(v, {at: 0.02, f: 180, ratio: 2, index: 2, index1: 0.2, f1: 340, glide: 0.2, d: 0.28, g: 0.1});
  }, 0.12);
  // set down or fallen: a heavy thud (louder for a harder landing: the cue sets the volume)
  sfx("lab_cube_land", v => {
    vary(v, 0.06);
    tone(v, {f: 85, f1: 38, glide: 0.1, d: 0.38, g: 0.7});
    noise(v, {a: 0.001, d: 0.1, g: 0.3, filt: [["lowpass", 700, 0.8]]});
    modal(v, {f: 175, ratios: [1, 2.4, 3.9, 5.8], d: 0.32, g: 0.26});
    noise(v, {a: 0.001, d: 0.02, g: 0.16, filt: [["bandpass", 2400, 1]]});
  }, 0.2);
  // sent back to its hatch: it fizzles away and the hatch gulps it
  sfx("lab_cube_return", v => {
    vary(v, 0.04);
    fm(v, {f: 1100, ratio: 1.41, index: 7, f1: 180, glide: 0.3, d: 0.35, g: 0.14, crackle: 0.015});
    grains(v, {n: 18, span: 0.3, f: 4200, q: 2, gd: 0.006, g: 0.16, jit: 0.6});
    tone(v, {at: 0.25, f: 130, f1: 60, glide: 0.1, d: 0.25, g: 0.4});
    modal(v, {at: 0.27, f: 300, ratios: [1, 2.4], d: 0.2, g: 0.15});
  }, 0.3);
}
