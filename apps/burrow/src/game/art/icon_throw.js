/**
 * Icon painters for thrown and fired things: `spinner`, `boomerang`, `hook`, `thrown`, `arrow`, `bullet`, `bomb`. Diagonal ones point up-right
 * (the scene holds them with the grip in the bottom-left corner). Looks come from per-key tables; other items get a look from their key hash.
 */
import {beam, cutCircle, laneTone, pixelAt, taper, GRIP, GRIP_BROWN, TIP_U, plate, orbBall, sparkle, pick, WHITE, iconPalette, shade} from "./icon_kit.js";
import {drawSymbol} from "./icon_symbols.js";
import {curve, path, flame, flameColors, cog} from "./obj_kit.js";

const CORD = "#e8dcb4", CORD_SHADE = "#b8a878", BRASS = iconPalette(["#d8b04a", "#8a6a22", "#f6e08a"]);
const FIRE_CORE = "#ffd070", FIRE_HOT = "#ff7a3a", FUSE_SPARK = "#fff08a";

// ------------------------------------------------------------------ spinner (a top on a string)
const SPINNER_LOOKS = {
  hazel_top: "stripes", silvane_whirl: "fins", dusk_spinner: "moon", cometspin: "star", waxwheel: "hex", rimeroller: "spikes", cogsaw_top: "saw", emberwheel: "flame", voidtop: "hole", wyrmcoil: "coil",
};
const TOP_STYLES = ["stripes", "fins", "moon", "star", "hex", "spikes", "saw", "flame", "hole", "coil"];

/** Command. The spinner painter: a spinning top (disc over a cone) with its string running up-right to a loop. */
export function paintSpinner(a, ctx) {
  const {P} = ctx, style = SPINNER_LOOKS[ctx.key] ?? TOP_STYLES[pick(ctx, 1, TOP_STYLES.length)], cx = 6, cy = 9;
  a.poly([[cx - 4.6, cy], [cx + 4.6, cy], [cx, cy + 5.4]], P.d);
  a.poly([[cx - 4, cy], [cx + 1, cy], [cx - 0.5, cy + 4.4]], P.m);
  a.ellipse(cx, cy - 0.5, 5.4, 2.6, P.d).ellipse(cx - 0.4, cy - 0.9, 4.8, 2.1, P.m).ellipse(cx - 1.4, cy - 1.5, 2.4, 0.9, P.l);
  if (style === "stripes") { a.rect(cx - 4, cy, 9, 1, "#e8424a"); a.px(cx, cy + 2, "#e8424a"); }
  if (style === "fins") a.px(cx - 5, cy - 3, P.l).px(cx + 5, cy - 3, P.d).px(cx - 4, cy - 2, P.m).px(cx + 4, cy - 2, P.m);
  if (style === "moon") a.px(cx - 1, cy - 1, P.h).px(cx - 2, cy, P.h).px(cx - 1, cy + 1, P.h);
  if (style === "star") sparkle(a, cx, cy - 0.5, P.h);
  if (style === "hex") for (const [x, y] of [[cx - 2, cy - 1], [cx + 2, cy - 1], [cx, cy + 1]]) a.px(x, y, P.x);
  if (style === "spikes") for (const x of [cx - 5, cx - 2, cx + 2, cx + 5]) a.px(x, cy - 3, P.h);
  if (style === "saw") for (let x = cx - 5; x <= cx + 5; x += 2) a.px(x, cy - 2 - (x % 4 === 0 ? 1 : 0), P.x);
  if (style === "flame") { a.px(cx - 1, cy - 1, FIRE_CORE).px(cx + 1, cy - 1, FIRE_HOT).px(cx, cy - 2, FIRE_HOT); }
  if (style === "hole") a.ellipse(cx, cy - 0.5, 1.6, 0.9, "#1c1636");
  if (style === "coil") { a.px(cx - 2, cy, P.x).px(cx - 1, cy + 1, P.x).px(cx, cy + 2, P.x).px(cx + 1, cy + 1, P.x).px(cx + 2, cy, P.x); }
  a.rect(cx - 1, cy - 4, 2, 2, P.d).px(cx - 1, cy - 4, P.l);
  a.line(cx + 1, cy - 4, 13, 2, CORD).line(cx + 1, cy - 3, 13, 3, CORD_SHADE).circle(13, 2.5, 1.5, CORD);
  cutCircle(a, 13, 2.5, 0.8);
}

