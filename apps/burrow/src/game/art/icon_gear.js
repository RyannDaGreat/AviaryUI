/**
 * Icon painters for worn gear: `helmet`, `chestplate`, `greaves`, `boots`, `wings`. Armour icons follow the per-set looks of the worn overlays
 * (SET_LOOKS in penguin_armor.js: shape and decoration), seen from the front. Boots and wings have their own tables.
 */
import {newIcon, plate, sparkle, WHITE, iconPalette, GRIP, shade} from "./icon_kit.js";
import {drawSymbol} from "./icon_symbols.js";
import {SET_LOOKS} from "./penguin_armor.js";
import {cog, flame, flameColors, leafClump} from "./obj_kit.js";
import {ball} from "./shapes.js";

const FACE_SHADOW = "#1c1636", FACE_GLINT = "#ffffff", FIRE_CORE = "#ffd070", FIRE_HOT = "#ff7a3a", FUR = "#f4f0e4", FUR_SHADE = "#c8c0b0";
const PLUME = "#e8424a", GEM_RED = "#e8424a", LEAF = ["#52b043", "#2f7a30", "#8ee070"];

/** Pure function. The [shape, decoration] look of an armour item's set and slot; throws for an unknown set. @example armorLook({set: "copper"}, "head")[0] // "cap" */
export function armorLook(ctx, slot) {
  const look = SET_LOOKS[ctx.set];
  if (!look) throw new Error(`icon_gear: no armour look for set "${ctx.set}" (item ${ctx.key})`);
  return look[slot];
}

// ------------------------------------------------------------------ helmets
/** Command. The decoration of a helmet, drawn over the dome (cx 8, top row 2). */
function helmetDecoration(a, P, deco) {
  if (deco === "leaf") { leafClump(a, [[5, 3, 2], [8, 2, 2], [11, 3, 2]], iconPalette(LEAF), 3); }
  if (deco === "rivet") for (const x of [4, 8, 11]) a.px(x, 5, P.h);
  if (deco === "crest") { a.rect(7, 0, 2, 4, P.d).rect(7, 0, 1, 4, P.l); }
  if (deco === "gem") { a.poly([[8, 2], [10, 4], [8, 6], [6, 4]], GEM_RED); a.px(7, 3, WHITE); }
  if (deco === "plume") { a.line(8, 2, 13, 0, PLUME).line(8, 3, 14, 2, PLUME).px(13, 1, shade(PLUME, 0.4)); }
  if (deco === "horns") { a.poly([[3, 6], [1, 1], [5, 4]], P.l).poly([[13, 6], [15, 1], [11, 4]], P.d); }
  if (deco === "star") sparkle(a, 8, 4, P.h);
  if (deco === "antenna") { a.line(6, 3, 4, 0, P.d).line(10, 3, 12, 0, P.d).px(4, 0, P.h).px(12, 0, P.h); }
  if (deco === "ice") for (const x of [4, 7, 10]) a.poly([[x, 4], [x + 1, 0], [x + 2, 4]], P.h);
  if (deco === "gear") cog(a, 8, 4, 2, 6, P);
  if (deco === "flame") flame(a, 8, 0, 6, 2, flameColors(FIRE_HOT), 1);
  if (deco === "crown") for (const x of [4, 7, 10]) a.poly([[x, 4], [x + 1, 0], [x + 2, 4]], FIRE_CORE);
}

/** Command. The helmet painter: a front view with a body by shape (hood, cap, helm, circlet, visor, cowl, mask) and a decoration. */
export function paintHelmet(a, ctx) {
  const {P} = ctx, [shape, deco] = armorLook(ctx, "head");
  if (shape === "circlet") {
    a.rect(2, 7, 12, 4, P.m).rect(2, 7, 12, 1, P.l).rect(2, 10, 12, 1, P.d);
    for (const x of [3, 7, 11]) a.poly([[x, 7], [x + 1, 3], [x + 2, 7]], P.l);
    helmetDecoration(a, P, deco);
    return;
  }
  if (shape === "cowl") a.poly([[2, 14], [8, 0], [14, 14]], P.m).poly([[2, 14], [8, 0], [7, 14]], P.l).poly([[14, 14], [8, 0], [10, 14]], P.d);
  else ball(a, 8, 8, 6, 6, P);
  a.rect(2, 13, 12, 2, P.d).rect(2, 13, 12, 1, P.m);
  if (shape === "hood" || shape === "cowl") { a.ellipse(8, 10, 3.2, 3.4, FACE_SHADOW); a.px(7, 9, FACE_GLINT).px(10, 9, FACE_GLINT); }
  if (shape === "helm" || shape === "cap") { a.rect(3, 9, 10, 2, shape === "helm" ? P.x : P.d); a.rect(7, 9, 2, 5, P.x); }
  if (shape === "visor") { a.rect(3, 8, 10, 3, FACE_SHADOW); a.rect(3, 8, 10, 1, P.h); }
  if (shape === "mask") { a.rect(4, 8, 3, 2, FACE_SHADOW).rect(9, 8, 3, 2, FACE_SHADOW); a.rect(7, 11, 2, 3, P.x); }
  helmetDecoration(a, P, deco);
}

