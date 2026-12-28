/**
 * Body plans for ground creatures: blob (hoppers), bug (beetles and crabs), quad (four legged), biped (two legged, golems, imps, gremlins), cap (mushroom caster),
 * mimic (geode that opens), fish (swimmer). A plan is `(a, P, box, pose, o)`: canvas, palette, hit box rect, pose descriptor (art/shapes.js `poseInfo`), look options.
 * `box` is where the body sits (feet on its bottom edge); decorations may reach into the canvas margin around it.
 */
import {ball, slab, eye, glowEye, limb, spike, sparks, aura, shade} from "./shapes.js";

const CROUCH_SQUASH = {rx: 1.12, ry: 0.72};  // a crouching hopper is wider and lower
const LEAP_STRETCH = {rx: 0.86, ry: 1.12};  // a leaping hopper is narrower and taller
const BREATH_PIXELS = 1;  // idle bob in px
const LEG_SWING = 2;  // px a walking leg swings
const DAZED_STAR_Y = 3;  // dazed stars float this many px above the head

/** Pure function. Walk offset (px) for leg `k` at pose frame `i` of `n`: opposite legs swing opposite ways. @example stride(0, 1, 4) // 2 */
const stride = (k, i, n) => Math.round(Math.sin(((i / n) + k / 2) * Math.PI * 2) * LEG_SWING);

/** Command. Dazed marks above a head: two sparks. */
function dizzy(a, cx, top, P) { sparks(a, [[cx - 3, top - DAZED_STAR_Y], [cx + 3, top - DAZED_STAR_Y + 1]], P.a); }

/** Command. Blob: a squashy round body with eyes (dewjelly, snow_puff, bog_hopper, sporeling). Options: feat jelly | puff | frog | sprout. */
export function blob(a, P, box, pose, o) {
  const cx = box.x + box.w / 2, floor = box.y + box.h;
  let rx = box.w / 2, ry = box.h / 2;
  if (pose.name === "crouch") { rx *= CROUCH_SQUASH.rx; ry *= CROUCH_SQUASH.ry; }
  if (pose.name === "jump") { rx *= LEAP_STRETCH.rx; ry *= LEAP_STRETCH.ry; }
  if (pose.kind === "cycle" && pose.odd) { rx += 0.5; ry -= BREATH_PIXELS; }
  const cy = floor - ry;
  if (o.feat === "puff") { a.rect(cx - 4, floor - 1, 3, 1, P.d).rect(cx + 2, floor - 1, 3, 1, P.d); }
  if (o.feat === "sprout") aura(a, cx, cy - ry * 0.4, rx + 3, ry + 2, P);
  ball(a, cx, cy, rx, ry, P);
  if (o.feat === "jelly") a.ellipse(cx + 1, cy + ry * 0.25, rx * 0.4, ry * 0.32, P.a).px(cx - rx * 0.4, cy - ry * 0.5, "#ffffff");
  if (o.feat === "puff") { a.rect(cx - 3, cy - ry - 1, 2, 2, P.l).rect(cx + 1, cy - ry - 1, 2, 2, P.l); }
  if (o.feat === "frog") {
    ball(a, cx - 2, cy - ry + 1, 2.4, 2.4, P); ball(a, cx + 3, cy - ry + 1, 2.4, 2.4, P);
    eye(a, cx - 3, cy - ry, 2, P); eye(a, cx + 2, cy - ry, 2, P);
    a.line(cx - 1, cy + 2, cx + rx - 2, cy + 2, P.d).px(cx - rx * 0.4, cy, P.a).px(cx + rx * 0.4, cy + 1, P.a);
  } else if (o.feat === "sprout") {
    a.ellipse(cx, cy - ry + 1, rx * 0.95, ry * 0.5, P.a).px(cx - 2, cy - ry, "#ffffff").px(cx + 2, cy - ry + 1, "#ffffff");
    eye(a, cx + 1, cy - 1, 2, P);
  } else eye(a, cx + Math.round(rx * 0.2), cy - Math.round(ry * 0.3), 2, P);
  if (pose.name === "crouch") a.line(cx + 1, cy + 2, cx + 4, cy + 2, P.d);
}

