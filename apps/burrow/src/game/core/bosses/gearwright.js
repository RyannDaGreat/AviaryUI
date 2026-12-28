/**
 * Gearwright, the Clockwork Foreman (boss 5, tier 5). A floating machine: a core with a laser eye and two arms. The CORE IS ARMORED until both arms fall, so the first job
 * is to break the arms; the boss bar shows core + both arms together.
 *
 *   Saw arm (1800):    SAW SWING (a cone shows the arc, the arm sweeps through it) and SAW THROW (a line, then a saw flies out and comes back).
 *   Cannon arm (1800): ROCKET VOLLEY (a reticle follows you, locks, three rockets land on it; stand clear of the blast).
 *   Core (4200):       LASER SWEEP (a thin line, then it sweeps across the arena), STEAM VENTS (floor vents puff, then blast a column up: stay off the puffing ones).
 *   Overclock:         both arms gone: the core opens up, spins, throws a SPIN BURST (a curling stream of cog sparks) and everything runs faster. At 33% the vents all fire (STEAM STORM).
 *
 * sfx keys: gear_clank, gear_swing, gear_throw, gear_lock, gear_rocket, gear_laser, gear_vent, gear_overclock.
 */
import {centerOf, playerCenter, angleBetween, makeEntity, stepScript, during, rest, pickWeighted, shoot, floorUnder, steerFlying, sfx, shake, puff, TAU} from "./helpers.js";

const HOVER_ABOVE = 135, HOVER_SPEED = 120, HOVER_ACCEL = 300, SWAY = 120;  // px above the player, px/s, px/s^2, px of side sway
const TOUCH_MUL = 0.5;
const SHOULDER = {x: 72, y: 8}, ARM_REST_SWAY = 6;  // px from the core's centre to each arm's rest position
const SAW_ARM = {w: 40, h: 40, swing: {warn: [1.0, 0.85, 0.75], radius: 178, spread: 1.15, time: 0.5, mul: 2}, throwWarn: 0.85, throwSpeed: 380, throwLen: 400};
const CANNON_ARM = {w: 44, h: 28, reticle: 46, track: 1.4, lock: 0.45, rockets: [3, 3, 4], gap: 0.28, speed: 400};  // reticle radius px, seconds of tracking, seconds the aim is frozen before the first shot
const LASER = {warn: 0.9, len: 560, width: 14, sweep: 2.3, arc: 1.9, rehit: 0.5};  // seconds, px, px, seconds, rad
const VENT = {offsets: [-300, -150, 150, 300], w: 38, h: 150, puff: 0.9, warn: 1.0, hold: 0.6};  // px from the arena middle; blast column size; seconds puffing before the blast
const SPIN = {warn: 0.8, shots: 34, gap: 0.07, turn: 0.4, speed: 210};
const REST = [1.1, 0.8, 0.6];
const COLORS = {gold: [1, 0.8, 0.4], orange: [1, 0.55, 0.2], red: [1, 0.25, 0.15], steam: [0.8, 0.85, 0.9]};
const LIGHT = [[0.5, 0.4, 0.2], [0.6, 0.3, 0.1], [0.7, 0.15, 0.08]];
const SPRITE = {core: 88, arm: {w: 44, h: 16}, saw: 48, cannon: {w: 48, h: 26}, reticle: 32, vent: {w: 24, h: 16}}, FRAME_HZ = 8;

/** Command. Create the core at (x, y) centre px with its two arms in `parts` (the manager adds them). */
export function spawn(game, x, y, def) {
  const b = makeEntity(game, {key: "gearwright", name: def.name, kind: "boss", x, y, w: def.size[0], h: def.size[1], hp: def.hp, defense: def.defense, blood: def.blood});
  Object.assign(b, {def, damage: def.damage.medium, dmgMul: TOUCH_MUL, script: null, wait: 0, hover: true, age: 0, ai: {last: null, spin: 0, overclock: false, reticle: null, vents: [], sway: 0}});
  b.saw = makeArm(game, b, "saw_arm", "Saw Arm", SAW_ARM.w, SAW_ARM.h, -1);
  b.cannon = makeArm(game, b, "cannon_arm", "Cannon Arm", CANNON_ARM.w, CANNON_ARM.h, 1);
  b.parts = [b.saw, b.cannon];
  b.update = (g, dt) => update(g, b, dt);
  b.armored = () => b.parts.some(p => !p.dead);
  b.poolOf = () => [b, ...b.parts];
  b.phaseOf = (g, target) => (b.parts.every(p => p.dead) ? Math.max(target, 2) : target);
  b.onPhase = (g, n) => { if (n === 3) layVents(g, b); const c = centerOf(b); puff(g, c.x, c.y, 26, ["#ffd070", "#ffffff"], 180); };
  b.draw = (batch, g, time) => draw(batch, g, b, time);
  layVents(game, b);
  return b;
}

