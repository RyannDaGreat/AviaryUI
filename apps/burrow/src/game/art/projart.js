/**
 * Projectile sprites. Every projectile key gets `proj:<key>` (its own colours and shape, sized to its hit box) and every `art` key gets `proj:<art>`
 * (the first projectile that uses it), plus `proj:hook_head` (10 x 10). All point RIGHT; the scene rotates them. Sprites are at most 24 x 24.
 * The painters run lazily when a key is first drawn. Boss projectile keys that bosses.js paints itself are skipped.
 */
import {PixelArt, shade} from "./pixel.js";
import {PROJECTILES} from "../data/projectiles.js";
import {BOSS_SPRITES} from "./bosses.js";
import {iconPalette, orbBall, cutCircle, sparkle, WHITE, GRIP} from "./icon_kit.js";

import {flame, flameColors, cog} from "./obj_kit.js";
import {curve, path} from "./obj_kit.js";

const MAX_SIZE = 24;  // the largest sprite edge allowed by the contract
const MIN_SIZE = 5;
const PAD = 2;  // sprite margin around the hit box (outline plus a glow pixel)
const FIRE_CORE = "#ffd070", FIRE_HOT = "#ff7a3a", VOID_CORE = "#1c1636", BRASS = iconPalette(["#d8b04a", "#8a6a22", "#f6e08a"]);
const HOOK_SIZE = 10;
const FIRE_KEYS = /fire|ember|flame|magma|cinder|warlock/;
const GLOB_KEYS = /acid|sunsap|honey|spore/;
const ARROW_LOOKS = {arrow_flame: "fire", arrow_ember: "fire", arrow_frost: "crystal", arrow_rime: "crystal", arrow_comet: "star", arrow_cog: "round", arrow_hive: "barb", stinger_p: "barb", stinger: "barb", dart_stinger: "barb", arrow_void: "dark"};

/** Pure function. Clamp a size to the sprite limits. @example spriteSize(40) // 24 */
const spriteSize = n => Math.max(MIN_SIZE, Math.min(MAX_SIZE, Math.round(n)));

/** Pure function. Sprite [length, thickness] of an elongated projectile: its longer hit box side along the flight, the shorter across. @example elongated({w: 10, h: 4}) // [12, 6] */
const elongated = def => [spriteSize(Math.max(def.w, def.h) + PAD), spriteSize(Math.min(def.w, def.h) + PAD + 1)];

/** Pure function. Sprite edge of a round projectile. @example roundSize({w: 8, h: 8}) // 10 */
const roundSize = def => spriteSize(Math.max(def.w, def.h) + PAD);

/** Command. Finish a sprite: outline in the dark tone and return it. */
const finish = (a, P) => a.outline(P.o);

// ------------------------------------------------------------------ arrows, darts, javelins
/** Query (draws). An arrow pointing right: fletching, shaft, head by look (leaf, fire, crystal, star, round, barb, dark). */
function paintArrow(def, key) {
  const P = iconPalette(def.c), [len, thick] = elongated(def), a = new PixelArt(len, thick), mid = Math.floor(thick / 2), look = ARROW_LOOKS[key] ?? "leaf";
  const headLen = Math.max(3, Math.round(len * 0.3)), neck = len - headLen - 1;
  a.rect(1, mid, neck, 1, GRIP.l);
  a.rect(1, mid - 1, 3, 3, P.l).px(1, mid, GRIP.l).px(2, mid, P.m).rect(0, mid - 1, 1, 3, P.d);
  if (look === "fire") { flame(a, len - 3, 0, thick, Math.max(1, thick / 2 - 0.5), flameColors(FIRE_HOT), 0); a.rect(neck, mid, 2, 1, P.m); }
  else if (look === "round") orbBall(a, len - 3, mid, Math.max(2, thick / 2 - 0.5), BRASS);
  else if (look === "star") sparkle(a, len - 3, mid, P.h);
  else {
    const tone = look === "dark" ? iconPalette(["#2c2244", "#150f26", "#8a70b8"]) : P;
    a.poly([[neck, 0], [len - 1, mid + 0.5], [neck, thick]], tone.m).poly([[neck, 0], [len - 1, mid + 0.5], [neck, mid]], tone.l);
    if (look === "barb") a.px(neck - 1, 0, P.d).px(neck - 1, thick - 1, P.d);
    if (look === "crystal") a.px(neck + 1, mid, WHITE);
  }
  return finish(a, P);
}

