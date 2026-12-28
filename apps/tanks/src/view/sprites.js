/**
 * Canvas drawing of tanks, projectiles, zones and beams. Everything is drawn from shapes: no image files.
 */
import {BARREL_PIVOT, BARREL_LEN} from "../game/consts.js";
import {glowSprite} from "./particles.js";

const ARC_POINTS = 28;           // corners of the electric ring drawn round a static field

const HULL_HALF = 13;           // half width of the hull in pixels
const TRACK_COLOR = "#252a35";
const WHEEL_COLOR = "#4d5566";
const BARREL_COLOR = "#3a404e";
const BARREL_LIGHT = "#6a7388";
const BAR_W = 32;               // health bar width over a tank
const BAR_H = 4;
const BAR_LIFT = 36;            // health bar height above the feet
const NAME_LIFT = 42;
const SHIELD_COLOR = "#7fd8ff";
const REFLECT_COLOR = "#fff3b0";

/** Pure function. Rotated copy of a point. @example rot(1, 0, Math.PI / 2) // [~0, 1] */
const rot = (x, y, a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];

/**
 * Pure function. Colour between red and green for a health share.
 *
 * @example healthColor(1) // "hsl(120 70% 50%)"
 */
export const healthColor = (share) => `hsl(${Math.round(Math.max(0, Math.min(1, share)) * 120)} 70% 50%)`;

/** Pure function. A darker or lighter shade of "#rrggbb" by `f` (-1..1). @example shadeHex("#808080", 0.5) // "rgb(192,192,192)" */
export function shadeHex(hex, f) {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).map((v) => Math.round(f >= 0 ? v + (255 - v) * f : v * (1 + f)));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

/**
 * Command. Draws one tank with its penguin, barrel, health bar and name.
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {object} t - a Tank
 * @param {{time:number, active:boolean, showBar:boolean}} o - `active`: this is the current player's tank
 */
export function drawTank(ctx, t, o) {
  if (!t.alive) return;
  if (t.dummy) { drawDummy(ctx, t, o); return; }
  const bob = o.active ? Math.sin(o.time * 6) * 0 : 0;
  ctx.save(); ctx.translate(t.x, t.y + bob);
  ctx.save(); ctx.rotate(t.tilt);
  ctx.fillStyle = TRACK_COLOR; roundRect(ctx, -HULL_HALF - 1, -7, HULL_HALF * 2 + 2, 7, 3.5); ctx.fill();
  ctx.fillStyle = WHEEL_COLOR;
  for (const wx of [-9.5, -3.2, 3.2, 9.5]) { ctx.beginPath(); ctx.arc(wx, -3.5, 2.6, 0, Math.PI * 2); ctx.fill(); }
  const hull = t.hurt > 0 ? "#ffffff" : t.color;
  ctx.fillStyle = hull; roundRect(ctx, -HULL_HALF + 1, -13, (HULL_HALF - 1) * 2, 8, 3); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.28)"; roundRect(ctx, -HULL_HALF + 3, -12.4, (HULL_HALF - 3) * 2, 2.2, 1); ctx.fill();
  ctx.fillStyle = "rgba(0,0,0,0.25)"; ctx.fillRect(-HULL_HALF + 1, -6.5, (HULL_HALF - 1) * 2, 1.5);
  ctx.restore();
  ctx.restore();
  const rad = t.angle * Math.PI / 180, dx = Math.cos(rad), dy = -Math.sin(rad), recoil = t.recoil * 4;
  const px = t.x, py = t.y - BARREL_PIVOT, len = BARREL_LEN - recoil;
  ctx.lineCap = "round";
  ctx.strokeStyle = BARREL_COLOR; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + dx * len, py + dy * len); ctx.stroke();
  ctx.strokeStyle = BARREL_LIGHT; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(px + dx * 2, py + dy * 2 - 1); ctx.lineTo(px + dx * len, py + dy * len - 1); ctx.stroke();
  ctx.fillStyle = shadeHex(t.color, -0.35); ctx.beginPath(); ctx.arc(px, py, 6.2, Math.PI, 0); ctx.fill();
  drawPenguin(ctx, t.x - t.face * 0.5, t.y - 19, t, o);
  drawStatus(ctx, t, o.time);
  if (t.shield > 0) bubble(ctx, t.x, t.cy, 20, SHIELD_COLOR, o.time, Math.min(1, t.shield / 60));
  if (t.reflect > 0) bubble(ctx, t.x, t.cy, 22, REFLECT_COLOR, o.time * 1.7, 1);
  if (o.showBar) drawBar(ctx, t, o);
}