// ------------------------------------------------------------------ boomerang
const BOOMERANG_LOOKS = {
  hazelwing: {}, ferrite_chakram: {ring: true}, duskrang: {stripe: "#c49cf0"}, cometrang: {sparks: true}, waxrang: {hex: true}, icewing: {vanes: true}, cog_chakram: {ring: true, cogs: true},
  warden_chakram: {ring: true, glow: FIRE_CORE}, voidwing: {vanes: true, hole: true},
};

/** Command. A chakram: a thick ring with teeth (or cog teeth) around it. */
function drawChakram(a, ctx, look) {
  const {P} = ctx;
  a.circle(8, 8, 6.6, P.d).circle(7.2, 7.2, 5.9, P.l).circle(7.8, 7.8, 5.4, P.m);
  cutCircle(a, 8, 8, 3.3);
  for (const [x, y] of [[8, 1], [8, 14], [1, 8], [14, 8], [3, 3], [12, 3], [3, 12], [12, 12]]) a.px(x, y, look.cogs ? P.x : P.h);
  if (look.glow) a.px(8, 4, look.glow).px(4, 8, look.glow).px(11, 8, look.glow);
}

/** Command. The boomerang painter: a curved arm pair with the bend at the bottom left, or a chakram ring. */
export function paintBoomerang(a, ctx) {
  const {P} = ctx, look = BOOMERANG_LOOKS[ctx.key] ?? {};
  if (look.ring) { drawChakram(a, ctx, look); return; }
  const points = curve([2, 2], [1, 14], [14, 14], 14);
  points.forEach(([x, y], i) => {
    a.rect(x - 1, y - 1, 3, 3, P.m);
  });
  points.forEach(([x, y]) => a.px(x - 1, y - 1, P.l).px(x + 1, y + 1, P.d).px(x + 1, y, P.d));
  points.forEach(([x, y], i) => { if (look.stripe && i % 4 === 2) a.px(x, y, look.stripe); if (look.hex && i % 3 === 1) a.px(x, y, P.x); });
  if (look.vanes) points.forEach(([x, y], i) => { if (i % 2 === 0) a.px(x + 2, y - 2, P.l).px(x + 3, y - 3, P.h); });
  if (look.sparks) { sparkle(a, 12, 11, P.h); }
  if (look.hole) a.px(4, 10, "#1c1636").px(5, 11, "#1c1636");
  a.px(points[7][0], points[7][1], P.h);
}

// ------------------------------------------------------------------ hook
const HOOK_LOOKS = {
  ferrite_grapple: "claw", silvane_grapple: "claw", warden_hook: "eye", gloom_twinhook: "twin", comet_anchor: "anchor", stinger_hook: "barb", rimeclaw: "talon", cog_grapnel: "cog", ember_chain: "chain", voidtether: "ring",
};
const HOOK_STYLES = ["claw", "eye", "twin", "anchor", "barb", "talon"];

/** Command. A coil of cord in the bottom-left corner (the rope end of every hook). */
function cordCoil(a) {
  for (const [x, y] of [[1, 12], [2, 13], [3, 14], [1, 14], [2, 11], [4, 12]]) a.px(x, y, CORD);
  a.px(3, 13, CORD_SHADE).px(2, 12, CORD_SHADE);
}

