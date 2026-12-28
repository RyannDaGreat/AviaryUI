/**
 * The appearance model: who a person is to the eye. One plain, saveable record per person (JSON, no functions):
 *
 *   {v, seed, kind, template, presentation, age, build, clan, wealth, personality, outfit, skin, hair{style,colour}, beard{style,colour}, face{eyes,brows,mouth,nose,ears},
 *    look{hat, top, bottom, apron, belt, boots, cape, scarf, glasses, bag, tool, badge, paint, sleeves, stilts}, colours{...}, quirks[], key}
 *
 * `presentation` is "feminine" or "masculine": a seeded 50/50 split for every humanoid kind (the code used to have no such idea, so every gnome had a beard and read male). It
 * is drawn from its own hash of the seed, apart from everything else, so no other choice (soldier or not, trade, clan) can lean it. Cut and style, not body, show it: hair, face
 * details, how the clothes are cut; the cuts in an outfit are open to both (a masculine person may wear the skirt, a feminine one may have a beard, rarely), so the two
 * presentations are a starting point and not a box. The record is made from `seed` alone, so the same person looks the same after a save and a reload: callers keep the record (or just the seed) with the entity.
 *
 * Two streams of dice: the GENES (skin, hair, face, build) and the DRESS (outfit, colours, quirks). `redress` keeps the genes and changes the dress, so a gnome who takes up a trade
 * is the same person in new clothes.
 */
import {hashString} from "../shops/standing.js";
import {rng} from "../noise.js";
import {BIOME} from "../biomes.js";
import {OUTFITS, CLAN_HATS, outfitById, outfitForRole, everyday, FAIR_OUTFITS} from "./outfits.js";
import {fashionHat, hairStyleOf, KEPT_HATS} from "./fashion.js";
import {THEMES} from "./themes.js";
import {HATS, HAIRS, BEARDS, EYES, BROWS, MOUTHS, NOSES, EARS, TOPS, BOTTOMS, BOOTS, APRONS, BELTS, CAPES, SCARVES, GLASSES, BAGS, TOOLS, BADGES, PAINTS, QUIRKS, shade} from "./parts.js";

export const PRESENTATIONS = ["feminine", "masculine"];
export const AGES = ["child", "adult", "elder"];
export const BUILDS = ["lean", "average", "stout"];
export const CLANS = ["hill", "forest", "snow", "dune", "marsh", "shore", "rock"];
export const PERSONALITIES = ["practical", "flashy", "scruffy", "fussy", "shy", "bold"];

/** Shares of children and elders among everyday folk (the rest are adults), when the caller allows them. */
const CHILD_SHARE = 0.1, ELDER_SHARE = 0.14;
/** Chance a person of the fair troupe's outfits is picked among everyday folk where a fair is held (they are rare on purpose). */
const FAIR_SHARE = 0.03;
/** Chance of a dyed hair colour (pink, teal, purple), and of a bearded feminine gnome (beards are not only for men in gnome lore, but rare: 1 in 50, so that a woman reads as a woman). */
const DYED_SHARE = 0.04, FEMININE_BEARD = 0.02;
/** Chance a masculine adult has a beard, by age; the long gnome beard is the clan classic. */
const MASCULINE_BEARD = {adult: 0.7, elder: 0.9, child: 0};

export const SKIN_TONES = ["#f6d6bc", "#f1c9a5", "#e8b890", "#d8a070", "#c08860", "#a8704a", "#8a5a3a", "#6a4430"];
export const HAIR_COLOURS = ["#4a3220", "#2a1e18", "#1a1614", "#8a3a1a", "#b8502a", "#d8b060", "#e8d098", "#6a4a2a"];
const GREY_HAIR = ["#d8d4c8", "#b8b8b4", "#e8e6e0", "#a0a09c"], DYED_HAIR = ["#3ac0b0", "#e870a0", "#8a5ad0", "#e8a02a"];
const GOLD = "#e8c040";
/** Outfits of people in armour or at heavy work: a themed place's skirts do not apply. */
const ARMOURED = new Set(["soldier", "guard", "night_watch", "miner", "blacksmith", "builder", "boss"]);

