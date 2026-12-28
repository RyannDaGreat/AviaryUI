/**
 * Icon painters for materials and drops: `bar ore gem orb leaf herb lens scale fang cog shard heart star feather claw gear bone shell lump rope`.
 * Items of one art key share a painter and differ by palette plus a per-key look (shape, mark), so the 60 materials are told apart by form as well as colour.
 */
import {plate, stampCentered, stampColors, orbBall, sparkle, pick, WHITE, iconPalette, GRIP, shade, mix} from "./icon_kit.js";
import {drawSymbol} from "./icon_symbols.js";
import {cog, flame, flameColors} from "./obj_kit.js";

const ROCK = iconPalette(["#7b8290", "#4f5564", "#a2a9b6"]), COAL = iconPalette(["#2b2b33", "#14141a", "#4a4a58"]), VOID = "#1c1636";
const FIRE_CORE = "#ffd070", FIRE_HOT = "#ff7a3a", CREAM = "#e8dcb4", CREAM_SHADE = "#b8a878";

// ------------------------------------------------------------------ bars
const BAR_LOOKS = {
  copper_bar: {stack: 1}, ferrite_bar: {stack: 1, strap: true}, silvane_bar: {stack: 2}, aurel_bar: {stack: 3}, gloomite_bar: {stack: 1, glow: "#c49cf0"}, cometite_bar: {stack: 2, spark: true},
  hivesteel_bar: {stack: 1, holes: true}, rimesteel_bar: {stack: 2, frost: true}, cogmetal_bar: {stack: 1, rivets: true}, emberite_bar: {stack: 2, glow: FIRE_CORE}, nullstone_bar: {stack: 1, core: true},
};

/** Command. One ingot: a lit top face, a front face and a dark side, with its lower-left corner at (x, y). */
function ingot(a, P, x, y) {
  a.poly([[x + 1, y], [x + 4, y - 3], [x + 14, y - 3], [x + 11, y]], P.l);
  a.rect(x + 1, y, 10, 4, P.m).rect(x + 1, y, 10, 1, P.h).rect(x + 1, y + 3, 10, 1, P.d);
  a.poly([[x + 11, y], [x + 14, y - 3], [x + 14, y + 1], [x + 11, y + 4]], P.d);
}

/** Command. The bar painter: one to three ingots, with a mark (strap, holes, rivets, glow, frost) per metal. */
export function paintBar(a, ctx) {
  const {P} = ctx, look = BAR_LOOKS[ctx.key] ?? {stack: 1 + pick(ctx, 1, 2)};
  const spots = {1: [[1, 11]], 2: [[0, 13], [2, 8]], 3: [[0, 14], [3, 14], [1, 9]]}[look.stack];
  for (const [x, y] of spots) ingot(a, P, x, y);
  const [x, y] = spots[spots.length - 1];
  if (look.strap) a.rect(x + 5, y - 3, 2, 8, P.x);
  if (look.holes) for (const dx of [3, 6, 9]) a.px(x + dx, y + 1, P.x);
  if (look.rivets) a.px(x + 2, y + 1, P.x).px(x + 9, y + 1, P.x);
  if (look.glow) a.px(x + 4, y + 2, look.glow).px(x + 8, y + 1, look.glow);
  if (look.frost) a.px(x + 3, y - 1, WHITE).px(x + 9, y - 2, WHITE);
  if (look.core) a.px(x + 5, y + 1, VOID).px(x + 6, y + 1, VOID);
  if (look.spark) sparkle(a, x + 12, y - 4, P.h);
}

// ------------------------------------------------------------------ ore
/** Command. The ore painter: a chunk of grey rock with veins of the item colour; coal is a heap of black lumps. */
export function paintOre(a, ctx) {
  const {P} = ctx;
  if (ctx.key === "coal") {
    for (const [x, y, r] of [[5, 10, 4], [11, 10, 3.6], [8, 5.6, 3.8]]) orbBall(a, x, y, r, COAL);
    a.px(7, 4, WHITE).px(4, 9, "#6a6a80").px(10, 9, "#6a6a80");
    return;
  }
  a.poly([[1, 9], [3, 3], [8, 1], [13, 3], [15, 9], [12, 14], [4, 14]], ROCK.d).poly([[1, 9], [3, 3], [8, 1], [11, 2], [7, 7], [5, 13], [4, 14]], ROCK.l);
  a.poly([[3, 4], [8, 2], [12, 4], [13, 9], [10, 13], [5, 13], [2, 9]], ROCK.m);
  for (const [x, y, w] of [[3, 5, 3], [8, 4, 4], [5, 9, 4], [10, 8, 3]]) { a.rect(x, y, w, 3, P.m).rect(x, y, w, 1, P.l).rect(x + w - 1, y + 1, 1, 2, P.d); a.px(x, y, P.h); }
}

