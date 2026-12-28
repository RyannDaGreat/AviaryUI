/**
 * The cries of creatures when hit and when they die. Ten synthesized families (squeal, bark, hiss, roar, chirp, buzz, rumble, splat, clank,
 * whimper), each with a `hurt` and a `die` voice, made from the voices of audio.js (no recordings, no files: the cost is one short run of
 * oscillators per hit). `assignVoices` gives a family to every creature kind whose own sounds are only the shared placeholders
 * (bst_hurt_small, bst_hurt_big, foe_hurt, nothing) and a family death to every kind whose death is its hurt sound; kinds with a hand-made
 * voice keep it. The pitch of a family voice follows the size of the creature (a mouse squeaks high, an elephant booms low), every hit
 * varies a little, and a small hit is quieter than a hard one (`creatureVoice`).
 */

/** The families, in the order of the sound table. */
export const FAMILIES = ["squeal", "bark", "hiss", "roar", "chirp", "buzz", "rumble", "splat", "clank", "whimper"];

/** Hurt sounds that are a shared placeholder, not a voice: a kind that has one (or none) gets a family voice. */
const PLACEHOLDER_HURT = new Set(["bst_hurt_small", "bst_hurt_big", "foe_hurt", null, undefined]);
/** Death sounds that are a shared placeholder. */
const PLACEHOLDER_DIE = new Set(["bst_die_small", "bst_die_big", "foe_die", null, undefined]);

/** A hurt sound whose kind's own death sound exists but is not listed on the kind (the kind reused its hurt sound for both). */
const DEATH_OF = {mob_gnome_hurt: "mob_gnome_die"};

/** Size (cube root of width * width * height, in blocks) the family voices are written for: a dog. */
const FAMILY_REF_BULK = 0.6;
/** Size the person voices (bst_person_*, gnome) are written for: a person 0.6 wide and 1.8 tall. */
const PERSON_REF_BULK = Math.cbrt(0.6 * 0.6 * 1.8);
/** Pitch follows size to this power: 1 would be a string of the same shape (halve the size, double the pitch), real throats follow less. */
const PITCH_EXPONENT = 0.4;
/** Every hit varies the pitch by up to this share either way (0.06: about a semitone). */
const HIT_PITCH_SPREAD = 0.06;
/** A hit of this share of the creature's full health or more is a full-volume cry; smaller hits fade down to HURT_FLOOR. This is a loudness
 * ceiling (volume is 0..1 of the written level), not a limit on anything the player can do. */
const FULL_HIT_SHARE = 0.25;
/** Volume of the cry of the smallest scratch (a share of the written level). */
const HURT_FLOOR = 0.45;

/** Voices that follow the size of the creature, with the size they were written for. Everything else keeps its hand-made pitch. */
const PERSON_VOICES = new Set(["bst_person_hurt", "bst_person_die", "bst_chief_die", "bst_captain_die", "mob_gnome_hurt", "mob_gnome_die"]);

/**
 * Pure function. The size of a creature as one number: the cube root of its volume (width * width * height).
 *
 * @param {number[]} size - [width, height] in blocks
 * @returns {number}
 *
 * @example bulkOf([1, 1]) // 1
 * @example bulkOf([0.6, 1.8]).toFixed(2) // "0.87" (a person)
 * @example bulkOf([2.4, 9.5]).toFixed(2) // "3.80" (a giant)
 */
export const bulkOf = ([w, h]) => Math.cbrt(w * w * h);

/**
 * Pure function. The pitch factor of a voice for a creature: 1 for a creature of the size the voice was written for, higher for a smaller
 * one, lower for a bigger one. A sound that is not a family or person voice keeps its own pitch (1).
 *
 * @param {string} name - sound name
 * @param {number[]} size - [width, height]
 * @returns {number}
 *
 * @example sizePitch("cv_roar_hurt", [0.4, 0.4]).toFixed(2) // "1.18" (the same cry from a small beast: higher)
 * @example sizePitch("cv_rumble_die", [2, 2.7]).toFixed(2) // "0.59" (an elephant: low)
 * @example sizePitch("foe_clank", [2, 2.7]) // 1
 * @example sizePitch("bst_person_hurt", [0.6, 1.8]) // 1
 */
export function sizePitch(name, size) {
  const ref = name.startsWith("cv_") ? FAMILY_REF_BULK : PERSON_VOICES.has(name) ? PERSON_REF_BULK : 0;
  return ref ? (ref / bulkOf(size)) ** PITCH_EXPONENT : 1;
}

