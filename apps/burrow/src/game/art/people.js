/**
 * Town people: small penguin, owl and critter bodies with a hat, clothes and a held tool each, so every NPC reads at a glance.
 * One painter `person(a, P, box, pose, look)` for all ten; `PEOPLE` holds each NPC's look. Drawn facing right on a 22 x 30 canvas (hit box 14 x 26).
 */
import {ball, slab, eye, limb, spike, sparks} from "./shapes.js";

const WALK_FEET = 2;  // px a foot swings when walking
const FEET = "#f0a040", BEAK = "#f0a040", CLOTH_WHITE = "#f4f6fa", INK = "#2a2230";

/** Pure function. Foot offset for foot `k` (0 or 1) on a walk frame. @example footSwing(0, 1) // 2 */
const footSwing = (k, i) => (((i + k * 2) % 4) < 2 ? WALK_FEET : -WALK_FEET);

/** Command. Feet under the body: two small orange pads, swinging when walking. */
function feet(a, cx, floor, pose, colour = FEET) {
  for (const k of [0, 1]) a.rect(cx - 4 + k * 5 + (pose.name === "walk" ? footSwing(k, pose.i) : 0), floor - 2, 4, 2, colour);
}

/** Command. Penguin body: dark back, white belly, flippers, round head with an orange beak. Returns head geometry. */
function penguin(a, P, cx, floor, bob, look) {
  ball(a, cx, floor - 9 + bob, 6.5, 8.5, P);
  a.ellipse(cx + 1.5, floor - 8 + bob, 4, 6.5, look.belly ?? CLOTH_WHITE);
  const hy = floor - 19 + bob;
  ball(a, cx + 0.5, hy, 5.2, 5, P);
  a.ellipse(cx + 2, hy + 1, 3, 3, look.belly ?? CLOTH_WHITE);
  a.poly([[cx + 5, hy], [cx + 9, hy + 1], [cx + 5, hy + 3]], BEAK);
  eye(a, cx + 2, hy - 1, 2, P);
  return {hx: cx + 0.5, hy, hr: 5, shY: floor - 15 + bob, armX: cx - 6, front: cx + 6};
}

/** Command. Owl body: round, feathered chest, ear tufts, big eyes and a short beak. */
function owl(a, P, cx, floor, bob, look) {
  ball(a, cx, floor - 10 + bob, 6.5, 8, P);
  a.ellipse(cx + 1, floor - 9 + bob, 4, 5.5, P.l);
  for (let y = floor - 13; y < floor - 4; y += 3) for (let x = cx - 1; x <= cx + 4; x += 3) a.px(x + (y % 2), y + bob, P.m);
  const hy = floor - 19 + bob;
  ball(a, cx + 0.5, hy, 5.5, 4.6, P);
  spike(a, cx - 5, hy - 2, cx - 2, hy - 3, cx - 6, hy - 8, P.d); spike(a, cx + 2, hy - 3, cx + 5, hy - 2, cx + 6, hy - 8, P.m);
  a.circle(cx - 1, hy, 2.2, "#ffffff").circle(cx + 3, hy, 2.2, "#ffffff").px(cx, hy, P.pupil).px(cx + 4, hy, P.pupil).px(cx, hy - 1, P.pupil).px(cx + 4, hy - 1, P.pupil);
  a.poly([[cx + 1, hy + 1], [cx + 3, hy + 1], [cx + 2, hy + 4]], BEAK);
  return {hx: cx + 0.5, hy, hr: 5, shY: floor - 15 + bob, armX: cx - 6, front: cx + 6};
}

/** Command. Critter body: a round furry animal with a pointed snout, small ears and a tail. */
function critter(a, P, cx, floor, bob, look) {
  a.line(cx - 6, floor - 5 + bob, cx - 10, floor - 9 + bob, P.d).line(cx - 6, floor - 4 + bob, cx - 10, floor - 8 + bob, P.d);
  ball(a, cx, floor - 9 + bob, 6, 8, P);
  a.ellipse(cx + 1.5, floor - 8 + bob, 3.6, 6, look.belly ?? P.l);
  const hy = floor - 19 + bob;
  ball(a, cx + 0.5, hy, 5, 4.6, P);
  a.circle(cx - 3, hy - 4, 1.8, P.d).circle(cx + 3, hy - 4, 1.8, P.m);
  ball(a, cx + 5, hy + 1.5, 2.4, 1.8, { ...P, m: P.l });
  a.px(cx + 7, hy + 1, INK);
  eye(a, cx + 2, hy - 1, 2, P);
  return {hx: cx + 0.5, hy, hr: 5, shY: floor - 15 + bob, armX: cx - 6, front: cx + 6};
}