// ------------------------------------------------------------------ gems
const GEM_CUTS = {
  amethyst_gem: "cluster", topaz_gem: "step", sapphire_gem: "round", emerald_gem: "step", ruby_gem: "heart", diamond_gem: "brilliant",
};
const GEM_BITMAPS = {
  cluster: ["..h.....h..", ".hl....hl..", ".lml..hlm..", "hlmml.lmmd.", "lmmmmdlmmd.", "lmmmmmmmmdd", "dmmmmmmmmdd", ".dddmmmdd.."],
  step: ["..hllllm..", ".hlllllmd.", "hlmmmmmmmd", "lmmxxxmmmd", "lmmxxxmmdd", "lmmmmmmmdd", ".dmmmmmdd.", "..dddddd.."],
  round: ["..hllll...", ".hllmmmd..", "hlmmmmmmd.", "lmmhhmmmd.", "lmmhmmmdd.", "lmmmmmmdd.", ".dmmmmdd..", "..dddd...."],
  heart: [".hll..hl..", "hlmmldlmmd", "lmmmmmmmmd", "lmmmmmmmdd", ".dmmmmmdd.", "..dmmmdd..", "...dmdd...", "....dd...."],
  brilliant: ["..hhhhhh..", ".hlllmmmd.", "hlllllmmmd", "dlmmlmmmmd", ".dlmlmmmd.", "..dlmmmd..", "...dlmd...", "....dd...."],
};

/** Command. The gem painter: a cut stone per item (cluster, step cut, round, heart, brilliant) with a bright glint. */
export function paintGem(a, ctx) {
  const cut = GEM_CUTS[ctx.key] ?? Object.keys(GEM_BITMAPS)[pick(ctx, 1, Object.keys(GEM_BITMAPS).length)];
  stampCentered(a, GEM_BITMAPS[cut], stampColors(ctx.P));
  sparkle(a, 13, 3, WHITE, WHITE);
}

// ------------------------------------------------------------------ orbs
const ORB_LOOKS = {
  dew_gel: "gel", rime_core: "crystal", leech_ooze: "ooze", bog_slime: "ooze", gnat_lantern: "bulb", gale_essence: "swirl", slug_slime: "ooze", ice_slime: "gel", cairn_core: "core",
  royal_jelly: "dollop", frost_core: "crystal", wraith_wisp: "wisp", warden_ember: "ember", void_heart: "void", acorn: "acorn",
};
const ORB_STYLES = ["gel", "bulb", "swirl", "core"];

