/**
 * Pyrrhos, Warden of the Cinderdeep (boss 6, tier 6). A knight in living fire, fought on the dais of the Warden's hall, an island between two lava channels (the arena walls keep both of you on it). He walks at you, leaps, swings a huge sword.
 *
 *   Phase 1 (orange): GEYSERS (cracks glow on the floor, then lava shoots up out of them), LEAP SLAM (a ring shows where he lands; the slam sends a fire wave each way: jump it).
 *   Phase 2 (white-gold): the LAVA RISES (bubbling patches show where it surges up for a few seconds), FIRE WALL (a tall wall of flame sweeps along the floor: double jump it),
 *                     JUDGEMENT (red marks on the floor; swords fall on them).
 *   Phase 3 (red):    EMBER RAIN (a band shows; embers fall inside it), TWO-HIT COMBO (two arcs show at once: step in, step out), and a SHIELD (900 hit points of flame plate)
 *                     that makes him armored until it breaks.
 *
 * The lava surges are drawn and tested as danger zones; no world tile is changed (the fight leaves the hall as it found it).
 * sfx keys: pyr_step, pyr_leap, pyr_slam, pyr_swing, pyr_geyser, pyr_surge, pyr_wall, pyr_sword, pyr_shield.
 */
import {centerOf, playerCenter, makeEntity, stepScript, stepGround, during, rest, pickWeighted, groundWave, dropFrom, floorUnder, lobVelocity, sfx, shake, puff, shockRing, approachValue} from "./helpers.js";
import {TILE} from "../../consts.js";

const WALK = [62, 72, 82], WALK_ACCEL = 600, STOP_DISTANCE = 190;  // px/s per phase, px/s^2, he stops this close to the player
const GRAVITY = 1500, MAX_FALL = 700, STEP_UP = 3 * TILE;  // he climbs onto and off the dais
const TOUCH_MUL = 0.6;
const GEYSER = {count: [4, 5, 5], spacing: 64, warn: 0.95, stagger: 0.14, hold: 0.55, w: 34, h: 150};  // cracks around the player, px between, seconds, seconds between cracks, seconds a geyser stands, px
const LEAP = {warn: [1.0, 0.9, 0.8], lock: 0.35, time: 0.85, radius: 66, wave: 270, recover: 0.8};  // seconds of ring, seconds the ring stops following, seconds in the air, px, px/s, seconds
const SURGE = {count: [0, 3, 3], w: 112, h: 52, warn: 1.2, hold: 2.2, rehit: 0.5, stagger: 0.3};  // patches per phase, patch size px, seconds of bubbling, seconds the lava stands up, seconds between repeated burns
const WALL = {warn: 0.95, length: 520, speed: 230};  // a flame wall sweeps along the floor
const SWORDS = {count: [3, 4, 5], warn: 0.85, gap: 0.3, height: 420, speed: 800, radius: 20};  // red marks, seconds, seconds between marks, drop height px, fall speed px/s, mark radius px
const RAIN = {warn: 0.9, w: 150, h: 340, hold: 1.8, rate: 14};  // the band: width px, height px, seconds of rain, drops per second
const COMBO = {warn1: 0.7, warn2: 1.15, reach: 118, spread: 1.5, hold: 0.16, step: 90};  // first arc and second arc (seconds after start), sword reach px, arc width rad, step px he takes between hits
const SHIELD = {w: 36, h: 96, front: 34};  // hit box px and px in front of his body
const REST = [1.4, 1.0, 0.8];
const COLORS = {fire: [1, 0.5, 0.15], gold: [1, 0.9, 0.5], red: [1, 0.2, 0.15]};
const LIGHT = [[0.8, 0.4, 0.1], [0.9, 0.7, 0.3], [0.9, 0.2, 0.1]];
const SPRITE = {w: 104, h: 120}, SHIELD_SPRITE = 128, CRACK = {w: 32, h: 8}, GEYSER_SPRITE = {w: 20, h: 64}, FRAME_HZ = 4;

