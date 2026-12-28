/**
 * Body plans for flying, floating and worm-like creatures: wings (birds, bats, moths, bugs, eyes), ray, wisp (ghosts and spirits), worm (crawlers), burrow (rock worms),
 * hive and lens (minion turrets). Same signature as plans_ground.js: `(a, P, box, pose, o)`.
 */
import {ball, slab, eye, glowEye, limb, spike, sparks, aura, mix, shade} from "./shapes.js";

const WING_TIPS = [{x: -0.35, y: -1}, {x: -1, y: -0.15}, {x: -0.6, y: 0.7}];  // wing tip offsets (fractions of wing length) for flap frames: up, level, down
const WAVE_SPEED = 2.1;  // radians per frame of a ghost's hem wave
const SWAY = 1;  // px a floating body bobs
const WING_GLASS = 0.55;  // how far insect wings are mixed toward white
const DARK_WING = -0.25;  // shade of the far wing

/** Pure function. Wing tip offset (fractions of the wing length) for a flap frame; a pose with fewer frames uses the extremes. @example wingTip(0, 3) // {x: -0.35, y: -1} */
const wingTip = (i, n) => WING_TIPS[Math.round((i / Math.max(1, n - 1)) * (WING_TIPS.length - 1)) % WING_TIPS.length];

/** Command. One wing: a quad from the shoulder to a tip, with a leading edge. The tip is kept inside the canvas. `dark` draws the far wing. */
function wing(a, P, sx, sy, len, tip, o, dark) {
  const tx = Math.min(a.w - 2, Math.max(1, Math.round(sx + tip.x * len))), ty = Math.max(1, Math.round(sy + tip.y * len));
  const membrane = o.feat === "bat" ? P.d : o.feat === "moth" || o.feat === "bird" ? P.l : mix(P.l, "#ffffff", WING_GLASS);
  const fill = dark ? shade(membrane, DARK_WING) : membrane, sweep = tip.y > 0 ? -2 : 3;
  a.poly([[sx + 2, sy + 1], [tx, ty], [tx - len * 0.4, ty + sweep], [sx - len * 0.6, sy + 2]], fill);
  a.line(sx + 2, sy + 1, tx, ty, dark ? P.d : P.m);
  if (o.feat === "bat") { a.line(sx, sy + 2, tx - 2, ty + 2, P.m); a.line(sx - 3, sy + 2, tx - 4, ty + 3, P.m); }
  if (o.feat === "moth" && !dark) { const mx = Math.round((sx + tx) / 2 - 1), my = Math.round((sy + ty) / 2 + 1); a.circle(mx, my, 1.8, P.a).px(mx, my, P.pupil); }
}

