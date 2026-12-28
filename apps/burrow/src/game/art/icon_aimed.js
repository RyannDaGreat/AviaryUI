/**
 * Icon painters for the weapons the player aims: `bow`, `gun`, `staff`, `tome`, `summon`. The scene rotates these by the aim angle, so they are drawn
 * horizontally and point RIGHT (a bow bulges to the right with its string on the left). Looks come from per-key tables; an item with no entry gets a
 * look from its key hash.
 */
import {plate, stamp, stampColors, orbBall, pick, GRIP, GRIP_BROWN, WHITE, iconPalette} from "./icon_kit.js";
import {drawSymbol} from "./icon_symbols.js";
import {cog} from "./obj_kit.js";

const STRING = "#ece6d4", PAGES = "#f4ecd0", PAGES_SHADE = "#cfc4a0";
const FIRE_CORE = "#ffd070", FIRE_HOT = "#ff7a3a";

// ------------------------------------------------------------------ bows
const BOW_LOOKS = {
  hazel_bow: {half: 6, belly: 4}, spindle_bow: {half: 6, belly: 4, spines: true}, silvane_longbow: {half: 7, belly: 3}, aurel_recurve: {half: 6, belly: 3, recurve: 3, gem: "#e8424a"},
  gloom_bow: {half: 6, belly: 4, glow: "#c49cf0"}, twinstring: {half: 6, belly: 4, twin: true}, cometbow: {half: 7, belly: 4, glow: "#b8f2ff"}, skyfall_bow: {half: 6, belly: 4, feathers: true},
  hivesteel_bow: {half: 6, belly: 4, hex: true}, swarmstring: {half: 6, belly: 4, bee: true}, rimesteel_bow: {half: 7, belly: 3, icicles: true}, frostfan: {half: 6, belly: 5, fan: true},
  cogstring: {half: 6, belly: 4, cog: true}, cinderflight: {half: 6, belly: 3, recurve: 3, glow: FIRE_CORE}, emberstring: {half: 6, belly: 4, glow: FIRE_HOT},
  void_longbow: {half: 7, belly: 3, glow: WHITE}, eclipse_bow: {half: 7, belly: 4, ring: true}, moonhowl_bow: {half: 6, belly: 4, moon: true},
};
const TIP_X = 4, BOW_MID_Y = 7.5;

/** Pure function. Column of the bow limb at row y: a smooth belly, curled back at the tips by `recurve`. @example bowColumn({half: 6, belly: 4}, 7.5) // 8 */
const bowColumn = (look, y) => {
  const t = (y - BOW_MID_Y) / look.half, curl = look.recurve ? Math.max(0, Math.abs(t) - 0.7) * look.recurve * 3 : 0;
  return Math.round(TIP_X + look.belly * (1 - t * t) - curl);
};

/** Command. The bow painter: a two-pixel limb arc, a string, a grip wrap and per-item decoration. */
export function paintBow(a, ctx) {
  const {P} = ctx, look = BOW_LOOKS[ctx.key] ?? {half: 6 + pick(ctx, 1, 2), belly: 3 + pick(ctx, 2, 2), recurve: pick(ctx, 3, 3) === 0 ? 3 : 0};
  const top = Math.round(BOW_MID_Y - look.half), bottom = Math.round(BOW_MID_Y + look.half);
  for (let y = top; y <= bottom; y++) {
    const x = bowColumn(look, y), upper = y < BOW_MID_Y;
    a.px(x, y, upper ? P.m : P.d).px(x - 1, y, upper ? P.l : P.m);
    if (look.fan) a.px(x + 1, y, y % 2 ? P.l : P.d);
  }
  const stringX = bowColumn(look, top) - 1;
  for (let y = top; y <= bottom; y++) {
    a.px(stringX, y, STRING);
    if (look.twin) a.px(stringX - 1, y, P.h);
  }
  const mid = bowColumn(look, 7);
  a.rect(mid - 1, 6, 3, 3, GRIP.m).rect(mid - 1, 6, 3, 1, GRIP.l).rect(mid - 1, 8, 3, 1, GRIP.d);
  if (look.gem) a.px(mid, 7, look.gem);
  if (look.glow) { a.px(bowColumn(look, top + 1) + 1, top, look.glow); a.px(bowColumn(look, bottom - 1) + 1, bottom, look.glow); }
  if (look.spines) for (const y of [top + 2, bottom - 2]) a.px(bowColumn(look, y) + 1, y, P.h);
  if (look.feathers) for (const y of [top + 1, top + 2, bottom - 1]) a.px(stringX + 1 + (y % 2), y, "#ffffff");
  if (look.hex) for (const y of [top + 2, bottom - 2]) a.px(bowColumn(look, y), y, P.x);
  if (look.icicles) for (const y of [top + 1, bottom - 1]) a.px(bowColumn(look, y) + 1, y + (y < 7 ? -1 : 1), P.h);
  if (look.bee) stamp(a, ["w.w", ".y.", "w.w"], mid + 1, 4, {w: P.h, y: "#ffd23a"});
  if (look.cog) a.px(mid + 1, 7, P.h).px(mid + 1, 4, P.x).px(mid + 1, 10, P.x);
  if (look.ring) a.circle(mid + 2, 7.5, 1.6, P.h);
  if (look.moon) drawSymbol(a, "moon", mid + 1, 5, P.h);
}