/** Command. The hook painter: cord at the grip corner, a shank, and a head by look (claw, eye, twin, anchor, barb, talon, cog, chain, ring). */
export function paintHook(a, ctx) {
  const {P} = ctx, style = HOOK_LOOKS[ctx.key] ?? HOOK_STYLES[pick(ctx, 1, HOOK_STYLES.length)];
  cordCoil(a);
  if (style === "chain") { for (let i = 0; i < 4; i++) a.rect(4 + i * 2, 11 - i * 2, 2, 2, i % 2 ? P.l : P.d).px(4 + i * 2, 11 - i * 2, P.h); }
  else beam(a, {u0: 4, u1: 11.5, lo: -1, hi: 0, tone: laneTone(P)});
  const hub = [11, 4];
  const prong = (c, to, tone = P.l) => path(a, curve(hub, c, to, 5), tone);
  if (style === "claw" || style === "cog" || style === "chain") {
    prong([14, 5], [14, 9]); prong([12, 1], [15, 2]); prong([9, 3], [8, 0]);
    a.rect(10, 4, 3, 3, P.m).px(10, 4, P.h);
    if (style === "cog") cog(a, 9, 8, 2, 6, P);
  } else if (style === "eye") { a.circle(11, 4, 3, P.d).circle(11, 4, 2, P.l).px(11, 4, "#1c1636"); a.px(10, 3, WHITE); prong([15, 5], [14, 9]); }
  else if (style === "twin") { prong([14, 4], [15, 8]); prong([9, 2], [11, 0]); path(a, curve([8, 7], [11, 8], [13, 12], 4), P.m); a.rect(10, 4, 3, 3, P.m); }
  else if (style === "anchor") { a.rect(10, 2, 3, 3, P.m); a.line(9, 6, 14, 6, P.l).line(8, 5, 8, 8, P.l).line(15, 5, 15, 8, P.l); path(a, curve([8, 9], [12, 12], [15, 9], 5), P.m); a.px(11, 1, P.h); }
  else if (style === "barb") { a.poly([[10, 6], [15, 0], [13, 7]], P.l); a.poly([[10, 6], [15, 0], [11, 3]], P.m); a.px(14, 6, P.x).px(9, 3, P.x); }
  else if (style === "talon") { prong([15, 3], [14, 8]); prong([11, 0], [15, 1]); prong([8, 4], [7, 8], P.m); a.rect(10, 4, 3, 3, P.l); }
  else if (style === "ring") { a.circle(12, 3.5, 3.4, P.m); cutCircle(a, 12, 3.5, 1.9); a.px(10, 2, P.h); }
}

// ------------------------------------------------------------------ thrown weapons
const THROWN_LOOKS = {
  flint_knives: "knife", ferrite_javelins: "javelin", duskstars: "star", comet_javelins: "javelin", stinger_darts: "dart", icicle_darts: "dart", sawstars: "saw", magma_knives: "knife", void_shards: "shard",
};
const THROWN_STYLES = ["knife", "javelin", "star", "dart", "saw", "shard"];
const THROWN_SPOTS = [[1, 8], [3, 12], [6, 15]];  // start of each of the three pieces (bottom left end)

/** Command. A thin diagonal rod from (x, y) of `len` px with a `head` colour for the last `headLen` px and a grip colour for the first 2. */
function rod(a, x, y, len, headLen, head, handle, headLight) {
  for (let i = 0; i < len; i++) {
    const inHead = i >= len - headLen;
    a.px(x + i, y - i, inHead ? head : handle);
    if (inHead) a.px(x + i, y - i - 1, headLight).px(x + i + 1, y - i, head);
  }
}

/** Command. A throwing star centred (cx, cy): four points around a hub. */
function starAt(a, cx, cy, r, P) {
  a.poly([[cx, cy - r], [cx + 1, cy - 1], [cx + r, cy], [cx + 1, cy + 1], [cx, cy + r], [cx - 1, cy + 1], [cx - r, cy], [cx - 1, cy - 1]], P.m);
  a.line(cx, cy - r + 1, cx, cy, P.l).line(cx - r + 1, cy, cx, cy, P.l);
  a.px(cx, cy, P.x);
}

/** Command. The thrown-weapon painter: three pieces fanned across the icon (knives, javelins, darts, stars, shards). */
export function paintThrown(a, ctx) {
  const {P} = ctx, style = THROWN_LOOKS[ctx.key] ?? THROWN_STYLES[pick(ctx, 1, THROWN_STYLES.length)];
  if (style === "star" || style === "saw") { starAt(a, 5, 10, 4, P); starAt(a, 11, 5, 4, shade(P.m, -0.1) === P.m ? P : P); if (style === "saw") a.px(5, 10, P.h).px(11, 5, P.h); return; }
  if (style === "shard") {
    for (const [x, y, s] of [[3, 13, 6], [8, 14, 8], [12, 11, 6]]) { a.poly([[x, y], [x + 2, y - s], [x + 3, y - 1]], P.m); a.poly([[x, y], [x + 2, y - s], [x + 1, y - 2]], P.l); a.px(x + 2, y - s + 2, P.h); }
    return;
  }
  const spec = {knife: [8, 5, P.m], javelin: [13, 3, P.m], dart: [8, 3, P.l]}[style];
  THROWN_SPOTS.forEach(([x, y], i) => {
    const off = i * 2, len = spec[0];
    rod(a, x + off - 1, y - off + 1, len, spec[1], spec[2], i % 2 ? GRIP_BROWN[0] : GRIP_BROWN[2], P.l);
  });
}