/** Command. Bug: a domed shell, head and six legs (thistle_bug, sand_skitter, glassback_scarab, shore_crab, hive_guard). Options: feat thistle | scarab | crab | guard | skitter. */
export function bug(a, P, box, pose, o) {
  const cx = box.x + box.w / 2, floor = box.y + box.h, legH = Math.max(2, Math.round(box.h * 0.28));
  const dip = pose.name === "windup" ? 1 : 0, ry = (box.h - legH) / 2 + 1, rx = box.w * 0.4, by = floor - legH - ry + 1 + dip, bx = cx - box.w * 0.08;
  const spread = pose.kind === "dazed" ? 2 : 0, rush = pose.name === "rush";
  for (let k = 0; k < 3; k++) {
    const lx = Math.round(bx - rx * 0.6 + k * rx * 0.6), sw = pose.name === "walk" || pose.name === "rush" ? stride(k, pose.i, pose.n) * (rush ? 2 : 1) : spread * (k - 1);
    limb(a, lx, by + 1, sw - (rush ? 2 : 0), floor - 1, P.d, 1);
    limb(a, lx + 1, by + 1, sw + 1 - (rush ? 2 : 0), floor - 1, P.d, 1);
  }
  if (o.feat === "crab") { claw(a, bx + rx + 1, by - 2 + (pose.odd ? 1 : 0), P); }
  ball(a, bx, by, rx, ry, P);
  const hx = bx + rx - 1, hy = by + 1 + dip, hr = Math.max(2, box.h * 0.22);
  ball(a, hx, hy, hr, hr, P);
  if (o.feat === "thistle") for (let k = -1; k <= 1; k++) spike(a, bx + k * 3 - 1, by - ry + 2, bx + k * 3 + 1, by - ry + 2, bx + k * 3, by - ry - 3, P.a);
  if (o.feat === "scarab") { a.line(bx - rx * 0.6, by - ry * 0.5, bx + rx * 0.3, by - ry * 0.7, P.l).line(bx - rx * 0.5, by, bx + rx * 0.5, by - ry * 0.2, P.a); spike(a, hx, hy - hr + 1, hx + 2, hy - hr + 1, hx + 4, hy - hr - 3, P.a); }
  if (o.feat === "guard") { for (let k = -2; k <= 2; k += 2) a.rect(bx + k * 2, by - ry + 1, 1, ry * 2 - 2, P.a); spike(a, hx - 1, hy - hr + 1, hx + 1, hy - hr + 1, hx, hy - hr - 4, P.l); }
  if (o.feat === "skitter") { a.line(hx + hr, hy, hx + hr + 3, hy - 1 + (pose.odd ? 1 : 0), P.d).line(hx + hr, hy + 1, hx + hr + 3, hy + 2, P.d); }
  if (o.feat === "crab") { a.px(hx, hy - hr - 1, P.d).px(hx + 2, hy - hr - 1, P.d); }
  eye(a, hx, hy - 1, pose.kind === "dazed" ? 1 : 2, P);
  if (pose.kind === "dazed") dizzy(a, bx, by - ry, P);
  if (pose.name === "windup") a.px(hx + hr, hy + 1, P.a);
}

/** Command. A crab claw: a ball with a pincer notch, raised in front. */
function claw(a, x, y, P) { ball(a, x + 1, y, 2.6, 2.2, P); a.px(x + 3, y - 1, P.d); }