/**
 * Pure function. The volume of a cry for a hit of `amount` on a creature of `health` points: full for a hard hit, down to HURT_FLOOR for a scratch.
 *
 * @param {number} amount - damage dealt
 * @param {number} health - the creature's full health
 * @returns {number} 0..1
 *
 * @example hurtVolume(1, 100).toFixed(2) // "0.47" (a scratch on a big creature)
 * @example hurtVolume(5, 10) // 1 (half its health)
 * @example hurtVolume(0, 10) // 0.45
 */
export const hurtVolume = (amount, health) => HURT_FLOOR + (1 - HURT_FLOOR) * Math.min(1, amount / health / FULL_HIT_SHARE);

/**
 * Near-pure function (reads `rand`, Math.random by default). The play options {pitch, volume} of a cry: the size of the creature, its own voice
 * (`voice`, 1 = the kind's own, alive/voice.js voicePitch) and a little variation of every hit. A death is always full volume.
 *
 * @param {string} name - the sound that will play
 * @param {{size: number[], health: number}} def - the creature kind
 * @param {{voice?: number, amount?: number, rand?: () => number}} [o] - `amount`: the damage of a hurt cry (none: a death)
 * @returns {{pitch: number, volume: number}}
 *
 * @example creatureVoice("cv_squeal_hurt", {size: [0.7, 0.85], health: 10}, {amount: 10, rand: () => 0.5}).volume // 1
 * @example creatureVoice("cv_squeal_hurt", {size: [0.7, 0.85], health: 10}, {amount: 10, rand: () => 0.5}).pitch.toFixed(2) // "0.92"
 * @example creatureVoice("foe_clank", {size: [1, 1], health: 10}, {rand: () => 1}).pitch.toFixed(2) // "1.06"
 */
export function creatureVoice(name, def, {voice = 1, amount, rand = Math.random} = {}) {
  const hit = 1 + HIT_PITCH_SPREAD * (rand() * 2 - 1);
  return {pitch: sizePitch(name, def.size) * voice * hit, volume: amount === undefined ? 1 : hurtVolume(amount, def.health)};
}

/* ---------------------------------------------------------------------------------------------------------------------------------
 * Which family a kind belongs to. The first rule that matches the kind's key decides; a kind may also say `voice: "<family>"` in its definition.
 * ------------------------------------------------------------------------------------------------------------------------------- */
const RULES = [
  ["clank", /golem|guardian|sentry|clockwork|brass|slagheart|_warden$|^hollowarmor|^jailer|knight|geode|dummy|gateswitch|^fr_(tank|apc|coastgun|atgun|strider|flak|colossus|truck)|robot|bot$|mimic|^cragling|_hulk$|colossus|shardhopper|prismeye|glass_(skink|scorpion)|^pearl_clam|ammonite|dinoegg/],
  ["rumble", /^(elephant|whale|mammoth|longneck|narwhal|giraffe|plateback|ankylosaur|threehorn|giant_(reader|shepherd)|dune_worm|mosasaur|plesiosaur|rockjaw|culvert|ore_maw|lt_stiltwalker)/],
  ["roar", /^(lion|leopard|sabretooth|bear|rhino|hippo|tyrant|spinosaur|carnotaurus|cinder_dragon|drakeling|ashwing|pachycephalosaur|duckbill|bruntusk|dusk_stalker|ember_elk|moose|ox$|ash_ox|rime_stag)/],
  ["squeal", /^(pig|boar|lick_hog|mouse|packrat|glow_hare|rabbit|rot_pig|rot_boar|meerkat)/],
  ["bark", /^(dog|fox|zebra|wolf|rot_wolf|rot_fox|cinderkit|raptor|dilophosaur|spk_hound)/],
  ["hiss", /spider|scorpion|adder|moray|eel|snare|vine|necromancer|lurker|skate|cave_crawler|spiderling|mycelid|wickimp|puffcap|silk|drowned|serpent|snake|lizard|skink|crust|stalker/],
  ["buzz", /^(bee|dragonfly|lily_moth|moth|beetle|orebeetle|litter_beetle|glowmoth|mite|pagefly|wardrone|sporedrifter|glintswarm|dustwisp|gustling|glass_shrimp|compsognathus|fr_drone|butterfly|firefly)/],
  ["splat", /slug|slime|jelly|worm|grub|frog|bogbelly|mudmaw|trout|fish|minnow|shark|manta|stingray|flyingfish|squid|crab|eel|pike|angler|whisker|rillfin|dolphin|turtle|seal|otter|glowsnail|sprigling|voidjelly|plasmaspitter|puddlehop|cavefin|delver/],
  ["chirp", /^(finch|crow|gull|hawk|owl|parrot|flamingo|penguin|duck|chicken|dusk_owl|nightkite|gloombat|cinder_bat|pteranodon|quetzalcoatlus|duskmote|glintfawn|rimeling|sparkhop|frost_wisp|waddler|golden_goose|glimmerling|moonman)/],
];

