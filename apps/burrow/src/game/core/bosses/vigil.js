/**
 * Vigil, the Wakeful Eye (boss 1, tier 1). A flying eyeball. The fight teaches the telegraph language: a coloured line or ring always shows
 * where it will hit, and the player has at least half a second to leave it.
 *
 *   Phase 1 (gold):   hovers above the player; every 6 s calls three Eyelets; TRIPLE DASH along a red line (the line locks 0.4 s before the dash).
 *   Phase 2 (violet): six light motes orbit it and fire homing sparks (each mote shows a ring first); the SEARCHLIGHT cone sweeps (hurts only inside the cone); lights dim.
 *   Phase 3 (red):    radial spark bursts (a ring warns first), a FIVE-DASH chain, swarms of eyelets.
 *
 * sfx keys: vigil_charge, vigil_dash, vigil_call, vigil_burst, vigil_hum.
 */
import {centerOf, playerCenter, angleBetween, distBetween, makeEntity, stepScript, during, rest, pickWeighted, shoot, ring, steerFlying, sfx, shake, puff, shockRing, TAU, evenAngles} from "./helpers.js";
import {spawnProjectile} from "../projectiles.js";

const HOVER_ABOVE = 115;  // px above the player the eye hovers at
const SWAY_AMPLITUDE = 170, SWAY_SPEED = 0.7;  // px and rad/s of its side-to-side drift, so it is never parked over you
const HOVER_SPEED = 150, HOVER_ACCEL = 420;
const TOUCH_DMG_MUL = 0.4, DASH_DMG_MUL = 1.5;  // contact damage share while hovering and while dashing (hovering over you is not a free hit)
const DASH_SPEED = 640, DASH_TIME = 0.42, DASH_LENGTH = 270, DASH_WIDTH = 34;  // px/s, seconds, px, px: the line is a little longer than the dash itself
const DASH_LOCK = 0.4;  // seconds before the dash the line stops tracking the player: enough to step aside at running speed
const DASH_WARN = [0.75, 0.62, 0.52];  // line warning per phase (the design minimum is 0.5 s)
const DASH_COUNT = [3, 3, 5];  // dashes per chain per phase
const EYELET_EVERY = 6, EYELETS_PER_CALL = [3, 3, 5];
const EYELET_LIVE_LIMIT = 12;  // frame time: each live creature is stepped every frame (spawner PERF_CAP is 60); this also keeps the screen readable
const MOTE_COUNT = 6, MOTE_RADIUS = 96, MOTE_SPEED = 1.8, MOTE_REHIT = 0.9;  // orbit: radius px, rad/s; a mote can hurt again after this many seconds
const SPARK_SPEED = 210, SPARK_WARN = 0.55;
const SEARCH_LEN = 340, SEARCH_SPREAD = 0.4, SEARCH_WARN = 1.0, SEARCH_SWEEP = 2.8, SEARCH_ARC = 0.85;  // px, rad full angle, s, s, rad either side of the player
const NOVA_WARN = 0.7, NOVA_RING = 14, NOVA_SPEED = 160, NOVA_RADIUS = 130;
const DARK_PHASE = [0, 0.18, 0.26];  // extra darkness per phase: the lights in the sky go out as it wakes
const RED = [1, 0.25, 0.2], VIOLET = [0.7, 0.5, 1], GOLD = [1, 0.85, 0.4];
const LIGHT_BY_PHASE = [[0.5, 0.45, 0.2], [0.35, 0.25, 0.6], [0.6, 0.12, 0.1]];
const SPRITE = 64, PUPIL = 16, PUPIL_TRAVEL = 11, BLINK_SECONDS = 0.5, FRAME_HZ = 3;

/** Command. Create Vigil at (x, y) centre px. */
export function spawn(game, x, y, def) {
  const b = makeEntity(game, {key: "vigil", name: def.name, kind: "boss", x, y, w: def.size[0], h: def.size[1], hp: def.hp, defense: def.defense, blood: def.blood});
  Object.assign(b, {def, damage: def.damage.medium, dmgMul: TOUCH_DMG_MUL, script: null, wait: 0, hover: true, parts: [], age: 0, ai: {motes: [], lastAttack: null, nextCall: 2.5, blink: 0, lookX: 0, lookY: 0}});
  b.update = (g, dt) => update(g, b, dt);
  b.onPhase = (g, n) => onPhase(g, b, n);
  b.draw = (batch, g, time) => draw(batch, g, b, time);
  return b;
}

// ---------------------------------------------------------------- frame