/** Command. One arm: a part with its own hit points and a place relative to the core. */
function makeArm(game, core, key, name, w, h, side) {
  const c = centerOf(core), hp = core.def.parts[key];
  const arm = makeEntity(game, {key: `gearwright_${key}`, name, kind: "part", x: c.x + side * SHOULDER.x, y: c.y + SHOULDER.y, w, h, hp, defense: core.def.defense, blood: core.def.blood});
  Object.assign(arm, {damage: core.def.damage.medium, dmgMul: 0.8, side, ai: {offset: {x: side * SHOULDER.x, y: SHOULDER.y}, free: false, angle: 0}});
  arm.draw = () => {};  // the core draws the arms
  arm.update = (g, dt) => { arm.flash = Math.max(0, arm.flash - dt); if (!arm.ai.free && !arm.dead) followCore(g, core, arm, dt); };
  arm.onDeath = () => armFell(game, core, arm);
  return arm;
}

/** Command. An arm fell off: sparks, a shake, a message; with both gone the core overclocks. */
function armFell(game, core, arm) {
  const c = centerOf(arm);
  puff(game, c.x, c.y, 30, ["#ffd070", "#9aa0a8", "#ffffff"], 220, {grav: 300, size: 4});
  shake(game, 7, 0.4);
  sfx(game, "boss_part_die", arm);
  if (core.parts.every(p => p.dead)) { core.ai.overclock = true; game.emit("message", {text: "The arms are off. The core opens up and starts to spin.", color: "#ffd8a0"}); sfx(game, "gear_overclock", core); }
}

/** Command. An arm that is not attacking hangs at its shoulder, swaying a little. */
function followCore(game, core, arm, dt) {
  const c = centerOf(core), sway = Math.sin(core.age * 2 + arm.side) * ARM_REST_SWAY;
  arm.x = c.x + arm.ai.offset.x - arm.w / 2; arm.y = c.y + arm.ai.offset.y + sway - arm.h / 2;
}

// ---------------------------------------------------------------- frame

/** Command. One frame: timers, the running attack, hovering, the spin, light. */
function update(game, b, dt) {
  if (b.dead) return;
  b.age += dt;
  b.flash = Math.max(0, b.flash - dt);
  stepScript(b, game, dt, nextAttack);
  if (b.hover) hover(game, b, dt);
  b.ai.spin += dt * (b.ai.overclock ? 6 : 0.4) * game.bosses.speed();
  keepInside(game, b);
  const c = centerOf(b);
  game.addLight(c.x / 16, c.y / 16, LIGHT[b.phase - 1]);
  idleVents(game, b);
}

/** Command. Hover above the player, swaying. */
function hover(game, b, dt) {
  const p = playerCenter(game), s = game.bosses.speed() * (b.ai.overclock ? 1.25 : 1);
  b.dmgMul = TOUCH_MUL;
  steerFlying(b, {x: p.x + Math.sin(b.age * 0.6) * SWAY, y: p.y - HOVER_ABOVE}, {accel: HOVER_ACCEL * s, max: HOVER_SPEED * s}, dt);
}

/** Command. Keep the core inside the arena rectangle. */
function keepInside(game, b) {
  const a = game.bosses.arena();
  b.x = Math.max(a.x - a.rx, Math.min(a.x + a.rx - b.w, b.x));
  b.y = Math.max(a.y - a.ry, Math.min(a.y + a.ry - b.h, b.y));
}

// ---------------------------------------------------------------- steam vents

/** Command. Fix the vents in the floor of the arena (they are part of the room: drawn all the time, deadly only when they blast). */
function layVents(game, b) {
  const a = game.bosses.arena() ?? {x: centerOf(b).x};
  b.ai.vents = VENT.offsets.map(dx => ({x: a.x + dx, y: floorUnder(game, a.x + dx), puffing: 0}));
}

/** Command. Vents puff a little all the time so the player knows where they are; a puffing vent is about to blast. */
function idleVents(game, b) {
  for (const v of b.ai.vents) {
    if (game.rng.next() < (v.puffing > 0 ? 0.6 : 0.02)) game.particles.emit({x: v.x + (game.rng.next() - 0.5) * 10, y: v.y - 4, vx: (game.rng.next() - 0.5) * 20, vy: -60 - game.rng.next() * 40, life: 0.7, size: 3, color: "#dfe6ee", add: true, shrink: true});
    v.puffing = Math.max(0, v.puffing - b.dt);
  }
}

