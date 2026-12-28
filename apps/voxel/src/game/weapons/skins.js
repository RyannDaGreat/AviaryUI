/**
 * Camo skins and the inspect turn. A skin kit paints the gun you held last (right click with the kit in hand): the gun keeps its skin, in every stack of that gun, and
 * the hand model is painted with the skin's camo pattern (weapons/camoshader.js). Skins are saved with the guns (`Guns.toJSON`). The inspect turn (key H) brings the held weapon up and turns it
 * over in front of you. Kits are registered by `registerSkinItems`, called last in items.js.
 */
/** Seconds the inspect turn takes. */
export const INSPECT_TIME = 2.4;

/**
 * Hand offsets of the inspect turn (hand.js `sampleTrack` keys): `t` is the share of the turn, `pos` the offset in camera space (x right, y up, -z forward), `rot` [pitch, yaw, roll]
 * in degrees. The weapon comes toward the middle, turns to show one side, then the other, then settles back.
 */
export const INSPECT_KEYS = [
  {t: 0, pos: [0, 0, 0], rot: [0, 0, 0]},
  {t: 0.2, pos: [-0.14, 0.05, 0.08], rot: [8, 55, 8]},
  {t: 0.5, pos: [-0.14, 0.05, 0.08], rot: [8, -45, -18]},
  {t: 0.8, pos: [-0.1, 0.03, 0.05], rot: [-6, 15, 14]},
  {t: 1, pos: [0, 0, 0], rot: [0, 0, 0]},
];

/**
 * Camo patterns, in the order of the shader's `kind` (weapons/camoshader.js): blotches, digital pixels, wavy stripes, angular shards, thin veins on a dark ground,
 * and flecks on a plain ground. The shader draws them in the model's own space, so one pattern wraps any gun.
 */
export const CAMO_KINDS = ["blotch", "digital", "stripe", "splinter", "vein", "fleck"];

/**
 * Pure function. A hex colour as [r, g, b] in 0..1.
 *
 * @example hexRgb("#ff8000") // [1, 0.5019607843137255, 0]
 */
export const hexRgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);

/** Builds a skin row from its pattern and three colours (ground, second, accent as hex). `rgb` is the middle colour: the tint of the kit's icon. */
const camo = (name, kind, colors, extra) => ({name, kind, colors, colorsRgb: colors.map(hexRgb), rgb: hexRgb(colors[1]), ...extra});

/**
 * Skins: name, pattern and three colours. A kit is made at the Gunsmith Bench from fiber and a dye. Every gun that takes a kit shows its own cut of the pattern
 * (the gun's name picks where in the pattern it is cut), so two guns with one kit do not look the same. `later` kits register after the first six (items.js
 * appends them last, so no item id moves).
 */
export const SKINS = {
  desert: camo("Desert", "blotch", ["#d8b878", "#a8793a", "#efe0b0"], {dye: "sunstone"}),
  arctic: camo("Arctic", "blotch", ["#f2f6fa", "#9aa8b8", "#c6d6e4"], {dye: "bone"}),
  jungle: camo("Jungle", "blotch", ["#3f6e2a", "#254a1c", "#7ab04a"], {dye: "jelly"}),
  ember: camo("Ember", "vein", ["#241a18", "#7a2a14", "#ff9a3a"], {dye: "slag_chunk"}),
  midnight: camo("Midnight", "fleck", ["#141a38", "#232c5e", "#d8e0ff"], {dye: "coal"}),
  dusk: camo("Dusk", "digital", ["#5a3a8a", "#2e1e52", "#d98ae0"], {dye: "spore"}),
  woodland: camo("Woodland", "splinter", ["#586a34", "#3a2e1c", "#16190e"], {dye: "dye_green", later: true}),
  tiger: camo("Tiger", "stripe", ["#d8862a", "#1c140c", "#f0c05a"], {dye: "dye_orange", later: true}),
  urban: camo("Urban", "digital", ["#8a8e96", "#52565e", "#c8ccd2"], {dye: "slate", later: true}),
  coral: camo("Coral", "blotch", ["#e8806a", "#2f8f8a", "#f6d8c0"], {dye: "dye_pink", later: true}),
  brick: camo("Brick", "splinter", ["#a2523a", "#6a3424", "#d89a6a"], {dye: "clay", later: true}),
  storm: camo("Storm", "stripe", ["#4a5a72", "#2a3446", "#9ab0cc"], {dye: "dye_blue", later: true}),
  // earned by weapon mastery (weapons/mastery.js): no kit, only the gun that earned it wears it
  crimson: camo("Crimson", "digital", ["#b01e24", "#5a0e14", "#ff6a5a"], {mastery: true}),
  gold: camo("Gold", "vein", ["#7a5a14", "#d8a820", "#fff0a0"], {mastery: true}),
  obsidian: camo("Obsidian", "vein", ["#17141f", "#3a2e58", "#a08aff"], {mastery: true}),
};

