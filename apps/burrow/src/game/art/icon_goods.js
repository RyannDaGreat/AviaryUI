/**
 * Icon painters for consumable and container goods: `potion`, `flask`, `food`, `bag`, `idol`, `crown`, `coin`, `key`, `torch`, `scroll`.
 * Potions share four bottle shapes and tell items apart by an emblem on the belly; food and idols are drawn per item key.
 */
import {plate, orbBall, cutCircle, sparkle, pick, WHITE, GRIP, shade} from "./icon_kit.js";
import {drawSymbol} from "./icon_symbols.js";
import {flame, flameColors} from "./obj_kit.js";

const GLASS = "#dcefff", GLASS_SHADE = "#9ab8d0", CORK = "#b07a48", CORK_SHADE = "#8a5a32", STEAM = "#ffffffa0";
const FIRE_CORE = "#ffd070", FIRE_HOT = "#ff7a3a", PLATE = ["#e8e2d0", "#b8b098", "#fffaf0"], BREAD = ["#d9a45a", "#9a6a2a", "#f0c880"];

// ------------------------------------------------------------------ potions
const POTION_SYMBOLS = {
  lesser_heal: "heart", heal_potion: "heart", greater_heal: "heart", super_heal: "heart", lesser_mana: "star", mana_potion: "star", greater_mana: "star", super_mana: "star",
  regen_potion: "plus", swift_potion: "wing", ironskin_potion: "shield", mining_potion: "pick", spelunker_potion: "gem", night_vision_potion: "eye", archery_potion: "arrow",
  magic_power_potion: "bolt", battle_potion: "sword", featherfall_potion: "feather", gills_potion: "wave", heartreach_potion: "ring", lifeforce_potion: "plus", shine_potion: "sun",
  hunter_potion: "eye", endurance_potion: "anvil", thornskin_potion: "leaf", clarity_potion: "drop", builder_potion: "anvil", leaping_potion: "arrow", frostward_potion: "snow",
  purity_potion: "drop", lavaproof_potion: "flame", rage_potion: "skull", tidewalk_potion: "ring", skyfuel_potion: "wing", wrath_potion: "flame", recall_potion: "spiral",
};
const BOTTLES = ["round", "tall", "flask", "square"];
const LIQUID_TOP = 6;  // row where the liquid surface sits in every bottle

/** Command. A bottle body: glass rim, pale glass above the liquid and liquid below it. `inside(x, y)` says whether a pixel is inside the bottle. */
function fillBottle(a, P, inside, rim) {
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    if (!inside(x, y)) continue;
    const edge = !inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y + 1) || !inside(x, y - 1);
    a.px(x, y, edge ? (x < 8 ? rim : P.d) : y < LIQUID_TOP ? GLASS : y === LIQUID_TOP ? P.l : x < 6 ? P.l : x > 10 ? P.d : P.m);
  }
}

/** Command. The potion painter: a bottle (round, tall, flask, square) with a cork, liquid in the palette colour and an emblem. */
export function paintPotion(a, ctx) {
  const {P} = ctx, shape = BOTTLES[pick(ctx, 2, BOTTLES.length)];
  const sym = POTION_SYMBOLS[ctx.key] ?? Object.keys({heart: 0, star: 0, drop: 0, bolt: 0})[pick(ctx, 1, 4)];
  const inside = {
    round: (x, y) => (x - 7.5) ** 2 + (y - 10) ** 2 <= 20 || (x >= 6 && x <= 9 && y >= 3 && y <= 6),
    tall: (x, y) => (x >= 4 && x <= 11 && y >= 5 && y <= 14) || (x >= 6 && x <= 9 && y >= 3 && y <= 5),
    flask: (x, y) => (y >= 6 && y <= 14 && Math.abs(x - 7.5) <= (y - 5) * 0.55) || (x >= 6 && x <= 9 && y >= 3 && y <= 6),
    square: (x, y) => (x >= 3 && x <= 12 && y >= 5 && y <= 14) || (x >= 6 && x <= 9 && y >= 3 && y <= 5),
  }[shape];
  fillBottle(a, P, inside, P.l);
  a.rect(6, 1, 4, 3, CORK).rect(6, 1, 4, 1, shade(CORK, 0.3)).rect(6, 3, 4, 1, CORK_SHADE);
  a.px(5, 8, WHITE);
  drawSymbol(a, sym, 5, 8, P.h);
}