/** Command (generator). The vents in `which` puff, then blast a column upward (a rectangle zone with damage). */
function* ventBlast(b, game, which, stagger = 0) {
  sfx(game, "gear_vent", {x: b.ai.vents[which[0]].x, y: b.ai.vents[which[0]].y});
  which.forEach((i, n) => {
    const v = b.ai.vents[i];
    game.bosses.zones.add({shape: {type: "rect", x: v.x - VENT.w / 2, y: v.y - VENT.h, w: VENT.w, h: VENT.h}, warn: VENT.warn + n * stagger, hold: VENT.hold, dmg: game.bosses.dmg("medium"), kb: 2, color: COLORS.steam, source: "Steam vent",
      debuff: {key: "burning", chance: 0.5, duration: 2},
      track: z => { v.puffing = z.t < z.warn ? 0.3 : 0; },
      onStart: () => { shake(game, 3, 0.2); game.particles.burst(v.x, v.y, 14, {colors: ["#dfe6ee", "#ffffff"], speed: 220, life: 0.7, spread: 0.6, angle: -Math.PI / 2, size: 3}); }});
  });
  yield VENT.warn + which.length * stagger + VENT.hold;
}

// ---------------------------------------------------------------- attack choice

/** Query. Attacks as [weight, generator function, available(b)]. The entries are filtered by what is still attached. */
const sawAlive = b => !b.saw.dead, cannonAlive = b => !b.cannon.dead, always = () => true;
const ATTACKS = [
  [[3, sawSwing, sawAlive], [2, sawThrow, sawAlive], [3, rocketVolley, cannonAlive], [2, laserSweep, always], [2, vents, always]],
  [[3, sawSwing, sawAlive], [2, sawThrow, sawAlive], [3, rocketVolley, cannonAlive], [2.5, laserSweep, always], [2.5, vents, always], [3, spinBurst, b => b.ai.overclock]],
  [[2.5, sawSwing, sawAlive], [2, sawThrow, sawAlive], [2.5, rocketVolley, cannonAlive], [2.5, laserSweep, always], [3, steamStorm, always], [3, spinBurst, b => b.ai.overclock]],
];

/** Command (returns a generator). A weighted pick among the attacks that can run now, avoiding repeats, followed by a rest. */
function nextAttack(b, game) {
  const entries = ATTACKS[b.phase - 1].filter(e => e[2](b)).map(e => [e[0], e[1]]);
  const pick = pickWeighted(game.rng, entries, b.ai.last);
  b.ai.last = pick;
  return (function* () { yield* pick(b, game); yield* rest(b, REST[b.phase - 1] * (b.ai.overclock ? 0.8 : 1)); })();
}

// ---------------------------------------------------------------- attacks

/** Command (generator). The saw arm leaves its shoulder, a cone shows the arc, the arm sweeps through the arc. */
function* sawSwing(b, game) {
  b.hover = false;
  const arm = b.saw, o = SAW_ARM.swing, c0 = centerOf(b), base = angleBetween(c0, playerCenter(game));
  const st = {angle: base};
  arm.ai.free = true;
  sfx(game, "gear_swing", b);
  const zone = game.bosses.zones.add({shape: {type: "cone", x: c0.x, y: c0.y, angle: base, spread: o.spread, len: o.radius + 20}, warn: o.warn[b.phase - 1], hold: o.time, color: COLORS.orange, source: "Saw swing",
    track: z => { const c = centerOf(b); z.shape = {type: "cone", x: c.x, y: c.y, angle: z.t < z.warn - 0.3 ? angleBetween(c, playerCenter(game)) : z.shape.angle, spread: o.spread, len: o.radius + 20}; st.angle = z.shape.angle; }});
  yield* during(b, o.warn[b.phase - 1], k => placeArm(b, arm, st.angle - o.spread / 2 - 0.35, o.radius * (0.35 + 0.65 * k)));
  arm.dmgMul = o.mul;
  const from = st.angle - o.spread / 2 - 0.1, to = st.angle + o.spread / 2 + 0.1;
  yield* during(b, o.time, k => placeArm(b, arm, from + (to - from) * k, o.radius));
  zone.done = true;
  arm.dmgMul = 0.8;
  yield* during(b, 0.4, k => placeArm(b, arm, to, o.radius * (1 - k * 0.6)));
  arm.ai.free = false;
}