/** Query (draws). A bullet pointing right: a rounded slug with a bright tip and a short shadow tail. */
function paintBullet(def) {
  const P = iconPalette(def.c), s = roundSize(def), a = new PixelArt(s + 2, s);
  a.ellipse(s * 0.45 + 1, s / 2, s / 2, s / 2 - 0.5, P.d).ellipse(s * 0.45 + 0.6, s / 2 - 0.4, s / 2 - 1, s / 2 - 1.2, P.m).px(Math.round(s * 0.3), 1, P.h);
  a.rect(0, Math.floor(s / 2) - 1, 2, 2, P.d);
  return finish(a, P);
}

/** Query (draws). A thrown knife pointing right: handle, guard, blade with a lit edge. */
function paintKnife(def) {
  const P = iconPalette(def.c), [len, thick] = elongated(def), a = new PixelArt(len, thick), mid = Math.floor(thick / 2);
  a.rect(0, mid, 4, 1, GRIP.m).rect(0, mid, 4, 1, GRIP.l).px(0, mid, GRIP.d);
  a.rect(4, 0, 1, thick, P.d);
  a.poly([[5, mid - 2], [len - 1, mid + 0.5], [5, mid + 2]], P.m).rect(5, mid - 1, len - 8, 1, P.l);
  return finish(a, P);
}

// ------------------------------------------------------------------ stars and shards
/** Query (draws). A four-point throwing star, or a saw star with teeth when the key says so. */
function paintStar(def, key) {
  const P = iconPalette(def.c), s = roundSize(def), a = new PixelArt(s, s), c = s / 2, r = c - 1;
  if (/comet|fall|rain/.test(key)) {
    for (let i = 1; i < 6; i++) a.ellipse(c - i * 1.5, c, Math.max(0.6, r * 0.5 - i * 0.4), Math.max(0.6, r * 0.5 - i * 0.4), i % 2 ? P.d : shade(P.m, -0.2));
    a.poly(Array.from({length: 10}, (_, i) => [c + 1 + Math.cos(i * Math.PI / 5) * (i % 2 ? r * 0.45 : r * 0.9), c + Math.sin(i * Math.PI / 5) * (i % 2 ? r * 0.45 : r * 0.9)]), P.m);
    a.px(Math.round(c + 1), Math.round(c), WHITE);
    return finish(a, P);
  }
  const points = /cog/.test(key) ? 8 : /gloom/.test(key) ? 4 : 5;
  a.poly(Array.from({length: points * 2}, (_, i) => { const t = -Math.PI / 2 + (i * Math.PI) / points, rr = i % 2 ? r * 0.42 : r; return [c + Math.cos(t) * rr, c + Math.sin(t) * rr]; }), P.m);
  a.poly(Array.from({length: points * 2}, (_, i) => { const t = -Math.PI / 2 + (i * Math.PI) / points, rr = i % 2 ? r * 0.42 : r; return [c + Math.cos(t) * rr * 0.9 - 0.4, c + Math.sin(t) * rr * 0.9 - 0.4]; }).slice(0, points + 1), P.l);
  a.px(Math.round(c), Math.round(c), P.x);
  return finish(a, P);
}

/** Query (draws). A crystal shard pointing right: a long diamond with a lit upper half and a bright core line. */
function paintShard(def) {
  const P = iconPalette(def.c), [len, thick] = elongated(def), a = new PixelArt(len, thick), mid = thick / 2;
  a.poly([[0, mid], [len * 0.3, 0], [len - 0.5, mid], [len * 0.3, thick]], P.m).poly([[0, mid], [len * 0.3, 0], [len - 0.5, mid]], P.l);
  a.rect(2, Math.floor(mid), len - 4, 1, P.h);
  return finish(a, P);
}