/** Command. The flask painter: an empty glass bottle with a cork and a glint. */
export function paintFlask(a, ctx) {
  const {P} = ctx;
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const inside = (x - 7.5) ** 2 + (y - 10) ** 2 <= 20 || (x >= 6 && x <= 9 && y >= 3 && y <= 6);
    if (inside) a.px(x, y, P.l);
  }
  a.ellipse(7.5, 10, 3.6, 3.6, "#d8f8ffc0").rect(6, 1, 4, 3, CORK).rect(6, 3, 4, 1, CORK_SHADE);
  a.px(5, 8, WHITE).px(5, 9, WHITE).px(9, 12, P.d);
}

// ------------------------------------------------------------------ food
/** Command. A serving plate under the food: a flat ellipse. */
function servingPlate(a, y = 12) { a.ellipse(8, y, 7, 2.2, PLATE[1]).ellipse(8, y - 0.4, 6.6, 1.8, PLATE[0]); }

/** Command. A bowl: a trapezoid body with a rim and `fill` colours for the contents surface. */
function bowl(a, fill, rimColor = "#b8b098") {
  a.poly([[1, 8], [15, 8], [12, 14], [4, 14]], "#d8d0b8").poly([[1, 8], [8, 8], [6, 14], [4, 14]], PLATE[0]).poly([[15, 8], [11, 8], [10, 14], [12, 14]], rimColor);
  a.ellipse(8, 8, 7, 2.4, rimColor).ellipse(8, 8, 6, 1.8, fill[0]).ellipse(7, 7.6, 3, 0.8, fill[1]);
}

const FOOD_PAINTERS = {
  roast_acorns(a) { servingPlate(a); for (const x of [4, 8, 12]) { a.ellipse(x, 9, 2.2, 2.6, "#a8602a").ellipse(x - 0.4, 8.6, 1.4, 1.8, "#d8903a").rect(x - 2, 6, 4, 2, "#6a4222").px(x, 5, "#6a4222"); } },
  sunpetal_tea(a) { a.rect(3, 6, 8, 7, "#f0e8d0").rect(3, 6, 1, 7, "#fffaf0").rect(10, 6, 1, 7, "#b8b098").rect(4, 7, 6, 2, "#f2b84a"); a.circle(13, 9, 2, "#f0e8d0"); cutCircle(a, 13, 9, 1); a.ellipse(7, 3, 1.4, 1.4, "#ffd23a"); a.px(7, 3, "#c85a1a"); a.px(6, 5, STEAM); },
  roast_haunch(a) { a.ellipse(7, 7, 5, 4.4, "#a8602a").ellipse(6.4, 6.4, 3.6, 3, "#d8903a").rect(10, 9, 4, 2, "#e8e2d0").circle(14, 10, 1.4, "#fffaf0").px(5, 5, "#ffd070"); a.line(3, 9, 8, 11, "#7a4a22"); },
  shell_chowder(a) { bowl(a, ["#f0e0b0", "#fff4d0"]); a.poly([[5, 4], [8, 1], [11, 4]], "#f4d0c8").px(8, 3, "#d89a8a").px(6, 4, "#d89a8a"); },
  bogcap_skewers(a) { a.line(2, 14, 14, 2, "#8a5a32"); for (const [x, y] of [[5, 11], [8, 8], [11, 5]]) { a.ellipse(x, y - 1, 2.4, 1.6, "#a8d84a").rect(x - 1, y, 2, 2, "#e8e0c0").px(x - 1, y - 2, "#d6f08a"); } },
  glowcap_soup(a) { bowl(a, ["#5fd4ff", "#b8f0ff"]); a.px(4, 7, WHITE).px(11, 8, "#b8f0ff"); },
  ray_steak(a) { servingPlate(a); a.ellipse(8, 8, 6, 3.4, "#e8a88a").ellipse(7, 7.4, 4.6, 2.2, "#ffd8c0"); a.line(3, 8, 13, 8, "#a8603a"); a.px(5, 6, "#a8603a").px(10, 6, "#a8603a"); },
  frostbell_sorbet(a) { a.poly([[4, 8], [12, 8], [10, 14], [6, 14]], GLASS).rect(4, 8, 8, 1, GLASS_SHADE); a.circle(6.5, 6, 2.6, "#9ee8ff").circle(10, 6, 2.6, "#d8f8ff").circle(8, 3.6, 2.4, "#74b5d6"); a.px(5, 5, WHITE).px(9, 2, WHITE); },
  moonbloom_cake(a) { servingPlate(a); a.rect(2, 6, 12, 6, "#f0e0c0").rect(2, 6, 12, 2, "#fffaf0").rect(2, 10, 12, 2, "#c8a070"); a.rect(2, 8, 12, 1, "#c8d8ff"); sparkle(a, 8, 4, "#c8d8ff"); },
  ember_stew(a) { bowl(a, ["#c8441a", "#ff9a3a"]); a.px(4, 7, FIRE_CORE).px(10, 8, FIRE_CORE); a.px(6, 4, STEAM).px(9, 3, STEAM).px(8, 5, STEAM); },
  honeyed_loaf(a) { a.ellipse(8, 10, 7, 4.2, BREAD[1]).ellipse(7.6, 9.4, 6.4, 3.6, BREAD[0]).ellipse(6.4, 8.4, 3.6, 1.4, BREAD[2]); for (const x of [4, 7, 10]) a.line(x, 8, x + 2, 11, BREAD[1]); a.rect(10, 7, 3, 3, "#ffd23a").px(12, 10, "#ffd23a").px(12, 11, "#ffd23a"); },
  hearty_feast(a) { servingPlate(a, 13); a.ellipse(8, 9, 5.4, 3.6, "#a8602a").ellipse(7.6, 8.4, 4.4, 2.8, "#d8903a"); a.circle(3, 10, 1.8, "#e8424a").circle(13, 10, 1.8, "#a8d84a").circle(8, 4.6, 1.8, "#f2cf4a"); a.px(7, 8, "#ffd070"); },
  ray_fillet(a) { a.poly([[1, 9], [6, 4], [14, 6], [15, 10], [8, 12]], "#e8a88a").poly([[1, 9], [6, 4], [10, 5], [6, 9]], "#ffd8c0"); a.line(3, 9, 13, 8, "#a8603a"); a.px(11, 6, "#a8603a"); },
  hare_haunch(a) { a.ellipse(7, 7, 5, 4.2, "#c8604a").ellipse(6.4, 6.4, 3.6, 2.8, "#e89a8a").rect(10, 9, 4, 2, "#e8e2d0").circle(14, 10, 1.4, "#fffaf0"); a.px(5, 5, "#fff0e0"); },
};