/** Command. The orb painter: a glossy gel drop, a slime heap, a glowing bulb, a swirl, a cracked core, a honey dollop, a wisp, an ember, a void heart or an acorn. */
export function paintOrb(a, ctx) {
  const {P} = ctx, style = ORB_LOOKS[ctx.key] ?? ORB_STYLES[pick(ctx, 1, ORB_STYLES.length)];
  if (style === "gel") { orbBall(a, 8, 9, 5.6, P); a.px(5, 6, WHITE).px(6, 5, WHITE).px(5, 7, P.h); }
  else if (style === "ooze") { a.ellipse(8, 11, 6.4, 3.6, P.d).ellipse(7.6, 10.6, 5.8, 3.2, P.m); a.circle(7, 7, 3, P.m).circle(6.4, 6.4, 2.2, P.l); a.px(12, 13, P.m).px(12, 14, P.m).px(4, 14, P.d); a.px(5, 5, P.h); if (ctx.key === "bog_slime") a.circle(11, 6, 1.2, P.l).px(3, 9, P.l); else a.px(9, 9, P.x).px(10, 9, P.x).px(5, 11, P.x); }
  else if (style === "crystal") { a.poly([[8, 1], [13, 6], [11, 14], [5, 14], [3, 6]], P.m).poly([[8, 1], [3, 6], [5, 14], [8, 12]], P.l).poly([[8, 1], [13, 6], [11, 14], [8, 12]], P.d); a.px(6, 5, WHITE); sparkle(a, 11, 3, P.h); }
  else if (style === "bulb") { a.circle(8, 6.6, 4.6, "#ffffffa0").circle(8, 6.6, 3.2, P.l); a.circle(8, 6.6, 1.6, WHITE); a.rect(6, 11, 4, 3, GRIP.m).rect(6, 11, 4, 1, GRIP.l); a.px(3, 3, P.h).px(13, 4, P.h); }
  else if (style === "swirl") { orbBall(a, 8, 8, 6, iconPalette([P.m, P.d, WHITE])); drawSymbol(a, "spiral", 5, 5, WHITE); }
  else if (style === "core") { orbBall(a, 8, 8, 6, P); a.line(5, 5, 8, 9, P.x).line(8, 9, 11, 8, P.x).line(8, 9, 7, 13, P.x); a.px(8, 9, P.h); }
  else if (style === "dollop") { a.poly([[8, 1], [12, 9], [14, 13], [2, 13], [4, 9]], P.d).poly([[8, 2], [11, 9], [12, 12], [4, 12], [5, 9]], P.m); a.px(6, 8, P.h).px(6, 9, P.l); a.px(13, 14, P.m); }
  else if (style === "wisp") { flame(a, 8, 0, 14, 4.6, flameColors(P.m), 2); a.px(6, 9, P.h); a.px(8, 5, WHITE); }
  else if (style === "ember") { orbBall(a, 8, 9, 5.4, iconPalette(["#4a2a22", "#241210", "#7a4a3a"])); a.line(5, 8, 8, 11, P.m).line(8, 11, 11, 8, P.m).px(8, 11, FIRE_CORE).px(6, 9, FIRE_HOT); sparkle(a, 12, 3, FIRE_HOT, FIRE_CORE); }
  else if (style === "void") { a.circle(8, 8, 6.4, P.d).circle(8, 8, 5.4, VOID).circle(8, 8, 2.2, WHITE).circle(8, 8, 1.2, P.l); a.px(4, 4, P.l).px(12, 11, P.l); }
  else if (style === "acorn") stampCentered(a, ["..dddddd..", ".dmllmmmd.", "dmlhmmmmmd", "dmmmmmmmmd", ".dddddddd.", "..bbbbbb..", ".bblbbbbB.", ".bbbbbbBB.", "..bbbbBB..", "...BBBB..."], stampColors(P));
}

// ------------------------------------------------------------------ plants
/** Command. A leaf: a pointed blade on a diagonal vein with a short stem. */
export function paintLeaf(a, ctx) {
  const {P} = ctx;
  a.poly([[2, 14], [3, 5], [10, 1], [14, 2], [13, 9], [6, 14]], P.m).poly([[2, 14], [3, 5], [10, 1], [7, 8]], P.l).poly([[14, 2], [13, 9], [6, 14], [8, 9]], P.d);
  a.line(2, 14, 12, 3, P.x); a.px(5, 8, P.h);
}

const HERB_LOOKS = {sunpetal: "flower", moonbloom: "flower", bogcap: "cap", frostbell: "bell", glowcap: "cap", gloomshade: "bell", emberbud: "bud", spore_cap: "cap"};
const STEM_FALLBACK = "#4f9a3a";