const FEMININE_HAIR = ["long", "long", "braid", "braid", "bun", "bob", "ponytail", "pigtails", "curls", "topknot", "crop"];
const MASCULINE_HAIR = ["crop", "crop", "bowl", "bowl", "mop", "tuft", "bald", "topknot", "curls", "ponytail", "long"];
const CHILD_FEMININE_HAIR = ["pigtails", "bob", "ponytail", "curls", "braid"], CHILD_MASCULINE_HAIR = ["mop", "tuft", "crop", "bowl", "curls"];
const FEMININE_BROWS = ["thin", "thin", "flat", "raised"], MASCULINE_BROWS = ["flat", "bushy", "bushy", "raised"];
const NOSE_OF_CLAN = {hill: ["round", "button"], forest: ["pointed", "long"], snow: ["button", "round"], dune: ["hooked", "long"], marsh: ["long", "round"], shore: ["round", "hooked"], rock: ["round", "long"]};
const BEARD_STYLES = ["long", "long", "short", "braided", "forked", "side_whiskers", "moustache", "goatee", "stubble", "waxed_moustache"];

/** Biome id -> gnome clan (design: econ295_F section 5.3; a gnome's clan is the clan of the land it lives on). */
const CLAN_OF_BIOME = {
  [BIOME.FLATS]: "hill", [BIOME.DELL]: "hill", [BIOME.BLOOM]: "hill", [BIOME.WOODS]: "forest", [BIOME.WEALD]: "forest", [BIOME.GLADE]: "forest",
  [BIOME.FROST]: "snow", [BIOME.TAIGA]: "snow", [BIOME.NEEDLE]: "snow", [BIOME.DUNES]: "dune", [BIOME.OASIS]: "dune", [BIOME.MESA]: "dune", [BIOME.SAVANNA]: "dune",
  [BIOME.BOG]: "marsh", [BIOME.BAY]: "shore", [BIOME.PEAKS]: "rock", [BIOME.HOLLOW]: "rock", [BIOME.SINKHOLE]: "rock", [BIOME.CRATER]: "rock",
};

/**
 * Pure function. The gnome clan of a biome id (hill gnomes when the biome is not one a clan claims, or unknown).
 *
 * @param {number|undefined} biome - a BIOME id
 * @returns {string} one of CLANS
 * @example clanOfBiome(BIOME.FROST) // "snow"
 * @example clanOfBiome(BIOME.PEAKS) // "rock"
 * @example clanOfBiome(undefined) // "hill"
 */
export const clanOfBiome = biome => CLAN_OF_BIOME[biome] ?? "hill";

/**
 * Pure function. Feminine or masculine, a seeded fair coin of its own hash.
 *
 * @param {string|number} seed
 * @returns {"feminine"|"masculine"}
 * @example presentationOf("gnome:10,64,-3") === presentationOf("gnome:10,64,-3") // true
 * @example Array.from({length: 1000}, (_, i) => presentationOf(`k${i}`)).filter(p => p === "feminine").length // about 500
 */
export const presentationOf = seed => rng(hashString(`${seed}|presentation`))() < 0.5 ? "feminine" : "masculine";

/** Pure function. Picks from a list with a roll in [0, 1). @example pick(["a", "b"], 0.6) // "b" */
const pick = (list, roll) => list[Math.floor(roll * list.length) % list.length];

/**
 * Pure function. Resolves an outfit field: a list (pick one), `{f, m}` lists (by presentation), a string, or nothing ("none").
 *
 * @param {string|string[]|{f: string[], m: string[]}|boolean|undefined} v
 * @param {() => number} dice
 * @param {string} presentation
 * @param {string} clan
 * @returns {string}
 * @example resolve(["a", "b"], () => 0.9, "feminine", "hill") // "b"
 * @example resolve({f: ["skirt"], m: ["kilt"]}, () => 0, "masculine", "hill") // "kilt"
 * @example resolve("clan", () => 0, "feminine", "snow") // "bobble_beanie"
 * @example resolve(undefined, () => 0, "feminine", "hill") // "none"
 */
