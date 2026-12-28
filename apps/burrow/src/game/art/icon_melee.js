/**
 * Icon painters for hand weapons: `sword`, `broadsword`, `dagger`, `spear`. They point up-right with the grip in the bottom-left corner.
 * A blade is a band along the diagonal (icon_kit.beam) with options: curve, wave, width, teeth, holes, glow. Each named item has a look in
 * BLADE_LOOKS or SPEAR_LOOKS; an item with no entry gets a look from its tier and key hash, so a new item still draws and differs.
 */
import {beam, crossBar, paintDiag, laneTone, pixelAt, ridge, taper, GRIP, iconPalette, mix, sparkle, pick, rnd, WHITE, TIP_U} from "./icon_kit.js";

const GRIP_END = 3.6, GUARD_AT = 4.4, BLADE_START = 5.0;  // u positions along the diagonal
const HOT = "#ffd070", RED = "#e8424a";
const GUARD_TINT = "#8a6a3a";  // guards lean toward brass so they stand out from the blade

/** Pure function. Lane colours for a blade of `width` lanes (3 or 5 or more): bright top, shaded bottom. @example bladeTone(iconPalette(["#808080", "#404040", "#c0c0c0"]))(1, -1, 1) // the light tone */
export const bladeTone = P => (k, lo, hi) => {
  if (hi - lo < 3) return laneTone(P)(k, lo, hi);
  return k === hi ? P.h : k === hi - 1 ? P.l : k === lo ? P.x : k === lo + 1 ? P.d : P.m;
};

const BLADE_LOOKS = {
  hazel_blade: {wood: true}, copper_sword: {guard: "bar"}, ferrite_sabre: {curve: 1.6, guard: "cup"}, thorn_saber: {curve: 1.4, thorns: true, guard: "wing"},
  sunblade: {wave: 0.5, glow: HOT, guard: "wing"}, silvane_rapier: {thin: true, guard: "cup"}, aurel_claymore: {width: 5, guard: "bar", gem: RED},
  gloom_blade: {glow: "#c49cf0", guard: "wing", fuller: true}, nightfang: {curve: 2.2, thin: true, guard: "none"}, skulker_saber: {curve: 1.4, teeth: "spine", guard: "cup"},
  veilcleaver: {width: 5, glow: "#c49cf0", guard: "wing", fuller: true}, cometblade: {glow: "#b8f2ff", guard: "wing", sparkTip: true, gem: "#b8f2ff"},
  chitin_falchion: {curve: 1.2, belly: true, guard: "bar"}, wyrmfang: {width: 5, curve: 1.5, teeth: "spine", guard: "none"}, gloamblade: {wave: 0.5, glow: "#d0b0ff", guard: "wing"},
  hivesteel_sword: {holes: true, guard: "bar"}, stingerblade: {thin: true, teeth: "edge", guard: "none"}, waxbreaker: {width: 5, holes: true, guard: "bar"},
  rimesteel_longsword: {fuller: true, guard: "wing", icicles: true}, frostbite_dirk: {thin: true, icicles: true, guard: "none"}, glacier_blade: {width: 5, icicles: true, guard: "bar"},
  cogblade: {guard: "cog", fuller: true}, sawtooth: {teeth: "edge", guard: "bar"}, piston_cleaver: {cleaver: true, rivets: true, guard: "bar"},
  emberblade: {wave: 0.5, glow: HOT, guard: "wing"}, cinder_katana: {curve: 2.2, thin: true, guard: "ring", glow: HOT}, magma_cleaver: {cleaver: true, cracks: HOT, guard: "bar"},
  nullblade: {fuller: true, guard: "wing", edgeWhite: true}, voidrazor: {thin: true, curve: 1.2, edgeWhite: true, guard: "none"}, eventide: {width: 5, curve: 1.2, edgeWhite: true, guard: "wing", sparkTip: true},
  frostheart_cleaver: {cleaver: true, icicles: true, guard: "bar"}, gremlin_wrench: {wrench: true},
};

