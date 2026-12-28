/**
 * The Hollow Sovereign (boss 7, tier 7). A crown and two hands rise from the altar in the vault's long, low hall. Nothing is under the crown.
 *
 *   Hands (3500 each): SLAP (a column of shadow shows where; the hand crashes down and is stuck in the floor for a moment: hit it), SWEEP (a line along the floor, then the hand
 *                      sweeps across the whole hall: jump it), GRASP (a ring closes on you and stuns for a breath).
 *   Crown (9000):      takes a quarter damage while a hand lives. VOID BEAMS (two lines, then two beams sweep the floor), STAR RAIN (marks on the floor, stars fall on them), WISPS (a cone, then slow homing wisps).
 *   Phase 2 (66%):     the crown shines and the vault goes dark: only the crown, the hands and the shots give light.
 *   Phase 3 (hands gone): UNMASKED. The crown lowers to the middle of the hall and the face behind it is a hole. Bullet patterns: SPIRAL (curling arms), AIMED FANS (a cone, then a fan, three times),
 *                      ECLIPSE (the light goes out; a slow ring with a gap that points at you; then a second ring with the gap on the other side).
 *
 * sfx keys: sov_slap, sov_sweep, sov_grasp, sov_beam, sov_stars, sov_wisp, sov_spiral, sov_fan, sov_eclipse.
 */
import {centerOf, playerCenter, angleBetween, makeEntity, stepScript, during, rest, pickWeighted, shoot, ring, coneFan, lineDash, dropFrom, floorUnder, steerFlying, sfx, shake, puff, shockRing, approachValue, TAU} from "./helpers.js";

const HOVER_SPEED = 150, HOVER_ACCEL = 360, CROWN_TOP = 40, CROWN_LOW = 62, FOLLOW = 0.45, SWAY = 90;  // px/s, px/s^2, px below the ceiling (P1-2 and P3), share of the player's x she follows, px of sway
const TOUCH_MUL = 0.5, HAND_TOUCH = 0.8;
const HAND_HOME = {x: 250, y: 70}, HAND_SPEED = 520;  // px from the crown sideways and down, px/s a hand flies to its place
const HAND = {w: 44, h: 44};
const SLAP = {warn: [1.0, 0.85, 0.85], lock: 0.35, width: 84, stuck: 0.9, hold: 0.25};
const SWEEP = {warn: 0.95, speed: 600, time: 1.5, length: 960, width: 40, lift: 22};  // line length covers the hall; the hand moves at floor height
const GRASP = {warn: 1.0, radius: 62, hold: 0.35, stun: 0.5};
const BEAMS = {warn: 1.0, sweep: 2.0, arc: 1.0, len: 520, width: 14, rehit: 0.5};
const STARS = {count: [5, 6, 7], warn: 0.9, stagger: 0.14, height: 150, speed: 500, radius: 22};
const WISPS = {warn: 0.85, lock: 0.3, count: 4, spread: 0.9, speed: 190, len: 380};
const SPIRAL = {warn: 0.8, shots: 56, gap: 0.07, turn: 0.33, speed: 165, arms: 3};
const FANS = {count: 5, spread: 0.7, speed: 230, warn: [0.85, 0.6, 0.6], len: 420};
const ECLIPSE = {warn: 0.9, radius: 150, count: 30, speed: 120, gap: 0.8, dark: 0.75};
const DARK = [0, 0.25, 0.45];  // blackout by phase
const REST = [1.4, 1.0, 0.7];
const CROWN_SHIELD = 0.25;  // damage share the crown takes while a hand lives
const COLORS = {violet: [0.7, 0.5, 1], white: [0.9, 0.9, 1], red: [1, 0.35, 0.4]};
const LIGHT = [[0.35, 0.3, 0.55], [0.5, 0.35, 0.8], [0.8, 0.8, 1]];
const SPRITE = {crown: {w: 112, h: 92}, hand: 72, cloak: {w: 88, h: 72}}, FRAME_HZ = 3;