/** Command. One frame: timers, the running attack, idle hover, the motes' upkeep and lights. */
function update(game, b, dt) {
  if (b.dead) return;
  b.flash = Math.max(0, b.flash - dt);
  b.age += dt;
  b.ai.blink = Math.max(0, b.ai.blink - dt);
  stepScript(b, game, dt, nextAttack);
  if (b.hover) hover(game, b, dt);
  if (b.dying) { b.vx *= 0.9; b.vy *= 0.9; }
  keepInside(game, b);
  upkeepMotes(game, b);
  const c = centerOf(b), [r, g, bl] = LIGHT_BY_PHASE[b.phase - 1];
  game.addLight(c.x / 16, c.y / 16, [r, g, bl]);
  const fx = game.bosses.fx;
  fx.darkness += (DARK_PHASE[b.phase - 1] + (b.ai.dark ?? 0) - fx.darkness) * Math.min(1, dt * 2);
}

/** Command. Idle movement: hover above the player, swaying side to side. */
function hover(game, b, dt) {
  const p = playerCenter(game), s = game.bosses.speed();
  b.dmgMul = TOUCH_DMG_MUL;
  steerFlying(b, {x: p.x + Math.sin(b.age * SWAY_SPEED) * SWAY_AMPLITUDE, y: p.y - HOVER_ABOVE}, {accel: HOVER_ACCEL * s, max: HOVER_SPEED * s}, dt);
}

/** Command. Keep the eye inside the arena rectangle. */
function keepInside(game, b) {
  const a = game.bosses.arena();
  if (!a) return;
  b.x = Math.max(a.x - a.rx, Math.min(a.x + a.rx - b.w, b.x));
  b.y = Math.max(a.y - a.ry, Math.min(a.y + a.ry - b.h, b.y));
}

/** Command. Phase reactions: phase 2 lights the motes, phase 3 pops them into a swarm of eyelets. */
function onPhase(game, b, n) {
  const c = centerOf(b);
  if (n === 2) spawnMotes(game, b);
  if (n === 3) {
    for (const m of b.ai.motes) { m.dead = true; puff(game, m.x, m.y, 8, ["#c8a8ff", "#ffffff"], 100); }
    b.ai.motes = [];
    callEyelets(game, b, EYELETS_PER_CALL[2]);
  }
  b.ai.blink = BLINK_SECONDS;
  puff(game, c.x, c.y, 24, ["#ffe890", "#ffffff"], 160);
}

// ---------------------------------------------------------------- attack choice

/** Query. The attack tables per phase: [weight, generator function]. */
const ATTACKS = [
  [[3, tripleDash], [1.5, callEyeletsAttack]],
  [[2.5, tripleDash], [2.5, searchlight], [2, moteVolley]],
  [[2, fiveDashChain], [3, nova], [1.5, searchlight]],
];

/** Command (returns a generator). Choose the next attack: the eyelet call when it is due, else a weighted pick that avoids repeating. */
function nextAttack(b, game) {
  const ai = b.ai;
  if (b.age >= ai.nextCall && b.phase === 1) { ai.nextCall = b.age + EYELET_EVERY; return withRest(callEyeletsAttack, 1.0)(b, game); }
  if (b.phase === 3 && b.age >= ai.nextCall) { ai.nextCall = b.age + EYELET_EVERY * 2; return withRest(callEyeletsAttack, 0.8)(b, game); }
  const pick = pickWeighted(game.rng, ATTACKS[b.phase - 1], ai.lastAttack);
  ai.lastAttack = pick;
  return withRest(pick, [1.6, 1.1, 0.8][b.phase - 1])(b, game);
}

/** Pure function. Wrap an attack generator function so it is followed by a rest. @example withRest(function* () {}, 1) // a function returning a generator */
function withRest(attack, seconds) {
  return function* (b, game) { yield* attack(b, game); yield* rest(b, seconds); };
}

// ---------------------------------------------------------------- attacks

/** Command (generator). Three dashes along a red line. */
function* tripleDash(b, game) { for (let i = 0; i < DASH_COUNT[b.phase - 1]; i++) yield* dash(b, game); }

/** Command (generator). The long chain of phase 3. */
function* fiveDashChain(b, game) { for (let i = 0; i < DASH_COUNT[2]; i++) yield* dash(b, game); }

/**
 * Command (generator). One dash: the eye stops and shakes, a red line shows its path (tracking the player until DASH_LOCK before the dash), then it shoots along the line.
 */