/** Command. Wings: a small body with flapping wings. Options: feat bird | bat | moth | gnat | bee | orb | imp; `swoop` poses: windup raises the wings, dive tucks them. */
export function wings(a, P, box, pose, o) {
  const cx = box.x + box.w / 2, cy = box.y + box.h * 0.6 + (pose.kind === "cycle" && pose.odd ? SWAY : 0);
  let tip = wingTip(pose.i, pose.n), len = o.wl ?? box.w * 0.7;
  if (pose.name === "windup") tip = WING_TIPS[0];
  if (pose.name === "dive") { tip = {x: -0.9, y: 0.25}; len *= 0.7; }
  const rx = box.w * (o.feat === "orb" ? 0.38 : 0.34), ry = box.h * (o.feat === "orb" ? 0.42 : 0.4), sy = cy - ry + 1;
  if (o.feat === "gnat" || o.feat === "orb") aura(a, cx, cy, rx + 3, ry + 3, P);
  wing(a, P, cx - 1, sy, len, tip, o, true);
  if (o.feat === "bird") a.poly([[cx - rx, cy - 1], [cx - rx - 5, cy + 1 - (tip.y > 0 ? 1 : 0)], [cx - rx - 5, cy + 3], [cx - rx, cy + 2]], P.d);
  if (o.feat === "gnat") { limb(a, cx - 1, cy + ry, -1, cy + ry + 3, P.d); limb(a, cx + 1, cy + ry, 1, cy + ry + 3, P.d); ball(a, cx - rx, cy + 1, 2.6, 2.2, { ...P, m: P.a, d: P.m, l: "#ffffff" }); }
  if (o.feat === "bee") a.line(cx - rx - 1, cy + 1, cx - rx - 3, cy + 2, "#3a2a14");
  ball(a, cx, cy, rx, ry, P);
  if (o.feat === "bee") for (const k of [-3, 0]) a.rect(cx + k, cy - ry + 1, 1, ry * 2 - 2, "#3a2a14");
  if (o.feat === "bat" || o.feat === "imp") { spike(a, cx + rx - 4, cy - ry + 1, cx + rx - 2, cy - ry + 1, cx + rx - 4, cy - ry - 3, P.d); spike(a, cx + rx - 1, cy - ry + 1, cx + rx + 1, cy - ry + 1, cx + rx + 1, cy - ry - 3, P.m); }
  if (o.feat === "bat") a.px(cx + rx - 2, cy + 2, "#ffffff");
  if (o.feat === "imp") { limb(a, cx - 1, cy + ry, -1, cy + ry + 3, P.d); limb(a, cx + 2, cy + ry, 1, cy + ry + 3, P.d); a.line(cx - rx, cy + 1, cx - rx - 4, cy - 2, P.a); }
  if (o.feat === "moth") { a.line(cx + rx - 1, cy - ry + 1, cx + rx + 1, cy - ry - 3, P.d); a.line(cx + rx - 3, cy - ry + 1, cx + rx - 3, cy - ry - 3, P.d); a.px(cx + rx + 1, cy - ry - 3, P.a); }
  if (o.feat === "bird") { a.poly([[cx + rx - 1, cy - 2], [cx + rx + 3, cy - 1], [cx + rx - 1, cy]], P.a); a.rect(cx - 2, cy + 1, rx, 2, P.l); }
  if (o.feat === "orb") { a.circle(cx + 1, cy, ry * 0.7, "#ffffff"); a.circle(cx + 2, cy, ry * 0.42, P.a); a.px(cx + 3, cy, P.pupil); if (pose.name === "fire") sparks(a, [[cx + rx + 2, cy]], P.a); }
  else eye(a, cx + Math.round(rx * 0.35), cy - 1, o.feat === "gnat" || o.feat === "bee" ? 1 : 2, P);
  wing(a, P, cx + 1, sy, len, tip, o, false);
}

/** Command. Ray: a wide flat body that glides with undulating wing tips and a trailing tail (thunder_ray). */
export function ray(a, P, box, pose, o) {
  const cx = box.x + box.w / 2, cy = box.y + box.h / 2, flap = Math.round(Math.sin(pose.phase * Math.PI * 2) * 3), w = box.w / 2;
  a.poly([[cx - w - 2, cy - flap + 1], [cx - 2, cy - 7], [cx + w + 2, cy - flap], [cx, cy + 5]], P.d);
  a.poly([[cx - w, cy - flap + 1], [cx - 1, cy - 6], [cx + w, cy - flap + 1], [cx, cy + 3]], P.m);
  a.poly([[cx - w + 3, cy - flap + 1], [cx - 1, cy - 6], [cx + 3, cy - 4], [cx - 4, cy - 1]], P.l);
  a.line(cx - 4, cy + 3, cx - w - 6, cy + 6 + flap, P.d).line(cx - 4, cy + 4, cx - w - 6, cy + 7 + flap, P.d);
  ball(a, cx + 4, cy, 5, 4, P); eye(a, cx + 6, cy - 2, 2, P);
  const zap = [[cx - 2, cy + 6], [cx, cy + 8], [cx - 2, cy + 9], [cx, cy + 11]];
  for (let k = 0; k + 1 < zap.length; k++) a.line(zap[k][0], zap[k][1], zap[k + 1][0], zap[k + 1][1], P.a);
  if (pose.name === "windup" || pose.name === "fire") sparks(a, [[cx + w - 2, cy + 2], [cx - w + 2, cy + 2]], P.a);
}