/** Command. The food painter: one drawn dish per item (a bowl, a drumstick, a loaf, a cake...). Items with no dish get a plate with a round roast. */
export function paintFood(a, ctx) {
  const paint = FOOD_PAINTERS[ctx.key];
  if (paint) { paint(a, ctx.P); return; }
  servingPlate(a);
  orbBall(a, 8, 8, 4.6, ctx.P);
}

// ------------------------------------------------------------------ bags
const BAG_LOOKS = {
  bag_vigil: {sym: "eye", tie: "#ffd23a"}, bag_tunnelmaw: {sym: "fang", tie: "#b8947a"}, bag_amberwing: {sym: "wing", tie: "#e9b13c"}, bag_rimeheart: {sym: "snow", tie: "#9ee8ff"},
  bag_gearwright: {sym: "gear", tie: "#e6b25c"}, bag_pyrrhos: {sym: "flame", tie: "#ff7a3a"}, bag_sovereign: {sym: "crown", tie: "#e8e0ff"},
};

/** Command. The treasure bag painter: a tied sack with a boss emblem and a tie in the boss colour. */
export function paintBag(a, ctx) {
  const {P} = ctx, look = BAG_LOOKS[ctx.key] ?? {sym: "star", tie: P.h};
  a.ellipse(8, 10.4, 6.4, 5, P.d).ellipse(7.6, 10, 5.8, 4.5, P.m).ellipse(6, 8, 3, 2, P.l);
  a.poly([[5, 6], [6, 2], [10, 2], [11, 6]], P.m).poly([[5, 6], [6, 2], [8, 2], [7, 6]], P.l);
  a.rect(5, 5, 6, 2, look.tie).px(5, 5, WHITE);
  a.poly([[5, 2], [8, 0], [11, 2]], P.m);
  drawSymbol(a, look.sym, 5, 8, look.tie);
}

// ------------------------------------------------------------------ idols and crowns
const IDOL_LOOKS = {
  lantern_lure: {sym: "eye", glow: "#fff08a"}, rumbling_lure: {sym: "wave", glow: null}, royal_jelly_lure: {sym: "hex", glow: "#ffd860"}, frostheart_idol: {sym: "snow", glow: "#d0f6ff"},
  cogwork_beacon: {sym: "gear", glow: "#f6d18c"}, warden_brand: {sym: "flame", glow: FIRE_CORE}, sovereign_idol: {sym: "crown", glow: "#ffffff"},
};

/** Command. The idol painter: a small statue on a base with a boss emblem on its chest and a glow in the head. */
export function paintIdol(a, ctx) {
  const {P} = ctx, look = IDOL_LOOKS[ctx.key] ?? {sym: "star", glow: P.h};
  plate(a, 3, 12, 10, 3, P);
  plate(a, 4, 6, 8, 6, P);
  orbBall(a, 8, 4, 3.2, P);
  a.px(7, 3, look.glow ?? P.x).px(9, 3, look.glow ?? P.x);
  drawSymbol(a, look.sym, 5.5 | 0, 7, P.x);
  a.rect(2, 7, 2, 4, P.d).rect(12, 7, 2, 4, P.d);
  if (look.glow) { a.px(8, 0, look.glow); }
}