/** Command. Quad: a four legged animal in profile (icicle_hare, cave_newt, mirage_hound, moon_howler, ash_hound). Options: feat hare | newt | hound | ember | moon. */
export function quad(a, P, box, pose, o) {
  const cx = box.x + box.w / 2, floor = box.y + box.h, newt = o.feat === "newt";
  const legH = Math.max(2, Math.round(box.h * (newt ? 0.25 : 0.4))), bodyRy = (box.h - legH) * (newt ? 0.55 : 0.45), bodyRx = box.w * (newt ? 0.38 : 0.34);
  const crouch = pose.name === "windup" ? 2 : 0, stretch = pose.name === "rush" ? 2 : 0;
  const by = floor - legH - bodyRy + 1 + crouch, bx = cx - box.w * 0.1 - stretch, tailX = bx - bodyRx;
  const run = pose.name === "walk" || pose.name === "rush";
  for (let k = 0; k < 4; k++) {
    const lx = Math.round(k < 2 ? bx - bodyRx * 0.6 : bx + bodyRx * 0.6), sw = run ? stride(k % 2, pose.i, pose.n) * (pose.name === "rush" ? 2 : 1) : 0, dark = k % 2 === 0 ? P.d : P.m;
    limb(a, lx + (k % 2), by + 2, sw, floor - 1, dark, 1);
    limb(a, lx + (k % 2) + 1, by + 2, sw + 1, floor - 1, dark, 1);
  }
  if (newt) a.poly([[tailX + 1, by - 1], [tailX - 8, floor - 2], [tailX - 8, floor - 1], [tailX + 1, by + bodyRy - 1]], P.m);
  else if (o.feat === "hare") ball(a, tailX, by - 1, 2.4, 2.4, { ...P, m: P.l, l: "#ffffff" });
  else a.line(tailX, by - 2, tailX - 4, by - 5 + (pose.odd ? 1 : 0), P.d).line(tailX, by - 1, tailX - 4, by - 4, P.d);
  ball(a, bx, by, bodyRx, bodyRy, P);
  if (o.feat === "ember") for (let k = -2; k <= 2; k++) a.px(Math.round(bx + k * 3), Math.round(by - 1 + (k % 2)), P.a).px(Math.round(bx + k * 3), Math.round(by + (k % 2)), P.a);
  if (o.feat === "moon") a.circle(bx, by, 2.2, P.a).circle(bx + 1, by - 0.5, 1.8, P.m);
  const hx = bx + bodyRx - 1, hy = by - bodyRy * 0.55 + crouch * 0.5, hr = Math.max(2.5, box.h * 0.26);
  ball(a, hx, hy, hr, hr, P);
  if (!newt) slab(a, hx + hr - 2, hy - 1, 4, 3, P);
  a.px(hx + hr + 2, hy, P.pupil);
  if (o.feat === "hare") { a.ellipse(hx - 1, hy - hr - 3, 1.4, 3.6, P.m).ellipse(hx + 2, hy - hr - 3, 1.4, 3.6, P.d).px(hx - 1, hy - hr - 3, P.a); }
  if (o.feat === "hound" || o.feat === "ember" || o.feat === "moon") { spike(a, hx - 2, hy - hr + 1, hx, hy - hr + 1, hx - 2, hy - hr - 3, P.d); spike(a, hx + 1, hy - hr + 1, hx + 3, hy - hr + 1, hx + 2, hy - hr - 3, P.m); }
  eye(a, hx, hy - 1, pose.kind === "dazed" ? 1 : 2, P);
  if (pose.name === "windup") a.line(hx + hr + 1, hy + 2, hx + hr + 3, hy + 2, "#ffffff");
  if (pose.kind === "dazed") dizzy(a, hx, hy - hr, P);
  if (o.feat === "newt") a.px(bx - 2, by - 1, P.a).px(bx + 2, by - 2, P.a).px(bx, by, P.a);
}

/**
 * Command. Biped: head, torso, arms and legs (hollow_scarecrow, gloamling, cairn_golem, fungal_brute, shard_golem, deep_skulker, gremlins, imps).
 * Options: feat scarecrow | golem | brute | shard | skulker | scrapper | sapper | warlock | gloam | imp; `cast` true draws the raised-arm orb on windup and fire poses.
 */
