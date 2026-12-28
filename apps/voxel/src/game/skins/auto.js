/**
 * Automatic skins: the texture every part gets when its author wrote none. A blank slate is a defect (owner, msg 2026-12-26: every entity has
 * decent textures), so a part nobody marked still gets (1) the coat of its family (fur, feather, scale, chitin, stone, metal, cloth, jelly), (2) a
 * two-tone body (darker back, lighter belly), (3) a mark that fits its kind of part (a dark paw, a banded tail, veined wings, a lit rim and grimy
 * foot on metal) and (4) sparse flecks of wear. All of it is OKLab lightness steps of the part's own colour (skins/paint.js), so a white sheep and
 * a black horse both stay subtle, and it adds no atlas boxes: a part is the same box, painted with more than grain.
 *
 * It runs from skins/index.js `partSkin` for a part with no marks of its own in the spec. Nothing here touches three.js or the DOM.
 */

/** Coat families by kind id: [pattern, coat, amount]. The first match wins; a kind that matches none is a short-furred animal ("hide"). */
export const FAMILIES = [
  [/^prop_wood/, "wood", 1], [/^prop_metal|^skyship_starship|^skyship_probe/, "metal", 1], [/^prop_cloth|^skyship_airship/, "cloth", 1], [/^prop_stone/, "stone", 1], [/^prop_oddity/, "crystal", 0.7],
  [/^(fr_(tank|tankace|apc|coastgun|atgun|flak|truck|strider|colossus|drone|gateswitch|hostage)|.*(bot|sentry|drone|clockwork|brass|mech|robot|hollowarmor|armored|turret|cannon)$|.*_(sentry|drone))/, "metal", 1],
  [/^person$/, "cloth", 1],
  [/^(fr_|buddy_trainer|bandit|pirate|marine|jailer|necromancer|hollow_cultist|hollow_king|vampire|moonman|moon_guard|gnome|rock_miner|crater_warden|crystal_gardener|hex_caster|gate_knight|maze_keeper|forge_warden|bastion_marshal|cn_wretch|drowned_(matron|archivist|bishop)|ash_wraith|wickimp|tyrant|runner|brute|spitter|bloater|zombie|skeleton|bone_warden|rib_warden|heartwood_warden|temple_guardian|clockwork_warden|cask_brute|jailer|spk_)/, "cloth", 1],
  [/(spider|scorpion|beetle|mite|bee$|hornet|crab|crawler|grub|shrimp|trilobite|scarab|dragonfly|ant$|silk_matron|snare|lurker|litter|ammonite)/, "chitin", 1],
  [/(owl|crow|hawk|gull|finch|parrot|flamingo|chicken|duck|goose|kite|ashwing|pteranodon|quetzalcoatlus|vesper|penguin|waddler|dusk_owl)/, "feather", 1],
  [/(fish|trout|shark|eel|moray|pike|adder|snake|worm|skink|dragon|drake|raptor|saurus|saur$|tyrant|dilopho|compso|mosa|plesio|rillfin|manta|stingray|squid|salt_scorp|lava_skate|cavefin|gritback|plateback|crocodile|gator|lizard|leaper|dustleaper)/, "scale", 1],
  [/(golem|colossus|guardian|boulder|rock|geode|crystal|stone|hulk|gargoyle|prism|salt_golem|slagheart|cragling|bruntusk|sentinel)/, "stone", 1],
  [/(jelly|slime|slug|wisp|ghost)/, "jelly", 1],
  [/(clam|pearl|turtle|snail)/, "shell", 1],
  [/(frog|toad)/, "skin", 1],
  [/(whale|dolphin|seal|narwhal|elephant|hippo|rhino|manatee)/, "wrinkle", 0.8],
];

/** Part kinds by part name: the first match decides which marks the part gets. */
export const PART_CLASSES = [
  [/^(eye|pup|iris|glint|lens|lamp|core|glow|wick|flame|ember)/, "none"],
  [/^(wing|fin|sail|flip|frill|membrane|petal|leaf|ruff|fan|web)/, "thin"],
  [/^(leg|foot|feet|paw|shin|arm|hand|claw|talon|thigh|calf|knee|hoof|boot|shoe|stilt)/, "limb"],
  [/^(tail|tent|seg|s\d|spine|rag|whisker|barb|antenna|stinger|rope|worm|link|chain|lure|thread)/, "tail"],
  [/^(head|skull|face|snout|muzzle|jaw|mouth|nose|beak|bill|crown|hat|hood|helm|visor|cowl|brim|cap$|hair|mane|beard|brow|ear)/, "head"],
  [/^(horn|antler|tusk|tooth|teeth|fang|tine|barrel|blade|pole|handle|shaft)/, "horn"],
];

/** Pure function. The class of a part from its name. @example partClass("legFL") // "limb" @example partClass("body") // "body" @example partClass("wingR") // "thin" */
export const partClass = name => PART_CLASSES.find(([re]) => re.test(name))?.[1] ?? "body";

/** Pure function. The coat family of a kind: [coat, amount]. @example familyOf("fr_tank") // ["metal", 1] @example familyOf("wolf") // ["hide", 1] */
export function familyOf(kind) {
  const hit = FAMILIES.find(([re]) => re.test(kind));
  return hit ? [hit[1], hit[2]] : ["hide", 1];
}