// ------------------------------------------------------------------ arrows and bullets
const ARROW_LOOKS = {
  wood_arrow: {head: "wood"}, ferrite_arrow: {head: "leaf"}, flame_arrow: {head: "leaf", flame: true}, frost_arrow: {head: "crystal"}, gloom_arrow: {head: "leaf", glow: "#c49cf0"},
  comet_arrow: {head: "star"}, hive_arrow: {head: "barb"}, rime_arrow: {head: "crystal", glow: WHITE}, cog_arrow: {head: "cog"}, ember_arrow: {head: "leaf", flame: true}, void_arrow: {head: "leaf", edge: WHITE},
};

/** Command. The arrow painter: a long diagonal shaft, fletching at the bottom left and a head by look. */
export function paintArrow(a, ctx) {
  const {P} = ctx, look = ARROW_LOOKS[ctx.key] ?? {head: "leaf"};
  beam(a, {u0: 1.2, u1: 17, lo: 0, hi: 0, tone: () => GRIP_BROWN[2]});
  beam(a, {u0: 1.2, u1: 5.5, lo: -2, hi: 2, tone: (k, lo, hi, u) => ((k + Math.round(u)) % 2 ? P.l : P.m)});
  beam(a, {u0: 1.2, u1: 5.5, lo: 0, hi: 0, tone: () => GRIP_BROWN[2]});
  const headTone = look.head === "wood" ? iconPalette(GRIP_BROWN) : P;
  if (look.head === "star") sparkle(a, ...pixelAt(17.4, 0), P.h);
  else if (look.head === "cog") cog(a, ...pixelAt(17.4, 0), 2, 6, P);
  else if (look.head === "crystal") beam(a, {u0: 15.5, u1: TIP_U, lo: u => -Math.min(1, taper(1, TIP_U, 1.8)(u)), hi: u => Math.min(1, taper(1, TIP_U, 1.8)(u)), tone: (k, lo, hi) => (k === hi ? P.h : k === lo ? P.d : P.l)});
  else if (look.head === "barb") { beam(a, {u0: 15, u1: TIP_U, lo: u => -taper(1, TIP_U, 2)(u), hi: u => taper(2, TIP_U, 2)(u), tone: laneTone(P)}); a.px(...pixelAt(15, 2), P.x).px(...pixelAt(15, -2), P.x); }
  else beam(a, {u0: 15, u1: TIP_U, lo: u => -taper(1, TIP_U, 2.2)(u), hi: u => taper(1, TIP_U, 2.2)(u), tone: laneTone(headTone)});
  if (look.flame) flame(a, ...pixelAt(15.5, 4), 5, 2, flameColors(FIRE_HOT), 0);
  if (look.glow) { a.px(...pixelAt(10, 2), look.glow); a.px(...pixelAt(6, -2), look.glow); }
  if (look.edge) a.px(...pixelAt(17, 1), look.edge);
}

const BULLET_LOOKS = {
  flint_pellet: {ball: true, rough: true}, ferrite_shot: {ball: true}, gloom_shot: {ball: true, glow: "#c49cf0"}, comet_round: {sym: "star"}, blast_round: {tip: "#e8424a", flame: true},
  honey_round: {drip: "#ffd23a"}, rime_round: {tip: "#d0f6ff"}, cog_round: {sym: "gear"}, ember_round: {tip: FIRE_HOT, flame: true}, void_round: {tip: "#1c1636", glow: WHITE},
};

/** Command. A cartridge standing upright: brass casing below, a rounded tip in the item colour above. */
function cartridge(a, ctx, x, y, look) {
  const {P} = ctx, tipC = look.tip ?? P.m;
  a.rect(x, y + 4, 4, 7, BRASS.m).rect(x, y + 4, 1, 7, BRASS.l).rect(x + 3, y + 4, 1, 7, BRASS.d).rect(x, y + 10, 4, 1, BRASS.x);
  a.rect(x + 1, y + 10, 2, 1, BRASS.h);
  a.rect(x, y + 1, 4, 3, tipC).rect(x + 1, y, 2, 1, tipC).rect(x, y + 1, 1, 3, P.l).rect(x + 3, y + 1, 1, 3, P.d).px(x + 1, y + 1, P.h);
  a.rect(x, y + 3, 4, 1, P.x);
  if (look.drip) a.px(x + 1, y + 5, look.drip).px(x + 1, y + 6, look.drip).px(x + 2, y + 5, look.drip);
}