/**
 * Pure function. The family of a creature kind: the definition's own `voice`, else the first rule that matches its key, else by size and
 * temper (a big kind roars, a flyer chirps, a hostile one hisses, the rest whimper).
 *
 * @param {string} key - kind key
 * @param {{size: number[], fly?: boolean, hostile?: boolean, voice?: string}} def
 * @returns {string} one of FAMILIES
 *
 * @example familyOf("pig", {size: [0.7, 0.85]}) // "squeal"
 * @example familyOf("elephant", {size: [2, 2.7]}) // "rumble"
 * @example familyOf("some_new_flyer", {size: [0.3, 0.3], fly: true}) // "chirp"
 * @example familyOf("some_new_brute", {size: [1.5, 2.5], hostile: true}) // "roar"
 */
export function familyOf(key, def) {
  if (def.voice) return def.voice;
  const rule = RULES.find(([, re]) => re.test(key));
  if (rule) return rule[0];
  if (bulkOf(def.size) >= 1.2) return "roar";
  if (def.fly) return "chirp";
  return def.hostile ? "hiss" : "whimper";
}

/**
 * Pure function. The `snd` of a kind after the placeholders are replaced: a hurt that is a placeholder becomes the family's hurt voice,
 * a death that is a placeholder or the same as the hurt sound becomes the family's death. Idle is never touched.
 *
 * @param {string} key - kind key
 * @param {{size: number[], snd: {idle: ?string, hurt: ?string, die: ?string}}} def
 * @returns {{idle: ?string, hurt: string, die: string}}
 *
 * @example voiceFor("pig", {size: [0.7, 0.85], snd: {idle: "bst_pig_grunt", hurt: "bst_hurt_small", die: "bst_die_small"}}) // {idle: "bst_pig_grunt", hurt: "cv_squeal_hurt", die: "cv_squeal_die"}
 * @example voiceFor("dog", {size: [0.5, 0.7], snd: {idle: "mob_dog_pant", hurt: "mob_dog_whine", die: "mob_dog_whine"}}).die // "cv_bark_die"
 * @example voiceFor("zombie", {size: [0.6, 1.8], snd: {idle: "cr_undead_call", hurt: "cr_undead_hurt", die: "cr_undead_die"}}).hurt // "cr_undead_hurt"
 */
export function voiceFor(key, def) {
  const {idle, hurt, die} = def.snd;
  const hurtPlaceholder = PLACEHOLDER_HURT.has(hurt), diePlaceholder = PLACEHOLDER_DIE.has(die) || die === hurt;
  if (!hurtPlaceholder && !diePlaceholder) return def.snd;
  if (!hurtPlaceholder && DEATH_OF[hurt]) return {...def.snd, die: DEATH_OF[hurt]};
  const family = familyOf(key, def);
  return {idle: idle ?? null, hurt: hurtPlaceholder ? `cv_${family}_hurt` : hurt, die: diePlaceholder ? `cv_${family}_die` : die};
}

/**
 * Command. Replaces the placeholder sounds of every kind with family voices (voiceFor). A kind's `snd` is replaced, not changed in place:
 * silent kinds share one frozen object. Called once, where the kinds are joined (mobs.js).
 *
 * @param {Record<string, object>} kinds - kind key -> definition
 */
export function assignVoices(kinds) {
  for (const [key, def] of Object.entries(kinds)) def.snd = voiceFor(key, def);
}

/* ---------------------------------------------------------------------------------------------------------------------------------
 * The sounds. Each is written for a creature of FAMILY_REF_BULK; the pitch factor of creatureVoice moves it for other sizes.
 * ------------------------------------------------------------------------------------------------------------------------------- */

/**
 * Command. Adds the family sounds (cv_<family>_hurt and cv_<family>_die) to the sound table.
 *
 * @param {Function} sfx - audio.js `sfx(name, run, wet)`
 * @param {{tone: Function, noise: Function, grains: Function, modal: Function}} voices
 */