/** Command. Create Pyrrhos standing at floor level `y` (px), centred on x, with his shield part (phase 3) not yet raised. */
export function spawn(game, x, y, def) {
  const [w, h] = def.size;
  const b = makeEntity(game, {key: "pyrrhos", name: def.name, kind: "boss", x, y: y - h / 2 - 1, w, h, hp: def.hp, defense: def.defense, blood: def.blood});
  Object.assign(b, {def, damage: def.damage.heavy, dmgMul: TOUCH_MUL, script: null, wait: 0, hover: true, parts: [], age: 0, shield: null,
    ai: {last: null, pose: "stand", cracks: [], geysers: [], surges: [], airborne: false, swing: 0}});
  b.update = (g, dt) => update(g, b, dt);
  b.armored = () => !!b.shield && !b.shield.dead;
  b.onPhase = (g, n) => { if (n === 3) raiseShield(g, b); const c = centerOf(b); puff(g, c.x, c.y, 30, ["#ffd070", "#ff7a3a", "#ffffff"], 200); };
  b.draw = (batch, g, time) => draw(batch, g, b, time);
  return b;
}

// ---------------------------------------------------------------- frame

/** Command. One frame: timers, the running attack, walking, the shield, light, the hall's glow. */
function update(game, b, dt) {
  if (b.dead) return;
  b.age += dt;
  b.flash = Math.max(0, b.flash - dt);
  stepScript(b, game, dt, nextAttack);
  if (b.hover) walk(game, b, dt); else if (!b.ai.airborne) b.vx *= 0.8;
  stepGround(game, b, dt, {gravity: GRAVITY, maxFall: MAX_FALL, stepUp: b.ai.airborne ? 0 : STEP_UP});
  keepInside(game, b);
  if (b.shield && !b.shield.dead) placeShield(b);
  const c = centerOf(b);
  game.addLight(c.x / 16, c.y / 16, LIGHT[b.phase - 1]);
  game.bosses.fx.darkness += ((b.phase === 3 ? 0.12 : 0) - game.bosses.fx.darkness) * Math.min(1, dt);
}

/** Command. Walk toward the player and stop a sword's reach away. Nothing moves while the fight is paused (the intro). */
function walk(game, b, dt) {
  if (!b.onGround || b.paused) return;  // in the air he keeps the speed he left the ground with
  const p = playerCenter(game), c = centerOf(b), dx = p.x - c.x, s = game.bosses.speed();
  b.dmgMul = TOUCH_MUL;
  b.facing = dx >= 0 ? 1 : -1;
  const wants = Math.abs(dx) > STOP_DISTANCE;
  b.vx = approachValue(b.vx, wants ? Math.sign(dx) * WALK[b.phase - 1] * s : 0, WALK_ACCEL * dt);
  b.ai.pose = Math.abs(b.vx) > 1 ? "walk" : "stand";
}

/** Command. Keep him inside the hall's side walls. */
function keepInside(game, b) {
  const a = game.bosses.arena();
  b.x = Math.max(a.x - a.rx, Math.min(a.x + a.rx - b.w, b.x));
}

// ---------------------------------------------------------------- shield

/** Command. Phase 3: the flame plate rises in front of him. */
function raiseShield(game, b) {
  const hp = b.def.parts.shield, c = centerOf(b);
  const s = makeEntity(game, {key: "pyrrhos_shield", name: "Flame Plate", kind: "part", x: c.x, y: c.y, w: SHIELD.w, h: SHIELD.h, hp, defense: 0, blood: b.def.blood});
  Object.assign(s, {damage: b.def.damage.medium, dmgMul: 0.5});
  s.draw = () => {};  // the knight draws the plate
  s.update = (g, dt) => { s.flash = Math.max(0, s.flash - dt); };
  s.onDeath = () => { const sc = centerOf(s); puff(game, sc.x, sc.y, 36, ["#ffd070", "#ff7a3a", "#ffffff"], 220, {grav: 200, size: 4}); shake(game, 7, 0.4); sfx(game, "boss_part_die", s); game.emit("message", {text: "The flame plate breaks.", color: "#ffd8a0"}); };
  b.shield = s;
  b.parts.push(s);
  game.bosses.addEntity(s);
  placeShield(b);
  sfx(game, "pyr_shield", b);
}

/** Command. The plate hangs in front of him, on the side he faces. */
function placeShield(b) {
  const s = b.shield, c = centerOf(b);
  s.x = c.x + b.facing * (b.w / 2 + SHIELD.front) - s.w / 2; s.y = c.y - s.h / 2;
}

// ---------------------------------------------------------------- attack choice

const ATTACKS = [
  [[3, geysers], [3, leapSlam]],
  [[2, geysers], [2.5, leapSlam], [2.5, lavaSurge], [2, fireWall], [2.5, judgement]],
  [[2, leapSlam], [2, fireWall], [2.5, judgement], [2.5, emberRain], [3, combo], [1.5, geysers]],
];