function* dash(b, game) {
  b.hover = false;
  const warn = DASH_WARN[b.phase - 1], st = {angle: angleBetween(centerOf(b), playerCenter(game))};
  sfx(game, "vigil_charge", b);
  const zone = game.bosses.zones.add({
    shape: lineFrom(centerOf(b), st.angle), warn, hold: DASH_TIME, dmg: 0, color: RED, source: "Vigil dash",
    track: z => { if (z.t < warn - DASH_LOCK) st.angle = angleBetween(centerOf(b), playerCenter(game)); z.shape = lineFrom(centerOf(b), st.angle); },
  });
  yield* during(b, warn, () => { b.vx *= 0.8; b.vy *= 0.8; b.x += (game.rng.next() - 0.5) * 1.2; });
  sfx(game, "vigil_dash", b);
  b.dmgMul = DASH_DMG_MUL;
  const speed = DASH_SPEED * game.bosses.speed();
  yield* during(b, DASH_TIME, k => {
    const s = speed * (1.15 - 0.5 * k), dt = b.dt;
    b.x += Math.cos(st.angle) * s * dt; b.y += Math.sin(st.angle) * s * dt;
    const c = centerOf(b);
    game.particles.emit({x: c.x, y: c.y, life: 0.3, size: 5, color: "#ffe890", add: true, shrink: true});
  });
  zone.done = true;
  yield* during(b, 0.25, () => { b.dmgMul = TOUCH_DMG_MUL; });
}

/** Pure function. The shape of a dash line from a point along an angle. @example lineFrom({x: 0, y: 0}, 0).x1 // DASH_LENGTH */
function lineFrom(c, angle) {
  return {type: "line", x0: c.x, y0: c.y, x1: c.x + Math.cos(angle) * DASH_LENGTH, y1: c.y + Math.sin(angle) * DASH_LENGTH, width: DASH_WIDTH};
}

/** Command (generator). The call: the eye glows, then eyelets pop out around it. */
function* callEyeletsAttack(b, game) {
  b.hover = false;
  const c = centerOf(b);
  sfx(game, "vigil_call", b);
  game.bosses.zones.add({shape: {type: "circle", x: c.x, y: c.y, r: 48}, warn: 0.7, hold: 0.2, color: GOLD, source: "Vigil call", track: z => { const cc = centerOf(b); z.shape.x = cc.x; z.shape.y = cc.y; }});
  yield* during(b, 0.7, k => { b.vx *= 0.9; b.vy *= 0.9; game.particles.emit({x: c.x + (game.rng.next() - 0.5) * 60, y: c.y + (game.rng.next() - 0.5) * 60, life: 0.4, size: 3, color: "#ffe890", add: true, shrink: true}); });
  callEyelets(game, b, EYELETS_PER_CALL[b.phase - 1]);
  yield 0.4;
}

/** Command. Spawn `n` eyelets around the eye (respecting the frame-time limit). */
function callEyelets(game, b, n) {
  const live = game.enemies.filter(e => e.key === "eyelet" && !e.dead).length, c = centerOf(b);
  for (let i = 0; i < Math.min(n, EYELET_LIVE_LIMIT - live); i++) {
    const a = (i / n) * TAU + game.rng.next(), e = game.spawnEnemy("eyelet", c.x + Math.cos(a) * 40, c.y + Math.sin(a) * 40 + 6, {persistent: true});
    e.fightMinion = true;
  }
  puff(game, c.x, c.y, 16, ["#ffe890", "#ffffff"], 130);
}

// ---------------------------------------------------------------- phase 2: motes and searchlight

/** Command. Spawn the ring of orbiting light motes around the eye. */
function spawnMotes(game, b) {
  const c = centerOf(b), dmg = game.bosses.dmg("light");
  b.ai.motes = evenAngles(MOTE_COUNT).map(a => spawnProjectile(game, "light_mote", c.x, c.y, 0, 0, {owner: "enemy", dmg, kb: 1.2, ownerEntity: b, life: 1e6, source: b.name, data: {r: MOTE_RADIUS, w: MOTE_SPEED, a}}));
  b.ai.moteClock = 0;
}

/** Command. A mote can hurt again every MOTE_REHIT seconds (the engine lets a projectile hit a target only once). */
function upkeepMotes(game, b) {
  const ai = b.ai;
  ai.moteClock = (ai.moteClock ?? 0) + b.dt;
  ai.motes = ai.motes.filter(m => !m.dead);
  if (ai.moteClock >= MOTE_REHIT) { ai.moteClock = 0; for (const m of ai.motes) m.hits.clear(); }
}

/** Command (generator). Three motes in turn show a ring and fire a homing spark. */
function* moteVolley(b, game) {
  b.hover = true;
  const motes = b.ai.motes;
  if (motes.length === 0) return;
  for (let i = 0; i < 3; i++) {
    const m = motes[game.rng.int(0, motes.length - 1)];
    game.bosses.zones.add({
      shape: {type: "circle", x: m.x, y: m.y, r: 18}, warn: SPARK_WARN, hold: 0.1, color: VIOLET, source: "mote",
      track: z => { z.shape.x = m.x; z.shape.y = m.y; },
      onStart: () => { if (!m.dead) shoot(game, b, "spark_homing", m.x, m.y, angleBetween(m, playerCenter(game)), SPARK_SPEED, {dmg: game.bosses.dmg("light"), life: 3}); sfx(game, "vigil_burst", m, 0.5); },
    });
    yield 0.8;
  }
  yield 0.6;
}