const BODIES = {penguin, owl, critter};

/** The ten town people. c = [main, highlight, accent]; belly tints the front of the body. */
export const PEOPLE = {
  tinker: {species: "penguin", c: ["#3a5a8a", "#7a9ad0", "#e8c070"], hat: "goggles", wear: "belt", held: "wrench"},
  herbalist: {species: "critter", c: ["#8a6a4a", "#c8a878", "#5aa84a"], belly: "#e8d0a8", hat: "leaf", wear: "satchel", held: "basket"},
  smith: {species: "penguin", c: ["#4a4a5a", "#8a8a9a", "#d04a3a"], hat: "bandana", wear: "apron", accent: "#8a5a30", held: "hammer"},
  nurse: {species: "penguin", c: ["#e8a0b0", "#ffd0dc", "#e04a5a"], hat: "nurse", wear: "coat", held: "none"},
  trader: {species: "critter", c: ["#4a8a6a", "#8ac8a0", "#e8c070"], belly: "#d8e8d0", hat: "cap", wear: "pack", held: "pouch"},
  wanderer: {species: "owl", c: ["#8a6a4a", "#d8b888", "#e8c070"], hat: "travel", wear: "cloak", accent: "#5a7a8a", held: "staff"},
  gunner: {species: "penguin", c: ["#6a3a2a", "#b08a6a", "#ffd84a"], hat: "visor", wear: "bandolier", held: "gun"},
  wizard: {species: "owl", c: ["#6a5ab0", "#c8b8f0", "#ffe890"], hat: "wizard", wear: "robe", accent: "#5a3a9a", held: "staffGlow"},
  mechanic: {species: "critter", c: ["#6a6a78", "#a8a8b8", "#f2c04a"], belly: "#c8c8d0", hat: "hardhat", wear: "overalls", held: "wrench"},
  brewer: {species: "penguin", c: ["#8a4a2a", "#d0804a", "#e8a040"], hat: "toque", wear: "apron", accent: "#c8803a", held: "flask"},
};

/** Hat painters, keyed by look.hat: (canvas, palette, head {hx, hy, hr}). */
const HATS = {
  goggles(a, P, h) { a.rect(h.hx - 5, h.hy - 4, 11, 1, "#6a4a2a"); for (const dx of [-3, 1]) { a.circle(h.hx + dx + 1, h.hy - 5, 2.2, "#8a6a3a").circle(h.hx + dx + 1, h.hy - 5, 1.3, "#9ae8ff"); } },
  leaf(a, P, h) { a.poly([[h.hx - 7, h.hy - 3], [h.hx + 7, h.hy - 3], [h.hx + 1, h.hy - 9]], "#5aa84a"); a.line(h.hx - 6, h.hy - 3, h.hx + 1, h.hy - 8, "#9ad87a"); a.rect(h.hx - 7, h.hy - 3, 14, 1, "#3a7a34"); },
  bandana(a, P, h) { a.rect(h.hx - 5, h.hy - 4, 11, 2, "#d04a3a"); a.rect(h.hx - 6, h.hy - 3, 2, 3, "#a83428"); a.px(h.hx + 1, h.hy - 4, "#f08a7a"); },
  nurse(a, P, h) { a.rect(h.hx - 5, h.hy - 7, 11, 5, CLOTH_WHITE); a.rect(h.hx - 6, h.hy - 3, 13, 1, "#c8d0dc"); a.rect(h.hx, h.hy - 7, 1, 4, "#e04a5a").rect(h.hx - 1, h.hy - 6, 3, 1, "#e04a5a"); },
  cap(a, P, h) { a.rect(h.hx - 5, h.hy - 6, 11, 3, "#4a6a4a"); a.rect(h.hx + 3, h.hy - 3, 5, 1, "#2e4a2e"); a.rect(h.hx - 5, h.hy - 4, 11, 1, "#e8c070"); },
  travel(a, P, h) { a.ellipse(h.hx + 0.5, h.hy - 4, 8, 1.6, "#7a5a34"); a.rect(h.hx - 4, h.hy - 8, 9, 5, "#946c40"); a.rect(h.hx - 4, h.hy - 5, 9, 1, "#5a4024"); a.line(h.hx + 3, h.hy - 8, h.hx + 6, h.hy - 11, "#e8c070"); },
  visor(a, P, h) { a.rect(h.hx - 5, h.hy - 7, 11, 4, "#3a4a6a"); a.rect(h.hx + 3, h.hy - 3, 6, 1, "#26324a"); a.px(h.hx, h.hy - 6, "#ffd84a").px(h.hx + 1, h.hy - 5, "#ffd84a"); },
  wizard(a, P, h) { a.poly([[h.hx - 6, h.hy - 3], [h.hx + 7, h.hy - 3], [h.hx + 1, h.hy - 13]], "#5a3a9a"); a.ellipse(h.hx + 0.5, h.hy - 3, 8, 1.6, "#43297a"); sparks(a, [[h.hx, h.hy - 7]], "#ffe890"); },
  hardhat(a, P, h) { a.ellipse(h.hx, h.hy - 4, 6, 3.4, "#f2c04a"); a.rect(h.hx - 7, h.hy - 3, 15, 2, "#d8a030"); a.rect(h.hx - 1, h.hy - 7, 3, 4, "#ffe890"); a.circle(h.hx + 2, h.hy - 1, 2.2, "#4a6a8a").circle(h.hx + 2, h.hy - 1, 1.2, "#9ad8ff"); },
  toque(a, P, h) { a.rect(h.hx - 4, h.hy - 8, 9, 6, CLOTH_WHITE); ball(a, h.hx, h.hy - 9, 5, 3, { ...P, m: CLOTH_WHITE, d: "#c8d0dc", l: "#ffffff" }); a.rect(h.hx - 4, h.hy - 3, 9, 1, "#e8a040"); },
};