/** Pure function. The look of a blade item: its table entry, or one made from tier and seed. @example bladeLook({key: "x", seed: 4, tier: 1}, {}).guard // "bar" */
function bladeLook(ctx, extra) {
  const named = BLADE_LOOKS[ctx.key];
  if (named) return {...extra, ...named};
  const guards = ["bar", "wing", "cup", "bar"];
  return {...extra, guard: guards[pick(ctx, 1, guards.length)], fuller: rnd(ctx, 2) > 0.5, curve: rnd(ctx, 3) > 0.7 ? 1.4 : 0};
}

/** Command. The crossguard. Styles: bar, wing (long, tips flare), cup (a thick bell), ring, cog, none. */
function drawGuard(a, ctx, style, u = GUARD_AT) {
  const {P} = ctx;
  if (style === "none") return;
  const metal = iconPalette([mix(P.d, GUARD_TINT, 0.45), mix(P.x, GUARD_TINT, 0.2), mix(P.m, GUARD_TINT, 0.4)]);
  const tone = (k, lo, hi) => (k >= hi - 1 ? metal.l : k <= lo + 1 ? metal.x : metal.m);
  const reach = {bar: 3, wing: 4, cup: 4, ring: 3, cog: 3}[style];
  crossBar(a, u, reach, tone, style === "cup" ? 3 : 2);
  if (style === "wing") a.px(...pixelAt(u + 1.4, 4), P.h).px(...pixelAt(u + 1.4, -4), P.d);
  if (style === "ring") a.px(...pixelAt(u + 1.4, 1), P.h).px(...pixelAt(u + 1.4, -1), P.d);
  if (style === "cog") a.px(...pixelAt(u, 0), P.h).px(...pixelAt(u + 0.7, 0), P.x);
}

/** Command. The grip and pommel: leather wrap and a pommel pixel in the guard colour (a gem on higher tiers). */
function drawGrip(a, ctx, gem) {
  const {P} = ctx;
  beam(a, {u0: 0.6, u1: GRIP_END, lo: -1, hi: 0, tone: laneTone(GRIP)});
  a.px(0, 15, gem ?? P.d);
  if (gem) a.px(1, 14, P.x);
}

/** Pure function. The sideways shift (lanes) of a curved or wavy blade at u. @example bladeBend({curve: 2}, 5, 20)(20) // 2 */
function bladeBend(look, from, tip) {
  return u => {
    const t = Math.max(0, (u - from) / (tip - from));
    return (look.curve ?? 0) * t * t + (look.wave ? look.wave * Math.sin(t * Math.PI * 2.4) : 0);
  };
}

/** Command. Blade extras: teeth on the edge or spine, holes, glints, icicles, rivets, cracks, glow dots. */
function bladeExtras(a, ctx, look, from, tip, topLane) {
  const {P} = ctx, bend = bladeBend(look, from, tip);
  if (look.teeth) {
    const lane = look.teeth === "edge" ? topLane + 1 : -topLane - 1;
    for (let u = from + 1.4; u < tip - 1.6; u += 2.8) a.px(...pixelAt(u, lane + Math.round(bend(u))), look.teeth === "edge" ? P.l : P.d);
  }
  if (look.holes) for (let u = from + 2.2; u < tip - 2; u += 3.2) a.px(...pixelAt(u, Math.round(bend(u))), P.x);
  if (look.rivets) for (let u = from + 1.6; u < tip - 3; u += 3) a.px(...pixelAt(u, 0), P.x);
  if (look.cracks) for (let u = from + 2.5; u < tip - 1; u += 2.6) a.px(...pixelAt(u, ((u * 3) | 0) % 3 - 1), look.cracks);
  if (look.icicles) for (let u = from + 2.5; u < tip - 2; u += 3.4) a.px(...pixelAt(u, -topLane - 1), P.h);
  if (look.thorns) for (let u = from + 1.5; u < tip - 2; u += 2.9) a.px(...pixelAt(u, topLane + 1 + Math.round(bend(u))), P.l).px(...pixelAt(u + 1.4, -topLane - 1 + Math.round(bend(u))), P.d);
  if (look.glow) { a.px(...pixelAt(from + 4, topLane + 2), look.glow); a.px(...pixelAt(tip - 3, -topLane - 2), look.glow); }
  if (look.sparkTip) sparkle(a, ...pixelAt(tip - 1.5, topLane + 2), P.h);
  if (look.fuller) ridge(a, from + 1, tip - 4.5, 0, P.d);
  if (look.edgeWhite) ridge(a, from + 1.5, tip - 2, topLane, WHITE);
}