/**
 * Command. Wisp: a floating spirit with a wavy hem. Options: feat mote | frost | gale | wraith | gem | witch. Windup gathers an orb, fire throws it, rush stretches forward.
 */
export function wisp(a, P, box, pose, o) {
  const cx = box.x + box.w / 2, floor = box.y + box.h, bob = pose.kind === "cycle" ? Math.round(Math.sin(pose.phase * Math.PI * 2) * SWAY) : 0;
  const rush = pose.name === "rush", lean = rush ? 3 : 0, shrink = pose.name === "windup" ? 1 : 0;
  const rw = box.w / 2 - shrink + (rush ? -1 : 0), topY = box.y + 1 + bob, midY = topY + box.h * 0.42, bottom = floor - 1 + bob;
  aura(a, cx, midY, rw + 4, box.h * 0.55, P);
  if (o.feat === "gem") return gem(a, P, box, pose, bob);
  if (o.feat === "gale") swirl(a, P, cx, midY, rw, pose);
  const skirt = o.feat === "mote" ? 0 : 1;
  ball(a, cx + lean, midY - 1, rw, box.h * 0.38, P);
  if (skirt) for (let x = -rw; x < rw; x++) {
    const hem = bottom - ((Math.sin(x * 0.9 + pose.i * WAVE_SPEED) > 0.2) ? 1 : 0) - (Math.abs(x) > rw - 2 ? 2 : 0), c = x > rw * 0.3 ? P.d : P.m;
    a.rect(cx + x, midY, 1, hem - midY + 1, c);
  } else a.ellipse(cx - 1, bottom - 1, 1.5, 2, P.d);
  if (o.feat === "wraith" || o.feat === "witch") {
    ball(a, cx + lean, topY + 5, rw - 2, 5, P); a.ellipse(cx + 1 + lean, topY + 6, rw - 4, 3.4, P.pupil);
    glowEye(a, cx - 1 + lean, topY + 5, P); glowEye(a, cx + 2 + lean, topY + 5, P);
    if (o.feat === "witch") { a.ellipse(cx, topY + 2, rw + 3, 1.6, P.d); a.poly([[cx - rw + 1, topY + 2], [cx + rw - 1, topY + 2], [cx + 1, topY - 7]], P.d); a.rect(cx - rw + 1, topY + 1, rw * 2 - 2, 1, P.a); }
  } else if (o.feat === "frost") {
    for (const k of [-1, 0, 1]) spike(a, cx + k * 3 - 2, topY + 4, cx + k * 3 + 2, topY + 4, cx + k * 3, topY - 3 - (k === 0 ? 2 : 0), P.l);
    eye(a, cx + 1, midY - 2, 2, P);
  } else if (o.feat === "gale") eye(a, cx + 1, midY - 2, 2, P);
  else { eye(a, cx + 1 + lean, midY - 2, 2, P); if (rush) a.rect(cx + 2 + lean, midY + 1, 3, 2, P.pupil); }
  if (pose.name === "windup" || pose.name === "fire") {
    const hx = cx + rw + 2, hy = midY - 2, r = pose.name === "fire" ? 3 : 2;
    aura(a, hx, hy, r + 2, r + 2, P); a.circle(hx, hy, r, P.a).px(hx, hy, "#ffffff");
    if (pose.name === "fire") sparks(a, [[hx + 3, hy - 3], [hx + 4, hy + 2]], P.a);
  }
}