// ------------------------------------------------------------------ bombs and rockets
/** Query (draws). A bomb: round body, a fuse and a spark; dynamite is a stick, a rocket has a cone, fins and a flame. */
function paintBomb(def, key) {
  const P = iconPalette(def.c);
  if (key === "rocket") {
    const a = new PixelArt(14, 8);
    a.rect(3, 2, 7, 4, P.m).rect(3, 2, 7, 1, P.l).rect(3, 5, 7, 1, P.d).poly([[10, 2], [13, 4], [10, 6]], P.l).poly([[3, 2], [1, 0], [5, 2]], P.d).poly([[3, 6], [1, 8], [5, 6]], P.d);
    a.px(0, 3, FIRE_HOT).px(0, 4, FIRE_CORE).px(1, 3, FIRE_CORE);
    return finish(a, P);
  }
  if (key === "bomb_dynamite") {
    const [len, thick] = elongated(def), a = new PixelArt(len, thick), mid = Math.floor(thick / 2);
    a.rect(0, 1, len - 4, thick - 2, P.m).rect(0, 1, len - 4, 1, P.l).rect(0, thick - 2, len - 4, 1, P.d);
    a.rect(len - 4, mid, 3, 1, "#e8dcb4"); sparkle(a, len - 2, mid, FIRE_HOT, FIRE_CORE);
    return finish(a, P);
  }
  const s = roundSize(def), a = new PixelArt(s + 3, s + 1), r = s / 2 - 0.4;
  orbBall(a, r + 0.6, s / 2 + 0.6, r, P);
  a.px(s + 1, 2, "#e8dcb4").px(s, 3, "#e8dcb4"); sparkle(a, s + 1, 1, FIRE_HOT, FIRE_CORE);
  return finish(a, P);
}

// ------------------------------------------------------------------ orbs and everything round or blobby
/** Query (draws). A fire blob: a teardrop pointing right with a tail of flame behind it. */
function paintFlameBlob(def) {
  const P = iconPalette(def.c), s = roundSize(def), a = new PixelArt(s + 4, s), r = s / 2 - 0.6;
  const colors = flameColors(P.m);
  a.ellipse(s * 0.65 + 3, s / 2, r, r, colors[0]);
  a.poly([[2, s / 2], [s * 0.65 + 3, s / 2 - r], [s * 0.65 + 3, s / 2 + r]], colors[0]);
  a.ellipse(s * 0.65 + 3, s / 2, r * 0.62, r * 0.62, colors[1]).ellipse(s * 0.7 + 3, s / 2, r * 0.3, r * 0.3, colors[2]);
  a.poly([[2, s / 2], [s * 0.65 + 2, s / 2 - r * 0.6], [s * 0.65 + 2, s / 2 + r * 0.6]], colors[1]);
  return finish(a, P);
}

/** Query (draws). A glob (acid, honey, sunsap, spore): a rounded blob with a lit top, a drip and a highlight. */
function paintGlob(def) {
  const P = iconPalette(def.c), s = roundSize(def), a = new PixelArt(s + 2, s), r = s / 2 - 0.6;
  a.ellipse(s / 2 + 1.6, s / 2, r, r, P.d).ellipse(s / 2 + 1.2, s / 2 - 0.3, r - 0.9, r - 1, P.m).poly([[1, s / 2], [s / 2, s / 2 - 1.5], [s / 2, s / 2 + 1.5]], P.m);
  a.px(Math.round(s * 0.45), Math.round(s * 0.3), P.h).px(Math.round(s * 0.45) + 1, Math.round(s * 0.3), P.l);
  return finish(a, P);
}

/** Query (draws). A void orb: a dark core ringed in the palette, with a bright centre. */
function paintVoidOrb(def) {
  const P = iconPalette(def.c), s = roundSize(def), a = new PixelArt(s, s), c = s / 2;
  a.circle(c, c, c - 0.5, P.d).circle(c, c, c - 1.5, VOID_CORE).circle(c, c, Math.max(1, c * 0.45), P.l).circle(c - 0.4, c - 0.4, Math.max(0.6, c * 0.2), WHITE);
  return finish(a, P);
}

/** Query (draws). A swarm bee: striped body, wings, a stinger. */
function paintBee(def) {
  const P = iconPalette(def.c), a = new PixelArt(10, 8);
  a.ellipse(5, 4.5, 3.4, 2.4, P.m).rect(4, 2, 1, 5, "#2a2018").rect(6, 3, 1, 4, "#2a2018").ellipse(8, 4.5, 1.4, 1.4, P.d).px(9, 4, WHITE);
  a.ellipse(4, 1.5, 2, 1.2, "#ffffffb0").px(0, 5, P.d);
  return finish(a, P);
}

/** Query (draws). A gust: three curved wind strokes. */
function paintGust(def) {
  const P = iconPalette(def.c), s = roundSize(def), a = new PixelArt(s, s);
  for (let i = 0; i < 3; i++) path(a, curve([1, 3 + i * 4], [s * 0.6, 2 + i * 4], [s - 2, 4 + i * 3.5], 4), i % 2 ? P.m : WHITE);
  return finish(a, P);
}