export function resolve(v, dice, presentation, clan) {
  if (v === undefined || v === null || v === false) return "none";
  const list = Array.isArray(v) ? v : typeof v === "string" ? [v] : v[presentation === "feminine" ? "f" : "m"];
  const one = pick(list, dice());
  return one === "clan" ? pick(CLAN_HATS[clan], dice()) : one;
}

/** Pure function. A weighted pick from `[{weight}]` rows with a roll in [0, 1). @example weighted([{weight: 1, id: "a"}, {weight: 3, id: "b"}], 0.5).id // "b" */
function weighted(rows, roll) {
  let at = roll * rows.reduce((s, r) => s + r.weight, 0);
  for (const r of rows) { at -= r.weight; if (at < 0) return r; }
  return rows[rows.length - 1];
}

/** Pure function. Chooses the outfit of a person: a named outfit, else the role's, else a weighted everyday one (with the fair troupe rarely, where a fair is). */
function chooseOutfit({outfit, role, clan, wealth, age, fair}, dice) {
  if (outfit) return outfitById(outfit);
  const byRole = role && outfitForRole(role);
  if (byRole) return byRole;
  if (fair && age === "adult" && dice() < FAIR_SHARE) return outfitById(pick(FAIR_OUTFITS, dice()));
  return weighted(everyday({clan, wealth, age}), dice()).outfit;
}

/** Pure function. The colour set of one person: each colour key from the outfit's families, wealth and personality applied. */
function chooseColours(outfit, {wealth, personality}, dice) {
  const c = {};
  for (const [key, list] of Object.entries(outfit.colours)) c[key] = pick(list, dice());
  c.top ??= "#6a8ab0"; c.bottom ??= "#4a4a58"; c.accent ??= c.trim ?? c.top; c.hat ??= c.top; c.hat2 ??= c.hat; c.trim ??= c.accent; c.boots ??= "#4a3a2a"; c.cape ??= c.accent; c.apron ??= "#e8e0d0";
  c.scarf ??= c.accent; c.bag ??= "#7a5a34"; c.belt ??= "#5a3a1a"; c.metal ??= "#8a8f98"; c.wood ??= "#7a5a34";
  if (wealth > 0.75) { c.trim = GOLD; if (outfit.id !== "soldier") c.metal = c.metal === "#8a8f98" ? c.metal : GOLD; }
  if (personality === "flashy") for (const key of ["top", "hat", "accent", "scarf", "cape"]) c[key] = shade(c[key], 0.14);
  return c;
}

/** Quirk chances (0..1) by id, each scaled by the personality (a fussy person carries a watch, a bold one earrings...). */
const QUIRK_ODDS = {
  freckles: 0.12, pipe: 0.06, flower_behind_ear: 0.05, earring: 0.05, scar: 0.04, bandage: 0.04, knee_patch: 0.06, pocket_watch: 0.04, ink_fingers: 0.03,
  sailor_tattoo: 0, feather_in_hat: 0.04, bright_socks: 0.02, rosy_cheeks: 0.08, kerchief_pocket: 0.05, spectacle_chain: 0, tiny_cup: 0, wooden_leg: 0.005, ear_trumpet: 0,
};
const PERSONALITY_QUIRKS = {flashy: {earring: 0.3, feather_in_hat: 0.3, bright_socks: 0.2}, scruffy: {knee_patch: 0.5, bandage: 0.2, scar: 0.12}, fussy: {pocket_watch: 0.3, kerchief_pocket: 0.35}, shy: {flower_behind_ear: 0.15}, bold: {scar: 0.15, earring: 0.2}, practical: {}};
/** Which outfits take which extra quirks for sure. */
const OUTFIT_QUIRKS = {sailor: ["sailor_tattoo"], scholar: ["ink_fingers"], hipster: ["bright_socks", "tiny_cup"], elder_home: ["ear_trumpet"], first_doctor: ["signet_ring"], tardis_teacher: ["pearls"]};