/** Command. Create the crown at (x, y) px (the altar's spawn point) with two hands in `parts`. */
export function spawn(game, x, y, def) {
  const a = game.bosses.arena() ?? {x, y, ry: 80, rx: 480};
  const b = makeEntity(game, {key: "sovereign", name: def.name, kind: "boss", x, y: a.y - a.ry + CROWN_TOP + def.size[1] / 2, w: def.size[0], h: def.size[1], hp: def.hp, defense: def.defense, blood: def.blood});
  Object.assign(b, {def, damage: def.damage.medium, dmgMul: TOUCH_MUL, script: null, wait: 0, hover: true, age: 0, ai: {last: null, dark: 0, eclipse: 0, face: 0}});
  b.hands = [-1, 1].map(side => makeHand(game, b, side));
  b.parts = b.hands;
  b.update = (g, dt) => update(g, b, dt);
  b.damageTaken = () => (handsAlive(b).length > 0 ? CROWN_SHIELD : 1);
  b.poolOf = () => [b, ...b.hands];
  b.phaseOf = (g, target) => (handsAlive(b).length === 0 ? 3 : Math.min(target, 2));
  b.onPhase = (g, n) => { const c = centerOf(b); puff(g, c.x, c.y, 34, ["#e8e0ff", "#ffffff", "#b8aef0"], 200); if (n === 3) sfx(g, "sov_eclipse", b); };
  b.draw = (batch, g, time) => draw(batch, g, b, time);
  return b;
}

/** Query. The hands that are still alive. */
const handsAlive = b => b.hands.filter(h => !h.dead);

/** Command. One hand: a part with its own hit points, resting beside the crown. */
function makeHand(game, crown, side) {
  const c = centerOf(crown), hp = crown.def.parts.hand;
  const h = makeEntity(game, {key: "sovereign_hand", name: "Sovereign's Hand", kind: "part", x: c.x + side * HAND_HOME.x, y: c.y + HAND_HOME.y, ...HAND, hp, defense: crown.def.defense, blood: crown.def.blood});
  Object.assign(h, {damage: crown.def.damage.medium, dmgMul: HAND_TOUCH, side, ai: {busy: false, pose: "open", stuck: false}});
  h.draw = () => {};  // the crown draws the hands (one pass, right order)
  h.update = (g, dt) => { h.flash = Math.max(0, h.flash - dt); if (!h.ai.busy && !h.dead) restHand(g, crown, h, dt); };
  h.onDeath = () => { const hc = centerOf(h); puff(game, hc.x, hc.y, 34, ["#e8e0ff", "#b8aef0", "#ffffff"], 220, {grav: 100, size: 4}); shake(game, 7, 0.4); sfx(game, "boss_part_die", h); };
  return h;
}

/** Command. A hand not attacking drifts to its place beside the crown. */
function restHand(game, crown, h, dt) {
  const c = centerOf(crown), hc = centerOf(h), tx = c.x + h.side * HAND_HOME.x + Math.sin(crown.age * 1.4 + h.side) * 14, ty = c.y + HAND_HOME.y + Math.cos(crown.age * 1.1 + h.side) * 10;
  h.vx = approachValue(h.vx, Math.max(-HAND_SPEED, Math.min(HAND_SPEED, (tx - hc.x) * 5)), 2400 * dt); h.vy = approachValue(h.vy, Math.max(-HAND_SPEED, Math.min(HAND_SPEED, (ty - hc.y) * 5)), 2400 * dt);
  h.x += h.vx * dt; h.y += h.vy * dt;
  h.ai.pose = "open";
}

// ---------------------------------------------------------------- frame