export function biped(a, P, box, pose, o) {
  const cx = box.x + box.w / 2, floor = box.y + box.h, wide = o.feat === "golem" ? 0.78 : o.feat === "brute" ? 0.72 : 0.56;
  const legH = Math.round(box.h * (o.feat === "warlock" ? 0.18 : 0.3)), headH = Math.round(box.h * (o.feat === "golem" ? 0.22 : o.feat === "brute" ? 0.1 : 0.27));
  const tw = Math.round(box.w * wide), torsoH = box.h - legH - headH, hipY = floor - legH, shY = hipY - torsoH;
  const walk = pose.name === "walk", bob = pose.kind === "cycle" && pose.odd && !walk ? BREATH_PIXELS : 0;
  const lean = o.feat === "brute" ? 2 : o.feat === "skulker" ? 1 : 0;
  const lw = Math.max(2, Math.round(box.w * 0.22));
  if (o.feat !== "warlock") for (let k = 0; k < 2; k++) {
    const sw = walk ? stride(k, pose.i, pose.n) : 0, lx = cx - lw + k * lw - (k ? 0 : 1) + (k ? 1 : 0) + sw;
    slab(a, lx, hipY - 1, lw, legH + 1, k ? P : { ...P, m: P.d, l: P.m });
  }
  if (o.feat === "warlock") a.poly([[cx - tw / 2 - 2, floor - 1], [cx + tw / 2 + 2, floor - 1], [cx + tw / 2, hipY - 2], [cx - tw / 2, hipY - 2]], P.d);
  if (o.feat === "scarecrow") a.rect(cx - 1, hipY - 2, 2, legH + 2, P.d);
  const ty = shY + bob + (pose.name === "windup" ? 1 : 0);
  if (o.feat === "golem") {
    slab(a, cx - tw / 2 + lean, ty, tw, Math.round(torsoH * 0.55), P);
    slab(a, cx - tw / 2 + 2 + lean, ty + Math.round(torsoH * 0.5), tw - 4, Math.round(torsoH * 0.5) + 1, P);
    a.line(cx - 3, ty + 2, cx - 1, ty + 6, P.o).line(cx + 2, ty + 7, cx + 4, ty + 11, P.o);
  } else slab(a, cx - tw / 2 + lean, ty, tw, torsoH + 1, P);
  armsFor(a, P, cx, ty, tw, torsoH, pose, o);
  headFor(a, P, cx + lean, ty, headH, tw, pose, o);
  if (o.feat === "shard") for (const k of [-1, 0, 1]) spike(a, cx + k * 4 - 2, ty + 2, cx + k * 4 + 2, ty + 2, cx + k * 4 - (k ? 0 : 1), ty - 7 + Math.abs(k) * 2, P.l);
  if (o.feat === "skulker") for (let k = 1; k < 4; k++) a.line(cx - 3, ty + k * 3, cx + 3, ty + k * 3, P.l);
  if (o.feat === "sapper") { ball(a, cx - tw / 2 - 1, ty + 5, 4, 4, { ...P, m: "#3a3a46", d: "#22222c", l: "#6a6a7a" }); a.px(cx - tw / 2 - 3, ty, pose.odd ? "#ffd070" : "#ff7a3a"); }
  if (o.feat === "gloam" || o.feat === "warlock") a.poly([[cx - tw / 2 - 2, ty + 2], [cx - tw / 2 - 5, hipY + legH - 1], [cx - 1, hipY + 1]], P.d);
  if (pose.kind === "dazed") dizzy(a, cx, ty - headH, P);
}

/** Command. The two arms of a biped; `cast` poses raise the right arm and add a glowing orb. */
function armsFor(a, P, cx, ty, tw, torsoH, pose, o) {
  const sh = ty + 2, back = cx - tw / 2, front = cx + tw / 2 - 1, walk = pose.name === "walk", swing = walk ? stride(0, pose.i, pose.n) : 0;
  const armLen = o.feat === "golem" ? torsoH : o.feat === "scarecrow" ? 0 : Math.round(torsoH * 0.8);
  if (o.feat === "scarecrow") { a.line(back - 5, sh + 2, front + 5, sh + 2, P.d).line(back - 5, sh + 3, front + 5, sh + 3, P.d); sparks(a, [[back - 5, sh + 2], [front + 5, sh + 2]], P.a); return; }
  const w = o.feat === "golem" ? 4 : o.feat === "brute" ? 3 : 2;
  limb(a, back, sh, -swing, sh + armLen, P.d, w);
  if (o.cast && (pose.name === "windup" || pose.name === "fire")) {
    const reach = pose.name === "fire" ? 6 : 3, up = pose.name === "fire" ? 1 : 5, hx = front + reach, hy = sh - up;
    limb(a, front, sh, reach, -up, P.m, w);
    const r = pose.name === "fire" ? 3 : 2;
    aura(a, hx, hy - 2, r + 2, r + 2, P); a.circle(hx, hy - 2, r, P.a).px(hx, hy - 2, "#ffffff");
    if (pose.name === "fire") sparks(a, [[hx + 4, hy - 3], [hx + 3, hy + 1]], P.a);
  } else limb(a, front, sh, swing, sh + armLen, P.m, w);
}