/**
 * Pure function. The random facts of one person as an appearance record. See the file header for the record's fields.
 *
 * @param {object} o
 * @param {string|number} o.seed - the identity of the person; the same seed always gives the same record
 * @param {string} [o.kind] - what the creature is ("gnome", "bandit", ...)
 * @param {string} [o.template] - body proportions: "gnome" or "human"
 * @param {string} [o.outfit] - an outfit id to wear (else chosen by role, else by place and wealth)
 * @param {string} [o.role] - a job, shop or rank word ("baker", "soldier", "guard", "child"); see OUTFITS roles
 * @param {string} [o.clan] - one of CLANS (default "hill")
 * @param {number} [o.wealth] - 0 poor .. 1 rich (default: random, mostly middling)
 * @param {string} [o.age] - "child", "adult" or "elder" (default: random among `ages`)
 * @param {string[]} [o.ages] - which ages the random pick may give (default adult and elder; add "child" for villages)
 * @param {string} [o.presentation] - force a presentation (default: the seeded 50/50)
 * @param {string} [o.theme] - a THEMES key (people/themes.js): the person lives in a themed place (all feminine, long hair, skirts, the flag's colours)
 * @param {boolean} [o.signature] - the gnome signature: a hat that is only fashion is drawn again from fashion.js HAT_WEIGHTS (pointy hats first). Gnome creatures set it; a named outfit in the gallery or a named character does not
 * @param {string} [o.personality] - one of PERSONALITIES (default: random)
 * @param {boolean} [o.fair] - the troupe's outfits may come up (rarely)
 * @param {string} [o.build] - a fixed build: "lean", "average" or "stout"
 * @param {string[]} [o.onlyQuirks] - exactly these quirks, no random ones (a named character)
 * @param {string} [o.hairColour] - a fixed hair colour #rrggbb (a named character: the Doctor's white hair); default: by age, dye or the seed
 * @param {string} [o.skin] - a fixed skin colour #rrggbb (a named character); default: drawn from the seed
 * @returns {object} the appearance record
 *
 * @example makeAppearance({seed: "a"}).presentation === makeAppearance({seed: "a"}).presentation // true
 * @example makeAppearance({seed: "x", role: "baker"}).outfit // "baker"
 * @example makeAppearance({seed: "y", role: "soldier", presentation: "feminine"}).look.tool // "spear" or "sword"
 * @example makeAppearance({seed: "z", age: "child"}).outfit // "schoolchild"
 */