/** Command. One frame: timers, the running attack, hovering, light and the blackout. */
function update(game, b, dt) {
  if (b.dead) return;
  b.age += dt;
  b.flash = Math.max(0, b.flash - dt);
  stepScript(b, game, dt, nextAttack);
  if (b.hover) hover(game, b, dt);
  keepInside(game, b);
  const c = centerOf(b), fx = game.bosses.fx, target = Math.max(DARK[b.phase - 1], b.ai.eclipse);
  game.addLight(c.x / 16, c.y / 16, LIGHT[b.phase - 1]);
  for (const h of handsAlive(b)) { const hc = centerOf(h); game.addLight(hc.x / 16, hc.y / 16, [0.3, 0.25, 0.5]); }
  fx.darkness += (target - fx.darkness) * Math.min(1, dt * 2);
}

/** Command. Idle: the crown floats near the top, leaning toward the player's side; in phase 3 she comes down into the middle. */
function hover(game, b, dt) {
  const a = game.bosses.arena(), p = playerCenter(game), s = game.bosses.speed(), top = a.y - a.ry + (b.phase === 3 ? CROWN_LOW : CROWN_TOP) + b.h / 2;
  b.dmgMul = TOUCH_MUL;
  steerFlying(b, {x: a.x + (p.x - a.x) * FOLLOW + Math.sin(b.age * 0.8) * SWAY, y: top}, {accel: HOVER_ACCEL * s, max: HOVER_SPEED * s}, dt);
}

/** Command. Keep the crown inside the hall. */
function keepInside(game, b) {
  const a = game.bosses.arena();
  b.x = Math.max(a.x - a.rx, Math.min(a.x + a.rx - b.w, b.x));
  b.y = Math.max(a.y - a.ry, Math.min(a.y + a.ry - b.h, b.y));
}

// ---------------------------------------------------------------- attack choice

const ATTACKS = [
  [[3, slap], [2.5, sweep], [2, grasp], [2, voidBeams], [1.5, wisps]],
  [[2, slap], [2, sweep], [1.5, grasp], [2, voidBeams], [2.5, starRain], [2, wisps]],
  [[3, spiral], [3, aimedFans], [3, eclipse], [1.5, starRain]],
];

/** Command (returns a generator). The hand attacks need a live hand: filtered. A weighted pick that avoids repeating, then a rest. */
function nextAttack(b, game) {
  const handAttack = new Set([slap, sweep, grasp]), live = handsAlive(b).length > 0;
  const entries = ATTACKS[b.phase - 1].filter(e => live || !handAttack.has(e[1]));
  const pick = pickWeighted(game.rng, entries, b.ai.last);
  b.ai.last = pick;
  return (function* () { yield* pick(b, game); yield* rest(b, REST[b.phase - 1]); })();
}

/** Query. A random live hand. */
const anyHand = (b, game) => { const live = handsAlive(b); return live[game.rng.int(0, live.length - 1)]; };

// ---------------------------------------------------------------- hand attacks

/** Command. Fly a hand to a point (px, centre) in `seconds`. */
function* moveHand(b, h, tx, ty, seconds) {
  const from = centerOf(h);
  yield* during(b, seconds, k => { const e = k * k * (3 - 2 * k); h.vx = (tx - from.x) / seconds; h.vy = (ty - from.y) / seconds; h.x = from.x + (tx - from.x) * e - h.w / 2; h.y = from.y + (ty - from.y) * e - h.h / 2; });
  h.vx = h.vy = 0;
}