/** Command. A small round penguin: black back, white belly, orange beak, scarf in the player's colour; it looks where the barrel points. */
function drawPenguin(ctx, x, y, t, o) {
  const look = Math.cos(t.angle * Math.PI / 180) >= 0 ? 1 : -1, blink = Math.sin(o.time * 1.3 + t.index * 2) > 0.985;
  ctx.fillStyle = "#1c2030"; ctx.beginPath(); ctx.ellipse(x, y, 5.6, 6.6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#f4f6fb"; ctx.beginPath(); ctx.ellipse(x + look * 0.9, y + 1.6, 3.5, 4.6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = t.color; ctx.fillRect(x - 5.2, y + 1.6, 10.4, 2.2);
  ctx.fillStyle = "#ffffff"; ctx.beginPath(); ctx.arc(x + look * 2.2, y - 2.6, 1.9, 0, Math.PI * 2); ctx.fill();
  if (!blink) { ctx.fillStyle = "#111"; ctx.beginPath(); ctx.arc(x + look * 2.8, y - 2.5, 0.95, 0, Math.PI * 2); ctx.fill(); }
  ctx.fillStyle = "#ff9a2e"; ctx.beginPath(); ctx.moveTo(x + look * 4.2, y - 0.9); ctx.lineTo(x + look * 8.2, y + 0.4); ctx.lineTo(x + look * 4.2, y + 1.4); ctx.closePath(); ctx.fill();
}

const ICE_BLOCK = "rgba(170,225,255,0.55)";
const ICE_EDGE = "rgba(235,250,255,0.9)";
const GUM_COLOR = "#ff7ac0";
const CREAM_COLOR = "#fff6e0";

/**
 * Command. Draws the status marks of a tank: an ice block (frozen), pink gum on the tracks (glued) and a cream splat (pied).
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {object} t - a Tank
 * @param {number} time
 */
function drawStatus(ctx, t, time) {
  if (t.frozen > 0) {
    ctx.save(); ctx.fillStyle = ICE_BLOCK; ctx.strokeStyle = ICE_EDGE; ctx.lineWidth = 1.4;
    roundRect(ctx, t.x - 17, t.y - 34, 34, 36, 5); ctx.fill(); ctx.stroke();
    ctx.globalCompositeOperation = "lighter"; ctx.strokeStyle = "rgba(255,255,255,0.7)"; ctx.beginPath(); ctx.moveTo(t.x - 10, t.y - 28); ctx.lineTo(t.x - 4, t.y - 18); ctx.moveTo(t.x + 8, t.y - 30); ctx.lineTo(t.x + 12, t.y - 22); ctx.stroke();
    ctx.restore();
  }
  if (t.stuck > 0) {
    ctx.save(); ctx.fillStyle = GUM_COLOR;
    for (const gx of [-12, -4, 5, 12]) { ctx.beginPath(); ctx.ellipse(t.x + gx, t.y - 1, 4.5, 3 + Math.sin(time * 3 + gx) * 0.6, 0, 0, Math.PI * 2); ctx.fill(); }
    ctx.strokeStyle = GUM_COLOR; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.moveTo(t.x - 8, t.y - 2); ctx.quadraticCurveTo(t.x - 6, t.y - 9, t.x - 9, t.y - 12); ctx.moveTo(t.x + 7, t.y - 2); ctx.quadraticCurveTo(t.x + 10, t.y - 8, t.x + 7, t.y - 11); ctx.stroke();
    ctx.restore();
  }
  if (t.pied > 0) {
    ctx.save(); ctx.fillStyle = CREAM_COLOR; ctx.strokeStyle = "rgba(0,0,0,0.25)"; ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.ellipse(t.x, t.y - 21, 8, 7, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    for (const [dx, dy, r] of [[-8, -15, 2.5], [8, -17, 2], [3, -11, 2.4], [-3, -29, 2]]) { ctx.beginPath(); ctx.arc(t.x + dx, t.y + dy, r, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = "#e8283a"; ctx.beginPath(); ctx.arc(t.x + 1, t.y - 25, 1.7, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
}

/** Command. A target dummy: a round-bottomed sandbag with a bullseye. */
function drawDummy(ctx, t, o) {
  ctx.save(); ctx.translate(t.x, t.y);
  ctx.fillStyle = "#c9a97a"; ctx.beginPath(); ctx.ellipse(0, -13, 11, 13, 0, 0, Math.PI * 2); ctx.fill();
  for (const [r, c] of [[8, "#ffffff"], [5.5, "#e8493a"], [3, "#ffffff"], [1.4, "#e8493a"]]) { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(0, -15, r, 0, Math.PI * 2); ctx.fill(); }
  ctx.fillStyle = "#3a404e"; ctx.fillRect(-1.5, -2, 3, 2); ctx.restore();
  if (o.showBar) drawBar(ctx, t, o);
}

/** Command. A translucent bubble around a tank. */
function bubble(ctx, x, y, r, color, time, strength) {
  ctx.save(); ctx.globalAlpha = 0.25 + 0.15 * Math.sin(time * 5);
  ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 0.5 + 0.4 * strength; ctx.strokeStyle = color; ctx.lineWidth = 1.5; ctx.stroke(); ctx.restore();
}

/** Command. Health bar and name over a tank. */
function drawBar(ctx, t, o) {
  const x = t.x - BAR_W / 2, y = t.y - BAR_LIFT, share = t.hp / t.maxHp;
  ctx.fillStyle = "rgba(0,0,0,0.6)"; ctx.fillRect(x - 1, y - 1, BAR_W + 2, BAR_H + 2);
  ctx.fillStyle = healthColor(share); ctx.fillRect(x, y, BAR_W * share, BAR_H);
  if (t.shield > 0) { ctx.fillStyle = SHIELD_COLOR; ctx.fillRect(x, y - 2, BAR_W * Math.min(1, t.shield / t.maxHp), 1.5); }
  ctx.font = '10px "Futura PT Medium", sans-serif'; ctx.textAlign = "center"; ctx.lineWidth = 3; ctx.strokeStyle = "rgba(0,0,0,0.7)";
  ctx.strokeText(t.name, t.x, t.y - NAME_LIFT); ctx.fillStyle = o.active ? "#ffffff" : "rgba(255,255,255,0.8)"; ctx.fillText(t.name, t.x, t.y - NAME_LIFT);
  if (o.active) {
    const hop = Math.sin(o.time * 7) * 2;
    ctx.fillStyle = t.color; ctx.strokeStyle = "#000"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(t.x - 5, t.y - NAME_LIFT - 14 + hop); ctx.lineTo(t.x + 5, t.y - NAME_LIFT - 14 + hop); ctx.lineTo(t.x, t.y - NAME_LIFT - 6 + hop); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
}

/** Command. Rounded rectangle path (the Path2D roundRect is not in every browser). */
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

/** Look names already reported as unknown. */
const warnedLooks = new Set();


/** Command. A filled disc at (x, y). */
function disc(ctx, r, color, x = 0, y = 0) { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }

/** Command. A pointed oval body of length `len` and half-height `half`, centred at the origin, pointing right. */
function body(ctx, color, len, half) {
  ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(len / 2, 0); ctx.quadraticCurveTo(len / 4, -half * 1.3, -len / 2, -half); ctx.lineTo(-len / 2, half); ctx.quadraticCurveTo(len / 4, half * 1.3, len / 2, 0); ctx.fill();
}

/** Command. A small flickering exhaust flame behind a rocket. */
function flame(ctx, x, time) {
  ctx.fillStyle = Math.sin(time * 40) > 0 ? "#ffd24a" : "#ff8a2a";
  ctx.beginPath(); ctx.moveTo(x, -2); ctx.lineTo(x - 7 - Math.random() * 3, 0); ctx.lineTo(x, 2); ctx.fill();
}

/** Command. Draws a soft additive glow of `color`, `size` pixels in radius, at the origin. */
function glow(ctx, color, size) {
  ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.drawImage(glowSprite(color), -size, -size, size * 2, size * 2); ctx.restore();
}

/** Command. Draws a closed polygon from flat [x, y, x, y, ...] pairs. */
function poly(ctx, color, pts) {
  ctx.fillStyle = color; ctx.beginPath();
  for (let i = 0; i < pts.length; i += 2) (i ? ctx.lineTo(pts[i], pts[i + 1]) : ctx.moveTo(pts[i], pts[i + 1]));
  ctx.closePath(); ctx.fill();
}

const SPIN_RATE = 8;            // radians per second for tumbling shells
const FUSE_BLINK_SLOW = 6;      // blink rate of a fuse light (per second)
const FUSE_BLINK_FAST = 26;
const WING_RATE = 22;           // wing flaps per second

/**
 * How each projectile `look` draws itself. Every entry is `(ctx, p, r, time, heading, spin)`: the origin is the projectile's
 * centre and the x axis is not yet rotated (entries that need the heading rotate themselves). `r` is the projectile radius.
 * @type {Record<string, (ctx: CanvasRenderingContext2D, p: object, r: number, time: number, heading: number, spin: number) => void>}
 */
const LOOKS = {
  shell(ctx, p, r, t, heading) { ctx.rotate(heading); body(ctx, p.color, r * 1.9, r * 1.2); ctx.fillStyle = "#fff"; ctx.globalAlpha = 0.6; ctx.fillRect(r * 0.3, -r * 0.5, r * 0.8, r * 0.5); },
  ball(ctx, p, r) { disc(ctx, r * 1.1, p.color); disc(ctx, r * 0.45, "rgba(255,255,255,0.55)", -r * 0.3, -r * 0.3); },
  snowball(ctx, p, r) { disc(ctx, r * 1.1, "#f4fbff"); },
  bomb(ctx, p, r, t) { disc(ctx, r * 1.3, "#2a2e3a"); disc(ctx, r * 0.5, p.color, -r * 0.4, -r * 0.4); ctx.fillStyle = Math.sin(t * 30 + p.id) > 0 ? "#ffd24a" : "#ff6a2a"; ctx.fillRect(r * 0.6, -r * 1.7, 2, 2); },
  dart(ctx, p, r, t, heading) { ctx.rotate(heading); ctx.strokeStyle = p.color; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(-r * 3, 0); ctx.lineTo(r * 2.5, 0); ctx.stroke(); poly(ctx, "#fff", [r * 2.5, 0, r * 1.2, -1.6, r * 1.2, 1.6]); },
  needle(ctx, p, r, t, heading) { ctx.rotate(heading); ctx.strokeStyle = "#2a2e3a"; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(-r * 3.5, 0); ctx.lineTo(r * 2, 0); ctx.stroke(); poly(ctx, p.color, [r * 3.2, 0, r * 1.6, -r * 0.9, r * 1.6, r * 0.9]); },
  lance(ctx, p, r, t, heading) { ctx.rotate(heading); ctx.fillStyle = "#ffffff"; ctx.beginPath(); ctx.moveTo(r * 4, 0); ctx.lineTo(-r * 3, -r * 0.8); ctx.lineTo(-r * 3, r * 0.8); ctx.fill(); },
  rocket(ctx, p, r, t, heading) { ctx.rotate(heading); body(ctx, "#d9dde6", r * 3, r * 1.1); poly(ctx, p.color, [r * 1.5, 0, r * 0.3, -r * 1.05, r * 0.3, r * 1.05]); poly(ctx, p.color, [-r * 1.6, 0, -r * 2.4, -r * 1.2, -r * 1.2, 0, -r * 2.4, r * 1.2]); flame(ctx, -r * 1.7, t); },
  orb(ctx, p, r) { glow(ctx, p.color, r * 3); },
  ironorb(ctx, p, r, t) {
    glow(ctx, "#ff6a2a", r * 2.6); disc(ctx, r * 1.3, "#2b2e38"); disc(ctx, r * 1.3, "rgba(255,120,40,0.25)");
    ctx.strokeStyle = "#ff8a3a"; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(0, 0, r * 1.3, 0, Math.PI * 2); ctx.stroke(); disc(ctx, r * 0.45, "rgba(255,255,255,0.35)", -r * 0.45, -r * 0.45);
  },
  wasp(ctx, p, r, t, heading) {
    ctx.rotate(heading); body(ctx, "#ffd23a", r * 3, r * 1.1); ctx.fillStyle = "#1b1b22";
    for (const x of [-r * 0.5, r * 0.5]) ctx.fillRect(x - r * 0.25, -r * 1.1, r * 0.5, r * 2.2);
    const flap = Math.sin(t * WING_RATE + p.id) * r * 0.5; ctx.fillStyle = "rgba(255,255,255,0.7)";
    ctx.beginPath(); ctx.ellipse(-r * 0.3, -r * 1.4 - flap * 0.5, r * 1.1, r * 0.55, -0.4, 0, Math.PI * 2); ctx.fill();
  },
  grenade(ctx, p, r, t) {
    ctx.rotate(p.vx * 0.01 + p.id); disc(ctx, r * 1.2, "#47563a"); ctx.fillStyle = "#2c3624"; ctx.fillRect(-r * 1.2, -r * 0.15, r * 2.4, r * 0.3);
    const rate = (p.life ?? 2) < 0.6 ? FUSE_BLINK_FAST : FUSE_BLINK_SLOW; ctx.fillStyle = Math.sin(t * rate + p.id) > 0 ? "#ff4a3a" : "#5a1a1a"; ctx.fillRect(-r * 0.3, -r * 1.7, r * 0.6, r * 0.7);
  },
  pot(ctx, p, r) { ctx.fillStyle = "#8a5a3a"; ctx.beginPath(); ctx.moveTo(-r * 1.2, -r); ctx.lineTo(r * 1.2, -r); ctx.lineTo(r * 0.9, r * 1.2); ctx.lineTo(-r * 0.9, r * 1.2); ctx.fill(); ctx.fillStyle = "#c98a5a"; ctx.fillRect(-r * 1.3, -r * 1.3, r * 2.6, r * 0.5); ctx.fillStyle = p.color; ctx.fillRect(-r * 0.7, -r * 1.7, r * 1.4, r * 0.4); },
  wheel(ctx, p, r, t, h, spin) { ctx.rotate(spin * 1.5); disc(ctx, r * 1.2, "#3a3e4a"); disc(ctx, r * 0.6, "#8a90a0"); ctx.strokeStyle = "#6a7080"; ctx.lineWidth = 1.5; for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; ctx.beginPath(); ctx.moveTo(Math.cos(a) * r * 0.6, Math.sin(a) * r * 0.6); ctx.lineTo(Math.cos(a) * r * 1.2, Math.sin(a) * r * 1.2); ctx.stroke(); } },
  firewheel(ctx, p, r, t, h, spin) { glow(ctx, "#ff7a1a", r * 3.4); ctx.rotate(spin * 2); ctx.strokeStyle = "#ffd24a"; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.arc(0, 0, r * 1.1, 0, Math.PI * 2); ctx.stroke(); ctx.strokeStyle = "#fff4c0"; ctx.lineWidth = 1.2; for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * r * 1.1, Math.sin(a) * r * 1.1); ctx.stroke(); } },
  gopher(ctx, p, r, t, heading) { ctx.rotate(heading); body(ctx, "#8a6a45", r * 3, r * 1.3); disc(ctx, r * 0.5, "#e8c48a", r * 1.1, 0); poly(ctx, "#c9ccd6", [r * 1.9, 0, r * 1.2, -r * 0.5, r * 1.2, r * 0.5]); disc(ctx, r * 0.25, "#111", r * 0.7, -r * 0.4); },
  crab(ctx, p, r, t) {
    const step = Math.sin(t * 20 + p.id) * r * 0.35; ctx.fillStyle = "#e0553a"; ctx.beginPath(); ctx.ellipse(0, -r * 0.4, r * 1.3, r * 0.85, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#a83a28"; ctx.lineWidth = 1.2; for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(s * r * 0.6, 0); ctx.lineTo(s * r * 1.3, r * 0.5 + step * s); ctx.moveTo(s * r * 0.2, 0); ctx.lineTo(s * r * 0.6, r * 0.7 - step * s); ctx.stroke(); }
    disc(ctx, r * 0.3, Math.sin(t * 8 + p.id) > 0 ? "#ffffff" : "#ff3a3a", -r * 0.45, -r * 0.9); disc(ctx, r * 0.3, Math.sin(t * 8 + p.id) > 0 ? "#ffffff" : "#ff3a3a", r * 0.45, -r * 0.9);
  },
  tumbler(ctx, p, r, t, h, spin) {
    ctx.rotate(spin * 0.6); disc(ctx, r * 1.05, "#e8f2f8"); ctx.fillStyle = "#a79a86";
    for (let i = 0; i < 7; i++) { const a = i * 2.4 + p.id; ctx.beginPath(); ctx.arc(Math.cos(a) * r * 0.6, Math.sin(a) * r * 0.6, r * 0.22, 0, Math.PI * 2); ctx.fill(); }
    ctx.strokeStyle = "rgba(120,160,190,0.6)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(0, 0, r * 1.05, 0, Math.PI * 2); ctx.stroke();
  },
  flask(ctx, p, r) { ctx.fillStyle = "rgba(190,240,200,0.8)"; ctx.beginPath(); ctx.moveTo(-r * 0.4, -r * 1.4); ctx.lineTo(r * 0.4, -r * 1.4); ctx.lineTo(r * 0.4, -r * 0.4); ctx.lineTo(r * 1.1, r * 1); ctx.lineTo(-r * 1.1, r * 1); ctx.lineTo(-r * 0.4, -r * 0.4); ctx.fill(); ctx.fillStyle = "#58e05a"; ctx.beginPath(); ctx.moveTo(-r * 0.9, r * 0.2); ctx.lineTo(r * 0.9, r * 0.2); ctx.lineTo(r * 1.1, r * 1); ctx.lineTo(-r * 1.1, r * 1); ctx.fill(); },
  gum(ctx, p, r, t) { const wob = 1 + Math.sin(t * 14 + p.id) * 0.12; ctx.scale(wob, 2 - wob); disc(ctx, r * 1.2, "#ff7ac0"); disc(ctx, r * 0.4, "rgba(255,255,255,0.6)", -r * 0.4, -r * 0.4); },
  bird(ctx, p, r, t, heading) {
    ctx.rotate(heading); body(ctx, "#f4f6fb", r * 2.6, r * 0.9); const flap = Math.sin(t * WING_RATE + p.id) * r;
    poly(ctx, p.color, [r * 0.4, 0, -r * 0.6, -r * 0.4 - flap, -r * 1.2, -r * 0.2 - flap]); poly(ctx, p.color, [r * 0.4, 0, -r * 0.6, r * 0.4 + flap, -r * 1.2, r * 0.2 + flap]);
    poly(ctx, "#ff9a2e", [r * 1.7, 0, r * 1.2, -r * 0.3, r * 1.2, r * 0.3]);
  },
  magnet(ctx, p, r, t) {
    glow(ctx, "#b48aff", r * 3.2); disc(ctx, r * 1.1, "#3a2a66"); ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 1.3;
    for (let i = 0; i < 3; i++) { const f = (t * 1.2 + i / 3) % 1; ctx.globalAlpha = 0.7 * (1 - f); ctx.beginPath(); ctx.arc(0, 0, r * (1.4 + f * 2.2), 0, Math.PI * 2); ctx.stroke(); }
    ctx.globalAlpha = 1; poly(ctx, "#ff5a5a", [-r * 0.7, -r * 0.2, -r * 0.2, -r * 0.2, -r * 0.2, r * 0.7, -r * 0.7, r * 0.7]); poly(ctx, "#5ac8ff", [r * 0.7, -r * 0.2, r * 0.2, -r * 0.2, r * 0.2, r * 0.7, r * 0.7, r * 0.7]);
  },
  kite(ctx, p, r, t, heading) { ctx.rotate(heading); poly(ctx, "#ffffff", [r * 2.4, 0, -r * 1.4, -r * 1.5, -r * 0.6, 0, -r * 1.4, r * 1.5]); poly(ctx, p.color, [r * 2.4, 0, -r * 0.6, 0, -r * 1.4, r * 1.5]); glow(ctx, p.color, r * 2); },
  pogo(ctx, p, r, t) {
    const squash = p.vy > 0 ? 1 : 1.15; ctx.scale(1 / squash, squash); disc(ctx, r * 1.2, "#2a2e3a"); disc(ctx, r * 0.5, p.color, -r * 0.3, -r * 0.3);
    ctx.strokeStyle = "#c9ccd6"; ctx.lineWidth = 1.6; ctx.beginPath(); for (let i = 0; i < 5; i++) ctx.lineTo((i % 2 ? 1 : -1) * r * 0.5, r * 1.1 + i * r * 0.3); ctx.stroke();
  },
  limpet(ctx, p, r, t) {
    disc(ctx, r * 1.25, "#3a4050"); disc(ctx, r * 0.8, "#59607a"); ctx.fillStyle = "#ffd24a"; ctx.fillRect(-r * 0.5, -r * 0.3, r, r * 0.6);
    const left = p.life ?? 3; if (p.fixed && left < 9) { ctx.font = `${Math.round(r * 3.2)}px "Futura PT Medium", sans-serif`; ctx.textAlign = "center"; ctx.lineWidth = 3; ctx.strokeStyle = "rgba(0,0,0,0.75)"; ctx.fillStyle = left < 1.2 ? "#ff5a4a" : "#ffffff"; ctx.strokeText(Math.ceil(left), 0, -r * 2); ctx.fillText(Math.ceil(left), 0, -r * 2); }
  },
  disc(ctx, p, r, t, h, spin) { ctx.rotate(spin * 3); poly(ctx, "#d9dde6", [r * 1.6, 0, r * 0.5, r * 0.5, 0, r * 1.6, -r * 0.5, r * 0.5, -r * 1.6, 0, -r * 0.5, -r * 0.5, 0, -r * 1.6, r * 0.5, -r * 0.5]); disc(ctx, r * 0.45, p.color); },
  harpoon(ctx, p, r, t, heading) {
    ctx.rotate(heading); ctx.strokeStyle = "#3a3e4a"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-r * 3, 0); ctx.lineTo(r * 2, 0); ctx.stroke(); poly(ctx, "#d9dde6", [r * 3.2, 0, r * 1.6, -r * 1.1, r * 2, 0, r * 1.6, r * 1.1]);
  },
  stone(ctx, p, r, t, h, spin) { glow(ctx, "#ff7a2a", r * 3.4); ctx.rotate(spin * 0.5); poly(ctx, "#4a3a34", [r * 1.3, 0, r * 0.5, -r * 1.2, -r * 0.8, -r * 1, -r * 1.3, 0.2 * r, -r * 0.4, r * 1.2, r * 0.8, r * 0.9]); poly(ctx, "rgba(255,140,60,0.5)", [r * 0.6, -r * 0.3, 0, -r * 0.6, -r * 0.5, 0, 0, r * 0.5]); },
  gull(ctx, p, r, t) {
    const flap = Math.sin(t * 8 + p.id * 2) * r * 1.2; ctx.fillStyle = "#f4f6fb"; ctx.strokeStyle = "#9aa4b6"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.ellipse(0, 0, r * 1.3, r * 0.6, 0, 0, Math.PI * 2); ctx.fill();
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(s * r * 1.8, -flap - r * 0.6, s * r * 3.2, -flap * 0.4); ctx.quadraticCurveTo(s * r * 1.9, -flap * 0.2, 0, r * 0.4); ctx.fill(); ctx.stroke(); }
    poly(ctx, "#ff9a2e", [r * 1.3 * Math.sign(p.vx || 1), -r * 0.1, r * 2 * Math.sign(p.vx || 1), r * 0.1, r * 1.3 * Math.sign(p.vx || 1), r * 0.3]);
  },
  pie(ctx, p, r, t, h, spin) {
    ctx.rotate(Math.sin(spin * 0.3) * 0.4); const wob = 1 + Math.sin(t * 9 + p.id) * 0.06; ctx.scale(wob, 2 - wob);
    disc(ctx, r * 1.6, "#d9a05a"); disc(ctx, r * 1.25, "#fff6e0"); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; disc(ctx, r * 0.28, "#ffffff", Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9); } disc(ctx, r * 0.4, "#e8283a");
  },
  gift(ctx, p, r, t, h, spin) { ctx.rotate(Math.sin(spin * 0.5) * 0.3); ctx.fillStyle = p.color; ctx.fillRect(-r * 1.3, -r * 1.3, r * 2.6, r * 2.6); ctx.fillStyle = "#fff4c0"; ctx.fillRect(-r * 0.22, -r * 1.3, r * 0.44, r * 2.6); ctx.fillRect(-r * 1.3, -r * 0.22, r * 2.6, r * 0.44); disc(ctx, r * 0.45, "#fff4c0", -r * 0.4, -r * 1.55); disc(ctx, r * 0.45, "#fff4c0", r * 0.4, -r * 1.55); },
  mine(ctx, p, r, t) { disc(ctx, r * 1.3, "#2a2e3a"); ctx.fillStyle = Math.sin(t * 8) > 0 ? "#ff4a3a" : "#5a1a1a"; ctx.beginPath(); ctx.arc(0, -r * 0.2, r * 0.5, 0, Math.PI * 2); ctx.fill(); },
  drill(ctx, p, r, t, heading) { ctx.rotate(heading); poly(ctx, p.color, [r * 2.4, 0, -r * 0.8, -r * 1.2, -r * 0.8, r * 1.2]); },
  arrow(ctx, p, r, t, heading) { ctx.rotate(heading); ctx.strokeStyle = p.color; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-r * 3, 0); ctx.lineTo(r * 2, 0); ctx.moveTo(r * 2, 0); ctx.lineTo(r * 0.8, -r * 0.9); ctx.moveTo(r * 2, 0); ctx.lineTo(r * 0.8, r * 0.9); ctx.stroke(); },
  flame(ctx, p, r, t) { glow(ctx, "#ff8a2a", r * 2.4 * (0.8 + 0.3 * Math.sin(t * 30 + p.id))); },
  bolt(ctx, p, r) { glow(ctx, "#bfe8ff", r * 3); },
  star(ctx, p, r, t, h, spin) { ctx.rotate(spin); ctx.fillStyle = p.color; ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5, rr = i % 2 ? r * 0.7 : r * 1.7; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } ctx.fill(); },
};