/** Command. The herb painter: a flower, a mushroom cap, a bell flower or a bud on a stem; the flower colour is the main tone, the stem the dark tone. */
export function paintHerb(a, ctx) {
  const {P} = ctx, style = HERB_LOOKS[ctx.key] ?? ["flower", "cap", "bell", "bud"][pick(ctx, 1, 4)], stem = P.d ?? STEM_FALLBACK;
  if (style === "cap") { a.rect(7, 8, 2, 6, CREAM).rect(7, 8, 1, 6, WHITE); a.ellipse(8, 7, 6, 4.4, P.d).ellipse(7.6, 6.6, 5.4, 3.8, P.m).ellipse(6, 5, 2.6, 1.4, P.l); a.px(10, 7, P.h).px(5, 8, P.h); return; }
  a.rect(7, 7, 2, 8, stem).rect(7, 7, 1, 8, shade(stem, 0.2));
  a.ellipse(5, 12, 2.6, 1.2, stem).ellipse(11, 11, 2.6, 1.2, shade(stem, -0.15));
  if (style === "flower") { for (let i = 0; i < 6; i++) { const t = (i / 6) * Math.PI * 2; a.circle(8 + Math.cos(t) * 3.4, 4.5 + Math.sin(t) * 3, 1.8, i % 2 ? P.m : P.l); } a.circle(8, 4.5, 1.6, "#c8742a"); a.px(7, 4, FIRE_CORE); }
  else if (style === "bell") { a.poly([[4, 8], [5, 2], [11, 2], [12, 8]], P.m).poly([[4, 8], [5, 2], [8, 2], [7, 8]], P.l); a.rect(4, 8, 8, 1, P.d); a.px(8, 10, P.h); a.px(7, 9, P.h); }
  else { a.ellipse(8, 5, 3.6, 4.6, P.d).ellipse(7.6, 4.6, 3, 4, P.m); a.px(7, 2, P.h).px(7, 3, P.l); a.line(5, 7, 8, 3, P.d); }
}

// ------------------------------------------------------------------ drops
/** Command. The lens painter: a thick glass disc with a pupil and a glint. */
export function paintLens(a, ctx) {
  const {P} = ctx;
  a.circle(8, 8, 6.4, P.d).circle(8, 8, 5.4, P.m).circle(8, 8, 3.6, P.l); a.circle(8, 8, 2, VOID); a.px(7, 7, WHITE).px(6, 5, WHITE).px(10, 11, P.h);
}

/** Command. A single scale: a rounded shield shape with ridge lines. */
function oneScale(a, P, cx, cy, r) {
  a.ellipse(cx, cy, r, r * 1.1, P.d).ellipse(cx - 0.4, cy - 0.4, r - 0.8, r * 1.1 - 0.8, P.m);
  a.line(cx, Math.round(cy - r + 1), cx, Math.round(cy + r - 1), P.d).px(cx - 1, cy - 1, P.l);
}

/** Command. The scale painter: two overlapping scales or a hide patch with stitched edges. */
export function paintScale(a, ctx) {
  const {P} = ctx, hide = ctx.key.endsWith("_hide");
  if (hide) { a.poly([[2, 4], [8, 2], [14, 5], [13, 12], [7, 14], [2, 11]], P.m).poly([[2, 4], [8, 2], [8, 8], [2, 11]], P.l).poly([[14, 5], [13, 12], [7, 14], [8, 8]], P.d); for (const [x, y] of [[4, 4], [8, 3], [12, 5], [12, 11], [7, 13], [3, 10]]) a.px(x, y, P.x); return; }
  oneScale(a, P, 6, 9, 4.4); oneScale(a, P, 10, 6, 4);
  a.px(9, 4, P.h);
}

/** Command. The fang painter: a curved tooth with a root; the look changes the curve and a serrated edge. */
export function paintFang(a, ctx) {
  const {P} = ctx, jag = pick(ctx, 1, 2) === 1, curl = pick(ctx, 2, 3);
  a.poly([[3, 1], [13, 1], [11, 6], [9 + curl, 11], [8, 15 - curl]], P.m).poly([[3, 1], [8, 1], [8, 15 - curl], [8 - curl, 9]], P.l).poly([[13, 1], [11, 6], [9 + curl, 11], [10, 7]], P.d);
  a.rect(3, 1, 10, 2, P.d).rect(3, 1, 10, 1, P.l);
  if (jag) for (const y of [4, 7, 10]) a.px(12 - Math.round((y - 4) / 3), y, P.x);
  a.px(6, 5, P.h);
}

/** Command. The cog painter: a large ornate cog with an inner ring and a gem hub (master cog). */
export function paintCog(a, ctx) {
  const {P} = ctx;
  cog(a, 8, 8, 5, 8, P); a.circle(8, 8, 3, P.d).circle(8, 8, 2.2, P.l); a.px(8, 8, WHITE); a.px(7, 7, P.h);
}