/** Lightness steps (OKLab dL) of the generic marks: a dark back, a light belly, a worn rim, a flecked coat. Each is above the visible-detail step of skins/flatness.js. */
const BACK = -0.055, BELLY = 0.065, RIM = 0.06, GRIME = -0.075, FLECK_DARK = -0.06, FLECK_LIGHT = 0.05, TIP = -0.09, RING = -0.055;
/** Texels a box needs along an axis for a band mark to have a row (skins/paint.js bandRows: none under 3). */
const MIN_BAND_ROWS = 3;
/** A limb of at least this many texels long gets rings (ring spacing 3 up to LONG_LIMB texels, 5 beyond); a 1 or 2 texel stub gets none: nothing could show. */
const MIN_RING_LENGTH = 3, LONG_LIMB = 8;
/** Share of the cells of a part that carry a fleck. */
const FLECK_CHANCE = 0.12;
/** Pure function. The longest axis of a box [nx, ny, nz] as the stripe axis name. @example longAxis([2, 2, 9]) // "z" */
const longAxis = ([nx, ny, nz]) => ny >= nx && ny >= nz ? "y" : nz >= nx ? "z" : "x";

/**
 * Pure function. The automatic skin of one part.
 *
 * @param {string} kind - kind id (picks the coat family)
 * @param {string} name - part name (picks the marks)
 * @param {number[]} dims - the part's [nx, ny, nz] texels (small parts get fewer marks: a mark needs room to show)
 * @param {{coat?: string, amount?: number}} base - the part's resolved skin so far: a coat set by a rule or by the author wins over the family's
 * @returns {{coat: string, amount: number, marks: object[]}} marks to put before the part's own marks
 *
 * @example autoSkin("wolf", "body", [8, 8, 14], {coat: "grain"}).coat // "hide"
 * @example autoSkin("wolf", "body", [8, 8, 14], {coat: "grain"}).marks[0] // {band: "top", rows: "auto", c: -0.055}
 * @example autoSkin("fr_tank", "hull", [20, 8, 30], {coat: "grain"}).coat // "metal"
 * @example autoSkin("wolf", "eyeL", [1, 1, 1], {coat: "flat"}).marks // []
 */
export function autoSkin(kind, name, dims, base) {
  const [family, amount] = familyOf(kind), cls = partClass(name);
  const coat = base.coat && base.coat !== "grain" ? base.coat : family, volume = dims[0] * dims[1] * dims[2];
  if (cls === "none" || coat === "flat") return {coat, amount: base.amount ?? 1, marks: []};
  const size = Math.max(...dims), axis = longAxis(dims), marks = [], tall = dims[1] >= MIN_BAND_ROWS;
  // a box under MIN_BAND_ROWS texels tall has no room for a band (paint.js bandRows), so its top and bottom faces carry the two tones
  const back = tall ? {band: "top", rows: "auto", c: BACK} : {face: "top", c: BACK}, belly = tall ? {band: "bottom", rows: "auto", c: BELLY} : {face: "bottom", c: BELLY};
  const fleck = (c, chance = FLECK_CHANCE, s = 2) => marks.push({spots: c, chance, size: s});
  if (cls === "body") {
    marks.push(back, belly);
    if (family === "metal") marks.push({stripes: GRIME, period: 6, width: 1, axis: axis === "y" ? "z" : "y"}, {band: "top", rows: 1, c: RIM});
    else if (family === "cloth") marks.push({band: "bottom", rows: 1, c: GRIME}, {inset: "front", border: 1, c: RIM * 0.5});
    else if (family === "stone") fleck(RIM, 0.1, 2);
    if (volume > 24) { fleck(FLECK_DARK); fleck(FLECK_LIGHT, FLECK_CHANCE / 2, 1); }
  } else if (cls === "head") {
    marks.push(tall ? {band: "top", rows: 1, c: BACK} : back, tall ? {band: "bottom", rows: 1, c: BELLY} : belly);
    if (dims[0] >= 4 && dims[1] >= 4) marks.push({inset: "front", border: 1, c: RIM * 0.5});
    if (volume > 24) fleck(FLECK_DARK, FLECK_CHANCE / 2, 1);
  } else if (cls === "limb") {
    marks.push({band: "bottom", rows: "auto", c: GRIME}, {band: "top", rows: 1, c: RIM * 0.6});
    if (size >= MIN_RING_LENGTH) marks.push({stripes: RING, period: size >= LONG_LIMB ? 5 : 3, width: 1, axis});
  } else if (cls === "tail") {
    marks.push({stripes: RING, period: 4, width: 1, axis}, {band: axis === "y" ? "bottom" : axis === "z" ? "back" : "right", rows: "auto", c: TIP});
  } else if (cls === "thin") {
    marks.push({stripes: RING, period: 3, width: 1, axis}, {band: "bottom", rows: 1, c: TIP}, {band: "front", rows: 1, c: RIM});
    fleck(FLECK_DARK, 0.18, 2);
  } else if (cls === "horn") {
    marks.push({band: "bottom", rows: "auto", c: GRIME}, {band: "top", rows: 1, c: RIM});
  }
  return {coat: cls === "thin" && coat === "hide" ? "leaf" : coat, amount: base.amount ?? amount, marks};
}