// ------------------------------------------------------------------ chestplates
/** Command. The decoration of a body piece at its centre (8, 8). */
function chestDecoration(a, P, deco) {
  if (deco === "leaf") leafClump(a, [[8, 8, 2]], iconPalette(LEAF), 5);
  if (deco === "gear") cog(a, 8, 8, 2, 6, P);
  if (deco === "flame") flame(a, 8, 5, 7, 2, flameColors(FIRE_HOT), 0);
  if (deco === "gem") { a.poly([[8, 5], [10, 8], [8, 11], [6, 8]], GEM_RED); a.px(7, 7, WHITE); }
}

/** Command. The chestplate painter: shoulders and torso by shape (jerkin, mail, plate, robe, carapace, coat) and a decoration. */
export function paintChestplate(a, ctx) {
  const {P} = ctx, [shape, deco] = armorLook(ctx, "body");
  const long = shape === "robe" || shape === "coat";
  plate(a, 3, 3, 10, long ? 12 : 10, P);
  a.rect(2, 2, 4, 4, P.m).rect(10, 2, 4, 4, P.m).rect(2, 2, 4, 1, P.l).rect(10, 2, 4, 1, P.l).rect(2, 5, 4, 1, P.d).rect(10, 5, 4, 1, P.d);
  a.rect(6, 1, 4, 2, P.d).rect(7, 1, 2, 1, P.x);
  if (shape === "jerkin") { for (const y of [5, 7, 9, 11]) a.px(7, y, GRIP.l).px(9, y, GRIP.l).px(8, y + 1, GRIP.d); }
  if (shape === "mail") for (let y = 4; y < 13; y++) for (let x = 4 + (y % 2); x < 12; x += 2) a.px(x, y, P.d);
  if (shape === "plate") { a.rect(7, 4, 2, 9, P.d).rect(7, 4, 1, 9, P.l); a.rect(3, 12, 10, 1, P.x); }
  if (shape === "robe") { a.rect(3, 9, 10, 1, P.x); a.rect(7, 9, 2, 6, P.d); }
  if (shape === "coat") { a.rect(3, 2, 10, 2, FUR).rect(3, 3, 10, 1, FUR_SHADE); for (const y of [6, 9, 12]) a.px(7, y, P.x).px(9, y, P.x); }
  if (shape === "carapace") for (const y of [5, 8, 11]) { a.rect(3, y, 10, 1, P.x); a.rect(3, y + 1, 10, 1, P.l); }
  chestDecoration(a, P, deco);
}

// ------------------------------------------------------------------ greaves
/** Command. One leg guard from (x, 1) down to the foot at row 14. */
function legGuard(a, P, x, shape, mirror) {
  const light = mirror ? P.d : P.l, dark = mirror ? P.l : P.d;
  a.rect(x, 1, 6, 12, P.m).rect(x, 1, 1, 12, light).rect(x + 5, 1, 1, 12, dark);
  a.rect(x - 1, 12, 8, 3, P.d).rect(x - 1, 12, 8, 1, P.m);
  if (shape === "plates") { a.rect(x, 4, 6, 2, P.l).rect(x, 5, 6, 1, P.d); a.rect(x + 1, 8, 4, 1, P.x); }
  if (shape === "wrap") for (const y of [3, 6, 9]) a.rect(x, y, 6, 1, GRIP.m).rect(x, y + 1, 6, 1, GRIP.d);
  if (shape === "segments") for (const y of [3, 6, 9]) { a.rect(x, y, 6, 1, P.x); a.rect(x, y + 1, 6, 1, P.l); }
}

/** Command. The greaves painter: a pair of leg guards seen from the front, by shape (plates, wrap, segments). */
export function paintGreaves(a, ctx) {
  const {P} = ctx, [shape] = armorLook(ctx, "legs");
  legGuard(a, P, 2, shape, false);
  legGuard(a, P, 9, shape, true);
  a.rect(2, 0, 13, 2, P.x).rect(2, 0, 13, 1, P.d);
}

// ------------------------------------------------------------------ boots
const BOOT_LOOKS = {
  swiftfoot_boots: {wing: true}, hare_boots: {fur: true}, cloudstep_sandals: {sandal: true, cloud: true}, clockwork_boots: {gear: true}, rime_skates: {blade: true},
  stormtreads: {bolt: true}, ashwalkers: {embers: true}, lavastriders: {lava: true}, voidstep_boots: {void: true},
};