/** Command. The gear painter: a small scrap cog with a square hole. */
export function paintGear(a, ctx) {
  const {P} = ctx;
  cog(a, 8, 8, 4, 7, P); a.rect(7, 7, 2, 2, P.x);
}

/** Command. The shard painter: a jagged chip of crystal or stone leaning up-right, with a lit left face. */
export function paintShard(a, ctx) {
  const {P} = ctx, lean = pick(ctx, 1, 3);
  a.poly([[3, 14], [5, 6], [9 + lean, 1], [12, 7], [11, 14]], P.m).poly([[3, 14], [5, 6], [9 + lean, 1], [8, 8], [7, 14]], P.l).poly([[12, 7], [11, 14], [8, 12], [9 + lean, 1]], P.d);
  a.line(9 + lean, 2, 8, 10, P.h); a.px(5, 8, P.h);
}

/** Command. The heart painter: a faceted crystal heart with a glint. */
export function paintHeart(a, ctx) {
  stampCentered(a, [".dddd..dddd.", "dhllmddmmmmd", "dhlmmmmmmmmd", "dlmmmmmmmmmd", ".dlmmmmmmmd.", "..dlmmmmmd..", "...dmmmmd...", "....dmmd....", ".....dd....."], stampColors(ctx.P));
  sparkle(a, 12, 3, WHITE, WHITE);
}

/** Command. The star painter: a faceted five-point crystal star. */
export function paintStar(a, ctx) {
  const {P} = ctx, pts = Array.from({length: 10}, (_, i) => { const r = i % 2 ? 3 : 7.4, t = -Math.PI / 2 + (i / 10) * Math.PI * 2; return [8 + Math.cos(t) * r, 8.4 + Math.sin(t) * r]; });
  a.poly(pts, P.m); a.poly([pts[0], pts[1], [8, 8.4], pts[9]], P.l); a.poly([pts[4], pts[5], pts[6], [8, 8.4]], P.d); a.px(7, 6, WHITE).px(8, 6, P.h);
}

const FEATHER_LOOKS = {puff_down: "down", frostbat_wing: "bat", finch_feather: "quill", gnat_wing: "insect", crystal_wing: "crystal", drone_wing: "insect"};

/** Command. The feather painter: a quill feather, a tuft of down, a bat wing, an insect wing or a crystal wing, by item. */
export function paintFeather(a, ctx) {
  const {P} = ctx, style = FEATHER_LOOKS[ctx.key] ?? "quill";
  if (style === "down") { for (const [x, y, r] of [[5, 9, 3], [10, 8, 3.2], [8, 5, 3], [8, 11, 3]]) a.circle(x, y, r, P.m).circle(x - 0.5, y - 0.5, r - 1, P.l); a.px(7, 4, WHITE).px(5, 8, WHITE); return; }
  if (style === "bat") { a.poly([[2, 14], [3, 5], [6, 8], [9, 2], [11, 8], [14, 6], [13, 14]], P.m).poly([[2, 14], [3, 5], [6, 8], [7, 14]], P.l); a.line(2, 14, 9, 2, P.x).line(7, 14, 9, 2, P.x).line(13, 14, 9, 2, P.x); return; }
  if (style === "insect" || style === "crystal") {
    a.ellipse(7, 8, 3.4, 6.4, style === "insect" ? "#ffffff90" : P.l).ellipse(7, 8, 2.6, 5.6, style === "insect" ? "#ffffff50" : P.m); a.line(7, 2, 7, 14, P.d).line(7, 6, 10, 8, P.d).line(7, 9, 4, 11, P.d); a.px(6, 5, P.h);
    if (style === "insect") { a.ellipse(9, 8, 2.6, 5.4, P.m + "50"); a.rect(7, 13, 2, 2, P.d); }
    return;
  }
  a.poly([[2, 14], [4, 6], [10, 1], [14, 2], [12, 9], [6, 14]], P.m).poly([[2, 14], [4, 6], [10, 1], [8, 8]], P.l);
  a.line(2, 14, 13, 2, P.d); for (const [x, y] of [[5, 9], [7, 7], [9, 5]]) a.px(x + 2, y + 1, P.d);
  a.px(10, 3, P.h);
}