/** Command (generator). The hand rises over the player; a column of shadow shows; it crashes down and sticks in the floor for a moment. */
function* slap(b, game) {
  b.hover = true;
  const h = anyHand(b, game), a = game.bosses.arena(), st = {x: playerCenter(game).x}, ceilY = a.y - a.ry + h.h / 2 + 4, warn = SLAP.warn[b.phase - 1];
  h.ai.busy = true; h.ai.pose = "slap";
  sfx(game, "sov_slap", h);
  const column = () => { const floorY = floorUnder(game, st.x); return {type: "rect", x: st.x - SLAP.width / 2, y: ceilY - h.h / 2, w: SLAP.width, h: floorY - ceilY + h.h / 2}; };
  const zone = game.bosses.zones.add({shape: column(), warn, hold: SLAP.hold, dmg: game.bosses.dmg("heavy"), kb: 1, color: COLORS.violet, source: "Slap",
    track: z => { if (z.t < warn - SLAP.lock) st.x = playerCenter(game).x; z.shape = column(); }});
  yield* moveHand(b, h, st.x, ceilY, warn * 0.55);
  yield* during(b, warn * 0.45 - 0.08, () => { h.x += (st.x - h.w / 2 - h.x) * 0.2; });
  h.ai.pose = "slap";
  const floorY = floorUnder(game, st.x);
  yield* moveHand(b, h, st.x, floorY - h.h / 2, 0.08);
  shake(game, 7, 0.3); puff(game, st.x, floorY, 18, ["#e8e0ff", "#b8aef0"], 200, {grav: 300});
  h.ai.stuck = true; h.dmgMul = 0;
  yield SLAP.stuck;
  h.ai.stuck = false; h.dmgMul = HAND_TOUCH; zone.done = true;
  yield* moveHand(b, h, centerOf(b).x + h.side * HAND_HOME.x, centerOf(b).y + HAND_HOME.y, 0.5);
  h.ai.busy = false;
}

/** Command (generator). A line shows along the floor from one side; the hand flies across the whole hall at floor height. */
function* sweep(b, game) {
  b.hover = true;
  const h = anyHand(b, game), a = game.bosses.arena(), dir = h.side < 0 ? 1 : -1, floorY = floorUnder(game, a.x);
  h.ai.busy = true; h.ai.pose = "point";
  sfx(game, "sov_sweep", h);
  const startX = a.x - dir * (a.rx - 30), y = floorY - SWEEP.lift;
  yield* moveHand(b, h, startX, y, 0.6);
  h.ai.pose = "fist";
  yield* lineDash(game, h, {warn: SWEEP.warn, lock: 0.3, speed: SWEEP.speed, time: SWEEP.time, length: SWEEP.length, width: SWEEP.width, color: COLORS.violet, source: "Sweep", dmgMul: 2, restMul: HAND_TOUCH, dt: () => b.dt, angle: dir > 0 ? 0 : Math.PI,
    onFrame: c => game.particles.emit({x: c.x, y: c.y + 10, life: 0.3, size: 4, color: "#b8aef0", add: true, shrink: true})});
  yield* moveHand(b, h, centerOf(b).x + h.side * HAND_HOME.x, centerOf(b).y + HAND_HOME.y, 0.5);
  h.ai.busy = false;
}

/** Command (generator). A ring closes on the player's place; the fist crashes there and stuns a breath. */
function* grasp(b, game) {
  b.hover = true;
  const h = anyHand(b, game), p = playerCenter(game), st = {x: p.x, y: p.y};
  h.ai.busy = true; h.ai.pose = "open";
  sfx(game, "sov_grasp", h);
  const zone = game.bosses.zones.add({shape: {type: "circle", x: st.x, y: st.y, r: GRASP.radius}, warn: GRASP.warn, hold: GRASP.hold, dmg: game.bosses.dmg("medium", 1.1), kb: 0, color: COLORS.red, source: "Grasp",
    debuff: {key: "stunned", chance: 1, duration: GRASP.stun},
    track: z => { if (z.t < GRASP.warn - 0.35) { const pp = playerCenter(game); st.x = pp.x; st.y = pp.y; } z.shape = {type: "circle", x: st.x, y: st.y, r: GRASP.radius}; }});
  yield* moveHand(b, h, st.x, st.y - 90, GRASP.warn * 0.7);
  h.ai.pose = "fist";
  yield* during(b, GRASP.warn * 0.3, () => { h.x += (st.x - h.w / 2 - h.x) * 0.25; h.y += (st.y - h.h / 2 - h.y) * 0.25; });
  shake(game, 4, 0.2);
  yield GRASP.hold + 0.2;
  zone.done = true;
  yield* moveHand(b, h, centerOf(b).x + h.side * HAND_HOME.x, centerOf(b).y + HAND_HOME.y, 0.5);
  h.ai.busy = false;
}

