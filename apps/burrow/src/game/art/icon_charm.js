/**
 * Icon painters for worn trinkets: `ring`, `amulet`, `charm`. Each item has a look (shape, gem colour, emblem) in its table; an item with no entry
 * gets a look from its key hash, so new items still draw and differ.
 */
import {stamp, stampCentered, stampColors, orbBall, cutCircle, sparkle, pick, WHITE, iconPalette} from "./icon_kit.js";
import {drawSymbol} from "./icon_symbols.js";

const RED = "#e8424a", GREEN = "#40d070", BLUE = "#4a8cf0", GOLD_GEM = "#f0c040", PURPLE = "#b06cf0", ICE = "#d8f8ff", CHAIN_COUNT = 3;

// ------------------------------------------------------------------ rings
const RING_LOOKS = {
  miners_band: {top: "rock"}, rail_band: {top: "plate", ticks: true}, snowdrift_band: {top: "snow", gem: ICE}, lifeband: {top: "heart", gem: RED}, springband: {coil: true, top: "leaf", gem: GREEN},
  falconer_ring: {top: "feather"}, antidote_seal: {top: "drop", gem: GREEN}, sage_ring: {top: "gem", gem: PURPLE, runes: true}, honeycomb_ring: {top: "hex"},
  emberward_ring: {top: "flame", gem: "#ffd070"}, berserker_band: {top: "spikes"}, spellweaver_ring: {top: "star", gem: "#9ee8ff"}, magmaband: {top: "plate", cracks: "#ffd070"},
  cinder_signet: {top: "plate", mark: "flame"}, warden_signet: {top: "plate", mark: "crown"},
};
const RING_TOPS = ["gem", "star", "eye", "bolt", "moon"];
const BAND = {cx: 8, cy: 10, outer: 5.6, inner: 3.3}, SETTING = {x: 5, y: 1};

/** Command. The ring painter: a shaded band with a setting on top (a gem shaped like an emblem, a flat plate, spikes or a rock). */
export function paintRing(a, ctx) {
  const {P} = ctx, look = RING_LOOKS[ctx.key] ?? {top: RING_TOPS[pick(ctx, 1, RING_TOPS.length)]};
  a.circle(BAND.cx, BAND.cy, BAND.outer, P.d).circle(BAND.cx - 0.4, BAND.cy - 0.4, BAND.outer - 0.7, P.m).circle(BAND.cx - 0.8, BAND.cy - 0.8, BAND.outer - 1.4, P.l);
  cutCircle(a, BAND.cx, BAND.cy + 0.4, BAND.inner);
  if (look.coil) for (const [x, y] of [[3, 9], [4, 13], [12, 13], [13, 9]]) a.px(x, y, P.x);
  if (look.ticks) for (let i = 0; i < 4; i++) a.px(4 + i * 3, 13, P.x);
  if (look.runes) a.px(3, 11, P.h).px(13, 11, P.h).px(8, 15, P.h);
  const gem = look.gem ?? P.h;
  if (look.top === "plate") {
    a.rect(4, 2, 8, 4, P.m).rect(4, 2, 8, 1, P.l).rect(4, 5, 8, 1, P.d);
    if (look.cracks) a.px(5, 4, look.cracks).px(7, 3, look.cracks).px(9, 4, look.cracks).px(10, 3, look.cracks);
    if (look.mark) drawSymbol(a, look.mark, 5.5 | 0, 1, P.x);
  } else if (look.top === "spikes") {
    for (const x of [4, 6, 8, 10, 12]) a.poly([[x - 1, 6], [x, 1 + (x % 4 ? 1 : 0)], [x + 1, 6]], P.h);
  } else if (look.top === "rock") {
    a.poly([[4, 6], [6, 2], [10, 1], [12, 5], [10, 7]], "#8a92a0"); a.poly([[4, 6], [6, 2], [9, 3], [8, 6]], "#b8c0cc"); a.px(10, 4, P.h);
  } else drawSymbol(a, look.top === "gem" ? "gem" : look.top, SETTING.x + 1, SETTING.y, gem);
}