// ------------------------------------------------------------------ guns
/** Parts of each gun: [x, y, w, h, tone] with tone m metal, g grip wood, d dark metal. */
const GUN_PARTS = {
  pistol: [[5, 5, 10, 3, "m"], [2, 5, 5, 5, "m"], [2, 9, 3, 5, "g"]],
  rifle: [[0, 7, 5, 4, "g"], [4, 6, 5, 3, "m"], [8, 6, 8, 2, "m"], [5, 9, 2, 3, "g"]],
  shotgun: [[0, 7, 6, 4, "g"], [5, 6, 4, 4, "m"], [8, 5, 8, 2, "m"], [8, 7, 8, 2, "d"]],
  smg: [[3, 5, 8, 4, "m"], [10, 6, 5, 2, "m"], [5, 9, 3, 5, "d"], [2, 9, 2, 4, "g"]],
  revolver: [[8, 5, 7, 2, "m"], [3, 5, 6, 4, "m"], [3, 8, 3, 6, "g"], [6, 7, 3, 3, "d"]],
  blunder: [[0, 8, 5, 4, "g"], [4, 7, 4, 3, "m"], [7, 6, 4, 5, "m"], [11, 4, 4, 8, "d"]],
  repeater: [[0, 7, 5, 4, "g"], [4, 6, 4, 4, "m"], [8, 6, 8, 2, "m"], [6, 9, 9, 2, "d"]],
  drum: [[3, 5, 9, 4, "m"], [11, 6, 4, 2, "m"], [4, 9, 6, 5, "d"], [2, 9, 2, 4, "g"]],
};
const GUN_LOOKS = {
  flintlock: {kind: "pistol", flint: true}, dusk_pistol: {kind: "pistol", glow: "#c49cf0"}, blunderbuss: {kind: "blunder"}, cometlance_rifle: {kind: "rifle", scope: true, glow: "#b8f2ff"},
  chitin_repeater: {kind: "repeater"}, hornet_smg: {kind: "smg", stripes: "#ffd23a"}, queens_scatter: {kind: "shotgun", stripes: "#ffd23a"}, rime_carbine: {kind: "rifle", glow: "#d0f6ff"},
  icicle_scatter: {kind: "shotgun", glow: "#d0f6ff"}, rivet_gun: {kind: "pistol", rivets: true}, ember_revolver: {kind: "revolver", glow: FIRE_CORE}, magma_shotgun: {kind: "shotgun", glow: FIRE_HOT},
  null_rifle: {kind: "rifle", scope: true, glow: WHITE}, void_repeater: {kind: "repeater", glow: WHITE}, cogwork_repeater: {kind: "drum", cogs: true},
};