// ---------------------------------------------------------------- crown attacks

/** Command (generator). Two lines from the crown, then two beams sweep toward each other across the floor. */
function* voidBeams(b, game) {
  b.hover = false;
  const sweepK = z => Math.max(0, Math.min(1, (z.t - z.warn) / z.hold)), down = Math.PI / 2;
  const lineAt = angle => { const c = centerOf(b); return {type: "line", x0: c.x, y0: c.y, x1: c.x + Math.cos(angle) * BEAMS.len, y1: c.y + Math.sin(angle) * BEAMS.len, width: BEAMS.width}; };
  sfx(game, "sov_beam", b);
  const zones = [-1, 1].map(side => game.bosses.zones.add({shape: lineAt(down + side * BEAMS.arc), warn: BEAMS.warn, hold: BEAMS.sweep, dmg: game.bosses.dmg("medium", 1.1), kb: 1, rehit: BEAMS.rehit, color: COLORS.violet, source: "Void beam",
    track: z => { z.shape = lineAt(down + side * BEAMS.arc * (1 - 2 * sweepK(z))); },
    predict: (z, ahead) => lineAt(down + side * BEAMS.arc * (1 - 2 * Math.max(0, Math.min(1, (z.t + ahead - z.warn) / z.hold))))}));
  yield* during(b, BEAMS.warn + BEAMS.sweep, () => { b.vx *= 0.9; b.vy *= 0.9; });
  for (const z of zones) z.done = true;
}

/** Command (generator). Marks on the floor; a star falls on each. */
function* starRain(b, game) {
  b.hover = true;
  const n = STARS.count[b.phase - 1], a = game.bosses.arena(), p = playerCenter(game);
  sfx(game, "sov_stars", b);
  for (let i = 0; i < n; i++) {
    const x = i === 0 ? p.x : Math.max(a.x - a.rx + 40, Math.min(a.x + a.rx - 40, p.x + (game.rng.next() - 0.5) * 520)), floorY = floorUnder(game, x), fall = STARS.height / STARS.speed;
    game.bosses.zones.add({shape: {type: "circle", x, y: floorY - 6, r: STARS.radius}, warn: STARS.warn + i * STARS.stagger, hold: fall, color: COLORS.white, source: "Star",
      onStart: () => dropFrom(game, b, "star_rain", x, floorY, STARS.height, {dmg: game.bosses.dmg("medium"), vy: STARS.speed, life: 1.5})});
  }
  yield STARS.warn + n * STARS.stagger + 0.7;
}

/** Command (generator). A cone, then a fan of slow homing wisps. */
function* wisps(b, game) {
  b.hover = false;
  sfx(game, "sov_wisp", b);
  yield* coneFan(game, b, {key: "void_wisp", ...WISPS, color: COLORS.violet, dmg: game.bosses.dmg("light", 1.2), life: 5, source: "Wisps", dt: () => b.dt});
  yield 0.4;
}

// ---------------------------------------------------------------- phase 3: the bullet dance

/** Command (generator). Curling arms of bolts from the crown; a ring shows first. The curl reverses halfway. */
function* spiral(b, game) {
  b.hover = false;
  const c0 = centerOf(b);
  sfx(game, "sov_spiral", b);
  game.bosses.zones.add({shape: {type: "circle", x: c0.x, y: c0.y, r: 100}, warn: SPIRAL.warn, hold: 0.15, color: COLORS.violet, source: "Spiral", track: z => { const c = centerOf(b); z.shape.x = c.x; z.shape.y = c.y; }});
  yield* during(b, SPIRAL.warn, () => { b.vx *= 0.9; b.vy *= 0.9; });
  let a = game.rng.next() * TAU;
  const dir = game.rng.sign();
  for (let i = 0; i < SPIRAL.shots; i++) {
    const c = centerOf(b);
    for (let arm = 0; arm < SPIRAL.arms; arm++) shoot(game, b, "hollow_bolt", c.x, c.y, a + (arm * TAU) / SPIRAL.arms, SPIRAL.speed * game.bosses.speed(), {dmg: game.bosses.dmg("light", 1.1), life: 4});
    a += dir * SPIRAL.turn * (i < SPIRAL.shots / 2 ? 1 : -1);
    yield SPIRAL.gap;
  }
  yield 0.4;
}