/** Command (generator). The searchlight: a cone appears off to one side, then sweeps across the player. Lights dim while it runs. */
function* searchlight(b, game) {
  b.hover = false;
  const side = game.rng.sign(), p = playerCenter(game), c0 = centerOf(b), base = angleBetween(c0, p);
  const from = base - side * SEARCH_ARC, to = base + side * SEARCH_ARC, st = {angle: from};
  sfx(game, "vigil_charge", b);
  const zone = game.bosses.zones.add({
    shape: {type: "cone", x: c0.x, y: c0.y, angle: from, spread: SEARCH_SPREAD, len: SEARCH_LEN}, warn: SEARCH_WARN, hold: SEARCH_SWEEP, dmg: game.bosses.dmg("medium"), kb: 1, rehit: 0.7, color: GOLD, source: "Vigil's searchlight",
    track: z => {
      const c = centerOf(b), k = Math.max(0, Math.min(1, (z.t - z.warn) / z.hold));
      st.angle = from + (to - from) * k;
      z.shape = {type: "cone", x: c.x, y: c.y, angle: st.angle, spread: SEARCH_SPREAD, len: SEARCH_LEN};
      if (z.t >= z.warn) for (let d = 40; d < SEARCH_LEN; d += 60) game.addLight((c.x + Math.cos(st.angle) * d) / 16, (c.y + Math.sin(st.angle) * d) / 16, [0.9, 0.85, 0.55]);
    },
    predict: (z, ahead) => { const c = centerOf(b), k = Math.max(0, Math.min(1, (z.t + ahead - z.warn) / z.hold)); return {type: "cone", x: c.x, y: c.y, angle: from + (to - from) * k, spread: SEARCH_SPREAD, len: SEARCH_LEN}; },
  });
  b.ai.dark = 0.12;
  yield* during(b, SEARCH_WARN + SEARCH_SWEEP, () => { b.vx *= 0.9; b.vy *= 0.9; });
  b.ai.dark = 0;
  zone.done = true;
}

// ---------------------------------------------------------------- phase 3: nova

/** Command (generator). A ring shows around the eye, then two rings of sparks fly out, the second turned half a step so the gaps change. */
function* nova(b, game) {
  b.hover = false;
  const c = centerOf(b);
  sfx(game, "vigil_charge", b);
  game.bosses.zones.add({shape: {type: "circle", x: c.x, y: c.y, r: NOVA_RADIUS}, warn: NOVA_WARN, hold: 0.15, color: RED, source: "Vigil burst", track: z => { const cc = centerOf(b); z.shape.x = cc.x; z.shape.y = cc.y; }});
  yield* during(b, NOVA_WARN, () => { b.vx *= 0.9; b.vy *= 0.9; });
  for (let i = 0; i < 2; i++) {
    const cc = centerOf(b);
    ring(game, b, "spark", cc.x, cc.y, NOVA_RING, NOVA_SPEED * (1 + 0.25 * i), {dmg: game.bosses.dmg("light"), life: 4, kb: 1}, (i * TAU) / NOVA_RING / 2 + game.rng.next());
    shockRing(game, cc.x, cc.y, 60, ["#ff8a7a", "#ffffff"], 20);
    sfx(game, "vigil_burst", b);
    shake(game, 2, 0.15);
    yield 0.5;
  }
}

// ---------------------------------------------------------------- drawing

/** Command. Draw the eye (pulse frame by phase), the pupil looking at the player, the eyelid on a phase change, motes' glow. */
function draw(batch, game, b, time) {
  const c = centerOf(b), p = playerCenter(game), look = angleBetween(c, p), d = Math.min(PUPIL_TRAVEL, distBetween(c, p) / 8);
  const flash = b.flash > 0 ? 0.85 : 0, alpha = b.alpha ?? 1, tint = b.invulnerable ? [1, 1, 1, alpha * 0.8] : [1, 1, 1, alpha];
  const frame = Math.floor(time * FRAME_HZ) % 2;
  batch.glow(c.x, c.y, 70, [...LIGHT_BY_PHASE[b.phase - 1].map(v => v * 1.6), 0.45 * alpha]);
  batch.draw(`boss_vigil_${b.phase}_${frame}`, c.x, c.y, {w: SPRITE, h: SPRITE, flash, color: tint});
  batch.draw("boss_vigil_pupil", c.x + Math.cos(look) * d, c.y + Math.sin(look) * d, {w: PUPIL, h: PUPIL, flash, color: tint});
  if (b.ai.blink > 0) batch.draw("boss_vigil_lid", c.x, c.y - SPRITE / 4 + (1 - b.ai.blink / BLINK_SECONDS) * SPRITE / 2, {w: SPRITE, h: SPRITE / 2, color: tint});
  game.bosses.drawFx(batch, time);
}