/** Clothing painters, keyed by look.wear: (canvas, palette, head geometry, centre x, floor y, accent colour). */
const WEAR = {
  belt(a, P, h, cx, floor) { a.rect(cx - 5, floor - 11, 11, 2, "#6a4a2a"); a.rect(cx + 1, floor - 11, 3, 3, "#e8c070"); a.rect(cx - 5, floor - 9, 2, 3, "#8a8a98"); },
  satchel(a, P, h, cx, floor) { a.line(cx - 5, h.shY, cx + 4, floor - 8, "#6a4a2a"); slab(a, cx - 8, floor - 11, 5, 5, { ...P, m: "#8a6a3a", d: "#5a4024", l: "#b08a52" }); },
  apron(a, P, h, cx, floor, accent) { a.rect(cx - 3, h.shY + 2, 8, floor - h.shY - 5, accent); a.rect(cx - 3, h.shY + 2, 8, 1, shadeC(accent)); a.px(cx, h.shY + 6, "#ffffff"); },
  coat(a, P, h, cx, floor) { a.rect(cx - 5, h.shY + 2, 11, floor - h.shY - 5, CLOTH_WHITE); a.rect(cx - 5, floor - 6, 11, 1, "#c8d0dc"); a.rect(cx + 1, h.shY + 4, 3, 1, "#e04a5a").rect(cx + 2, h.shY + 3, 1, 3, "#e04a5a"); },
  pack(a, P, h, cx, floor) { slab(a, cx - 10, h.shY + 1, 6, 10, { ...P, m: "#4a7a5a", d: "#2e5238", l: "#6aa07a" }); a.rect(cx - 9, h.shY + 5, 4, 1, "#e8c070"); },
  cloak(a, P, h, cx, floor, accent) { a.poly([[cx - 6, h.shY], [cx - 9, floor - 3], [cx + 1, floor - 3], [cx + 1, h.shY]], accent); a.rect(cx - 5, h.shY, 11, 2, shadeC(accent)); },
  bandolier(a, P, h, cx, floor) { a.line(cx - 5, h.shY + 1, cx + 5, floor - 8, "#6a4a2a"); a.line(cx - 5, h.shY + 2, cx + 5, floor - 7, "#6a4a2a"); for (const k of [0, 3, 6]) a.rect(cx - 4 + k, h.shY + 3 + k, 2, 2, "#e8c070"); },
  overalls(a, P, h, cx, floor) { a.rect(cx - 4, h.shY + 3, 9, floor - h.shY - 6, "#3a5a8a"); a.rect(cx - 4, h.shY + 1, 2, 3, "#3a5a8a").rect(cx + 3, h.shY + 1, 2, 3, "#3a5a8a"); a.px(cx - 3, h.shY + 3, "#e8c070").px(cx + 4, h.shY + 3, "#e8c070"); },
  robe(a, P, h, cx, floor, accent) { a.poly([[cx - 6, h.shY + 1], [cx + 6, h.shY + 1], [cx + 7, floor - 3], [cx - 7, floor - 3]], accent); a.rect(cx - 7, floor - 5, 15, 1, "#ffe890"); a.px(cx, h.shY + 4, "#ffe890"); },
};