/** Command (returns a generator). A weighted pick that avoids repeating, then a rest (he keeps walking during it). */
function nextAttack(b, game) {
  const pick = pickWeighted(game.rng, ATTACKS[b.phase - 1], b.ai.last);
  b.ai.last = pick;
  return (function* () { yield* pick(b, game); yield* rest(b, REST[b.phase - 1]); })();
}

// ---------------------------------------------------------------- attacks

/** Command (generator). Cracks glow on the floor around the player, then lava shoots up out of them. */
function* geysers(b, game) {
  b.hover = true;
  const n = GEYSER.count[b.phase - 1], p = playerCenter(game), zones = game.bosses.zones;
  sfx(game, "pyr_geyser", b);
  for (let i = 0; i < n; i++) {
    const x = p.x + (i - (n - 1) / 2) * GEYSER.spacing + (game.rng.next() - 0.5) * 24, floorY = floorUnder(game, x), crack = {x, y: floorY, until: 0};
    b.ai.cracks.push(crack);
    zones.add({shape: {type: "rect", x: x - GEYSER.w / 2, y: floorY - GEYSER.h, w: GEYSER.w, h: GEYSER.h}, warn: GEYSER.warn + i * GEYSER.stagger, hold: GEYSER.hold, dmg: game.bosses.dmg("medium"), kb: 2, color: COLORS.fire, source: "Lava geyser",
      debuff: {key: "burning", chance: 0.6, duration: 3},
      onStart: () => { crack.until = b.age + GEYSER.hold; shake(game, 2, 0.15); game.particles.burst(x, floorY, 12, {colors: ["#ff7a3a", "#ffd070"], speed: 240, life: 0.6, spread: 0.5, angle: -Math.PI / 2, size: 3, add: true}); },
      onEnd: () => { b.ai.cracks = b.ai.cracks.filter(c => c !== crack); }});
  }
  yield GEYSER.warn + n * GEYSER.stagger + GEYSER.hold;
}

/** Command (generator). He crouches, a ring tracks the player and locks, he leaps to it and slams; a fire wave runs each way. */
function* leapSlam(b, game) {
  b.hover = false;
  const warn = LEAP.warn[b.phase - 1], st = {x: playerCenter(game).x}, a = game.bosses.arena();
  b.ai.pose = "crouch";
  sfx(game, "pyr_leap", b);
  const ringShape = () => ({type: "circle", x: st.x, y: floorUnder(game, st.x) - 4, r: LEAP.radius});
  const zone = game.bosses.zones.add({shape: ringShape(), warn: warn + LEAP.time, hold: 0.2, dmg: game.bosses.dmg("heavy"), kb: 3, color: COLORS.red, source: "Leap slam",
    track: z => { if (z.t < warn - LEAP.lock) st.x = Math.max(a.x - a.rx + 40, Math.min(a.x + a.rx - 40, playerCenter(game).x)); z.shape = ringShape(); }});
  yield warn;
  const c = centerOf(b), v = lobVelocity(st.x - c.x, floorUnder(game, st.x) - (b.y + b.h), LEAP.time, GRAVITY);
  b.vx = v.vx; b.vy = v.vy; b.ai.airborne = true; b.ai.pose = "leap"; b.facing = b.vx >= 0 ? 1 : -1;
  b.dmgMul = 0;  // the ring does the damage: flying overhead is not a hit
  yield* during(b, LEAP.time, () => {});
  b.vx = 0;
  while (!b.onGround) yield b.dt;  // never slam in mid air: wait for the ground
  b.ai.airborne = false; b.ai.pose = "slam"; b.dmgMul = TOUCH_MUL;
  shake(game, 9, 0.4);
  const y = b.y + b.h, cx = centerOf(b).x;
  puff(game, cx, y, 30, ["#ffd070", "#ff7a3a"], 220, {grav: 300, size: 4});
  shockRing(game, cx, y, 90, ["#ffb060", "#ffffff"], 26);
  sfx(game, "pyr_slam", b);
  for (const dir of [-1, 1]) groundWave(game, b, "magma_wave", cx + dir * (b.w / 2 + 10), y - 8, dir, LEAP.wave * game.bosses.speed(), {dmg: game.bosses.dmg("medium", 1.1), life: 2.4});
  zone.done = true;
  yield LEAP.recover;
  b.ai.pose = "stand";
}