/** Command. The claw painter: a curved horn with a ridged base. */
export function paintClaw(a, ctx) {
  const {P} = ctx;
  a.poly([[2, 14], [3, 8], [7, 3], [14, 1], [10, 5], [8, 10], [7, 14]], P.m).poly([[2, 14], [3, 8], [7, 3], [14, 1], [8, 6], [5, 14]], P.l).poly([[14, 1], [10, 5], [8, 10], [7, 14], [9, 9]], P.d);
  for (const y of [11, 13]) a.rect(2, y, 5, 1, P.x);
  a.px(8, 4, P.h);
}

/** Command. The bone painter: a long bone on the diagonal with a knob at each end. */
export function paintBone(a, ctx) {
  const {P} = ctx;
  a.line(3, 12, 12, 3, P.m).line(4, 12, 12, 4, P.d).line(3, 11, 11, 3, P.l);
  for (const [x, y] of [[2, 12], [4, 14], [12, 2], [14, 4]]) a.circle(x + 0.5, y + 0.5, 1.8, P.m).px(x, y, P.l);
  a.px(8, 8, P.h);
}

const SHELL_LOOKS = {seashell: "scallop", skitter_husk: "husk", scarab_shell: "scarab", wyrm_chitin: "plate"};

/** Command. The shell painter: a scallop, an empty insect husk, a split scarab shell or a segmented chitin plate, by item. */
export function paintShell(a, ctx) {
  const {P} = ctx, style = SHELL_LOOKS[ctx.key] ?? "scallop";
  if (style === "scallop") { a.poly([[8, 14], [1, 6], [4, 2], [12, 2], [15, 6]], P.d).poly([[8, 13], [2, 6], [5, 3], [11, 3], [14, 6]], P.m); for (const x of [4, 6, 8, 10, 12]) a.line(8, 13, x, 4, P.l); a.rect(6, 13, 4, 2, P.x); }
  else if (style === "husk") { a.ellipse(8, 8, 5.6, 4.2, P.d).ellipse(7.6, 7.6, 5, 3.6, P.m).ellipse(6, 6, 2.4, 1.2, P.l); for (const [x, y] of [[3, 12], [6, 13], [10, 13], [13, 12]]) a.line(x, y, x + (x < 8 ? 1 : -1), 10, P.x); a.rect(12, 7, 3, 2, P.x); }
  else if (style === "scarab") { a.ellipse(8, 9, 6, 5.4, P.d).ellipse(7.6, 8.6, 5.4, 4.8, P.m).line(8, 4, 8, 14, P.x).ellipse(5.5, 7, 2, 1.4, P.l); a.circle(8, 3, 2, P.d).px(7, 2, P.l); }
  else { for (const y of [2, 6, 10]) { a.rect(2, y, 12, 3, P.m).rect(2, y, 12, 1, P.l).rect(2, y + 2, 12, 1, P.d); } a.px(4, 3, P.h); }
}

const LUMP_LOOKS = {
  silk: "skein", gunpowder: "pile", thistle_burr: "burr", hare_pelt: "pelt", moth_dust: "dust", straw: "bundle", grave_dust: "dust", newt_tail: "tail", glow_dust: "dust", spore_dust: "dust",
  sprite_dust: "dust", larva_silk: "skein", empty_bucket: "bucket", water_bucket: "bucket", lava_bucket: "bucket", sunsap_bucket: "bucket",
};
const BUCKET_FILL = {water_bucket: "#4a8cf0", lava_bucket: "#ff7a3a", sunsap_bucket: "#f2c04a"};

/** Command. A pile of dust grains with a few sparkles. */
function dustPile(a, ctx) {
  const {P} = ctx;
  a.poly([[1, 14], [4, 8], [8, 4], [12, 8], [15, 14]], P.d).poly([[2, 13], [5, 8], [8, 5], [11, 8], [13, 13]], P.m).poly([[2, 13], [5, 8], [8, 5], [8, 13]], P.l);
  for (const [x, y] of [[4, 11], [8, 9], [11, 12], [6, 13]]) a.px(x, y, P.h);
  sparkle(a, 12, 4, P.h, WHITE);
}