/**
 * Command. Draws a projectile according to its `look`, with an optional additive halo (`p.halo`, a colour).
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {object} p - a game projectile: x, y, vx, vy, look, color, r, age, halo
 * @param {number} time - seconds, for blinking and spinning
 */
export function drawProjectile(ctx, p, time) {
  const heading = Math.atan2(p.vy, p.vx), r = Math.max(2, p.r), spin = time * SPIN_RATE + p.id, look = LOOKS[p.look];
  if (p.ropeX !== undefined) { ctx.save(); ctx.strokeStyle = "rgba(230,230,240,0.85)"; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(p.ropeX, p.ropeY); ctx.lineTo(p.x, p.y); ctx.stroke(); ctx.restore(); }
  ctx.save(); ctx.translate(p.x, p.y);
  if (p.halo) glow(ctx, p.halo, r * 4.2);
  if (look) look(ctx, p, r, time, heading, spin);
  else {
    if (!warnedLooks.has(p.look)) { warnedLooks.add(p.look); console.warn("Unknown projectile look: " + p.look); }
    glow(ctx, p.color, r * 2.5);
  }
  ctx.restore();
}

/**
 * Command. Draws a beam or lightning bolt, fading with its age.
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {{x1:number, y1:number, x2:number, y2:number, color:string, width:number, age:number, life:number, kind?:string, pts?:number[][]}} b
 */