/** Command. A wrench: the gremlin tool sold as a sword. A straight handle and an open-jawed head. */
function drawWrench(a, ctx) {
  const {P} = ctx;
  beam(a, {u0: 0.6, u1: 15, lo: -1, hi: 1, tone: laneTone(P)});
  paintDiag(a, (u, k) => (u >= 14.6 && u <= 19.4 && Math.abs(k) <= 3 && !(u > 16.8 && Math.abs(k) <= 1) ? (k > 1 ? P.l : k < -1 ? P.d : P.m) : null));
  a.px(0, 15, P.d);
}

/** Pure function. Lane range [lo, hi] of a blade `lanes` wide, centred on the grip lanes. @example laneRange(2) // [-1, 0] */
export const laneRange = lanes => {
  const hi = Math.floor((lanes - 1) / 2);
  return [hi - lanes + 1, hi];
};

/**
 * Command. Paint a sword-like blade item.
 *
 * @param {PixelArt} a 16 x 16 icon
 * @param {object} ctx painter context
 * @param {{lanes: number, from: number, tip: number}} shape base proportions of the family
 */
function drawBlade(a, ctx, shape) {
  const {P} = ctx, look = bladeLook(ctx, {}), {from, tip} = shape;
  if (look.wrench) { drawWrench(a, ctx); return; }
  const lanes = look.thin ? 1 : look.cleaver ? 6 : look.width ? look.width : shape.lanes;
  const [lo, hi] = laneRange(lanes), edge = look.cleaver ? 1 : 2.4;
  const bend = bladeBend(look, from, tip), tone = look.wood ? laneTone(GRIP) : lanes === 1 ? () => P.l : bladeTone(P);
  const gem = look.gem ?? (ctx.tier >= 4 ? P.h : undefined);
  drawGrip(a, ctx, gem);
  beam(a, {u0: from, u1: tip, lo: u => Math.max(lo, -taper(-lo, tip, edge)(u)), hi: u => Math.min(hi, taper(hi, tip, edge)(u)), bend, tone});
  bladeExtras(a, ctx, look, from, tip, hi);
  drawGuard(a, ctx, look.wood ? "bar" : look.guard ?? "bar", GUARD_AT);
}

/** Command. The sword painter: a one-handed blade, 3 lanes wide. */
export function paintSword(a, ctx) { drawBlade(a, ctx, {lanes: 3, from: BLADE_START, tip: TIP_U}); }

/** Command. The broadsword painter: a wide two-handed blade, 5 lanes wide. */
export function paintBroadsword(a, ctx) { drawBlade(a, ctx, {lanes: 5, from: BLADE_START + 0.4, tip: TIP_U - 0.2}); }

/** Command. The dagger painter: a short blade with a small guard. */
export function paintDagger(a, ctx) {
  const {P} = ctx, look = bladeLook(ctx, {}), from = 6.2, tip = 17.6;
  beam(a, {u0: 1.4, u1: 4.6, lo: -1, hi: 0, tone: laneTone(GRIP)});
  a.px(1, 14, P.d).px(2, 15, P.d);
  drawGuard(a, ctx, look.guard === "none" ? "bar" : look.guard ?? "bar", 5.2);
  const bend = bladeBend(look, from, tip);
  beam(a, {u0: from, u1: tip, lo: look.thin ? 0 : -1, hi: u => Math.min(look.thin ? 1 : 1, taper(1, tip, 2.4)(u)), bend, tone: look.thin ? (k, lo, hi) => (k === hi ? P.l : P.m) : bladeTone(P)});
  bladeExtras(a, ctx, {...look, fuller: false, glow: look.glow}, from, tip, 1);
}