/** Query (draws). A glowing orb: a dark rim, a lit body, a bright heart and a glint. */
function paintGlowOrb(def, key) {
  const P = iconPalette(def.c), s = roundSize(def), a = new PixelArt(s, s), c = s / 2, r = c - 0.5;
  a.circle(c, c, r, P.d).circle(c - 0.3, c - 0.3, r - 1, P.m).circle(c - 0.8, c - 0.8, Math.max(0.8, r - 2), P.l).circle(c - 0.8, c - 0.8, Math.max(0.5, r - 3.4), WHITE);
  if (/frost|ice/.test(key)) sparkle(a, Math.round(c), Math.round(c), P.h);
  if (/spore/.test(key)) for (const [x, y] of [[c - 2, c + 1], [c + 1, c - 2], [c + 2, c + 2]]) a.px(Math.round(x), Math.round(y), P.d);
  return finish(a, P);
}

/** Query (draws). A pool: a low glossy ellipse with bubbles (acid pool, sunsap puddle). */
function paintPool(def) {
  const P = iconPalette(def.c), w = spriteSize(def.w), h = Math.max(6, Math.min(10, Math.round(def.h) - 2)), a = new PixelArt(w, h);
  a.ellipse(w / 2, h - h * 0.4, w / 2 - 0.5, h * 0.4, P.d).ellipse(w / 2, h - h * 0.45, w / 2 - 1.5, h * 0.32, P.m).ellipse(w * 0.4, h - h * 0.55, w * 0.22, h * 0.12, P.l);
  a.circle(w * 0.7, h - h * 0.8, 1.2, P.l).px(Math.round(w * 0.7), Math.round(h - h * 0.9), P.h);
  return finish(a, P);
}

/** Query (draws). A wall of force or flame that moves along the ground: a crescent front facing right, as tall as the sprite limit allows. */
function paintWave(def, key) {
  const P = iconPalette(def.c), w = spriteSize(def.w), h = spriteSize(def.h), a = new PixelArt(w, h);
  if (/fire|magma/.test(key)) { for (let i = 0; i < 3; i++) flame(a, 3 + i * ((w - 6) / 2), 1 + (i % 2) * 3, h - 1 - (i % 2) * 3, Math.max(2, w / 6), flameColors(P.m), i - 1); return finish(a, P); }
  a.poly([[0, h - 1], [w * 0.4, h * 0.4], [w * 0.7, 0], [w - 1, h * 0.3], [w * 0.8, h * 0.6], [w * 0.6, h - 1]], P.d);
  a.poly([[1, h - 1], [w * 0.4, h * 0.45], [w * 0.7, 1], [w * 0.8, h * 0.4], [w * 0.5, h * 0.7], [w * 0.4, h - 1]], P.m);
  a.poly([[2, h - 1], [w * 0.4, h * 0.5], [w * 0.7, 2], [w * 0.55, h * 0.5]], P.l);
  return finish(a, P);
}

/** Query (draws). A sword pointing right, as long as the sprite limit allows (judgement swords, slash waves use the wave painter). */
function paintSword(def, key) {
  if (def.behavior === "wave") return paintWave(def, key);
  const P = iconPalette(def.c), [len, thick] = elongated(def), a = new PixelArt(len, Math.max(thick, 8)), mid = Math.floor(a.h / 2);
  a.rect(0, mid, 3, 1, GRIP.m).rect(3, mid - 3, 2, 7, P.d);
  a.poly([[5, mid - 1.5], [len - 1, mid + 0.5], [5, mid + 2.5]], P.m).poly([[5, mid - 1.5], [len - 1, mid + 0.5], [5, mid + 0.5]], P.l);
  if (/judgement/.test(key)) { a.px(8, mid, FIRE_CORE).px(12, mid, FIRE_HOT).px(16, mid, FIRE_CORE); }
  return finish(a, P);
}

/** Query (draws). A spinning top seen from above: a disc with blades and a hub (the sprite rotates in flight). */
function paintSpinner(def) {
  const P = iconPalette(def.c), s = roundSize(def), a = new PixelArt(s, s), c = s / 2;
  a.circle(c, c, c - 0.5, P.d).circle(c, c, c - 1.5, P.m);
  for (let i = 0; i < 4; i++) { const t = (i * Math.PI) / 2; a.line(Math.round(c), Math.round(c), Math.round(c + Math.cos(t) * (c - 1)), Math.round(c + Math.sin(t) * (c - 1)), P.x); }
  a.circle(c - 1, c - 1, Math.max(1, c * 0.35), P.l).circle(c, c, 1, P.h);
  return finish(a, P);
}