export function drawBeam(ctx, b) {
  const fade = 1 - b.age / b.life;
  ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.lineCap = "round"; ctx.lineJoin = "round";
  if (b.kind === "bolt") {
    if (!b.pts) {
      b.pts = [[b.x1, b.y1]];
      const n = Math.max(4, Math.round(Math.hypot(b.x2 - b.x1, b.y2 - b.y1) / 18));
      for (let i = 1; i < n; i++) b.pts.push([b.x1 + (b.x2 - b.x1) * i / n + (Math.random() - 0.5) * 26, b.y1 + (b.y2 - b.y1) * i / n]);
      b.pts.push([b.x2, b.y2]);
    }
    for (const [w, c, a] of [[b.width * 4, b.color, 0.25], [b.width * 1.6, b.color, 0.7], [b.width * 0.6, "#ffffff", 1]]) {
      ctx.globalAlpha = a * fade; ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); b.pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke();
    }
  } else {
    for (const [w, c, a] of [[b.width * 4, b.color, 0.25], [b.width * 2, b.color, 0.6], [b.width * 0.8, "#ffffff", 1]]) {
      ctx.globalAlpha = a * fade; ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(b.x1, b.y1); ctx.lineTo(b.x2, b.y2); ctx.stroke();
    }
  }
  ctx.restore();
}