// ------------------------------------------------------------------ amulets
const PENDANTS = {
  locket: ["..dddd..", ".dmmmmd.", "dmllmmmd", "dmlmmmmd", "dmmmmmmd", "dmmmmmdd", ".dmmmdd.", "..dddd.."],
  disc: ["..dddd..", ".dmllmd.", "dmlhmmmd", "dmmmmmmd", "dmmmmmmd", "dmmmmmdd", ".dmmmdd.", "..dddd.."],
  fang: ["dddddddd", "dlmmmmmd", ".dlmmmd.", ".dlmmd..", "..dmmd..", "..dmd...", "...dd...", "........"],
  crystal: ["...hl...", "..hlmd..", ".hlmmmd.", ".lmmmmd.", ".lmmmdd.", "..lmmd..", "..lmdd..", "...dd..."],
  flower: ["..dd.dd.", ".dmmdmmd", "dmllmmmd", ".dmmxmd.", "dmmmmmmd", ".dmmdmmd", "..dd.dd.", "........"],
  compass: ["..dddd..", ".dwwwwd.", "dwwmdwwd", "dwmmmwwd", "dwwmmmwd", "dwwdmwwd", ".dwwwwd.", "..dddd.."],
  eye: ["........", "..dddd..", ".dwwwwd.", "dwwmxmwd", "dwwxxmwd", ".dwwwwd.", "..dddd..", "........"],
};
const AMULET_LOOKS = {
  leech_locket: {shape: "locket"}, owl_lens: {shape: "lens"}, prospector_lens: {shape: "lens", sparkle: true}, starflower_pendant: {shape: "flower"}, leech_fang: {shape: "fang"},
  buried_compass: {shape: "compass"}, hunters_mark: {shape: "fang", sym: "skull"}, heartbloom_locket: {shape: "heart"}, hoarfrost_pendant: {shape: "disc", sym: "snow"},
  frozen_heart: {shape: "heart", ice: true}, foremans_heart: {shape: "heart", sym: "gear"}, ember_heart: {shape: "heart", sym: "flame"}, void_pendant: {shape: "crystal", dark: true},
  eclipse_lens: {shape: "lens", dark: true}, watchers_monocle: {shape: "eye"}, queens_favor: {shape: "disc", sym: "crown"},
};
const AMULET_SHAPES = ["locket", "disc", "crystal", "fang", "heart"];
const HEART = ["..ddd..ddd..", ".dmmmddmmmd.", "dmlhmmmmmmmd", "dmlmmmmmmmmd", "dmmmmmmmmmmd", ".dmmmmmmmmd.", "..dmmmmmmd..", "...dmmmmd...", "....dmmd....", ".....dd....."];

/** Command. A chain hanging from two top corners down to the pendant. */
function chain(a, P) {
  for (let i = 0; i < CHAIN_COUNT + 2; i++) {
    a.px(2 + i, 1 + i, i % 2 ? P.d : P.l).px(13 - i, 1 + i, i % 2 ? P.d : P.h);
  }
}

/** Command. The amulet painter: a chain and a pendant by shape (locket, disc, lens, heart, fang, crystal, flower, compass, eye). */
export function paintAmulet(a, ctx) {
  const {P} = ctx, look = AMULET_LOOKS[ctx.key] ?? {shape: AMULET_SHAPES[pick(ctx, 1, AMULET_SHAPES.length)]};
  chain(a, P);
  const colors = stampColors(look.dark ? iconPalette(["#2c2244", "#150f26", "#8a70b8"]) : look.ice ? iconPalette([P.m, P.d, "#ffffff"]) : P);
  if (look.shape === "heart") stamp(a, HEART, 2, 5, colors);
  else if (look.shape === "lens") {
    a.circle(8, 9.5, 4.8, P.d).circle(8, 9.5, 3.8, P.m).circle(8, 9.5, 2.8, look.dark ? "#150f26" : "#c8f0ff").px(6, 8, WHITE).px(7, 8, WHITE);
    if (look.dark) a.circle(8, 9.5, 1.2, P.h);
    if (look.sparkle) sparkle(a, 12, 12, P.h);
  } else stamp(a, PENDANTS[look.shape], 4, 6, colors);
  if (look.sym) drawSymbol(a, look.sym, look.shape === "heart" ? 5 : 5, look.shape === "heart" ? 6 : 8, look.shape === "fang" ? P.d : P.h);
}