/**
 * Pure function. A number 0..1 that only depends on the text (a gun's key): where in the pattern that gun is cut.
 *
 * @example gunSeed("assault_rifle") === gunSeed("assault_rifle") // true
 * @example gunSeed("assault_rifle") !== gunSeed("carbine") // true
 * @example gunSeed("") // 0
 */
export function gunSeed(text) {
  let h = 0;
  for (const ch of text) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return (h % 1000) / 1000;
}

/**
 * Pure function. Whether an item can wear a skin: any gun you carry one of (the bows, the beam guns and the six first guns too), not the grenades and mines that stack.
 *
 * @param {{kind: string, stack?: number}|null|undefined} item - item definition
 *
 * @example wearsSkin({kind: "gun", stack: 1}) // true
 * @example wearsSkin({kind: "gun", stack: 16}) // false (a grenade)
 * @example wearsSkin({kind: "weapon", stack: 1}) // false (a sword)
 */
export const wearsSkin = item => item?.kind === "gun" && item.stack === 1;

const looks = new Map();
/**
 * Query (cached, so the hand can ask every frame). What the shader draws for a gun wearing a skin.
 *
 * @param {string|undefined} name - skin name
 * @param {string} [gunKey] - the gun (item key): it picks the cut of the pattern
 * @returns {{kind: number, colors: number[][], seed: number}|null} kind is 1-based in CAMO_KINDS; colors are three sRGB triples; null for none or an unknown name
 *
 * @example skinLook("jungle", "carbine").kind // 1
 * @example skinLook("jungle", "carbine").colors.length // 3
 * @example skinLook("nope", "carbine") // null
 */
export function skinLook(name, gunKey = "") {
  const s = SKINS[name];
  if (!s) return null;
  const id = `${name}/${gunKey}`;
  if (!looks.has(id)) looks.set(id, {kind: CAMO_KINDS.indexOf(s.kind) + 1, colors: s.colorsRgb, seed: gunSeed(gunKey)});
  return looks.get(id);
}

/**
 * Pure function. The colour wash of a skin, or null for none or an unknown name.
 *
 * @param {string|undefined} name
 * @returns {number[]|null} [r, g, b] 0..1
 *
 * @example skinRgb("jungle") // [0.145, 0.29, 0.109]
 * @example skinRgb(undefined) // null
 */
export const skinRgb = name => SKINS[name]?.rgb ?? null;

/** Command. Registers the kit item of each skin of one batch (`later` kits are the ones items.js appends last). */
function registerKits(item, R, later) {
  for (const [key, s] of Object.entries(SKINS).filter(([, s]) => !s.mastery && !!s.later === later)) {
    const [r, g, b] = s.rgb.map(v => Math.round(v * 255)), hex = `#${[r, g, b].map(v => v.toString(16).padStart(2, "0")).join("")}`;
    item(`skin_${key}`, `${s.name} Skin Kit`, "gadget", {skinKit: key, stack: 16, desc: `Right click to paint the gun you held last ${s.name.toLowerCase()}.`, icon: {kind: "wpn_kit", c1: hex, style: "skin_kit"}});
    R(`skin_${key}`, 1, [["fiber", 2], [s.dye, 1]], "gunsmith");
  }
}

/** Command. Registers the first six kits. @param {Function} item - items.js `item` @param {Function} R - items.js `R` */
export const registerSkinItems = (item, R) => registerKits(item, R, false);

/** Command. Registers the six kits added later (items.js calls this after every older item). @param {Function} item - items.js `item` @param {Function} R - items.js `R` */
export const registerMoreSkinItems = (item, R) => registerKits(item, R, true);