/** Command (generator). Phase 2: bubbling patches show on the floor; the lava surges up in them and stays up for a while. */
function* lavaSurge(b, game) {
  b.hover = true;
  const n = SURGE.count[b.phase - 1], p = playerCenter(game), a = game.bosses.arena();
  sfx(game, "pyr_surge", b);
  for (let i = 0; i < n; i++) {
    const x = Math.max(a.x - a.rx + SURGE.w, Math.min(a.x + a.rx - SURGE.w, p.x + (i - (n - 1) / 2) * (SURGE.w + 40) + (game.rng.next() - 0.5) * 60)), floorY = floorUnder(game, x), patch = {x, y: floorY, until: 0, from: 0};
    b.ai.surges.push(patch);
    game.bosses.zones.add({shape: {type: "rect", x: x - SURGE.w / 2, y: floorY - SURGE.h, w: SURGE.w, h: SURGE.h}, warn: SURGE.warn + i * SURGE.stagger, hold: SURGE.hold, dmg: game.bosses.dmg("medium", 1.2), kb: 1, rehit: SURGE.rehit, color: COLORS.fire, source: "Rising lava",
      debuff: {key: "burning", chance: 1, duration: 3}, onStart: () => { patch.from = b.age; patch.until = b.age + SURGE.hold; }, onEnd: () => { b.ai.surges = b.ai.surges.filter(s => s !== patch); }});
  }
  yield SURGE.warn + n * SURGE.stagger + 0.4;
}

/** Command (generator). Phase 2: a tall wall of flame sweeps along the floor from him toward the player. A line shows its path first. */
function* fireWall(b, game) {
  b.hover = false;
  const c = centerOf(b), dir = playerCenter(game).x >= c.x ? 1 : -1, y = b.y + b.h;
  b.facing = dir; b.ai.pose = "swing";
  sfx(game, "pyr_wall", b);
  const zone = game.bosses.zones.add({shape: {type: "line", x0: c.x, y0: y - 12, x1: c.x + dir * WALL.length, y1: y - 12, width: 24}, warn: WALL.warn, hold: 0.2, color: COLORS.fire, source: "Fire wall"});
  yield WALL.warn;
  groundWave(game, b, "fire_wall", c.x + dir * (b.w / 2 + 12), y - 8, dir, WALL.speed * game.bosses.speed(), {dmg: game.bosses.dmg("medium", 1.2), life: WALL.length / WALL.speed + 0.4});
  zone.done = true;
  yield 0.6;
  b.ai.pose = "stand";
}

/** Command (generator). Phase 2 and 3: red marks on the floor where the player stands (each mark follows them until it locks); swords fall on the marks. */
function* judgement(b, game) {
  b.hover = true;
  const n = SWORDS.count[b.phase - 1];
  sfx(game, "pyr_sword", b);
  for (let i = 0; i < n; i++) {
    const st = {x: playerCenter(game).x};
    game.bosses.zones.add({shape: {type: "circle", x: st.x, y: floorUnder(game, st.x) - 6, r: SWORDS.radius}, warn: SWORDS.warn, hold: SWORDS.height / SWORDS.speed, color: COLORS.red, source: "Judgement",
      track: z => { if (z.t < SWORDS.warn - 0.3) st.x = playerCenter(game).x; z.shape = {type: "circle", x: st.x, y: floorUnder(game, st.x) - 6, r: SWORDS.radius}; },
      onStart: () => dropFrom(game, b, "judgement_sword", st.x, floorUnder(game, st.x), SWORDS.height, {dmg: game.bosses.dmg("heavy", 0.9), vy: SWORDS.speed, life: 2})});
    yield SWORDS.gap;
  }
  yield SWORDS.warn + 0.8;
}

/** Command (generator). Phase 3: a band shows overhead-down; embers fall inside it for a few seconds. */
function* emberRain(b, game) {
  b.hover = true;
  const a = game.bosses.arena(), p = playerCenter(game), x = Math.max(a.x - a.rx + RAIN.w / 2, Math.min(a.x + a.rx - RAIN.w / 2, p.x)), floorY = floorUnder(game, x);
  sfx(game, "pyr_geyser", b);
  game.bosses.zones.add({shape: {type: "rect", x: x - RAIN.w / 2, y: floorY - RAIN.h, w: RAIN.w, h: RAIN.h}, warn: RAIN.warn, hold: RAIN.hold, color: COLORS.gold, source: "Ember rain"});
  yield RAIN.warn;
  const drops = Math.round(RAIN.rate * RAIN.hold);
  for (let i = 0; i < drops; i++) {
    dropFrom(game, b, "ember_rain", x + (game.rng.next() - 0.5) * RAIN.w, floorY, RAIN.h, {dmg: game.bosses.dmg("light", 1.3), vy: 300, life: 1.5});
    yield RAIN.hold / drops;
  }
  yield 0.5;
}