/** Command. Put an arm on a circle around the core. */
function placeArm(b, arm, angle, radius) {
  const c = centerOf(b), x = c.x + Math.cos(angle) * radius, y = c.y + Math.sin(angle) * radius;
  arm.vx = (x - arm.w / 2 - arm.x) * 60; arm.vy = (y - arm.h / 2 - arm.y) * 60;
  arm.x = x - arm.w / 2; arm.y = y - arm.h / 2;
}

/** Command (generator). The saw arm throws its blade: a line shows the path, the blade flies out along it and comes back. */
function* sawThrow(b, game) {
  b.hover = false;
  const arm = b.saw, st = {angle: angleBetween(centerOf(arm), playerCenter(game))};
  sfx(game, "gear_throw", b);
  const line = () => { const c = centerOf(arm); return {type: "line", x0: c.x, y0: c.y, x1: c.x + Math.cos(st.angle) * SAW_ARM.throwLen, y1: c.y + Math.sin(st.angle) * SAW_ARM.throwLen, width: 30}; };
  const zone = game.bosses.zones.add({shape: line(), warn: SAW_ARM.throwWarn, hold: 0.7, color: COLORS.orange, source: "Saw throw",
    track: z => { if (z.t < SAW_ARM.throwWarn - 0.3) st.angle = angleBetween(centerOf(arm), playerCenter(game)); z.shape = line(); }});
  yield SAW_ARM.throwWarn;
  const c = centerOf(arm);
  shoot(game, b, "saw_blade", c.x, c.y, st.angle, SAW_ARM.throwSpeed * game.bosses.speed(), {dmg: game.bosses.dmg("medium", 1.1), life: 2.2});
  zone.done = true;
  yield 1.2;
}

/** Command (generator). The cannon locks a reticle on the player; the reticle follows them, then freezes; rockets land on it. */
function* rocketVolley(b, game) {
  b.hover = true;
  const arm = b.cannon, o = CANNON_ARM, n = o.rockets[b.phase - 1], st = {x: 0, y: 0};
  const p0 = playerCenter(game);
  st.x = p0.x; st.y = floorUnder(game, p0.x) - 10;
  sfx(game, "gear_lock", b);
  const zone = game.bosses.zones.add({shape: {type: "circle", x: st.x, y: st.y, r: o.reticle}, warn: o.track, hold: n * o.gap + 0.6, color: COLORS.red, source: "Rocket reticle",
    track: z => { if (z.t < o.track - o.lock) { const p = playerCenter(game); st.x += (p.x - st.x) * 0.12; st.y = floorUnder(game, st.x) - 10; } z.shape = {type: "circle", x: st.x, y: st.y, r: o.reticle}; }});
  b.ai.reticle = st;
  yield o.track;
  for (let i = 0; i < n; i++) {
    const c = centerOf(arm), a = angleBetween(c, st);
    shoot(game, b, "rocket", c.x, c.y, a, o.speed * game.bosses.speed(), {dmg: game.bosses.dmg("heavy", 0.8), life: 3});
    sfx(game, "gear_rocket", arm);
    puff(game, c.x, c.y, 6, ["#ffb070", "#ffffff"], 90);
    yield o.gap;
  }
  zone.done = true;
  b.ai.reticle = null;
  yield 0.5;
}

/** Command (generator). The laser eye: a thin line at the start angle, then it sweeps across the arena. */
function* laserSweep(b, game) {
  b.hover = false;
  const side = game.rng.sign(), c0 = centerOf(b), mid = angleBetween(c0, playerCenter(game)), from = mid - side * LASER.arc / 2, to = mid + side * LASER.arc / 2;
  const sweepK = z => Math.max(0, Math.min(1, (z.t - z.warn) / z.hold));
  const lineAt = (angle) => { const c = centerOf(b); return {type: "line", x0: c.x, y0: c.y, x1: c.x + Math.cos(angle) * LASER.len, y1: c.y + Math.sin(angle) * LASER.len, width: LASER.width}; };
  sfx(game, "gear_laser", b);
  const zone = game.bosses.zones.add({shape: lineAt(from), warn: LASER.warn, hold: LASER.sweep, dmg: game.bosses.dmg("medium", 1.1), kb: 1.5, rehit: LASER.rehit, color: COLORS.red, source: "Laser",
    track: z => { z.shape = lineAt(from + (to - from) * sweepK(z)); },
    predict: (z, ahead) => lineAt(from + (to - from) * Math.max(0, Math.min(1, (z.t + ahead - z.warn) / z.hold)))});
  yield* during(b, LASER.warn + LASER.sweep, () => { b.vx *= 0.9; b.vy *= 0.9; });
  zone.done = true;
}