/** Command. The gun painter: parts by kind (pistol, rifle, shotgun...) plus decoration. */
export function paintGun(a, ctx) {
  const {P} = ctx, look = GUN_LOOKS[ctx.key] ?? {kind: Object.keys(GUN_PARTS)[pick(ctx, 1, Object.keys(GUN_PARTS).length)]};
  const tones = {m: P, d: iconPalette([P.d, P.x, P.m]), g: GRIP};
  for (const [x, y, w, h, tone] of GUN_PARTS[look.kind]) plate(a, x, y, w, h, tones[tone]);
  if (look.flint) a.px(4, 3, P.x).px(5, 4, P.x);
  if (look.scope) { a.rect(5, 4, 5, 2, P.x).px(5, 4, P.h); }
  if (look.rivets) for (const x of [6, 9, 12]) a.px(x, 6, P.h);
  if (look.stripes) for (const x of [5, 8]) a.px(x, 6, look.stripes).px(x, 7, look.stripes);
  if (look.cogs) cog(a, 7, 11, 2, 6, P);
  if (look.glow) { a.px(15, 6, look.glow).px(9, 7, look.glow); }
}

// ------------------------------------------------------------------ staffs and wands
const HEAD_BITMAPS = {
  orb: ["..dmmd..", ".dlhmmd.", "dlhmmmmd", "dlmmmmmd", "dmmmmmdd", "dmmmmddd", ".dmdddd.", "..dddd.."],
  crystal: ["...hl...", "..hlmd..", ".hlmmmd.", ".lmmmmd.", ".lmmmdd.", "..lmmd..", "..lmdd..", "...dd..."],
  rect: [".hllllm.", "hlmmmmmd", "hlmmmmmd", "lmmmmmdd", "lmmmmmdd", "mmmmmddd", ".dddddd.", "........"],
  drop: ["...hl...", "..hlm...", "..lmmd..", ".hlmmmd.", ".lmmmmd.", ".mmmmdd.", "..dmdd..", "...dd..."],
  crescent: ["..lmmm..", ".lmd....", "lmd.....", "lmd.....", "lmd.....", "lmmd....", ".lmmdd..", "..dddd.."],
  swirl: [".mmmmm..", "m.....m.", "m.mmm.m.", "m.m...m.", "m.mmmmm.", "m.......", ".mmmmmm.", "........"],
  star: ["...hh...", "...ll...", "hhlllmmd", ".lllmmd.", "..lmmd..", ".lmmmmd.", ".lm..md.", "dd....dd"],
  tooth: ["..lmmm..", ".lmmmd..", ".lmmd...", "..lmd...", "..mmd...", "...md...", "...dd...", "...h...."],
  hex: ["..hlld..", ".lmmmmd.", "lmmxxmmd", "lmxmmxmd", "lmxmmxmd", "lmmxxmmd", ".dmmmmd.", "..dddd.."],
  stinger: ["........", "....hl..", "...hlmd.", "hhlmmmmd", "hlmmmddd", "..dmdd..", "...dd...", "........"],
  snow: ["h..hh..h", ".h.ll.h.", "..hllh..", "hllmmllh", "hllmmllh", "..hllh..", ".h.ll.h.", "h..hh..h"],
  eye: ["........", "..dddd..", ".dlmmmd.", "dlmwxmmd", "dlmxxmmd", ".dmmmmd.", "..dddd..", "........"],
  flame: ["....h...", "...hl...", "..hlm...", "..lmmd..", ".hlmmmd.", ".lmmmmd.", ".lmmmmd.", "..dmmd.."],
  hook: ["..lmmd..", ".lm..md.", ".m....d.", "......d.", "..d..dd.", "..dddd..", "...mm...", "...mm..."],
  jar: ["..dddd..", ".dwwwwd.", ".dlhhmd.", "dlhhhmmd", "dlhhhmmd", ".dmhhmd.", ".dmmmmd.", "..dddd.."],
  rod: ["........", "....h...", "...hl...", "..hlmd..", "...lmd..", "..hmmd..", "...dd...", "........"],
};
const STAFF_LOOKS = {
  spark_wand: {head: "star", short: true}, firefly_wand: {head: "jar", short: true, tint: "#fff08a"}, amethyst_staff: {head: "crystal"}, topaz_staff: {head: "rect"},
  sapphire_staff: {head: "orb"}, emerald_staff: {head: "rect"}, ruby_staff: {head: "drop"}, diamond_staff: {head: "crystal"}, gloom_staff: {head: "crescent"},
  veilstorm: {head: "swirl"}, cometcaller: {head: "star"}, wyrmspit_staff: {head: "tooth"}, waxwand: {head: "hex", short: true}, stingercaller: {head: "stinger"},
  rimecaller: {head: "snow"}, arcgear_staff: {head: "cog"}, gearspark_wand: {head: "cog", short: true}, cinderstaff: {head: "flame"}, pyrestaff: {head: "flame", ember: true},
  voidcaller: {head: "eye", void: true}, starfall_staff: {head: "star", sparks: true}, gaze_staff: {head: "eye"}, veilwitch_staff: {head: "hook"}, warlock_rod: {head: "rod", short: true},
};

