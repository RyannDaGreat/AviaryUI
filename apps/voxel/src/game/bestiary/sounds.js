/**
 * Sounds of the bestiary, built from the voices of audio.js (`tone`, `noise`, `grains`, `modal`). Every id starts with `bst_`; the list is in
 * agents/reports/voxel-bestiary.md for the sound agent, who may replace any of them with a better voice under the same id.
 */

/**
 * Command. Adds the bestiary sounds to the sound table.
 *
 * @param {Function} sfx - audio.js `sfx(name, run, wet)`
 * @param {{tone: Function, noise: Function, grains: Function, modal: Function}} voices
 */
export function registerBestiarySfx(sfx, {tone, noise, grains, modal}) {
  // shared hurt and death calls: a low grunt for big animals, a squeak for small ones
  sfx("bst_hurt_big", v => { tone(v, {f: 150, f1: 95, glide: 0.18, d: 0.22, g: 0.4, type: "sawtooth", filt: ["lowpass", 700, 1]}); noise(v, {color: "brown", d: 0.15, g: 0.3, filt: [["lowpass", 500, 0.7]]}); }, 0.1);
  sfx("bst_die_big", v => { tone(v, {f: 160, f1: 60, glide: 0.8, d: 0.9, g: 0.4, type: "sawtooth", filt: ["lowpass", 600, 1]}); noise(v, {color: "brown", a: 0.05, d: 0.6, g: 0.3, at: 0.25, filt: [["lowpass", 300, 0.7]]}); }, 0.15);
  sfx("bst_hurt_small", v => tone(v, {f: 1300, f1: 800, glide: 0.1, d: 0.12, g: 0.25, type: "triangle"}), 0.08);
  sfx("bst_die_small", v => { tone(v, {f: 1100, f1: 400, glide: 0.35, d: 0.38, g: 0.25, type: "triangle"}); }, 0.1);
  // giraffe: a soft low hum, mostly air
  sfx("bst_giraffe_hum", v => { tone(v, {f: 92, a: 0.15, d: 0.9, g: 0.22, type: "sine", vib: [5, 2]}); noise(v, {color: "pink", a: 0.2, d: 0.8, g: 0.08, filt: [["bandpass", 400, 1]]}); }, 0.2);
  // elephant: a rumble you feel, and the trumpet that comes before a charge
  sfx("bst_elephant_rumble", v => { tone(v, {f: 38, a: 0.2, d: 1.3, g: 0.5, type: "sawtooth", filt: ["lowpass", 160, 1], vib: [7, 3]}); }, 0.2);
  sfx("bst_elephant_trumpet", v => {
    tone(v, {f: 420, f1: 620, glide: 0.25, a: 0.03, d: 0.9, g: 0.4, type: "sawtooth", vib: [11, 18], filt: ["bandpass", 1100, 1.6]});
    tone(v, {f: 845, f1: 1240, glide: 0.25, a: 0.03, d: 0.8, g: 0.15, type: "square", vib: [11, 30], filt: ["bandpass", 2200, 2]});
    noise(v, {a: 0.02, d: 0.7, g: 0.12, filt: [["bandpass", 1600, 2]]});
  }, 0.35);
  // zebra: a yelping bark in two beats
  sfx("bst_zebra_bark", v => [0, 0.16].forEach(at => tone(v, {f: 520, f1: 300, glide: 0.12, at, d: 0.14, g: 0.3, type: "sawtooth", filt: ["bandpass", 900, 1.4]})), 0.15);
  // lion: a purring rumble, the growl of the tell, the roar of the pounce
  sfx("bst_lion_rumble", v => grains(v, {n: 14, span: 0.9, f: 140, q: 2, type: "lowpass", gd: 0.05, g: 0.3, jit: 0.15, color: "brown"}), 0.2);
  sfx("bst_lion_growl", v => { tone(v, {f: 85, f1: 110, glide: 0.8, a: 0.1, d: 1.1, g: 0.45, type: "sawtooth", vib: [24, 12], filt: ["lowpass", 500, 1.2]}); noise(v, {color: "brown", a: 0.1, d: 1, g: 0.25, filt: [["lowpass", 350, 1]]}); }, 0.25);
  sfx("bst_lion_roar", v => {
    tone(v, {f: 140, f1: 90, glide: 0.9, a: 0.05, d: 1, g: 0.55, type: "sawtooth", vib: [18, 10], filt: ["lowpass", 1100, 1]});
    noise(v, {a: 0.05, d: 0.9, g: 0.3, filt: [["bandpass", 700, 0.9, 300]]});
  }, 0.4);
  // hippo: a honking grunt, and the bellow of a yawn turned threat
  sfx("bst_hippo_grunt", v => [0, 0.2, 0.36].forEach((at, i) => tone(v, {f: 120 - i * 12, at, d: 0.16, g: 0.35, type: "square", filt: ["lowpass", 500, 1.5]})), 0.2);
  sfx("bst_hippo_bellow", v => { tone(v, {f: 95, f1: 70, glide: 0.9, a: 0.08, d: 1, g: 0.5, type: "sawtooth", vib: [9, 6], filt: ["lowpass", 600, 1.3]}); }, 0.3);
  // rhino: a snort, two sharp bursts of breath
  sfx("bst_rhino_snort", v => [0, 0.22].forEach(at => noise(v, {at, a: 0.005, d: 0.18, g: 0.5, filt: [["bandpass", 800, 1.2, 400]]})), 0.15);
  // flamingo: a nasal honk
  sfx("bst_flamingo_honk", v => tone(v, {f: 610, f1: 540, glide: 0.2, a: 0.01, d: 0.22, g: 0.25, type: "square", filt: ["bandpass", 1300, 2.5]}), 0.15);
  // meerkat: the sentry's alarm chirp
  sfx("bst_meerkat_chirp", v => [0, 0.09, 0.18].forEach(at => tone(v, {f: 2400, f1: 1800, glide: 0.06, at, d: 0.07, g: 0.2, type: "triangle"})), 0.1);
  // penguin: a donkey-like bray, in and out
  sfx("bst_penguin_bray", v => [[0, 380, 520], [0.28, 520, 360], [0.5, 380, 520]].forEach(([at, f, f1]) => tone(v, {f, f1, glide: 0.2, at, d: 0.22, g: 0.25, type: "sawtooth", filt: ["bandpass", 1000, 1.8]})), 0.2);
  // zone card (ui/ZoneBanner.svelte): one soft bell for an ordinary announcement, a rising pair for a mega region or a rise in danger, a falling pair for a fall.
  // Two partials only (no bright 5.4 ring) and about half the old gain: a quiet "you are here", not an alarm (owner msg 270).
  sfx("bst_zone_bell", v => modal(v, {f: 523, ratios: [1, 2.76], d: 0.7, g: 0.12}), 0.3);
  sfx("bst_zone_up", v => { modal(v, {f: 392, ratios: [1, 2.76], d: 0.7, g: 0.12}); modal(v, {f: 587, ratios: [1, 2.76], d: 0.8, g: 0.11, at: 0.2}); }, 0.3);
  sfx("bst_zone_down", v => { modal(v, {f: 587, ratios: [1, 2.76], d: 0.7, g: 0.11}); modal(v, {f: 392, ratios: [1, 2.76], d: 0.8, g: 0.12, at: 0.2}); }, 0.3);
  // whale: a slow song that bends, and the blow of the spout
  sfx("bst_whale_song", v => { tone(v, {f: 220, f1: 330, glide: 1.2, a: 0.4, d: 2.2, g: 0.25, type: "sine", vib: [3, 8]}); tone(v, {f: 165, f1: 120, glide: 1.4, a: 0.5, d: 2, g: 0.15, type: "triangle", at: 0.9}); }, 0.6);
  sfx("bst_whale_spout", v => noise(v, {a: 0.04, d: 1.1, g: 0.4, filt: [["bandpass", 900, 0.8, 500]]}), 0.3);
  // manta: the slap of a leap landing
  sfx("bst_manta_splash", v => { noise(v, {a: 0.005, d: 0.35, g: 0.45, filt: [["lowpass", 1800, 0.7]]}); noise(v, {color: "pink", at: 0.08, d: 0.5, g: 0.2, filt: [["highpass", 2500, 0.7]]}); }, 0.2);
  // turtle: a short breath at the surface
  sfx("bst_turtle_huff", v => noise(v, {a: 0.02, d: 0.25, g: 0.3, filt: [["bandpass", 600, 1.5]]}), 0.1);
  // jellyfish: a faint glassy hum, and the crack of its sting
  sfx("bst_jelly_hum", v => modal(v, {f: 880, ratios: [1, 1.5, 2.3], d: 1.2, g: 0.08}), 0.4);
  sfx("bst_jelly_zap", v => { grains(v, {n: 10, span: 0.18, f: 3200, q: 4, type: "bandpass", gd: 0.012, g: 0.3, jit: 0.4, color: "white"}); tone(v, {f: 1400, f1: 300, glide: 0.15, d: 0.16, g: 0.2, type: "square"}); }, 0.15);
  // shark: the swish of a close pass, the snap of the lunge
  sfx("bst_shark_swish", v => noise(v, {color: "pink", a: 0.1, d: 0.4, g: 0.35, filt: [["bandpass", 500, 1.2, 1400]]}), 0.2);
  sfx("bst_shark_bite", v => { noise(v, {a: 0.002, d: 0.08, g: 0.5, filt: [["bandpass", 2000, 1]]}); tone(v, {f: 180, f1: 90, glide: 0.1, d: 0.14, g: 0.4, type: "square", filt: ["lowpass", 800, 1]}); }, 0.15);
  // crab: dry clicks of the claws
  sfx("bst_crab_click", v => [0, 0.07, 0.15].forEach(at => noise(v, {at, a: 0.001, d: 0.03, g: 0.35, filt: [["bandpass", 3500, 3]]})), 0.08);
  // rillfin: bubbles
  sfx("bst_rillfin_bubble", v => [0, 0.08, 0.17, 0.23].forEach((at, i) => tone(v, {f: 500 + i * 140, f1: 900 + i * 160, glide: 0.05, at, d: 0.06, g: 0.15, type: "sine"})), 0.1);
  // sprigling: a leafy rustle
  sfx("bst_sprig_rustle", v => grains(v, {n: 12, span: 0.4, f: 4200, q: 1.5, type: "bandpass", gd: 0.02, g: 0.18, jit: 0.3, color: "white"}), 0.1);
  // cinderkit: a fox yip, and the puff of its singe
  sfx("bst_cinder_yip", v => tone(v, {f: 900, f1: 1500, glide: 0.06, d: 0.12, g: 0.25, type: "sawtooth", filt: ["bandpass", 1600, 2]}), 0.1);
  sfx("bst_cinder_puff", v => noise(v, {a: 0.03, d: 0.45, g: 0.35, filt: [["lowpass", 1200, 0.8, 400]]}), 0.15);
  // cragling: a stony rumble before it rolls, the grinding roll itself
  sfx("bst_crag_rumble", v => grains(v, {n: 16, span: 0.8, f: 220, q: 1.5, type: "lowpass", gd: 0.04, g: 0.35, jit: 0.3, color: "brown"}), 0.15);
  sfx("bst_crag_roll", v => { grains(v, {n: 24, span: 1.2, f: 600, q: 1, type: "bandpass", gd: 0.03, g: 0.3, jit: 0.4, color: "brown"}); }, 0.15);
  // gustling: a whoosh of wind
  sfx("bst_gust_whoosh", v => noise(v, {color: "pink", a: 0.25, d: 0.8, g: 0.3, filt: [["bandpass", 700, 1.5, 1800]]}), 0.3, 0.36); // trim: a wind sound, kept under a gale on the ground (sound/windlevel.js)
  // rimeling: an icy chirp
  sfx("bst_rime_chirp", v => { tone(v, {f: 2600, f1: 3400, glide: 0.08, d: 0.12, g: 0.15, type: "sine"}); modal(v, {f: 3100, ratios: [1, 2.4], d: 0.4, g: 0.06, at: 0.05}); }, 0.2);
  // sparkhop: the crackle of the tell, the zap
  sfx("bst_spark_crackle", v => grains(v, {n: 18, span: 0.7, f: 5000, q: 3, type: "bandpass", gd: 0.008, g: 0.25, jit: 0.5, color: "white"}), 0.1);
  sfx("bst_spark_zap", v => { tone(v, {f: 2000, f1: 200, glide: 0.18, d: 0.2, g: 0.3, type: "sawtooth"}); noise(v, {a: 0.001, d: 0.12, g: 0.3, filt: [["highpass", 3000, 0.7]]}); }, 0.15);
  // duskmote: a low purr, a hiss when the light finds it
  sfx("bst_dusk_purr", v => tone(v, {f: 70, a: 0.2, d: 0.9, g: 0.2, type: "triangle", vib: [22, 6], filt: ["lowpass", 300, 1]}), 0.3);
  sfx("bst_dusk_hiss", v => noise(v, {a: 0.05, d: 0.5, g: 0.3, filt: [["highpass", 3000, 0.8]]}), 0.2);
  // glintfawn: a little bell
  sfx("bst_glint_chime", v => modal(v, {f: 1320, ratios: [1, 2.76, 5.4], d: 1, g: 0.12}), 0.4);
  // bogbelly: a croak, the wet spit of a glob
  sfx("bst_bog_croak", v => [0, 0.18].forEach(at => tone(v, {f: 110, f1: 80, glide: 0.12, at, d: 0.16, g: 0.35, type: "square", filt: ["bandpass", 400, 2]})), 0.2);
  sfx("bst_bog_spit", v => { noise(v, {a: 0.005, d: 0.15, g: 0.35, filt: [["bandpass", 900, 1.5]]}); tone(v, {f: 300, f1: 150, glide: 0.1, d: 0.12, g: 0.2, type: "sine"}); }, 0.15);
  // drakeling: a chirring call, the hiss of the tell, the flame puff
  sfx("bst_drake_chirr", v => grains(v, {n: 10, span: 0.4, f: 1800, q: 4, type: "bandpass", gd: 0.02, g: 0.2, jit: 0.2, color: "white"}), 0.15);
  sfx("bst_drake_hiss", v => noise(v, {a: 0.1, d: 0.8, g: 0.35, filt: [["highpass", 2500, 0.8]]}), 0.2);
  sfx("bst_drake_flame", v => noise(v, {a: 0.02, d: 0.6, g: 0.45, filt: [["lowpass", 1400, 0.8, 500]]}), 0.2);
  // ashwing: a thin screech (its tell), the rushing dive
  sfx("bst_ash_cry", v => tone(v, {f: 1900, f1: 2600, glide: 0.4, a: 0.03, d: 0.6, g: 0.25, type: "sawtooth", vib: [30, 40], filt: ["bandpass", 2600, 2]}), 0.3);
  sfx("bst_ash_dive", v => noise(v, {color: "pink", a: 0.3, d: 1.2, g: 0.35, filt: [["bandpass", 400, 1.2, 2400]]}), 0.3);
  // cinder dragon: a deep rumble, the long inhale (the tell of its breath), the roar, the fire, the bite and sweep, hurt and death
  sfx("bst_dragon_rumble", v => { tone(v, {f: 45, a: 0.3, d: 1.4, g: 0.5, type: "sawtooth", vib: [9, 4], filt: ["lowpass", 220, 1]}); }, 0.3);
  sfx("bst_dragon_inhale", v => noise(v, {a: 1.1, d: 0.3, g: 0.4, filt: [["bandpass", 300, 1, 1600]]}), 0.3);
  sfx("bst_dragon_roar", v => {
    tone(v, {f: 90, f1: 55, glide: 1.4, a: 0.08, d: 1.6, g: 0.6, type: "sawtooth", vib: [14, 8], filt: ["lowpass", 900, 1]});
    tone(v, {f: 180, f1: 110, glide: 1.4, a: 0.08, d: 1.4, g: 0.25, type: "square", vib: [14, 12], filt: ["lowpass", 1400, 1]});
    noise(v, {color: "brown", a: 0.08, d: 1.4, g: 0.35, filt: [["lowpass", 700, 0.8]]});
  }, 0.5);
  sfx("bst_dragon_breath", v => { noise(v, {a: 0.05, d: 1.2, g: 0.55, filt: [["lowpass", 2000, 0.7, 700]]}); grains(v, {n: 20, span: 1.1, f: 1500, q: 2, type: "bandpass", gd: 0.03, g: 0.2, jit: 0.4, color: "white"}); }, 0.3);
  sfx("bst_dragon_bite", v => { tone(v, {f: 120, f1: 60, glide: 0.12, d: 0.2, g: 0.5, type: "square", filt: ["lowpass", 700, 1]}); noise(v, {a: 0.002, d: 0.1, g: 0.5, filt: [["bandpass", 1500, 1]]}); }, 0.2);
  sfx("bst_dragon_sweep", v => noise(v, {color: "pink", a: 0.08, d: 0.6, g: 0.5, filt: [["bandpass", 250, 1, 900]]}), 0.2);
  sfx("bst_dragon_hurt", v => tone(v, {f: 260, f1: 140, glide: 0.25, d: 0.35, g: 0.45, type: "sawtooth", filt: ["lowpass", 1100, 1]}), 0.2);
  sfx("bst_dragon_die", v => { tone(v, {f: 150, f1: 35, glide: 2.4, a: 0.05, d: 2.6, g: 0.55, type: "sawtooth", vib: [8, 6], filt: ["lowpass", 700, 1]}); noise(v, {color: "brown", a: 0.2, d: 2.4, g: 0.35, filt: [["lowpass", 400, 0.8]]}); }, 0.6);
  // people: a grunt when hit, a falling groan; the chief and the captain go down louder
  sfx("bst_person_hurt", v => tone(v, {f: 210, f1: 150, glide: 0.12, d: 0.18, g: 0.35, type: "sawtooth", filt: ["bandpass", 700, 1.2]}), 0.1);
  sfx("bst_person_die", v => tone(v, {f: 220, f1: 90, glide: 0.6, a: 0.02, d: 0.7, g: 0.35, type: "sawtooth", vib: [6, 4], filt: ["bandpass", 600, 1]}), 0.15);
  sfx("bst_chief_die", v => { tone(v, {f: 150, f1: 55, glide: 1.1, d: 1.2, g: 0.45, type: "sawtooth", vib: [5, 4], filt: ["lowpass", 700, 1]}); noise(v, {color: "brown", at: 0.6, d: 0.4, g: 0.35, filt: [["lowpass", 300, 0.7]]}); }, 0.3);
  sfx("bst_captain_die", v => { tone(v, {f: 260, f1: 100, glide: 1, d: 1.1, g: 0.4, type: "sawtooth", vib: [7, 6], filt: ["bandpass", 800, 1]}); }, 0.3);
  // bandits: a hummed tune at rest, the shout that wakes the camp, the club, the sling
  sfx("bst_bandit_hum", v => [196, 220, 175].forEach((f, i) => tone(v, {f, at: i * 0.32, a: 0.05, d: 0.3, g: 0.12, type: "triangle", filt: ["lowpass", 900, 1]})), 0.15);
  sfx("bst_bandit_shout", v => { tone(v, {f: 300, f1: 420, glide: 0.2, a: 0.02, d: 0.45, g: 0.4, type: "sawtooth", vib: [8, 10], filt: ["bandpass", 1000, 1.3]}); noise(v, {a: 0.02, d: 0.35, g: 0.12, filt: [["bandpass", 1500, 1.5]]}); }, 0.3);
  sfx("bst_club_swing", v => { noise(v, {color: "pink", a: 0.03, d: 0.18, g: 0.35, filt: [["bandpass", 500, 1, 1300]]}); noise(v, {at: 0.16, a: 0.002, d: 0.08, g: 0.4, filt: [["lowpass", 600, 1]]}); }, 0.1);
  sfx("bst_sling_whirl", v => [0, 0.2, 0.4, 0.6, 0.8].forEach(at => noise(v, {color: "pink", at, a: 0.05, d: 0.15, g: 0.25, filt: [["bandpass", 600, 2, 1200]]})), 0.1);
  sfx("bst_sling_loose", v => noise(v, {a: 0.005, d: 0.2, g: 0.35, filt: [["bandpass", 1500, 1.5, 600]]}), 0.1);
  // the chief: a roar before the slam, the slam into the ground
  sfx("bst_chief_roar", v => { tone(v, {f: 130, f1: 100, glide: 0.8, a: 0.05, d: 1, g: 0.5, type: "sawtooth", vib: [12, 8], filt: ["lowpass", 900, 1]}); noise(v, {color: "brown", a: 0.05, d: 0.9, g: 0.25, filt: [["lowpass", 500, 0.8]]}); }, 0.3);
  sfx("bst_maul_slam", v => { noise(v, {color: "brown", a: 0.002, d: 0.7, g: 0.6, filt: [["lowpass", 400, 0.8, 120]]}); tone(v, {f: 70, f1: 40, glide: 0.4, d: 0.5, g: 0.5, type: "sine"}); }, 0.35);
  // pirates: a sea-shanty hum, the shout, the cutlass, the fizz of the pan and the bang, the captain's whistle and parry, the parrot
  sfx("bst_pirate_hum", v => [220, 262, 247, 196].forEach((f, i) => tone(v, {f, at: i * 0.26, a: 0.05, d: 0.24, g: 0.12, type: "triangle", filt: ["lowpass", 900, 1]})), 0.15);
  sfx("bst_pirate_shout", v => { tone(v, {f: 340, f1: 260, glide: 0.35, a: 0.02, d: 0.5, g: 0.4, type: "sawtooth", vib: [7, 12], filt: ["bandpass", 1100, 1.3]}); }, 0.3);
  sfx("bst_cutlass_swing", v => { noise(v, {a: 0.02, d: 0.16, g: 0.3, filt: [["bandpass", 1200, 1.2, 3000]]}); modal(v, {f: 2200, ratios: [1, 2.3], d: 0.25, g: 0.06}); }, 0.1);
  sfx("bst_flintlock_fizz", v => grains(v, {n: 30, span: 1.1, f: 5500, q: 2, type: "bandpass", gd: 0.008, g: 0.2, jit: 0.5, color: "white"}), 0.1);
  sfx("bst_flintlock_bang", v => { noise(v, {a: 0.001, d: 0.5, g: 0.7, filt: [["lowpass", 2500, 0.7, 300]]}); tone(v, {f: 120, f1: 50, glide: 0.2, d: 0.3, g: 0.5, type: "sine"}); }, 0.5);
  sfx("bst_captain_whistle", v => [[0, 1500, 2100], [0.3, 2100, 1500]].forEach(([at, f, f1]) => tone(v, {f, f1, glide: 0.2, at, a: 0.02, d: 0.25, g: 0.25, type: "sine", vib: [6, 20]})), 0.3);
  sfx("bst_parry_clang", v => modal(v, {f: 1700, ratios: [1, 2.4, 3.9, 5.2], d: 0.5, g: 0.3}), 0.2);
  sfx("bst_parrot_squawk", v => [0, 0.18].forEach(at => tone(v, {f: 1300, f1: 2200, glide: 0.1, at, a: 0.005, d: 0.16, g: 0.3, type: "sawtooth", vib: [40, 80], filt: ["bandpass", 2400, 1.5]})), 0.2);
  sfx("bst_parrot_chatter", v => [0, 0.08, 0.2, 0.27].forEach((at, i) => tone(v, {f: 1600 + (i % 2) * 500, at, d: 0.06, g: 0.15, type: "square", filt: ["bandpass", 2200, 2]})), 0.1);
  // farm animals: the pig's grunts, the cow's moo, the hen's cluck and panic squawk, the llama's hum and spit, the duck's quack
  sfx("bst_pig_grunt", v => [0, 0.17, 0.3].forEach((at, i) => { tone(v, {f: 180 - i * 15, f1: 140, glide: 0.08, at, d: 0.12, g: 0.28, type: "sawtooth", filt: ["lowpass", 700, 2]}); noise(v, {color: "brown", at, d: 0.1, g: 0.15, filt: [["lowpass", 500, 1]]}); }), 0.1);
  sfx("bst_cow_moo", v => { tone(v, {f: 140, f1: 110, glide: 1.0, a: 0.15, d: 1.2, g: 0.4, type: "sawtooth", vib: [4, 3], filt: ["bandpass", 420, 1.4, 650]}); tone(v, {f: 280, f1: 220, glide: 1.0, a: 0.15, d: 1.1, g: 0.08, type: "square", filt: ["lowpass", 800, 1]}); }, 0.2);
  sfx("bst_chicken_cluck", v => [0, 0.12, 0.24, 0.46].forEach((at, i) => tone(v, {f: i === 3 ? 900 : 620, f1: i === 3 ? 1200 : 520, glide: 0.06, at, d: i === 3 ? 0.18 : 0.07, g: 0.22, type: "square", filt: ["bandpass", 1100, 2]})), 0.1);
  sfx("bst_chicken_squawk", v => { tone(v, {f: 900, f1: 1500, glide: 0.15, a: 0.01, d: 0.35, g: 0.3, type: "sawtooth", vib: [30, 60], filt: ["bandpass", 1400, 1.5]}); noise(v, {color: "pink", d: 0.3, g: 0.12, filt: [["bandpass", 2500, 2]]}); }, 0.15);
  // the rooster's crow: a short rising note, two clipped ones, then a long falling one (a hen only clucks)
  sfx("bst_rooster_crow", v => [[0, 520, 760, 0.16], [0.2, 640, 860, 0.12], [0.36, 700, 960, 0.12], [0.55, 1000, 560, 0.7]].forEach(([at, f, f1, d]) => tone(v, {f, f1, glide: d * 0.8, at, a: 0.01, d, g: 0.3, type: "sawtooth", vib: [14, 10], filt: ["bandpass", 1500, 1.4]})), 0.3);
  sfx("bst_llama_hum",v => tone(v, {f: 230, f1: 260, glide: 0.5, a: 0.1, d: 0.7, g: 0.2, type: "triangle", vib: [5, 6], filt: ["lowpass", 900, 1]}), 0.15);
  sfx("bst_llama_spit", v => { noise(v, {a: 0.005, d: 0.25, g: 0.4, filt: [["bandpass", 2200, 1.5, 900]]}); tone(v, {f: 300, f1: 120, glide: 0.1, d: 0.1, g: 0.15, type: "square", filt: ["lowpass", 900, 1]}); }, 0.1);
  sfx("bst_duck_quack", v => [0, 0.22].forEach(at => tone(v, {f: 520, f1: 380, glide: 0.15, at, a: 0.01, d: 0.17, g: 0.3, type: "sawtooth", filt: ["bandpass", 1000, 3]})), 0.1);
  // wild animals: the rabbit's foot thump, the fox's yip, the wolf's huff, growl, snap and howl, the bear's huff and roar, the boar, the moose
  sfx("bst_rabbit_thump", v => [0, 0.14].forEach(at => noise(v, {color: "brown", at, a: 0.002, d: 0.08, g: 0.35, filt: [["lowpass", 260, 1]]})), 0.05);
  sfx("bst_fox_yip", v => [0, 0.2].forEach(at => tone(v, {f: 900, f1: 620, glide: 0.1, at, a: 0.005, d: 0.13, g: 0.28, type: "sawtooth", filt: ["bandpass", 1300, 2]})), 0.15);
  sfx("bst_wolf_huff", v => noise(v, {a: 0.02, d: 0.3, g: 0.25, filt: [["bandpass", 600, 1, 300]]}), 0.1);
  sfx("bst_wolf_growl", v => { tone(v, {f: 110, f1: 130, glide: 1.0, a: 0.1, d: 1.1, g: 0.4, type: "sawtooth", vib: [28, 14], filt: ["lowpass", 650, 1.3]}); noise(v, {color: "brown", a: 0.1, d: 1.0, g: 0.2, filt: [["lowpass", 450, 1]]}); }, 0.2);
  sfx("bst_wolf_snap", v => { noise(v, {a: 0.001, d: 0.08, g: 0.5, filt: [["bandpass", 1800, 1.2]]}); tone(v, {f: 300, f1: 160, glide: 0.08, d: 0.1, g: 0.3, type: "square", filt: ["lowpass", 1200, 1]}); }, 0.15);
  sfx("bst_wolf_howl", v => { tone(v, {f: 380, f1: 620, glide: 0.8, a: 0.3, d: 2.4, g: 0.3, type: "sine", vib: [5, 8]}); tone(v, {f: 760, f1: 1240, glide: 0.8, a: 0.3, d: 2.2, g: 0.06, type: "triangle", vib: [5, 16]}); }, 0.6);
  sfx("bst_bear_huff", v => [0, 0.3].forEach(at => noise(v, {color: "brown", at, a: 0.02, d: 0.25, g: 0.4, filt: [["lowpass", 500, 1, 250]]})), 0.15);
  sfx("bst_bear_roar", v => { tone(v, {f: 120, f1: 80, glide: 1.1, a: 0.06, d: 1.3, g: 0.55, type: "sawtooth", vib: [16, 12], filt: ["lowpass", 900, 1]}); noise(v, {color: "brown", a: 0.05, d: 1.2, g: 0.35, filt: [["bandpass", 500, 0.8, 250]]}); }, 0.4);
  sfx("bst_boar_grunt", v => [0, 0.2].forEach(at => tone(v, {f: 120, f1: 95, glide: 0.1, at, d: 0.15, g: 0.32, type: "sawtooth", filt: ["lowpass", 600, 1.5]})), 0.1);
  sfx("bst_boar_snort", v => [0, 0.16, 0.32].forEach(at => noise(v, {at, a: 0.004, d: 0.12, g: 0.45, filt: [["bandpass", 900, 1.4, 500]]})), 0.15);
  sfx("bst_boar_squeal", v => tone(v, {f: 1100, f1: 1600, glide: 0.25, a: 0.01, d: 0.45, g: 0.32, type: "sawtooth", vib: [20, 40], filt: ["bandpass", 1500, 1.4]}), 0.2);
  sfx("bst_moose_grunt", v => tone(v, {f: 95, f1: 80, glide: 0.2, a: 0.02, d: 0.3, g: 0.35, type: "sawtooth", filt: ["lowpass", 500, 1.3]}), 0.15);
  sfx("bst_moose_bellow", v => { tone(v, {f: 150, f1: 100, glide: 1.2, a: 0.1, d: 1.4, g: 0.45, type: "sawtooth", vib: [6, 6], filt: ["bandpass", 450, 1.2]}); noise(v, {color: "brown", a: 0.1, d: 1.2, g: 0.2, filt: [["lowpass", 400, 1]]}); }, 0.4);
  // small ones: the frog's croak, the mouse's squeak, the bee's hum and its loud buzz, a fish's splash
  sfx("bst_frog_croak", v => [0, 0.11, 0.22].forEach(at => tone(v, {f: 210, f1: 170, glide: 0.08, at, d: 0.09, g: 0.28, type: "square", filt: ["bandpass", 600, 3]})), 0.15);
  sfx("bst_mouse_squeak", v => [0, 0.09].forEach(at => tone(v, {f: 3200, f1: 3800, glide: 0.04, at, d: 0.05, g: 0.12, type: "sine"})), 0.05);
  sfx("bst_bee_buzz", v => tone(v, {f: 220, a: 0.15, d: 0.9, g: 0.08, type: "sawtooth", vib: [11, 8], filt: ["bandpass", 700, 2]}), 0.05);
  sfx("bst_bee_angry", v => tone(v, {f: 300, f1: 380, glide: 0.4, a: 0.03, d: 1.0, g: 0.2, type: "sawtooth", vib: [18, 20], filt: ["bandpass", 1000, 2]}), 0.1);
  sfx("bst_fish_splash", v => noise(v, {a: 0.004, d: 0.3, g: 0.3, filt: [["bandpass", 1800, 1, 600]]}), 0.2);
  // birds: the crow's caw, the gull's cry, the hawk's screech, the owl's hoot
  sfx("bst_crow_caw", v => [0, 0.3].forEach(at => { tone(v, {f: 700, f1: 520, glide: 0.2, at, a: 0.01, d: 0.24, g: 0.3, type: "sawtooth", vib: [40, 30], filt: ["bandpass", 1100, 1.5]}); noise(v, {at, d: 0.2, g: 0.1, filt: [["bandpass", 1600, 2]]}); }), 0.2);
  sfx("bst_gull_cry", v => [0, 0.25, 0.45].forEach((at, i) => tone(v, {f: 1500 - i * 80, f1: 1000, glide: 0.18, at, a: 0.01, d: 0.2, g: 0.22, type: "sawtooth", filt: ["bandpass", 1800, 2]})), 0.25);
  sfx("bst_hawk_screech", v => { tone(v, {f: 2600, f1: 1700, glide: 0.8, a: 0.02, d: 0.9, g: 0.25, type: "sawtooth", vib: [24, 60], filt: ["bandpass", 2400, 1.5]}); noise(v, {a: 0.02, d: 0.8, g: 0.08, filt: [["bandpass", 3500, 2]]}); }, 0.4);
  sfx("bst_owl_hoot", v => [[0, 0.22], [0.45, 0.16], [0.7, 0.5]].forEach(([at, d]) => tone(v, {f: 390, f1: 360, glide: d, at, a: 0.04, d, g: 0.28, type: "sine", vib: [5, 3]})), 0.35);
  // sea: the squid's bubbles, the dolphin's clicks and whistle
  sfx("bst_squid_bubble", v => grains(v, {n: 10, span: 0.6, f: 900, q: 6, type: "bandpass", gd: 0.03, g: 0.18, jit: 0.4, color: "white"}), 0.2);
  sfx("bst_dolphin_click", v => { grains(v, {n: 12, span: 0.4, f: 3500, q: 5, type: "bandpass", gd: 0.006, g: 0.25, jit: 0.2, color: "white"}); tone(v, {f: 2200, f1: 3600, glide: 0.3, at: 0.45, a: 0.02, d: 0.35, g: 0.15, type: "sine", vib: [12, 80]}); }, 0.2);
  // gunmen: the click of a gun coming up to aim (the tell you hear), the rattle of a reload behind cover
  sfx("bst_gun_cock", v => [0, 0.09].forEach((at, i) => { noise(v, {at, a: 0.001, d: 0.04, g: 0.35, filt: [["bandpass", i ? 2600 : 1800, 3]]}); modal(v, {f: i ? 3100 : 2300, ratios: [1, 2.7], d: 0.06, g: 0.06}); }), 0.05);
  sfx("bst_gun_reload", v => [0, 0.35, 0.7].forEach((at, i) => noise(v, {at, a: 0.002, d: 0.06, g: 0.3, filt: [["bandpass", 1400 + i * 500, 2.5]]})), 0.05);
}