/** Command (generator). Two vents puff, then blast. */
function* vents(b, game) {
  b.hover = true;
  const n = b.ai.vents.length, first = game.rng.int(0, n - 1), second = (first + 2 + game.rng.int(0, 1)) % n;
  yield* ventBlast(b, game, [first, second]);
}

/** Command (generator). Phase 3: every vent blasts, one after the other. */
function* steamStorm(b, game) {
  b.hover = true;
  const order = b.ai.vents.map((v, i) => i);
  if (game.rng.next() < 0.5) order.reverse();
  yield* ventBlast(b, game, order, 0.35);
}

/** Command (generator). Overclocked: the core spins and throws a curling stream of cog sparks. */
function* spinBurst(b, game) {
  b.hover = false;
  const c0 = centerOf(b);
  sfx(game, "gear_overclock", b);
  game.bosses.zones.add({shape: {type: "circle", x: c0.x, y: c0.y, r: 120}, warn: SPIN.warn, hold: 0.15, color: COLORS.gold, source: "Spin burst", track: z => { const c = centerOf(b); z.shape.x = c.x; z.shape.y = c.y; }});
  yield* during(b, SPIN.warn, () => { b.vx *= 0.9; b.vy *= 0.9; });
  let a = game.rng.next() * TAU;
  const dir = game.rng.sign();
  for (let i = 0; i < SPIN.shots; i++) {
    const c = centerOf(b);
    for (const arm of [0, TAU / 3, (2 * TAU) / 3]) shoot(game, b, "spark_cog", c.x, c.y, a + arm, SPIN.speed * game.bosses.speed(), {dmg: game.bosses.dmg("light", 1.1), life: 3});
    a += dir * SPIN.turn;
    yield SPIN.gap;
  }
}

// ---------------------------------------------------------------- drawing

/** Command. Draw the vents, the arms (link, saw or cannon), the reticle and the core (spinning when overclocked). */
function draw(batch, game, b, time) {
  const c = centerOf(b), alpha = b.alpha ?? 1, flash = b.flash > 0 ? 0.85 : 0, frame = Math.floor(time * FRAME_HZ) % 2;
  for (const v of b.ai.vents) batch.draw("boss_steam_vent", v.x, v.y, {w: SPRITE.vent.w, h: SPRITE.vent.h, ox: SPRITE.vent.w / 2, oy: SPRITE.vent.h});
  for (const arm of b.parts) if (!arm.dead) drawArm(batch, b, arm);
  batch.glow(c.x, c.y, 80, [...LIGHT[b.phase - 1].map(v => v * 1.8), 0.4 * alpha]);
  batch.draw(`boss_gear_core_${b.phase}_${frame}`, c.x, c.y, {w: SPRITE.core, h: SPRITE.core, rot: b.ai.overclock ? b.ai.spin : 0, flash, color: b.armored() ? [0.75, 0.75, 0.8, alpha] : [1, 1, 1, alpha]});
  if (b.ai.reticle) batch.draw("boss_gear_reticle", b.ai.reticle.x, b.ai.reticle.y, {w: SPRITE.reticle * 2, h: SPRITE.reticle * 2, rot: time * 2, add: true, color: [1, 0.3, 0.2, 0.9]});
  game.bosses.drawFx(batch, time);
}

/** Command. Draw one arm: a link from the core's shoulder to the hand, then the saw or the cannon on top. */
function drawArm(batch, b, arm) {  // the cannon keeps one pose: it faces the side it hangs on
  const c = centerOf(b), a = centerOf(arm), len = Math.hypot(a.x - c.x, a.y - c.y), rot = Math.atan2(a.y - c.y, a.x - c.x), flash = arm.flash > 0 ? 0.85 : 0;
  batch.draw("boss_gear_arm", c.x, c.y, {w: len, h: SPRITE.arm.h, ox: 0, oy: SPRITE.arm.h / 2, rot, flash});
  if (arm.key === "gearwright_saw_arm") batch.draw("boss_gear_saw", a.x, a.y, {w: SPRITE.saw, h: SPRITE.saw, rot: b.age * 12, flash});
  else batch.draw("boss_gear_cannon", a.x, a.y, {w: SPRITE.cannon.w, h: SPRITE.cannon.h, flash, flip: arm.side < 0});
}