export function makeAppearance({seed, kind = "gnome", template = "gnome", outfit, role, clan = "hill", wealth, age, ages = ["adult", "elder"], presentation, theme: themeKey, signature = false, personality, fair = false, hat: fixedHat, hairColour: fixedHair, skin: fixedSkin, onlyQuirks, build: fixedBuild}) {
  const genes = rng(hashString(`${seed}|genes`)), dress = rng(hashString(`${seed}|dress`));
  const theme = themeKey ? THEMES[themeKey] ?? (() => { throw new Error(`people: no theme "${themeKey}"`); })() : null;
  presentation ??= theme?.presentation ?? presentationOf(seed);
  const elderRoll = genes(), ageRoll = genes();
  age ??= ages.includes("child") && ageRoll < CHILD_SHARE ? "child" : ages.includes("elder") && elderRoll < ELDER_SHARE ? "elder" : "adult";
  const buildRoll = genes(), wealthRolls = [genes(), genes()], personalityRoll = genes(); // always drawn, so a redress (which gives wealth and personality) keeps every later gene
  const build = fixedBuild ?? pick(BUILDS, buildRoll);
  wealth ??= (wealthRolls[0] + wealthRolls[1]) / 2;
  personality ??= pick(PERSONALITIES, personalityRoll);
  const o = chooseOutfit({outfit, role: role ?? (age === "child" ? "child" : age === "elder" && dress() < 0.5 ? "elder" : undefined), clan, wealth, age, fair}, dress);
  const colours = chooseColours(o, {wealth, personality}, dress);
  const L = o.look, pickLook = (key, d = dress) => resolve(L[key], d, presentation, clan);

  // genes: skin, hair, beard, face
  const skinRoll = genes(), skin = fixedSkin ?? pick(SKIN_TONES, skinRoll); // always drawn, so a fixed skin keeps every later gene
  const dyed = genes() < DYED_SHARE || o.id === "clown";
  const hairColour = fixedHair ?? (age === "elder" ? pick(GREY_HAIR, genes()) : dyed ? pick(DYED_HAIR, genes()) : pick(HAIR_COLOURS, genes()));
  const hairList = L.hair ? (Array.isArray(L.hair) ? L.hair : L.hair[presentation === "feminine" ? "f" : "m"]) : age === "child" ? (presentation === "feminine" ? CHILD_FEMININE_HAIR : CHILD_MASCULINE_HAIR) : presentation === "feminine" ? FEMININE_HAIR : MASCULINE_HAIR;
  const hairRoll = genes(); // always drawn: the style is a weighted pick for everyone but a person whose outfit names its hair
  const hairStyle = (L.hair && !theme) || age === "child" ? pick(hairList, hairRoll) : hairStyleOf({presentation, roll: hairRoll, theme});
  const beardLimit = presentation === "masculine" ? MASCULINE_BEARD[age] : age === "child" || theme ? 0 : FEMININE_BEARD;
  const beardList = L.beard ? (Array.isArray(L.beard) ? L.beard : L.beard[presentation === "feminine" ? "f" : "m"]) : BEARD_STYLES;
  const hasBeard = genes() < beardLimit || (!!L.beard && !beardList.includes("none") && age !== "child" && !theme);
  const beardStyle = hasBeard ? pick(beardList, genes()) : "none";
  colours.skin = skin; colours.nose = shade(skin, -0.1); colours.hair = hairColour; colours.beard = hairColour;
  const eyes = pick(Object.keys(EYES), genes()), mouth = pick(Object.keys(MOUTHS), genes());
  const face = {eyes, brows: pick(presentation === "feminine" ? FEMININE_BROWS : MASCULINE_BROWS, genes()), mouth, nose: pick(NOSE_OF_CLAN[clan], genes()), ears: clan === "forest" ? "pointed" : pick(Object.keys(EARS), genes())};

  const look = {hat: pickLook("hat"), top: pickLook("top"), bottom: pickLook("bottom"), apron: pickLook("apron"), belt: pickLook("belt"), boots: pickLook("boots"), cape: pickLook("cape"), scarf: pickLook("scarf"),
    glasses: pickLook("glasses"), bag: pickLook("bag"), tool: pickLook("tool"), badge: pickLook("badge"), paint: pickLook("paint"), sleeves: pickLook("sleeves") === "none" ? "long" : pickLook("sleeves"), stilts: !!L.stilts};
  if (look.tool === "none" && age === "elder" && dress() < 0.4) look.tool = "cane";
  if (wealth < 0.15 && look.boots !== "none" && dress() < 0.4 && o.id !== "soldier" && o.id !== "guard") look.boots = "bare";
  if (personality === "scruffy" && look.bottom === "trousers" && dress() < 0.4) look.bottom = "patched";
  if (look.top === "none") look.top = "tunic";
  if (look.bottom === "none") look.bottom = "trousers";
  if (look.boots === "none") look.boots = "boot";
  if (look.top === "robe" && !look.bottom.endsWith("skirt")) look.bottom = "robe_skirt";

  // fashion: the gnome signature hat and the themed place's clothes. Own dice, drawn in a fixed order, so no gene or dress dice move (a person looks the same but for these changes)
  const fashion = rng(hashString(`${seed}|fashion`)), [hatRoll, paletteRoll, paletteRoll2, skirtRoll, skirtPick] = Array.from({length: 5}, fashion);
  if (signature && template === "gnome") look.hat = fashionHat({hat: look.hat, roll: hatRoll, theme});
  if (fixedHat) look.hat = fixedHat; // a caller that puts its own headgear on (the astronaut helmet, space/crew/look.js)
  if (theme && !KEPT_HATS.has(look.hat) && look.hat !== "none" && paletteRoll < theme.paletteShare) { colours.hat = pick(theme.palette, paletteRoll2); colours.hat2 = shade(colours.hat, 0.2); }
  if (theme && skirtRoll < theme.skirtShare && !ARMOURED.has(o.id) && ["trousers", "patched", "shorts"].includes(look.bottom)) look.bottom = pick(["skirt", "long_skirt"], skirtPick);
  const odds = {...QUIRK_ODDS, ...Object.fromEntries(Object.entries(PERSONALITY_QUIRKS[personality]).map(([k, v]) => [k, Math.max(QUIRK_ODDS[k] ?? 0, v)]))};
  const quirks = onlyQuirks ? [...onlyQuirks] : [...(OUTFIT_QUIRKS[o.id] ?? []), ...Object.keys(odds).filter(q => dress() < odds[q] && !(OUTFIT_QUIRKS[o.id] ?? []).includes(q))].filter(q => !(q === "feather_in_hat" && look.hat === "none"));
  if (age === "child") quirks.push(...(quirks.includes("rosy_cheeks") ? [] : ["rosy_cheeks"]));
  if (look.glasses === "none" && age === "elder" && genes() < 0.4) look.glasses = pick(["round", "half_moon"], genes());

  const rec = {v: 1, seed: String(seed), kind, template, presentation, age, build, clan, wealth: Math.round(wealth * 100) / 100, personality, outfit: o.id, theme: theme?.key ?? null, skin, hair: {style: hairStyle, colour: hairColour}, beard: {style: beardStyle, colour: hairColour}, face, look, colours, quirks};
  rec.key = `p${hashString(JSON.stringify({...rec, seed: 0})).toString(36)}`;
  return rec;
}