/** Command. The head of a biped with its feature (hat, horns, hood, cap, ears). */
function headFor(a, P, cx, ty, headH, tw, pose, o) {
  const hr = Math.max(3, headH / 2 + 1), hy = ty - hr + 2, hx = cx + 1;
  if (o.feat === "brute") {
    ball(a, cx, ty - 1, tw / 2 + 1, 5, {...P, m: P.a, d: shade(P.a, -0.35), l: P.l});
    for (const [dx, dy] of [[-4, -3], [1, -4], [4, -1]]) a.rect(cx + dx, ty + dy, 2, 2, "#ffffff");
    glowEye(a, cx + 2, ty + 4, P); return;
  }
  if (o.feat === "golem") { slab(a, cx - 4, ty - headH + 1, 8, headH + 1, P); glowEye(a, cx + 1, ty - headH + 3, P); return; }
  if (o.feat === "scarecrow") {
    ball(a, hx, hy, hr, hr, { ...P, m: "#e8d8a0", d: "#a89868", l: "#fff4c8" });
    a.ellipse(hx, hy - hr + 1, hr + 3, 1.6, P.a); a.poly([[hx - 3, hy - hr + 1], [hx + 3, hy - hr + 1], [hx, hy - hr - 5]], P.a);
    a.px(hx - 1, hy, P.pupil).px(hx + 2, hy, P.pupil).line(hx - 1, hy + 2, hx + 2, hy + 2, P.pupil); return;
  }
  if (o.feat === "skulker") {
    ball(a, hx - 1, hy, hr, hr + 1, P); a.rect(hx - 1, hy - 1, 4, 3, P.pupil); glowEye(a, hx, hy - 1, P); glowEye(a, hx + 2, hy - 1, P); return;
  }
  ball(a, hx, hy, hr, hr, P);
  if (o.feat === "shard") { glowEye(a, hx + 1, hy, P); return; }
  if (o.feat === "scrapper") {
    spike(a, hx - hr, hy, hx - hr, hy - 2, hx - hr - 5, hy - 4, P.d); spike(a, hx + hr, hy, hx + hr, hy - 2, hx + hr + 4, hy - 5, P.m);
    a.rect(hx - 1, hy - 2, 5, 2, "#e8c070").rect(hx, hy - 2, 1, 2, P.pupil).rect(hx + 2, hy - 2, 1, 2, P.pupil); a.line(hx, hy + 2, hx + 3, hy + 2, P.pupil).px(hx + 1, hy + 3, "#ffffff"); return;
  }
  if (o.feat === "sapper") {
    spike(a, hx - hr, hy, hx - hr, hy - 2, hx - hr - 4, hy - 3, P.d); a.rect(hx, hy - 1, 4, 2, "#e8c070").px(hx + 1, hy - 1, P.pupil).px(hx + 3, hy - 1, P.pupil); return;
  }
  if (o.feat === "warlock") {
    a.poly([[hx - hr - 1, hy - 1], [hx + hr + 1, hy - 1], [hx + 1, hy - hr - 7]], P.d); a.rect(hx - hr - 1, hy - 1, hr * 2 + 3, 1, P.a); glowEye(a, hx + 1, hy + 1, P);
    a.line(hx + hr + 4, hy - 6, hx + hr + 4, hy + 14, "#6a5a3a"); ball(a, hx + hr + 4, hy - 8, 2.2, 2.2, { ...P, m: P.a, d: P.m, l: "#ffffff" }); return;
  }
  if (o.feat === "gloam") {
    spike(a, hx - 3, hy - hr + 2, hx - 1, hy - hr + 2, hx - 4, hy - hr - 5, P.d); spike(a, hx + 1, hy - hr + 2, hx + 3, hy - hr + 2, hx + 4, hy - hr - 5, P.m);
    glowEye(a, hx - 1, hy, P); glowEye(a, hx + 2, hy, P); return;
  }
  if (o.feat === "imp") {
    spike(a, hx - 3, hy - hr + 2, hx - 1, hy - hr + 2, hx - 4, hy - hr - 3, P.a); spike(a, hx + 1, hy - hr + 2, hx + 3, hy - hr + 2, hx + 4, hy - hr - 3, P.a);
    eye(a, hx, hy - 1, 2, P); a.line(hx - 1, hy + 2, hx + 2, hy + 2, P.pupil); return;
  }
  eye(a, hx, hy, 2, P);
}