/** Command. The boots painter: a boot seen from the side pointing right, with a cuff, a sole and a per-item detail (wing, fur, gear, blade, bolt, lava, void). */
export function paintBoots(a, ctx) {
  const {P} = ctx, look = BOOT_LOOKS[ctx.key] ?? {};
  const sole = iconPalette([P.x, shade(P.x, -0.4), P.d]);
  if (look.sandal) {
    a.rect(3, 11, 11, 2, sole.m); for (const x of [5, 8, 11]) a.rect(x, 8, 2, 3, P.m).px(x, 8, P.l);
    a.line(4, 7, 11, 10, P.d); a.rect(3, 3, 5, 3, P.l);
  } else {
    a.rect(4, 2, 6, 9, P.m).rect(4, 2, 2, 9, P.l).rect(9, 2, 1, 9, P.d);
    a.rect(4, 8, 11, 4, P.m).rect(4, 8, 11, 1, P.l).rect(13, 9, 2, 3, P.d);
    a.rect(3, 12, 13, 2, sole.m).rect(3, 12, 13, 1, sole.l);
    a.rect(3, 2, 8, 2, P.d).rect(3, 2, 8, 1, P.h);
  }
  if (look.fur) { a.rect(3, 1, 8, 3, FUR).rect(3, 3, 8, 1, FUR_SHADE); }
  if (look.wing) { a.poly([[3, 7], [0, 3], [2, 5], [1, 1], [4, 5]], WHITE).px(2, 4, P.h); }
  if (look.cloud) { a.circle(3, 14, 1.6, WHITE).circle(6, 14.4, 1.4, WHITE); }
  if (look.gear) cog(a, 7, 6, 2, 6, P);
  if (look.blade) { a.rect(3, 14, 13, 1, P.h); a.rect(5, 13, 1, 1, P.x).rect(12, 13, 1, 1, P.x); }
  if (look.bolt) drawSymbol(a, "bolt", 5, 5, P.h);
  if (look.embers) { a.px(5, 14, FIRE_HOT).px(9, 14, FIRE_CORE).px(13, 14, FIRE_HOT); }
  if (look.lava) { a.rect(3, 12, 13, 2, FIRE_HOT).rect(3, 12, 13, 1, FIRE_CORE); }
  if (look.void) { a.circle(7.5, 6, 1.8, FACE_SHADOW); a.px(7, 5, WHITE); }
}

// ------------------------------------------------------------------ wings
const WING_LOOKS = {
  finch_wings: {style: "feather", feathers: 5}, galewings: {style: "gale", feathers: 5}, honeycomb_wings: {style: "membrane"}, rimeplume_wings: {style: "feather", feathers: 6, ice: true},
  clockwork_wings: {style: "brass"}, phoenix_wings: {style: "feather", feathers: 6, flame: true}, voidpinions: {style: "feather", feathers: 6, void: true},
};
const SHOULDER_Y = 11, SHOULDER_X = 8;

/** Command. One wing fan on the left side, as feathers radiating from the shoulder; the right wing mirrors it. */
function featherFan(a, P, count, look) {
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1), angle = -2.9 + t * 1.5, len = 7 + Math.sin(t * Math.PI) * 2.5;
    const x1 = Math.round(SHOULDER_X + Math.cos(angle) * len), y1 = Math.round(SHOULDER_Y + Math.sin(angle) * len);
    const tone = i % 2 ? P.m : P.l;
    for (let s = 0; s <= 1; s++) a.line(SHOULDER_X - 1, SHOULDER_Y - s, x1, y1 + s, s ? P.d : tone);
    a.px(x1, y1, look.flame ? (i % 2 ? FIRE_CORE : FIRE_HOT) : look.void ? WHITE : look.ice ? WHITE : P.h);
  }
}

/** Command. The wings painter: a pair of wings spread to both sides of a small body gem (feather fans, an insect membrane, brass plates, gale swirls). */
export function paintWings(a, ctx) {
  const {P} = ctx, look = WING_LOOKS[ctx.key] ?? {style: "feather", feathers: 5};
  const left = newIcon();
  if (look.style === "membrane") {
    left.poly([[7, 11], [0, 2], [3, 1], [7, 6]], P.m); left.poly([[7, 11], [1, 8], [0, 2]], P.l);
    left.line(7, 11, 1, 3, P.x).line(7, 10, 1, 7, P.x).line(5, 7, 5, 3, P.x);
  } else if (look.style === "brass") {
    for (let i = 0; i < 4; i++) { left.rect(1 + i, 3 + i * 2, 7 - i, 2, i % 2 ? P.m : P.l); left.rect(1 + i, 4 + i * 2, 7 - i, 1, P.d); left.px(2 + i, 3 + i * 2, P.x); }
  } else if (look.style === "gale") {
    featherFan(left, P, look.feathers, look);
    left.px(2, 6, P.h).px(1, 5, P.h).px(3, 3, P.h);
  } else featherFan(left, P, look.feathers, look);
  a.blit(left, 0, 0);
  a.blit(left, 0, 0, true);
  a.rect(7, 8, 2, 6, P.x).px(7, 8, P.h);
  if (look.style === "brass") a.px(7, 6, P.h).px(8, 6, P.h);
}

export const GEAR_PAINTERS = {helmet: paintHelmet, chestplate: paintChestplate, greaves: paintGreaves, boots: paintBoots, wings: paintWings};