/** Command. The crown painter: a band with five points and gems. */
export function paintCrown(a, ctx) {
  const {P} = ctx;
  a.rect(2, 9, 12, 5, P.m).rect(2, 9, 12, 1, P.l).rect(2, 13, 12, 1, P.d);
  for (const x of [2, 5, 8, 11]) a.poly([[x, 9], [x + 1, 3], [x + 3, 9]], P.m).poly([[x, 9], [x + 1, 3], [x + 1, 9]], P.l);
  for (const x of [3, 7, 11]) a.px(x, 11, x === 7 ? FIRE_CORE : P.h);
  for (const x of [3, 6, 9, 12]) a.px(x, 2, P.h);
}

// ------------------------------------------------------------------ small things used by buffs and kit
/** Command. The coin painter: a shaded disc with a rim and a mark. */
export function paintCoin(a, ctx) {
  const {P} = ctx;
  orbBall(a, 8, 8, 6, P); a.ellipse(8, 8, 4.2, 4.2, P.d).ellipse(8, 8, 3.6, 3.6, P.m); a.rect(7, 5, 2, 6, P.h);
}

/** Command. The key painter: a ring bow, a shaft and two teeth, diagonal up-right. */
export function paintKey(a, ctx) {
  const {P} = ctx;
  a.circle(11, 4.5, 3.6, P.d).circle(11, 4.5, 2.6, P.m); cutCircle(a, 11, 4.5, 1.2);
  a.line(9, 7, 2, 14, P.m).line(8, 7, 1, 14, P.d).line(9, 6, 3, 12, P.l);
  a.rect(3, 12, 2, 2, P.m).rect(5, 10, 2, 2, P.m);
}

/** Command. The torch painter: a wooden stick with a flame, in the palette colours. */
export function paintTorch(a, ctx) {
  const {P} = ctx;
  a.rect(7, 7, 2, 8, GRIP.m).rect(7, 7, 1, 8, GRIP.l).rect(8, 7, 1, 8, GRIP.d);
  flame(a, 8, 0, 8, 2.6, flameColors(P.m), 1);
}

const SCROLL_LOOKS = {cloth: "folded", dust_shroud: "sheet", witch_veil: "veil", warlock_rune: "rune", gremlin_banner: "banner"};

/** Command. The scroll painter: folded cloth, a hanging sheet, a wispy veil, a rune scroll or a banner on a pole, by item. */
export function paintScroll(a, ctx) {
  const {P} = ctx, style = SCROLL_LOOKS[ctx.key] ?? "rune";
  if (style === "folded") { for (const [y, t] of [[3, P.l], [6, P.m], [9, P.d]]) a.rect(2, y, 12, 3, t).rect(2, y + 2, 12, 1, P.x); return; }
  if (style === "sheet") { a.poly([[2, 2], [14, 2], [13, 14], [10, 12], [8, 15], [5, 12], [3, 14]], P.m).poly([[2, 2], [8, 2], [8, 15], [5, 12], [3, 14]], P.l); a.px(5, 5, P.x).px(10, 5, P.x); return; }
  if (style === "veil") { a.poly([[3, 1], [13, 1], [15, 14], [11, 11], [8, 15], [5, 11], [1, 14]], P.m).poly([[3, 1], [8, 1], [8, 15], [5, 11], [1, 14]], P.l); sparkle(a, 8, 6, P.h); return; }
  if (style === "banner") { a.rect(2, 1, 1, 14, GRIP.m); a.poly([[3, 2], [14, 2], [12, 7], [14, 12], [3, 12]], P.m).poly([[3, 2], [8, 2], [8, 12], [3, 12]], P.l); drawSymbol(a, "gear", 6, 4, P.x); return; }
  a.rect(3, 3, 10, 10, "#e8dcb4").rect(3, 3, 10, 1, "#fff4d0").rect(3, 12, 10, 1, "#b8a878");
  a.rect(2, 2, 12, 2, GRIP.m).rect(2, 12, 12, 2, GRIP.m);
  drawSymbol(a, "flame", 5.5 | 0, 5, P.m);
}

export const GOODS_PAINTERS = {potion: paintPotion, flask: paintFlask, food: paintFood, bag: paintBag, idol: paintIdol, crown: paintCrown, coin: paintCoin, key: paintKey, torch: paintTorch, scroll: paintScroll};