/** Command (generator). Three aimed fans: each is shown by a cone first. */
function* aimedFans(b, game) {
  b.hover = false;
  sfx(game, "sov_fan", b);
  for (const warn of FANS.warn) {
    yield* coneFan(game, b, {key: "hollow_bolt", count: FANS.count, spread: FANS.spread, speed: FANS.speed, warn, lock: 0.3, len: FANS.len, color: COLORS.red, dmg: game.bosses.dmg("light", 1.3), life: 4, source: "Fan", dt: () => b.dt});
    yield 0.25;
  }
  yield 0.3;
}

/** Command (generator). Eclipse: the light goes out, a ring shows, a slow ring with a gap toward the player, then a second ring with the gap turned the other way. */
function* eclipse(b, game) {
  b.hover = false;
  const c0 = centerOf(b);
  sfx(game, "sov_eclipse", b);
  b.ai.eclipse = ECLIPSE.dark;
  game.bosses.zones.add({shape: {type: "circle", x: c0.x, y: c0.y, r: ECLIPSE.radius}, warn: ECLIPSE.warn, hold: 0.15, color: COLORS.white, source: "Eclipse", track: z => { const c = centerOf(b); z.shape.x = c.x; z.shape.y = c.y; }});
  yield* during(b, ECLIPSE.warn, () => { b.vx *= 0.9; b.vy *= 0.9; });
  for (let i = 0; i < 2; i++) {
    const c = centerOf(b), toPlayer = angleBetween(c, playerCenter(game));
    ring(game, b, "hollow_bolt_big", c.x, c.y, ECLIPSE.count, ECLIPSE.speed * game.bosses.speed(), {dmg: game.bosses.dmg("medium", 0.9), life: 5}, (i * TAU) / ECLIPSE.count / 2, {angle: toPlayer + i * 0.6, width: ECLIPSE.gap});
    shockRing(game, c.x, c.y, 80, ["#e8e0ff", "#ffffff"], 24);
    shake(game, 3, 0.2);
    yield 1.1;
  }
  b.ai.eclipse = 0;
  yield 0.5;
}

// ---------------------------------------------------------------- drawing

/** Command. Draw the cloak, the hands and the crown (the cloak is gone in phase 3: nothing is under the crown). */
function draw(batch, game, b, time) {
  const c = centerOf(b), alpha = b.alpha ?? 1, flash = b.flash > 0 ? 0.85 : 0, frame = Math.floor(time * FRAME_HZ) % 2;
  if (b.phase < 3) batch.draw("boss_sov_cloak", c.x, c.y + 48, {w: SPRITE.cloak.w, h: SPRITE.cloak.h, color: [1, 1, 1, alpha * 0.9]});
  for (const h of handsAlive(b)) { const hc = centerOf(h); batch.draw(`boss_sov_hand_${h.ai.pose}`, hc.x, hc.y, {w: SPRITE.hand, h: SPRITE.hand, flip: h.side > 0, flash: h.flash > 0 ? 0.85 : 0, color: [1, 1, 1, alpha]}); if (h.ai.stuck) batch.glow(hc.x, hc.y, 40, [1, 1, 0.6, 0.5 + 0.3 * Math.sin(time * 14)]); }
  batch.glow(c.x, c.y, 90, [...LIGHT[b.phase - 1].map(v => v * 1.6), 0.4 * alpha]);
  batch.draw(`boss_sov_crown_${b.phase}_${frame}`, c.x, c.y, {w: SPRITE.crown.w, h: SPRITE.crown.h, flash, color: [1, 1, 1, alpha]});
  game.bosses.drawFx(batch, time);
}