// ------------------------------------------------------------------ charms
const CHARM_BITMAPS = {
  acorn: ["..dddddd..", ".dmllmmmd.", "dmlhmmmmmd", "dmmmmmmmmd", ".dddddddd.", "..bbbbbb..", ".bblbbbbB.", ".bbbbbbBB.", "..bbbbBB..", "...BBBB..."],
  pouch: ["...dddd...", "..d.mm.d..", "...dmmd...", "..dmmmmd..", ".dmllmmmd.", "dmlhmmmmmd", "dmlmmmmmmd", "dmmmmmmmdd", ".dmmmmmdd.", "..dddddd.."],
  lantern: ["....dd....", "...d..d...", "..dddddd..", "..dwwwwd..", "..dwhhwd..", "..dwhhwd..", "..dwwwwd..", "..dddddd..", "...dxxd..."],
  hourglass: [".dddddddd.", ".dmmmmmmd.", "..dllmmd..", "...dmmd...", "....dd....", "...dmmd...", "..dmllmd..", ".dmmllmmd.", ".dddddddd."],
  sash: ["dd........", "dmdd......", ".dmmdd....", "..dlmmdd..", "...dlmmmd.", "....dllmmd", ".....dmmmd", ".....ddmd."],
  feather: [".......dd.", "......dlld", ".....dlmmd", "....dlmmd.", "...dlmmd..", "..dlmmd...", ".dlmmd....", "dcdmd.....", ".d........"],
  shell: ["...dddd...", ".ddlmmmdd.", "dlmlmlmmmd", "dlmmlmlmmd", "dmlmmlmlmd", ".dmmmmmmd.", "..ddddd...", "...dxd...."],
  fin: [".......dd.", ".....ddmmd", "...ddmmmmd", ".ddmllmmd.", "dmmllmmd..", "dmmmmmd...", ".ddddd...."],
  thorn: [".......dd.", "......dld.", ".....dlmd.", "....dlmd..", "...dlmmd..", "..dlmmmd..", ".dllmmmmd.", "dlbbbbbbd.", "dBBBBBBBd."],
  pin: ["..dd......", ".dmmd.....", ".dmmd.....", "..dmd.dd..", "...dmdmmd.", "....dmmmmd", ".....dmmmd", "....dmmmd.", "...dddd..."],
  belt: ["dddddddddd", "dmmmmmmmmd", "dbbddddbbd", "dbdmmmmdbd", "dbdmllmdbd", "dbdmmmmdbd", "dbbddddbbd", "dmmmmmmmmd", "dddddddddd"],
  stone: ["..........", ".ddddddd..", "dlllllmmd.", "dlmmmmmmmd", ".dmmmmmmmd", "..ddddddd."],
  magnet: ["ddd....ddd", "dwd....dkd", "dmd....dmd", "dmd....dmd", "dlmd..dmmd", ".dlmmmmmd.", "..dddddd.."],
  whistle: ["..........", ".dddddd...", "dmmmmmmddd", "dmllmmmmmd", "dmmmmmmddd", ".dddddd...", "...dxd...."],
  idol: ["...dddd...", "..dmmmmd..", "..dwmwmd..", "..dmmmmd..", "...dmmd...", "..dmmmmd..", ".dmmllmmd.", ".dmmmmmmd.", ".dddddddd."],
  horn: [".......dd.", ".....ddmmd", "...ddllmmd", "..dllmmmd.", ".dlmmmmd..", ".dmmmmd...", "dmmmdd....", "dmmd......", ".dd......."],
  shield: ["dddddddddd", "dmllllllmd", "dmlmmmmmmd", "dmlmmmmmmd", "dmlmmmmmmd", ".dmmmmmmd.", "..dmmmmd..", "...dmmd...", "....dd...."],
  cloak: [".dddddddd.", "dmllllllmd", "dmmmmmmmmd", "dmmmmmmmmd", "dmlmmmmlmd", ".dmmmmmmd.", ".dmdmmdmd.", ".d.dmmd.d."],
  heart: [".ddd..ddd.", "dmlmd.dmmd", "dlhmmddmmd", "dlmmmmmmmd", ".dmmmmmmd.", "..dmmmmd..", "...dmmd...", "....dd...."],
};
const CHARM_LOOKS = {
  lucky_acorn: {shape: "acorn", cord: true}, pebble_pouch: {shape: "pouch"}, cave_lantern: {shape: "lantern"}, sandglass_charm: {shape: "hourglass"}, gale_sash: {shape: "sash"}, featherfoot_charm: {shape: "feather"},
  snorkel_shell: {shape: "shell"}, tidefins: {shape: "fin"}, thorn_lace: {shape: "thorn"}, guard_pin: {shape: "pin"}, builders_belt: {shape: "belt"}, whetstone_charm: {shape: "stone"},
  quickdraw_charm: {shape: "medal", sym: "bolt"}, clearhead_charm: {shape: "medal", sym: "drop"}, cairn_sigil: {shape: "tablet", sym: "ring"}, lodestone: {shape: "magnet"},
  summoners_whistle: {shape: "whistle"}, vault_sigil: {shape: "tablet", sym: "gem"}, shrine_idol: {shape: "idol"}, swarm_horn: {shape: "horn"}, thornmail_brooch: {shape: "brooch"},
  glacier_charm: {shape: "medal", sym: "snow"}, gearheart: {shape: "heart", sym: "gear"}, hollow_aegis: {shape: "shield", sym: "ring"}, null_aegis: {shape: "shield", sym: "star"},
  phoenix_plume: {shape: "feather", flame: true}, soul_lantern: {shape: "lantern", soul: true}, bulwark_shield: {shape: "shield", sym: "plus"}, mirage_cloak: {shape: "cloak"},
  tremor_belt: {shape: "belt", sym: "wave"}, gloam_charm: {shape: "medal", sym: "moon"}, ironskin_charm: {shape: "shield"},
};
const CHARM_SYMBOLS = ["star", "eye", "gem", "bolt", "moon", "drop", "gear", "leaf"];
const FLAME_TOP = "#ffd070", SOUL_GLOW = "#c8d8ff", CORD_COLOR = "#e8dcb4";