/** Pure function. Palette tone letters of a bitmap resolved for an item: m d l h x plus w white. @example headColors(iconPalette(["#111111", "#222222", "#333333"])).m // "#111111" */
const headColors = P => stampColors(P);

/** Command. A staff head bitmap stamped with its top-left corner at (x, y). */
function drawHead(a, ctx, name, x, y) {
  const {P} = ctx;
  if (name === "cog") { cog(a, x + 4, y + 4, 3, 6, P); return; }
  stamp(a, HEAD_BITMAPS[name], x, y, headColors(P));
}

/** Command. The staff painter: a wood or metal shaft with a head by look (gem, moon, flame, eye, gear...). Wands are short. */
export function paintStaff(a, ctx) {
  const {P} = ctx, heads = Object.keys(HEAD_BITMAPS), look = STAFF_LOOKS[ctx.key] ?? {head: heads[pick(ctx, 1, heads.length)]};
  const headX = look.short ? 7 : 8, shaftTo = headX + 1;
  const wood = look.head === "cog" || look.head === "rod" ? iconPalette([P.d, P.x, P.m]) : GRIP;
  a.rect(look.short ? 3 : 0, 8, shaftTo - (look.short ? 3 : 0), 2, wood.m).rect(look.short ? 3 : 0, 8, shaftTo - (look.short ? 3 : 0), 1, wood.l).rect(look.short ? 3 : 0, 9, shaftTo - (look.short ? 3 : 0), 1, wood.d);
  a.px(look.short ? 3 : 0, 9, P.d).px(look.short ? 4 : 1, 8, P.m);
  a.rect(headX - 1, 8, 2, 2, P.d);
  drawHead(a, ctx, look.head, headX, 4);
  if (look.void) a.px(headX + 3, 7, "#1c1636").px(headX + 4, 7, "#1c1636");
  if (look.tint) a.px(headX + 3, 8, look.tint).px(headX + 4, 8, look.tint);
  if (look.ember) a.px(headX + 3, 3, FIRE_CORE).px(headX + 5, 3, FIRE_HOT);
  if (look.sparks) a.px(headX - 1, 4, P.h).px(headX + 7, 11, P.h);
}

// ------------------------------------------------------------------ tomes
const TOME_LOOKS = {
  spark_primer: {sym: "bolt"}, frostleaf_tome: {sym: "leaf"}, gloom_codex: {sym: "eye"}, starbound_tome: {sym: "star"}, hive_grimoire: {sym: "hex"}, frostbound_tome: {sym: "snow"},
  cogitation_tome: {sym: "gear"}, pyre_codex: {sym: "flame"}, eclipse_tome: {sym: "moon"}, ledger_of_ruin: {sym: "skull"},
};
const SYMBOL_NAMES = ["bolt", "leaf", "eye", "star", "hex", "snow", "gear", "flame", "moon", "skull", "gem", "spiral"];

/** Command. The tome painter: a closed book seen from the front: cover, spine ribs, page edges, an emblem. */
export function paintTome(a, ctx) {
  const {P} = ctx, look = TOME_LOOKS[ctx.key] ?? {sym: SYMBOL_NAMES[pick(ctx, 1, SYMBOL_NAMES.length)]};
  a.rect(3, 2, 11, 13, PAGES).rect(3, 14, 11, 1, PAGES_SHADE).rect(13, 2, 1, 13, PAGES_SHADE);
  plate(a, 2, 1, 11, 13, P);
  a.rect(2, 1, 3, 13, P.d).rect(2, 1, 1, 13, P.m);
  for (const y of [3, 6, 9, 12]) a.rect(2, y, 3, 1, P.x);
  a.rect(5, 3, 7, 9, P.m).frame(5, 3, 7, 9, P.d).px(5, 3, P.l);
  drawSymbol(a, look.sym, 6, 5, P.h);
  a.px(11, 12, GRIP_BROWN[2]);
}