/** Pure function. A darker copy of a "#rrggbb" colour (drop each channel by a quarter). @example shadeC("#c0c0c0") // "#909090" */
function shadeC(c) {
  const v = n => Math.round(parseInt(c.slice(n, n + 2), 16) * 0.75).toString(16).padStart(2, "0");
  return `#${v(1)}${v(3)}${v(5)}`;
}

/** Tool painters, keyed by look.held: (canvas, hand x, hand y, accent colour). */
const HELD = {
  wrench(a, hx, hy) { a.line(hx, hy, hx + 2, hy - 8, "#8a8a98").line(hx + 1, hy, hx + 3, hy - 8, "#a8a8b8"); a.circle(hx + 3, hy - 9, 2, "#c0c0d0"); },
  basket(a, hx, hy) { slab(a, hx - 1, hy - 3, 6, 5, {m: "#b08a52", d: "#7a5a30", l: "#d8b070", a: "#d8b070"}); a.rect(hx, hy - 6, 1, 3, "#5aa84a").rect(hx + 2, hy - 7, 1, 4, "#e8607a").rect(hx + 4, hy - 6, 1, 3, "#ffe890"); },
  hammer(a, hx, hy) { a.line(hx, hy, hx + 1, hy - 8, "#7a5a30"); slab(a, hx - 2, hy - 11, 7, 4, {m: "#8a8a98", d: "#5a5a68", l: "#b8b8c8", a: "#b8b8c8"}); },
  flask(a, hx, hy) { ball(a, hx + 2, hy - 2, 3.4, 3.4, {m: "#d0602a", d: "#8a3a18", l: "#ffa060", a: "#ffa060"}); a.rect(hx + 1, hy - 8, 2, 3, "#c0d0e0"); a.rect(hx + 1, hy - 9, 2, 1, "#8a5a30"); },
  staff(a, hx, hy, accent) { a.line(hx + 2, hy + 4, hx + 2, hy - 14, "#7a5a30"); a.circle(hx + 2, hy - 15, 2.2, accent).px(hx + 1, hy - 16, "#ffffff"); },
  gun(a, hx, hy) { a.rect(hx - 1, hy - 3, 9, 2, "#5a5a68").rect(hx - 1, hy - 1, 3, 3, "#7a5a30").rect(hx + 4, hy - 4, 2, 1, "#8a8a98"); a.px(hx + 8, hy - 3, "#ffd84a"); },
  staffGlow(a, hx, hy, accent) { a.line(hx + 2, hy + 4, hx + 2, hy - 14, "#6a5a4a"); ball(a, hx + 2, hy - 15, 2.6, 2.6, {m: accent, d: "#6a3a9a", l: "#ffffff", a: accent}); },
  satchelBag(a, hx, hy) { a.rect(hx, hy - 2, 5, 4, "#8a6a3a"); },
  pouch(a, hx, hy) { ball(a, hx + 2, hy - 1, 3, 3, {m: "#e8c070", d: "#a88838", l: "#fff0a0", a: "#fff0a0"}); a.rect(hx + 1, hy - 5, 2, 2, "#6a4a2a"); },
  none() {},
};

/** Command. One flipper hanging at the back and one at the front holding the tool; the tool is drawn at the front hand. */
function arms(a, P, h, pose, look, accent) {
  const sway = pose.name === "walk" ? footSwing(0, pose.i) : 0;
  limb(a, h.armX, h.shY, -sway, h.shY + 8, P.d, 2);
  const hx = h.front + 1 + (sway > 0 ? 1 : 0), hy = h.shY + 8;
  limb(a, h.front - 1, h.shY, 1, hy - 1, P.m, 2);
  (HELD[look.held] ?? HELD.none)(a, hx, hy, accent);
}

/**
 * Command. Paint one person frame: body of the look's species, clothes, front flipper with its tool, hat.
 * Look: {species: penguin | owl | critter, c: [main, light, accent], belly?, hat, wear, held, accent}.
 */
export function person(a, P, box, pose, look) {
  const cx = box.x + box.w / 2, floor = box.y + box.h, walk = pose.name === "walk", bob = walk ? pose.i % 2 : pose.odd ? 1 : 0;
  feet(a, cx, floor, pose, look.species === "critter" ? "#c08a5a" : FEET);
  const h = BODIES[look.species](a, P, cx, floor, bob, look);
  if (look.wear) WEAR[look.wear](a, P, h, cx, floor, look.accent);
  arms(a, P, h, pose, look, look.accent);
  HATS[look.hat](a, P, h);
}