/** Command. Wind streaks curled around a spirit (gale_spirit). */
function swirl(a, P, cx, cy, rw, pose) {
  const shift = pose.i * 2;
  for (const [k, w] of [[-5, 5], [0, 7], [5, 5]]) a.line(cx - w + ((shift + k) % 3), cy + k, cx + w + ((shift + k) % 3), cy + k, P.l);
}

/** Command. Gem: a floating faceted crystal with orbiting shards (gem_sprite). */
function gem(a, P, box, pose, bob) {
  const cx = box.x + box.w / 2, cy = box.y + box.h * 0.5 + bob, w = box.w * 0.32, h = box.h * 0.42;
  a.poly([[cx, cy - h], [cx + w, cy - 2], [cx, cy + h], [cx - w, cy - 2]], P.m);
  a.poly([[cx, cy - h], [cx - w, cy - 2], [cx, cy - 1]], P.l); a.poly([[cx, cy + h], [cx + w, cy - 2], [cx, cy - 1]], P.d);
  eye(a, cx, cy - 2, 2, P);
  const ang = pose.phase * Math.PI * 2;
  for (const k of [0, Math.PI]) a.rect(Math.round(cx + Math.cos(ang + k) * (w + 3)), Math.round(cy + Math.sin(ang + k) * 3), 2, 2, P.a);
  if (pose.name === "windup" || pose.name === "fire") { const r = pose.name === "fire" ? 3 : 2; aura(a, cx + w + 3, cy - 3, r + 2, r + 2, P); a.circle(cx + w + 3, cy - 3, r, P.a); }
}

/**
 * Command. Worm: a segmented crawler seen from the side (mire_leech, stone_slug, ice_slug, larva, wyrmling). Options: feat leech | slug | ice | larva.
 * Crawl frames ripple the body; windup arches it up with an open mouth (the ceiling drop).
 */
export function worm(a, P, box, pose, o) {
  const floor = box.y + box.h, n = o.feat === "larva" ? 4 : 5, step = (box.w - 4) / n, arch = pose.name === "windup";
  const thick = o.feat === "leech" ? 0.3 : 0.42;
  for (let k = n - 1; k >= 0; k--) {
    const x = box.x + 3 + k * step, r = box.h * thick * (1 - k * 0.06) + (o.feat === "larva" ? 1.2 : 0.4);
    const rise = arch ? Math.round(Math.sin((k / n) * Math.PI) * box.h * 0.35) : pose.kind === "cycle" ? Math.round(Math.max(0, Math.sin(pose.phase * Math.PI * 2 - k * 1.1)) * 2) : 0;
    ball(a, x + step / 2, floor - r - rise, step * 0.62 + 0.4, r, k % 2 ? { ...P, m: P.d, d: P.d } : P);
    if (o.feat === "larva" && k % 2 === 0) a.rect(Math.round(x + step / 2), floor - Math.round(r * 2) - rise, 1, 2, P.a);
  }
  const hx = box.x + box.w - 3, hr = box.h * 0.3 + 1, hy = floor - hr - (arch ? box.h * 0.35 : 0);
  ball(a, hx, hy, hr, hr, P);
  if (o.feat === "slug" || o.feat === "ice") { a.line(hx, hy - hr + 1, hx + 1, hy - hr - 3, P.m).line(hx - 2, hy - hr + 1, hx - 3, hy - hr - 2, P.m); a.px(hx + 1, hy - hr - 4, P.pupil); a.px(hx - 3, hy - hr - 3, P.pupil); }
  if (o.feat === "slug") for (const dx of [3, 7, 11]) a.rect(box.x + dx, floor - box.h * 0.8, 2, 2, P.a);
  if (o.feat === "ice") for (const dx of [3, 7, 11]) spike(a, box.x + dx - 1, floor - box.h * 0.6, box.x + dx + 1, floor - box.h * 0.6, box.x + dx, floor - box.h * 1.1, P.l);
  if (o.feat === "leech") { a.circle(hx + hr - 1, hy, 2, P.pupil); a.px(hx + hr - 1, hy - 1, "#ffffff").px(hx + hr - 1, hy + 1, "#ffffff"); }
  else eye(a, hx - 1, hy - 1, 1, P);
  if (arch) a.rect(hx + 1, hy + 1, 3, 2, P.pupil).px(hx + 1, hy + 1, "#ffffff");
}