export function registerVoiceSfx(sfx, {tone, noise, grains, modal}) {
  // squeal: a high saw that jumps up and shakes; the death is a long fall with breath
  sfx("cv_squeal_hurt", v => { tone(v, {f: v.r(850, 1000), f1: v.r(1500, 1800), glide: 0.12, a: 0.005, d: 0.3, g: 0.32, type: "sawtooth", vib: [28, 70], filt: ["bandpass", 1500, 1.3]}); noise(v, {a: 0.005, d: 0.15, g: 0.08, filt: [["bandpass", 2400, 1.5]]}); }, 0.12);
  sfx("cv_squeal_die", v => { tone(v, {f: 1500, f1: 350, glide: 0.8, a: 0.01, d: 0.9, g: 0.32, type: "sawtooth", vib: [24, 90], vibEnd: 20, filt: ["bandpass", 1300, 1.2]}); noise(v, {a: 0.1, d: 0.7, g: 0.1, filt: [["bandpass", 1800, 1, 400]]}); }, 0.18);
  // bark: a yelp, two short syllables; the death is a yelp that turns into a whine
  sfx("cv_bark_hurt", v => [0, 0.14].forEach((at, i) => tone(v, {f: v.r(760, 860) - i * 100, f1: 430 - i * 60, glide: 0.1, at, a: 0.004, d: 0.14, g: 0.34, type: "sawtooth", filt: ["bandpass", 1000, 1.6]})), 0.12);
  sfx("cv_bark_die", v => { tone(v, {f: 820, f1: 500, glide: 0.12, a: 0.004, d: 0.16, g: 0.34, type: "sawtooth", filt: ["bandpass", 1000, 1.6]}); tone(v, {f: 620, f1: 170, glide: 0.75, at: 0.2, a: 0.03, d: 0.85, g: 0.26, type: "triangle", vib: [7, 25]}); }, 0.15);
  // hiss: a burst of air with a rasp; the death is a long hiss going dry
  sfx("cv_hiss_hurt", v => { noise(v, {a: 0.01, d: 0.28, g: 0.34, filt: [["highpass", 2600, 0.8]]}); tone(v, {f: 320, f1: 190, glide: 0.15, d: 0.18, g: 0.12, type: "square", filt: ["bandpass", 700, 2]}); }, 0.1);
  sfx("cv_hiss_die", v => { noise(v, {a: 0.03, d: 1, g: 0.38, filt: [["highpass", 3000, 0.7, 1200]]}); grains(v, {n: 7, span: 0.7, at: 0.25, f: 2200, q: 3, type: "bandpass", gd: 0.012, g: 0.18, jit: 0.4, color: "white"}); tone(v, {f: 240, f1: 80, glide: 0.9, d: 0.9, g: 0.14, type: "sawtooth", filt: ["lowpass", 500, 1]}); }, 0.2);
  // roar: a low saw with vibrato and breath; hurt is a short bark of it, death a long fall
  sfx("cv_roar_hurt", v => { tone(v, {f: v.r(190, 230), f1: 110, glide: 0.25, a: 0.01, d: 0.4, g: 0.46, type: "sawtooth", vib: [20, 14], filt: ["lowpass", 1000, 1]}); noise(v, {color: "brown", a: 0.01, d: 0.3, g: 0.3, filt: [["bandpass", 600, 0.9, 250]]}); }, 0.2);
  sfx("cv_roar_die", v => { tone(v, {f: 170, f1: 45, glide: 1.5, a: 0.04, d: 1.6, g: 0.5, type: "sawtooth", vib: [14, 12], vibEnd: 4, filt: ["lowpass", 800, 1, 200]}); noise(v, {color: "brown", a: 0.05, d: 1.4, g: 0.3, filt: [["lowpass", 450, 0.8]]}); }, 0.35);
  // chirp: quick high notes; the death is a falling chirp and a few ticks of wing
  sfx("cv_chirp_hurt", v => [0, 0.07].forEach((at, i) => tone(v, {f: v.r(2400, 2800) + i * 200, f1: 3500, glide: 0.04, at, a: 0.003, d: 0.07, g: 0.22, type: "sawtooth", filt: ["bandpass", 3000, 2]})), 0.1);
  sfx("cv_chirp_die", v => { tone(v, {f: 3300, f1: 900, glide: 0.5, a: 0.005, d: 0.55, g: 0.22, type: "sawtooth", vib: [30, 120], filt: ["bandpass", 2400, 1.6]}); grains(v, {n: 6, span: 0.35, at: 0.45, f: 1800, q: 2, type: "bandpass", gd: 0.02, g: 0.1, jit: 0.4, color: "pink"}); }, 0.15);
  // buzz: a fast saw with a wobble; the death is a buzz that winds down to a tick
  sfx("cv_buzz_hurt", v => tone(v, {f: v.r(300, 360), f1: 520, glide: 0.1, a: 0.01, d: 0.24, g: 0.2, type: "sawtooth", vib: [60, 70], filt: ["bandpass", 1100, 2]}), 0.08);
  sfx("cv_buzz_die", v => { tone(v, {f: 420, f1: 70, glide: 0.65, a: 0.01, d: 0.7, g: 0.2, type: "sawtooth", vib: [50, 60], vibEnd: 8, filt: ["bandpass", 900, 1.8]}); noise(v, {at: 0.62, a: 0.001, d: 0.03, g: 0.2, filt: [["bandpass", 2500, 3]]}); }, 0.1);
  // rumble: a deep slow moan you feel; the death is a long sinking one with a thud
  sfx("cv_rumble_hurt", v => { tone(v, {f: 120, f1: 80, glide: 0.4, a: 0.04, d: 0.55, g: 0.5, type: "sawtooth", vib: [9, 8], filt: ["lowpass", 420, 1.2]}); noise(v, {color: "brown", a: 0.03, d: 0.4, g: 0.25, filt: [["lowpass", 300, 0.8]]}); }, 0.3);
  sfx("cv_rumble_die", v => { tone(v, {f: 110, f1: 35, glide: 1.9, a: 0.1, d: 2, g: 0.55, type: "sawtooth", vib: [7, 6], vibEnd: 2, filt: ["lowpass", 380, 1.2]}); noise(v, {color: "brown", at: 1.5, a: 0.002, d: 0.6, g: 0.45, filt: [["lowpass", 220, 0.8]]}); }, 0.4);
  // splat: a wet slap and a bubble; the death is a big splat then bubbles popping
  sfx("cv_splat_hurt", v => { noise(v, {a: 0.003, d: 0.18, g: 0.38, filt: [["bandpass", 800, 1.1, 350]]}); tone(v, {f: 360, f1: 170, glide: 0.1, d: 0.13, g: 0.18, type: "sine"}); }, 0.12);
  sfx("cv_splat_die", v => { noise(v, {a: 0.003, d: 0.4, g: 0.45, filt: [["lowpass", 1500, 0.8, 300]]}); [0.15, 0.3, 0.42].forEach((at, i) => tone(v, {f: 260 - i * 40, f1: 520 - i * 60, glide: 0.08, at, d: 0.1, g: 0.2, type: "sine"})); }, 0.2);
  // clank: struck metal and stone; the death is two heavy hits and a crumble of debris
  sfx("cv_clank_hurt", v => { modal(v, {f: v.r(280, 340), ratios: [1, 2.76, 5.4, 8.9], d: 0.4, g: 0.3}); noise(v, {a: 0.001, d: 0.025, g: 0.2, filt: [["highpass", 2500, 0.7]]}); }, 0.3);
  sfx("cv_clank_die", v => { modal(v, {f: 300, ratios: [1, 2.76, 5.4, 8.9], d: 0.5, g: 0.3}); modal(v, {f: 210, ratios: [1, 2.76, 5.4], d: 0.8, g: 0.32, at: 0.22}); grains(v, {n: 16, span: 0.9, at: 0.3, f: 1400, q: 1.5, type: "bandpass", gd: 0.03, g: 0.2, jit: 0.5, color: "brown"}); }, 0.35);
  // whimper: a thin falling moan with a wobble; the death is a long one that fades
  sfx("cv_whimper_hurt", v => tone(v, {f: v.r(680, 760), f1: 480, glide: 0.2, a: 0.02, d: 0.3, g: 0.3, type: "triangle", vib: [9, 30], filt: ["bandpass", 900, 1]}), 0.1);
  sfx("cv_whimper_die", v => { tone(v, {f: 700, f1: 200, glide: 1, a: 0.03, d: 1.1, g: 0.3, type: "triangle", vib: [8, 35], vibEnd: 12, filt: ["bandpass", 800, 1]}); tone(v, {f: 1400, f1: 400, glide: 1, a: 0.03, d: 0.9, g: 0.06, type: "sine", vib: [8, 40]}); }, 0.15);
}