/** Command (generator). Phase 3: two sword arcs, both shown at once: the first right in front, the second a step forward. */
function* combo(b, game) {
  b.hover = false;
  const dir = playerCenter(game).x >= centerOf(b).x ? 1 : -1, zones = game.bosses.zones;
  b.facing = dir;
  const arc = (warn, reach) => zones.add({shape: arcShape(b, dir, reach), warn, hold: COMBO.hold, dmg: game.bosses.dmg("heavy"), kb: 3, color: COLORS.red, source: "Sword arc", track: z => { z.shape = arcShape(b, dir, reach); }});
  arc(COMBO.warn1, COMBO.reach);
  arc(COMBO.warn2, COMBO.reach + 14);
  sfx(game, "pyr_swing", b);
  b.ai.pose = "swing_a";
  yield COMBO.warn1;
  b.ai.pose = "swing_a"; shake(game, 3, 0.12);
  yield* during(b, COMBO.warn2 - COMBO.warn1, k => { b.vx = dir * (COMBO.step / (COMBO.warn2 - COMBO.warn1)) * (k < 0.5 ? 1 : 0); b.ai.pose = k < 0.7 ? "stand" : "swing_b"; });
  b.vx = 0; b.ai.pose = "swing_b"; shake(game, 5, 0.2);
  yield COMBO.hold + 0.5;
  b.ai.pose = "stand";
}

/** Pure function. The cone of a sword arc in front of the body. @example arcShape({x: 0, y: 0, w: 40, h: 80}, 1, 100).angle // 0 */
function arcShape(b, dir, reach) {
  const c = centerOf(b);
  return {type: "cone", x: c.x, y: c.y + 6, angle: dir > 0 ? 0 : Math.PI, spread: COMBO.spread, len: reach + b.w / 2};
}

// ---------------------------------------------------------------- drawing

/** Command. Draw the floor cracks, surge bubbles and geysers, the knight (pose by state), the shield. */
function draw(batch, game, b, time) {
  const c = centerOf(b), alpha = b.alpha ?? 1, flash = b.flash > 0 ? 0.85 : 0, foot = b.y + b.h, frame = Math.floor(time * FRAME_HZ) % 2;
  for (const k of b.ai.cracks) {
    batch.draw("boss_crack", k.x, k.y, {w: CRACK.w, h: CRACK.h, ox: CRACK.w / 2, oy: CRACK.h, add: true, emit: true, color: [1, 0.6, 0.2, 0.9]});
    if (k.until > b.age) batch.draw("boss_geyser", k.x, k.y, {w: GEYSER_SPRITE.w * 1.6, h: GEYSER.h, ox: GEYSER_SPRITE.w * 0.8, oy: GEYSER.h, add: true, emit: true});
  }
  for (const s of b.ai.surges) if (s.until > b.age) batch.rect(s.x - SURGE.w / 2, s.y - SURGE.h, SURGE.w, SURGE.h, [1, 0.45, 0.1, 0.85], {add: true, emit: true});
  const pose = {stand: `stand_${frame}`, walk: `walk_${frame}`, crouch: "stand_0", leap: "leap", slam: "slam", swing: "swing_a", swing_a: "swing_a", swing_b: "swing_b"}[b.ai.pose];
  batch.glow(c.x, c.y, 100, [...LIGHT[b.phase - 1].map(v => v * 1.8), 0.4 * alpha]);
  batch.draw(`boss_pyrrhos_${b.phase}_${pose}`, c.x, foot, {w: SPRITE.w, h: SPRITE.h, ox: SPRITE.w / 2, oy: SPRITE.h, flip: b.facing < 0, flash, color: [1, 1, 1, alpha]});
  if (b.shield && !b.shield.dead) { const s = centerOf(b.shield); batch.draw("boss_pyrrhos_shield", s.x, s.y, {w: SHIELD_SPRITE, h: SHIELD_SPRITE, flip: b.facing < 0, flash: b.shield.flash > 0 ? 0.85 : 0}); }
  game.bosses.drawFx(batch, time);
}