const SPEAR_LOOKS = {
  hazel_pike: {head: "wood"}, ferrite_spear: {head: "leaf"}, aurel_trident: {head: "trident"}, gloom_lance: {head: "lance", glow: "#c49cf0"},
  comet_pike: {head: "lance", sparkTip: true}, stinger_pike: {head: "barb"}, rime_halberd: {head: "halberd", icicles: true}, cog_lance: {head: "lance", cog: true},
  ember_glaive: {head: "glaive", glow: HOT}, voidpiercer: {head: "lance", edgeWhite: true},
};

/** Command. A pointed leaf head from u0 to the tip, `half` lanes wide at its widest. */
function leafHead(a, P, u0, half, bend = 0) {
  beam(a, {u0, u1: TIP_U, lo: u => -Math.round(Math.min(half, (TIP_U - u) / 1.5 + 0.2)), hi: u => Math.round(Math.min(half, (TIP_U - u) / 1.5 + 0.2)), bend, tone: bladeTone(P)});
}

/** Command. The spear painter: a long shaft, and a head by look: leaf, trident, lance, barb, halberd, glaive, wood. */
export function paintSpear(a, ctx) {
  const {P} = ctx, look = SPEAR_LOOKS[ctx.key] ?? {head: ["leaf", "lance", "barb"][pick(ctx, 1, 3)]};
  beam(a, {u0: 0.6, u1: 17.5, lo: -1, hi: 0, tone: laneTone(GRIP)});
  a.px(0, 15, P.d);
  const joint = (k, lo, hi) => (k === hi ? P.l : P.d);
  if (look.head === "wood") { beam(a, {u0: 14.5, u1: TIP_U, lo: -1, hi: u => Math.min(1, taper(1, TIP_U, 2)(u)), tone: laneTone(GRIP)}); return; }
  if (look.head === "trident") {
    crossBar(a, 15.4, 3, joint, 1.4);
    for (const k of [-3, 0, 3]) beam(a, {u0: 15.5, u1: k === 0 ? TIP_U : TIP_U - 2.4, lo: k, hi: k, tone: () => P.l});
    ridge(a, 15.5, TIP_U - 3, 1, P.m); ridge(a, 15.5, TIP_U - 3, -1, P.d);
    return;
  }
  if (look.head === "barb") { leafHead(a, P, 14.6, 1); crossBar(a, 15.2, 2, joint, 1.0); }
  else if (look.head === "halberd") {
    leafHead(a, P, 15.6, 1);
    paintDiag(a, (u, k) => (k >= 1 && k <= 4 && u >= 12 && u <= 16.6 - (k - 1) * 0.1 && u >= 12 + Math.max(0, 2.2 - k * 0.8) ? (k === 4 ? P.h : k > 2 ? P.l : P.m) : null));
  } else if (look.head === "glaive") { leafHead(a, P, 12.8, 2, 0); beam(a, {u0: 12.8, u1: TIP_U, lo: -1, hi: 2, bend: u => 1.6 * ((u - 12.8) / 7) ** 2, tone: bladeTone(P)}); }
  else if (look.head === "lance") { beam(a, {u0: 12.6, u1: TIP_U, lo: u => -taper(1, TIP_U, 2.8)(u), hi: u => taper(2, TIP_U, 2.4)(u), tone: bladeTone(P)}); crossBar(a, 12.4, 2, joint, 1.2); }
  else leafHead(a, P, 14.2, 2);
  if (look.cog) a.px(...pixelAt(11.6, 1), P.h).px(...pixelAt(11.6, -1), P.h).px(...pixelAt(11.6, 0), P.x);
  if (look.glow) { a.px(...pixelAt(11, 3), look.glow); a.px(...pixelAt(15, -3), look.glow); }
  if (look.sparkTip) sparkle(a, ...pixelAt(16.4, 3), P.h);
  if (look.icicles) a.px(...pixelAt(15, -2), P.h);
  if (look.edgeWhite) ridge(a, 13.5, TIP_U - 2, 1, WHITE);
}

export const MELEE_PAINTERS = {sword: paintSword, broadsword: paintBroadsword, dagger: paintDagger, spear: paintSpear};