/**
 * Command. Draws a zone's look: "mine" (blinking light), "static" (electric arcs round a rim), "acid" (a bubbling green pool),
 * "geyser" (a column of water), "devil" (a dust whirl), or a dashed glowing ring for any other name.
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {{x:number, y:number, r:number, look?:string, age:number, life:number}} z
 * @param {number} time
 */
export function drawZone(ctx, z, time) {
  ctx.save(); ctx.translate(z.x, z.y);
  const pulse = 0.5 + 0.5 * Math.sin(time * 4 + z.x), fade = Math.min(1, z.life * 2, z.age * 4);
  if (z.look === "mine") {
    ctx.fillStyle = "#2a2e3a"; ctx.beginPath(); ctx.arc(0, -3, 5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = Math.sin(time * 9) > 0 ? "#ff4a3a" : "#601a1a"; ctx.beginPath(); ctx.arc(0, -4.2, 1.8, 0, Math.PI * 2); ctx.fill();
  } else if (z.look === "static") {
    ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.18 * fade; ctx.fillStyle = "#6ab8ff"; ctx.beginPath(); ctx.arc(0, 0, z.r, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 0.9 * fade; ctx.strokeStyle = "#cfeaff"; ctx.lineWidth = 1.4; ctx.beginPath();
    for (let i = 0; i < ARC_POINTS; i++) { const a = i / ARC_POINTS * Math.PI * 2 + time * 1.5, rr = z.r * (0.96 + 0.08 * Math.sin(time * 30 + i * 7)); ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
    ctx.closePath(); ctx.stroke();
  } else if (z.look === "acid") {
    ctx.globalAlpha = 0.5 * fade; ctx.fillStyle = "#58e05a"; ctx.beginPath(); ctx.ellipse(0, 2, z.r, z.r * 0.35, 0, 0, Math.PI * 2); ctx.fill();
    ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.8 * fade; ctx.fillStyle = "#d8ffb0";
    for (let i = 0; i < 9; i++) { const f = (time * 0.9 + i * 0.37) % 1, bx = Math.sin(i * 12.9) * z.r * 0.8; ctx.beginPath(); ctx.arc(bx, 2 - f * z.r * 0.45, 1.5 + 2 * f, 0, Math.PI * 2); ctx.fill(); }
  } else if (z.look === "geyser") {
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < 5; i++) { const w = z.r * (1 - i * 0.14); ctx.globalAlpha = 0.28 * fade; ctx.fillStyle = "#bfe8ff"; ctx.fillRect(-w / 2 + Math.sin(time * 18 + i) * 2, -z.height, w, z.height); }
    ctx.globalAlpha = 0.7 * fade; ctx.fillStyle = "#ffffff"; ctx.beginPath(); ctx.ellipse(0, -z.height, z.r * 0.9, z.r * 0.4, 0, 0, Math.PI * 2); ctx.fill();
  } else if (z.look === "devil") {
    ctx.globalAlpha = 0.65 * fade; ctx.strokeStyle = "#e8d6b0"; ctx.lineWidth = 2;
    for (let i = 0; i < 9; i++) { const f = i / 8, y = -f * z.height, w = z.r * (0.3 + 0.7 * f), sway = Math.sin(time * 12 + i) * 5; ctx.beginPath(); ctx.ellipse(sway, y, w, w * 0.22, 0, 0, Math.PI * 2); ctx.stroke(); }
  } else {
    ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.25 + 0.3 * pulse; ctx.strokeStyle = "#8fe0ff"; ctx.lineWidth = 2; ctx.setLineDash([6, 6]); ctx.lineDashOffset = -time * 20;
    ctx.beginPath(); ctx.arc(0, 0, z.r, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();
}