/** Query (draws). A boomerang: an arc, or a ring with teeth for the chakram keys. */
function paintBoomerang(def, key) {
  const P = iconPalette(def.c), s = roundSize(def), a = new PixelArt(s, s);
  if (/chakram/.test(key)) {
    a.circle(s / 2, s / 2, s / 2 - 0.5, P.d).circle(s / 2 - 0.3, s / 2 - 0.3, s / 2 - 1.2, P.m); cutCircle(a, s / 2, s / 2, s * 0.22);
    for (let i = 0; i < 8; i++) { const t = (i * Math.PI) / 4; a.px(Math.round(s / 2 + Math.cos(t) * (s / 2 - 1.2)), Math.round(s / 2 + Math.sin(t) * (s / 2 - 1.2)), P.h); }
    return finish(a, P);
  }
  const pts = curve([2, 1], [1, s - 2], [s - 2, s - 2], 12);
  pts.forEach(([x, y]) => a.rect(x - 1, y - 1, 3, 3, P.m));
  pts.forEach(([x, y]) => a.px(x - 1, y - 1, P.l).px(x + 1, y + 1, P.d));
  return finish(a, P);
}

/** Query (draws). A saw blade: a big toothed disc with a hub hole. */
function paintGear(def) {
  const P = iconPalette(def.c), s = roundSize(def), a = new PixelArt(s, s), c = s / 2;
  cog(a, c, c, Math.round(c - 2), 12, P);
  a.circle(c, c, 1.6, P.x);
  return finish(a, P);
}

/** Query (draws). A grappling hook head pointing right: a hub with three curved prongs. */
function paintHook(def) {
  const P = iconPalette(def.c), a = new PixelArt(HOOK_SIZE, HOOK_SIZE);
  a.rect(1, 4, 4, 2, P.d).rect(3, 3, 3, 4, P.m).px(3, 3, P.l);
  path(a, curve([5, 4], [8, 3], [9, 1], 3), P.l); path(a, curve([5, 5], [9, 5], [9, 5], 2), P.m); path(a, curve([5, 6], [8, 7], [9, 9], 3), P.d);
  return finish(a, P);
}

const PAINTERS = {arrow: paintArrow, bullet: paintBullet, thrown: paintKnife, star: paintStar, shard: paintShard, bomb: paintBomb, sword: paintSword, spinner: paintSpinner, boomerang: paintBoomerang, gear: paintGear, hook: paintHook};

/** Pure function. Which painter draws a projectile: by art key, with the orb art split by what the projectile is. @example painterFor({art: "arrow", behavior: "normal"}, "arrow").name // "paintArrow" */
function painterFor(def, key) {
  if (def.art !== "orb") return PAINTERS[def.art];
  if (def.behavior === "lingering") return paintPool;
  if (def.behavior === "wave") return paintWave;
  if (key === "bee_swarm") return paintBee;
  if (key === "gale_gust") return paintGust;
  if (/void|hollow/.test(key)) return paintVoidOrb;
  if (FIRE_KEYS.test(key)) return paintFlameBlob;
  if (GLOB_KEYS.test(key) && !/spore/.test(key)) return paintGlob;
  return paintGlowOrb;
}

/**
 * Query (draws a new image). The sprite of one projectile definition.
 *
 * @param {string} key projectile key in PROJECTILES
 * @returns {PixelArt} right-pointing, at most 24 x 24
 */
export function projectileArt(key) {
  const def = PROJECTILES[key];
  if (!def) throw new Error(`projectileArt: unknown projectile "${key}"`);
  const painter = painterFor(def, key);
  if (!painter) throw new Error(`projectileArt: no painter for art "${def.art}" (projectile ${key})`);
  return painter(def, key);
}

/** Query (draws). The grappling hook head sprite, 10 x 10 pointing right. */
export const hookHeadArt = () => paintHook({c: ["#aab2c0", "#6a7080", "#dde3ee"]});

/** Command. Register the projectile painters on a sprite atlas: `proj:<key>` for each projectile (skipping keys bosses.js paints), `proj:<art>` for each art key, `proj:hook_head`. */
export function registerProjectileSprites(atlas) {
  const firstByArt = {};
  for (const [key, def] of Object.entries(PROJECTILES)) {
    firstByArt[def.art] ??= key;
    if (!(`proj:${key}` in BOSS_SPRITES)) atlas.register(`proj:${key}`, () => projectileArt(key));
  }
  for (const [art, key] of Object.entries(firstByArt)) if (!(art in PROJECTILES) && !(`proj:${art}` in BOSS_SPRITES)) atlas.register(`proj:${art}`, () => projectileArt(key));
  atlas.register("proj:hook_head", hookHeadArt);
}