/** Command. The lump painter: dust, grain, a burr, a pelt, a tail, a straw bundle, a skein of silk or a bucket, by item; items with no entry get a plain nugget. */
export function paintLump(a, ctx) {
  const {P} = ctx, style = LUMP_LOOKS[ctx.key] ?? "nugget";
  if (style === "dust" || style === "pile") { dustPile(a, ctx); return; }
  if (style === "burr") { orbBall(a, 8, 8, 4.4, P); for (let i = 0; i < 10; i++) { const t = (i / 10) * Math.PI * 2; a.px(Math.round(8 + Math.cos(t) * 6), Math.round(8 + Math.sin(t) * 6), P.h); } return; }
  if (style === "pelt") { a.poly([[2, 4], [6, 2], [10, 3], [14, 2], [13, 9], [15, 13], [9, 14], [4, 13]], P.m).poly([[2, 4], [6, 2], [10, 3], [8, 9], [4, 13]], P.l); for (const [x, y] of [[4, 6], [9, 8], [6, 11], [12, 11]]) a.px(x, y, P.d); return; }
  if (style === "tail") { a.line(2, 13, 6, 9, P.m).line(6, 9, 10, 8, P.m).line(10, 8, 13, 3, P.m); a.line(2, 14, 6, 10, P.d).line(6, 10, 10, 9, P.d).line(10, 9, 14, 4, P.d); a.px(13, 2, P.l).px(2, 12, P.l); return; }
  if (style === "bundle") { for (let i = 0; i < 6; i++) a.line(3 + i * 2, 14, 2 + i * 2 + (i % 2) * 2, 3, i % 2 ? P.m : P.l); a.rect(2, 8, 12, 2, GRIP.m).rect(2, 8, 12, 1, GRIP.l); return; }
  if (style === "skein") { for (let i = 0; i < 4; i++) a.ellipse(8, 8, 6 - i * 0.8, 4.4 - i * 0.2, i % 2 ? P.m : P.l); a.ellipse(8, 8, 2, 1.6, P.d); a.rect(7, 6, 2, 4, P.d); return; }
  if (style === "bucket") {
    a.poly([[3, 5], [13, 5], [11, 14], [5, 14]], P.m).poly([[3, 5], [8, 5], [7, 14], [5, 14]], P.l).poly([[13, 5], [11, 14], [9, 14], [10, 5]], P.d);
    a.rect(3, 5, 10, 1, P.h); a.line(3, 5, 8, 1, P.x).line(13, 5, 8, 1, P.x);
    const fill = BUCKET_FILL[ctx.key];
    if (fill) { a.rect(4, 6, 8, 2, fill).rect(4, 6, 8, 1, mix(fill, WHITE, 0.5)); } else a.rect(4, 6, 8, 2, P.x);
    a.rect(4, 9, 8, 1, P.x);
    return;
  }
  a.poly([[2, 11], [4, 5], [9, 3], [14, 7], [12, 13], [5, 14]], P.d).poly([[3, 11], [5, 6], [9, 4], [12, 7], [11, 12], [6, 13]], P.m).poly([[3, 11], [5, 6], [9, 4], [8, 9]], P.l);
  a.px(7, 6, P.h);
}

/** Command. The rope painter: a coil of fuse cord with a lit end. */
export function paintRope(a, ctx) {
  const {P} = ctx;
  for (let i = 0; i < 3; i++) { a.ellipse(7, 9, 6 - i * 1.6, 4.6 - i * 1.2, i % 2 ? P.d : P.m); }
  a.ellipse(7, 9, 1.4, 1.2, P.x); a.line(7, 5, 13, 1, P.l); sparkle(a, 14, 1, FIRE_HOT, FIRE_CORE);
  for (const [x, y] of [[3, 8], [11, 9], [6, 13]]) a.px(x, y, P.h);
}

export const STUFF_PAINTERS = {
  bar: paintBar, ore: paintOre, gem: paintGem, orb: paintOrb, leaf: paintLeaf, herb: paintHerb, lens: paintLens, scale: paintScale, fang: paintFang, cog: paintCog, gear: paintGear,
  shard: paintShard, heart: paintHeart, star: paintStar, feather: paintFeather, claw: paintClaw, bone: paintBone, shell: paintShell, lump: paintLump, rope: paintRope,
};