/**
 * Pure function. The same person in other clothes: genes stay (skin, hair, face, build, age, presentation), the outfit is new. For a gnome who takes up a trade.
 *
 * @param {object} rec - an appearance record
 * @param {string} outfitOrRole - an outfit id or a role word
 * @returns {object} a new record
 * @example redress(makeAppearance({seed: "p", role: "baker"}), "blacksmith").outfit // "blacksmith"
 * @example redress(makeAppearance({seed: "p"}), "baker").presentation === makeAppearance({seed: "p"}).presentation // true
 */
export function redress(rec, outfitOrRole) {
  const o = outfitById(outfitForRole(outfitOrRole)?.id ?? outfitOrRole);
  return makeAppearance({seed: rec.seed, kind: rec.kind, template: rec.template, theme: rec.theme ?? undefined, signature: rec.template === "gnome" && rec.kind === "gnome", outfit: o.id, clan: rec.clan, wealth: rec.wealth, age: rec.age, presentation: rec.presentation, personality: rec.personality});
}

/** Pure function. Whether every id in a record names a real part (used by tests). @example missingParts(makeAppearance({seed: 1})).length // 0 */
export function missingParts(a) {
  const L = a.look, miss = [];
  const need = (table, id, what) => { if (!(id in table)) miss.push(`${what}:${id}`); };
  need(HATS, L.hat, "hat"); need(TOPS, L.top, "top"); need(BOTTOMS, L.bottom, "bottom"); need(APRONS, L.apron, "apron"); need(BELTS, L.belt, "belt"); need(BOOTS, L.boots, "boots");
  need(CAPES, L.cape, "cape"); need(SCARVES, L.scarf, "scarf"); need(GLASSES, L.glasses, "glasses"); need(BAGS, L.bag, "bag"); need(TOOLS, L.tool, "tool"); need(BADGES, L.badge, "badge"); need(PAINTS, L.paint, "paint");
  need(HAIRS, a.hair.style, "hair"); need(BEARDS, a.beard.style, "beard"); need(EYES, a.face.eyes, "eyes"); need(BROWS, a.face.brows, "brows"); need(MOUTHS, a.face.mouth, "mouth"); need(NOSES, a.face.nose, "nose"); need(EARS, a.face.ears, "ears");
  for (const q of a.quirks) need(QUIRKS, q, "quirk");
  return miss;
}

export {OUTFITS};