// ------------------------------------------------------------------ summon items
const SUMMON_PAINTERS = {
  dew_sprig(a, P) { a.line(2, 12, 11, 6, "#3f8f3a").line(2, 11, 11, 5, "#52b043"); a.ellipse(7, 5, 2, 1.4, "#52b043").ellipse(5, 10, 2, 1.2, "#2f7a30"); orbBall(a, 12, 6, 2.5, P); },
  finch_whistle(a, P) { plate(a, 2, 6, 9, 4, P); a.rect(10, 7, 4, 2, P.d).px(13, 7, P.l); a.circle(6, 4, 1.4, P.h); a.px(5, 5, P.x).rect(4, 10, 1, 2, P.x); },
  wisp_lantern(a, P) { a.rect(5, 2, 6, 1, P.d).rect(4, 13, 8, 1, P.d); a.rect(4, 3, 8, 10, "#3a3a5a").frame(4, 3, 8, 10, P.d); a.ellipse(8, 8, 2.3, 3.2, P.l).ellipse(8, 8.5, 1.2, 1.8, WHITE); a.rect(7, 0, 2, 2, P.d); },
  lens_idol(a, P) { plate(a, 4, 9, 7, 5, iconPalette(["#9a8a6a", "#6a5a3a", "#c8b890"])); a.circle(7.5, 5.5, 3.6, P.d).circle(7.5, 5.5, 2.6, P.l).px(6, 4, WHITE); a.px(7, 5, P.x); },
  wyrm_egg(a, P) { a.ellipse(8, 8.5, 4.6, 6, P.m); a.rect(5, 4, 3, 2, P.d).rect(9, 7, 3, 2, P.d).rect(6, 11, 4, 2, P.d); a.px(6, 5, P.l).px(5, 7, P.l); },
  comet_charm(a, P) { a.line(1, 13, 9, 7, P.d).line(2, 14, 10, 8, P.m).line(1, 11, 8, 6, P.l); orbBall(a, 11, 6, 3, P); a.px(10, 5, WHITE); },
  waxnest_stake(a, P) { a.poly([[1, 13], [10, 5], [11, 7]], GRIP.m); plate(a, 8, 2, 6, 7, P); for (const [x, y] of [[9, 4], [12, 4], [10, 7], [12, 7]]) a.px(x, y, P.x); },
  rime_chime(a, P) { a.rect(3, 1, 10, 2, GRIP.m); for (let i = 0; i < 4; i++) { a.rect(4 + i * 3, 3, 1, 4 + (i % 2) * 3, P.h); a.rect(5 + i * 3, 3, 1, 4 + (i % 2) * 3, P.d); } a.circle(8, 12, 2, P.l); },
  gear_remote(a, P) { plate(a, 3, 6, 9, 7, P); a.line(10, 6, 14, 1, P.d); a.px(14, 1, "#e8424a"); cog(a, 7, 9, 2, 6, P); },
  imp_brand(a, P) { a.line(1, 13, 9, 8, GRIP.d).line(1, 12, 9, 7, GRIP.m); a.rect(10, 4, 4, 7, P.m).rect(10, 4, 1, 7, P.l).rect(13, 4, 1, 7, P.d); a.px(11, 6, FIRE_CORE).px(12, 8, FIRE_HOT); },
  void_gaze(a, P) { a.ellipse(8, 8, 6.5, 4, P.d).ellipse(8, 8, 5.6, 3.2, P.l); a.circle(8, 8, 2.6, "#1c1636"); a.px(7, 7, WHITE).px(9, 9, P.m); },
  hive_sceptre(a, P) { a.line(1, 14, 9, 7, GRIP.d).line(1, 13, 9, 6, GRIP.m); stamp(a, [".hll.", "lmmmd", "lmxmd", "lmmmd", ".ddd."], 9, 1, stampColors(P)); },
};

/** Command. The summon painter: each of the twelve summoning items is its own small object (a sprig, a whistle, a lantern, an egg...). */
export function paintSummon(a, ctx) {
  const paint = SUMMON_PAINTERS[ctx.key];
  if (paint) { paint(a, ctx.P); return; }
  orbBall(a, 8, 8, 5, ctx.P);
  drawSymbol(a, "star", 6, 6, ctx.P.h);
}

export const AIMED_PAINTERS = {bow: paintBow, gun: paintGun, staff: paintStaff, tome: paintTome, summon: paintSummon};