/** Command. A round medal: a shaded disc with a rim and a centred emblem. */
function medal(a, P, sym) {
  orbBall(a, 8, 8, 6.2, P);
  a.ellipse(8, 8, 4.4, 4.4, P.d).ellipse(8, 8, 3.8, 3.8, P.m);
  drawSymbol(a, sym, 5.5 | 0, 5.5 | 0, P.h);
}

/** Command. A stone or metal tablet: a rounded slab with a carved emblem. */
function tablet(a, P, sym) {
  a.rect(3, 1, 10, 14, P.d).rect(4, 2, 8, 12, P.m).rect(4, 2, 8, 1, P.l).rect(4, 2, 1, 12, P.l);
  drawSymbol(a, sym, 5.5 | 0, 5, P.x);
}

/** Command. The charm painter: one small object per item (acorn, pouch, lantern, hourglass, sash, feather, shell, fin, thorn, pin, belt, magnet, shield...). */
export function paintCharm(a, ctx) {
  const {P} = ctx, look = CHARM_LOOKS[ctx.key] ?? {shape: "medal", sym: CHARM_SYMBOLS[pick(ctx, 1, CHARM_SYMBOLS.length)]};
  if (look.shape === "medal") { medal(a, P, look.sym); return; }
  if (look.shape === "tablet") { tablet(a, P, look.sym); return; }
  if (look.shape === "brooch") {
    for (let i = 0; i < 8; i++) { const t = (i / 8) * Math.PI * 2; a.px(Math.round(8 + Math.cos(t) * 6.4), Math.round(8 + Math.sin(t) * 6.4), P.h); }
    orbBall(a, 8, 8, 5, P); a.circle(8, 8, 1.6, P.x); return;
  }
  stampCentered(a, CHARM_BITMAPS[look.shape], stampColors(P));
  if (look.sym) drawSymbol(a, look.sym, 5.5 | 0, look.shape === "heart" ? 5 : 5, look.shape === "shield" ? P.x : P.h);
  if (look.cord) for (const [x, y] of [[6, 1], [7, 0], [8, 0], [9, 1], [8, 2]]) a.px(x, y, CORD_COLOR);
  if (look.flame) a.px(11, 3, FLAME_TOP).px(12, 2, FLAME_TOP);
  if (look.soul) a.rect(7, 6, 2, 3, SOUL_GLOW);
}

export const CHARM_PAINTERS = {ring: paintRing, amulet: paintAmulet, charm: paintCharm};