/** Command. Cap: a mushroom caster with a spotted cap and a stubby body (sporecap). Windup inflates the cap, fire puffs spores. */
export function cap(a, P, box, pose, o) {
  const cx = box.x + box.w / 2, floor = box.y + box.h, grow = pose.name === "windup" ? 2 : 0, bob = pose.kind === "cycle" && pose.odd ? 1 : 0;
  const stemH = Math.round(box.h * 0.5);
  if (pose.name === "windup" || pose.name === "fire") aura(a, cx, floor - box.h * 0.6, box.w * 0.7, box.h * 0.6, P);
  slab(a, cx - 3, floor - stemH, 6, stemH, { ...P, m: P.l, d: P.d, l: "#ffffff" });
  limb(a, cx - 2, floor - 1, -2, floor - 1, P.d); limb(a, cx + 3, floor - 1, 2, floor - 1, P.d);
  const capY = floor - stemH - box.h * 0.2 + bob, rx = box.w / 2 + 2 + grow;
  ball(a, cx, capY, rx, box.h * 0.32 + grow, { ...P, m: P.a, d: P.d, l: P.l });
  for (const [dx, dy] of [[-4, -2], [2, -4], [4, 0], [-1, 1]]) a.rect(cx + dx, capY + dy, 2, 2, "#ffffff");
  eye(a, cx - 1, floor - stemH + 2, 2, P);
  if (pose.name === "fire") sparks(a, [[cx + rx + 2, capY - 2], [cx + rx + 5, capY + 2], [cx - rx - 2, capY - 3]], P.l);
}

/** Command. Mimic: a crystal studded geode on short legs. Disguised it is a closed lump; revealed it opens a toothed mouth. */
export function mimic(a, P, box, pose, o) {
  const cx = box.x + box.w / 2, floor = box.y + box.h, closed = pose.kind === "disguise", open = !closed;
  const legH = closed ? 0 : 3, bodyH = box.h - legH, dip = pose.name === "windup" ? 1 : 0, walk = pose.name === "walk" || pose.name === "rush";
  if (open) for (let k = 0; k < 2; k++) { const sw = walk ? stride(k, pose.i, pose.n) : 0; a.rect(cx - 5 + k * 8 + sw, floor - legH, 3, legH, P.d); }
  slab(a, box.x, floor - legH - bodyH * 0.6 + dip, box.w, Math.round(bodyH * 0.6), P);
  a.rect(box.x, floor - legH - bodyH * 0.6 + dip + 2, box.w, 1, P.d);
  const lidY = floor - legH - bodyH + (closed ? 2 : -1) + dip - (pose.name === "windup" || pose.name === "rush" ? 2 : 0);
  slab(a, box.x, lidY, box.w, Math.round(bodyH * 0.45), P);
  for (const [dx, h] of [[-6, 5], [-2, 7], [2, 5], [6, 6]]) spike(a, cx + dx - 2, lidY + 1, cx + dx + 2, lidY + 1, cx + dx, lidY - h, P.a);
  if (open) {
    const mouthY = floor - legH - bodyH * 0.6 + dip, gap = pose.name === "rush" || pose.name === "windup" ? 4 : 3;
    a.rect(box.x + 2, mouthY - gap + 1, box.w - 4, gap, "#3a1a2a");
    for (let x = box.x + 3; x < box.x + box.w - 3; x += 3) { a.px(x, mouthY - gap + 1, "#ffffff").px(x + 1, mouthY - 1, "#ffffff"); }
    a.rect(cx - 1, mouthY - 1, 3, 1, "#e8607a");
    glowEye(a, cx - 4, lidY + 3, P); glowEye(a, cx + 3, lidY + 3, P);
  }
  if (pose.kind === "dazed") dizzy(a, cx, lidY - 5, P);
}

/** Command. Fish: a swimmer with a flapping tail and toothy mouth (tide_nipper). */
export function fish(a, P, box, pose, o) {
  const cx = box.x + box.w / 2, cy = box.y + box.h / 2, flap = Math.round(Math.sin(pose.phase * Math.PI * 2) * 2);
  a.poly([[cx - box.w * 0.3, cy], [cx - box.w / 2 - 3, cy - 3 + flap], [cx - box.w / 2 - 3, cy + 3 + flap]], P.d);
  ball(a, cx, cy, box.w * 0.38, box.h * 0.46, P);
  a.poly([[cx - 2, cy - box.h * 0.4], [cx + 2, cy - box.h * 0.4], [cx - 1, cy - box.h * 0.4 - 3]], P.d);
  a.line(cx + box.w * 0.3, cy + 1, cx + box.w * 0.38, cy + 2, P.pupil).px(cx + box.w * 0.3, cy + 2, "#ffffff");
  eye(a, cx + Math.round(box.w * 0.15), cy - 2, 2, P);
  a.rect(cx - 1, cy + 1, 3, 1, P.l);
}