/** Command. Burrow: a rock worm rising out of rubble with a ring of teeth (lurkworm, magma_worm). Windup shakes, rush stands tall with the mouth wide. */
export function burrow(a, P, box, pose, o) {
  const cx = box.x + box.w / 2, floor = box.y + box.h, up = pose.name === "rush" ? 1 : pose.name === "windup" ? 0.75 : 0.62;
  const shake = pose.name === "windup" ? (pose.odd ? 1 : -1) : 0, sway = pose.kind === "cycle" && pose.odd ? 1 : 0, topY = floor - Math.round(box.h * up) - sway, r = box.w * 0.36;
  for (let y = floor - 2; y > topY + 4; y -= 3) ball(a, cx + shake, y, r + (y > floor - 6 ? 1 : 0), 3, (y / 3) % 2 ? P : { ...P, m: P.d });
  const open = pose.name === "rush" ? 3 : pose.name === "windup" ? 2 : 1;
  ball(a, cx + shake, topY + 4, r + 1, 5, P);
  a.ellipse(cx + shake, topY + 3, r - 1, 1.5 + open, P.pupil);
  for (let k = -2; k <= 2; k++) { a.px(cx + shake + k * 2, topY + 3 - open, "#ffffff"); a.px(cx + shake + k * 2, topY + 3 + open, "#ffffff"); }
  eye(a, cx + shake - r, topY + 3, 1, P);
  for (let k = 0; k < 8; k++) a.px(box.x + 1 + k * 2 + (k % 2), floor - 1 - (k % 3 === 0 ? 1 : 0), P.d);
  if (o.glow) aura(a, cx, topY + 4, r + 5, 8, P);
}

/** Command. Hive: a stacked wax cell tower with a dark opening that flashes when it shoots (waxnest). */
export function hive(a, P, box, pose, o) {
  const cx = box.x + box.w / 2, floor = box.y + box.h, fire = pose.name === "fire";
  for (const [dx, dy, w] of [[0, 0, 18], [0, -7, 14], [0, -13, 10]]) slab(a, cx - w / 2, floor - 7 + dy, w, 7, P);
  for (const dx of [-5, -1, 3]) a.rect(cx + dx, floor - 5, 2, 2, P.d);
  a.rect(cx - 2, floor - 11, 4, 3, fire ? P.a : P.pupil);
  if (fire) { aura(a, cx, floor - 10, 8, 6, P); sparks(a, [[cx + 7, floor - 10]], P.a); }
  a.rect(cx - 1, floor - 17, 2, 3, P.l);
}

/** Command. Lens: a small eye on a stand that charges and flashes (lens_turret). */
export function lens(a, P, box, pose, o) {
  const cx = box.x + box.w / 2, floor = box.y + box.h, fire = pose.name === "fire";
  slab(a, cx - 3, floor - 3, 6, 3, { ...P, m: "#6a5a4a", d: "#40362c", l: "#8a7a68" });
  slab(a, cx - 1, floor - 6, 2, 3, { ...P, m: "#6a5a4a", d: "#40362c", l: "#8a7a68" });
  if (fire) aura(a, cx, floor - 9, 7, 7, P);
  ball(a, cx, floor - 9, 5, 5, P); a.circle(cx + 1, floor - 9, 3, "#ffffff"); a.circle(cx + 2, floor - 9, fire ? 2.4 : 1.6, P.a); a.px(cx + 2, floor - 9, P.pupil);
  if (fire) sparks(a, [[cx + 8, floor - 9]], P.a);
}