/** Command. The bullet painter: a pile of three balls (pellets, shot) or two cartridges with coloured tips. */
export function paintBullet(a, ctx) {
  const {P} = ctx, look = BULLET_LOOKS[ctx.key] ?? {tip: undefined};
  if (look.ball) {
    orbBall(a, 5, 11, 3.4, P); orbBall(a, 11, 11, 3.4, P); orbBall(a, 8, 5.5, 3.6, P);
    if (look.rough) for (const [x, y] of [[4, 11], [11, 10], [8, 5]]) a.px(x, y, P.x);
    if (look.glow) a.px(8, 8, look.glow);
    return;
  }
  cartridge(a, ctx, 3, 2, look);
  cartridge(a, ctx, 9, 3, look);
  if (look.sym) drawSymbol(a, look.sym, 6, 6, P.h);
  if (look.flame) a.px(4, 1, FIRE_CORE).px(10, 2, FIRE_CORE);
  if (look.glow) a.px(5, 1, look.glow).px(11, 2, look.glow);
}

// ------------------------------------------------------------------ bombs
const BOMB_LOOKS = {
  bomb: "round", sticky_bomb: "blob", dynamite: "sticks", comet_bomb: "star", honey_bomb: "jar", frost_bomb: "ice", ember_bomb: "cracked", void_bomb: "void", sapper_charges: "charges",
};
const BOMB_STYLES = ["round", "star", "ice", "cracked"];

/** Command. A fuse from (x, y) up-right with a spark at its end. */
function fuse(a, x, y, len) {
  for (let i = 0; i < len; i++) a.px(x + i, y - i + (i % 2 ? 0 : 0), i % 2 ? "#e8dcb4" : "#b8a878");
  sparkle(a, x + len, y - len, FIRE_HOT, FUSE_SPARK);
}

/** Command. The bomb painter: a round body with a fuse, a jar of honey, a bundle of sticks, a satchel of charges. */
export function paintBomb(a, ctx) {
  const {P} = ctx, style = BOMB_LOOKS[ctx.key] ?? BOMB_STYLES[pick(ctx, 1, BOMB_STYLES.length)];
  if (style === "sticks" || style === "charges") {
    const red = style === "sticks" ? P : iconPalette(["#4a4a5a", "#2a2a36", "#7a7a90"]);
    for (const x of [3, 6, 9]) { plate(a, x, 5, 3, 9, red); a.rect(x, 5, 3, 1, P.h); }
    a.rect(2, 8, 11, 2, GRIP.m).rect(2, 8, 11, 1, GRIP.l);
    fuse(a, 8, 5, 5);
    if (style === "charges") for (const x of [4, 7, 10]) a.px(x, 12, FIRE_HOT);
    return;
  }
  if (style === "jar") {
    a.rect(4, 5, 8, 9, "#e8e2d0").rect(5, 6, 6, 7, P.m).rect(5, 6, 1, 7, P.l).rect(10, 6, 1, 7, P.d).rect(5, 3, 6, 2, GRIP.m);
    a.px(7, 14, P.m).px(8, 15, P.m); a.px(9, 9, P.h);
    fuse(a, 11, 4, 3);
    return;
  }
  orbBall(a, 7, 9, 5.2, P);
  a.rect(5, 3, 4, 2, P.x).px(5, 3, P.d);
  if (style === "blob") { a.px(11, 13, P.m).px(11, 14, P.m).px(3, 13, P.l); }
  if (style === "star") sparkle(a, 7, 9, P.h);
  if (style === "ice") { a.px(3, 6, P.h).px(11, 7, P.h).px(7, 14, P.h).px(2, 10, P.l); }
  if (style === "cracked") { path(a, [[5, 7], [7, 9], [6, 12]], FIRE_CORE); a.px(9, 8, FIRE_HOT).px(8, 11, FIRE_HOT); }
  if (style === "void") { a.circle(7, 9, 2, "#1c1636"); a.px(6, 8, WHITE); a.rect(2, 9, 11, 1, P.h); }
  fuse(a, 8, 3, 4);
}

export const THROW_PAINTERS = {spinner: paintSpinner, boomerang: paintBoomerang, hook: paintHook, thrown: paintThrown, arrow: paintArrow, bullet: paintBullet, bomb: paintBomb};
