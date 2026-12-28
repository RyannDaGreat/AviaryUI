/**
 * Queen Amberwing (boss 3, tier 3). A flying queen bee in her honey chamber.
 *
 *   Phase 1 (gold):   CHARGE (a line, then a dash), STINGER FAN (a cone shows where the fan goes), DRONES (three drones come out of the comb).
 *   Phase 2 (orange): two GUARDS orbit her. While a guard lives she is ARMORED (shots bounce off): kill the guards to open her. A guard breaks off to DIVE at you along a
 *                     line. She lobs SUNSAP: red circles mark where, and sap puddles slow you.
 *   Phase 3 (red):    BEE NOVA (a ring warns, then rings of stingers with turning gaps), BEE SPIRAL (a spinning stream), RAGE DASH (three dashes that drip sunsap).
 *
 * sfx keys: queen_buzz, queen_charge, queen_dash, queen_fan, queen_call, queen_nova.
 */
import {centerOf, playerCenter, angleBetween, makeEntity, clampToEllipse, stepScript, during, rest, pickWeighted, shoot, fan, ring, lineDash, coneFan, markAndLob, steerFlying, sfx, shake, puff, shockRing, TAU} from "./helpers.js";

const HOVER_SIDE = 170, HOVER_ABOVE = 85, HOVER_SPEED = 170, HOVER_ACCEL = 480;  // px sideways of the player, px above, px/s, px/s^2
const SIDE_SWAP_SECONDS = 4.5, MIDDLE_BAND = 100;  // near the arena's middle she changes side this often (s); further out she stays on the middle's side (px band)
const TOUCH_MUL = 0.4, DASH_MUL = 1.4;  // contact damage share while hovering and dashing
const DASH = {warn: [0.8, 0.7, 0.6], lock: 0.4, speed: 620, time: 0.45, length: 330, width: 36};
const CHARGE_STANDOFF = 150, CHARGE_STEER = 320;  // px to the side of the player she lines up, px/s of her lining up
const CHAMBER_FIT = 0.85;  // share of the arena's half sizes the queen's centre may use
const CHARGE_ABOVE = 120;  // px above the player a charge starts: the dash comes down at an angle (sidestep it)
const CHARGES = [2, 3, 3];  // dashes per charge attack
const FAN = {warn: 0.85, lock: 0.3, count: 7, spread: 1.0, speed: 330, cone: 360};  // seconds, seconds, shots, rad full spread, px/s, px cone length
const DRONES = {count: 3, live: 6, ring: 46};  // per call, most alive at once (frame time: every live creature is stepped every frame), px from the queen
const GUARD = {touch: 0.8, r: 78, w: 1.7, size: 30, dive: {warn: 0.8, lock: 0.35, speed: 520, time: 0.5, length: 260, width: 28}};  // orbit radius px, rad/s, hit box px, guard dive line
const SAP = {count: 3, spread: 80, warn: 0.85, flight: 0.9, radius: 32};  // sunsap volley
const NOVA = {warn: 0.75, radius: 140, rings: 3, count: 18, speed: 150};
const SPIRAL = {warn: 0.7, shots: 30, gap: 0.075, turn: 0.52, speed: 200};  // shots, seconds between, rad per shot (the stream curls), px/s
const RAGE = {drip: 0.14, dashes: 3};  // seconds between sap drips during a rage dash
const REST = [1.3, 1.0, 0.75];
const COLORS = {gold: [1, 0.8, 0.3], orange: [1, 0.55, 0.15], red: [1, 0.3, 0.2]};
const LIGHT = [[0.6, 0.45, 0.1], [0.7, 0.35, 0.08], [0.75, 0.15, 0.08]];
const SPRITE = {w: 104, h: 84}, GUARD_SPRITE = 40, SHIELD_SPRITE = 100, FRAME_HZ = 10, FRAMES = 4;

/** Command. Create the queen at (x, y) centre px. */
export function spawn(game, x, y, def) {
  const b = makeEntity(game, {key: "amberwing", name: def.name, kind: "boss", x, y, w: def.size[0], h: def.size[1], hp: def.hp, defense: def.defense, blood: def.blood});
  Object.assign(b, {def, damage: def.damage.medium, dmgMul: TOUCH_MUL, script: null, wait: 0, hover: true, parts: [], age: 0, ai: {side: 1, last: null, nextSwap: SIDE_SWAP_SECONDS, sapped: 0}});
  b.update = (g, dt) => update(g, b, dt);
  b.armored = () => guards(b).length > 0;
  b.onPhase = (g, n) => { if (n === 2) spawnGuards(g, b); b.ai.sapped = 0; puff(g, centerOf(b).x, centerOf(b).y, 24, ["#ffe890", "#ffffff"], 170); };
  b.draw = (batch, g, time) => draw(batch, g, b, time);
  return b;
}

// ---------------------------------------------------------------- frame

/** Query. The live guards of the queen. */
const guards = b => b.parts.filter(p => !p.dead);

/** Command. One frame: timers, the running attack, idle hover, the guards, light. */
function update(game, b, dt) {
  if (b.dead) return;
  b.age += dt;
  b.flash = Math.max(0, b.flash - dt);
  stepScript(b, game, dt, nextAttack);
  if (b.hover) hover(game, b, dt);
  keepInside(game, b);
  const c = centerOf(b);
  b.facing = playerCenter(game).x >= c.x ? 1 : -1;
  game.addLight(c.x / 16, c.y / 16, LIGHT[b.phase - 1]);
}

/** Command. Idle movement: float beside and above the player on the side of the arena's middle (so the player is never pinned against a wall by her), swapping sides when the player is near the middle. */
function hover(game, b, dt) {
  const p = playerCenter(game), a = game.bosses.arena(), s = game.bosses.speed();
  if (Math.abs(p.x - a.x) > MIDDLE_BAND) b.ai.side = Math.sign(a.x - p.x);
  else if (b.age >= b.ai.nextSwap) { b.ai.side = -b.ai.side; b.ai.nextSwap = b.age + SIDE_SWAP_SECONDS; }
  b.dmgMul = TOUCH_MUL;
  steerFlying(b, {x: p.x + b.ai.side * HOVER_SIDE + Math.sin(b.age * 1.3) * 30, y: p.y - HOVER_ABOVE + Math.sin(b.age * 2) * 14}, {accel: HOVER_ACCEL * s, max: HOVER_SPEED * s}, dt);
}

/** Command. Keep the queen inside the chamber: an ellipse a little smaller than the arena rectangle (the chamber is round; the walls are rock). */
function keepInside(game, b) {
  const a = game.bosses.arena(), c = centerOf(b), q = clampToEllipse(c.x, c.y, a.x, a.y, a.rx * CHAMBER_FIT, a.ry * CHAMBER_FIT);
  b.x = q.x - b.w / 2; b.y = q.y - b.h / 2;
}

// ---------------------------------------------------------------- guards

/** Command. Phase 2: two guards come out of the comb and orbit her. */
function spawnGuards(game, b) {
  const hp = b.def.parts.guard;
  for (const a of [0, Math.PI]) {
    const c = centerOf(b), g = makeEntity(game, {key: "amberwing_guard", name: "Hive Guard", kind: "part", x: c.x, y: c.y, w: GUARD.size, h: GUARD.size, hp, defense: 4, blood: b.def.blood});
    Object.assign(g, {damage: b.def.damage.medium, dmgMul: GUARD.touch, hitSound: "boss_hit", ai: {angle: a, dive: false}});
    g.update = (gg, dt) => updateGuard(gg, b, g, dt);
    g.onDeath = () => { puff(game, g.x, g.y, 20, ["#ffe890", "#b8861a"], 170); shake(game, 3, 0.2); sfx(game, "boss_part_die", g); };
    g.draw = (batch, gg, time) => drawGuard(batch, g, time);
    b.parts.push(g);
    game.bosses.addEntity(g);
  }
}

/** Command. A guard orbits the queen unless it is diving. */
function updateGuard(game, b, g, dt) {
  g.flash = Math.max(0, g.flash - dt);
  if (g.dead || g.ai.dive) return;
  g.ai.angle += GUARD.w * dt * game.bosses.speed();
  const c = centerOf(b), tx = c.x + Math.cos(g.ai.angle) * GUARD.r, ty = c.y + Math.sin(g.ai.angle) * GUARD.r * 0.7;
  g.x = tx - g.w / 2; g.y = ty - g.h / 2;
  g.vx = 0; g.vy = 0;
}

/** Command (generator). A guard breaks off and dives at the player along a line, then flies back into the orbit. */
function* guardDive(b, game) {
  const live = guards(b);
  if (live.length === 0) return;
  const g = live[game.rng.int(0, live.length - 1)];
  g.ai.dive = true;
  const o = {...GUARD.dive, color: COLORS.orange, source: "Guard dive", dmgMul: 1.6, restMul: 1, dt: () => b.dt};
  yield* lineDash(game, g, o);
  const back = {x: 0, y: 0};
  yield* during(b, 0.5, () => {
    const c = centerOf(b), gc = centerOf(g);
    back.x = c.x + Math.cos(g.ai.angle) * GUARD.r; back.y = c.y + Math.sin(g.ai.angle) * GUARD.r * 0.7;
    g.x += (back.x - gc.x) * 0.2; g.y += (back.y - gc.y) * 0.2;
  });
  g.ai.dive = false;
}

// ---------------------------------------------------------------- attack choice

const ATTACKS = [
  [[3, charge], [2.5, stingerFan], [1.5, callDrones]],
  [[2, charge], [2, stingerFan], [2.5, guardDive], [2.5, sunsap]],
  [[2.5, beeNova], [2, beeSpiral], [2.5, rageDash], [1.5, stingerFan]],
];

/** Command (returns a generator). A weighted pick that avoids repeating, followed by a rest. */
function nextAttack(b, game) {
  const pick = pickWeighted(game.rng, ATTACKS[b.phase - 1], b.ai.last);
  b.ai.last = pick;
  return (function* () { yield* pick(b, game); yield* rest(b, REST[b.phase - 1]); })();
}

// ---------------------------------------------------------------- attacks

/** Command (generator). Dash options for the queen in her current phase. */
const dashOptions = (b, over = {}) => ({...DASH, warn: DASH.warn[b.phase - 1], color: COLORS.orange, source: "Queen's charge", dmgMul: DASH_MUL, restMul: TOUCH_MUL, dt: () => b.dt, ...over});

/** Command. The queen flies to a spot beside and above the player: the charge then comes down at an angle along the line (leave it sideways). */
function lineUp(game, b, side, dt) {
  const p = playerCenter(game), c = centerOf(b), s = game.bosses.speed();
  b.vx = Math.max(-CHARGE_STEER, Math.min(CHARGE_STEER, (p.x + side * CHARGE_STANDOFF - c.x) * 4)) * s; b.vy = Math.max(-CHARGE_STEER, Math.min(CHARGE_STEER, (p.y - CHARGE_ABOVE - c.y) * 5)) * s;
  b.x += b.vx * dt; b.y += b.vy * dt;
}

/** Command (generator). Two or three charges: she lines up above and beside the player, the line shows (and follows the player until it locks), she dashes along it. */
function* charge(b, game) {
  b.hover = false;
  for (let i = 0; i < CHARGES[b.phase - 1]; i++) {
    const side = i % 2 === 0 ? b.ai.side : -b.ai.side;
    sfx(game, "queen_charge", b);
    yield* lineDash(game, b, dashOptions(b, {steer: (e, dt) => lineUp(game, b, side, dt), onFrame: c => game.particles.emit({x: c.x, y: c.y, life: 0.3, size: 5, color: "#ffe890", add: true, shrink: true})}));
    sfx(game, "queen_dash", b);
    yield 0.15;
  }
}

/** Command (generator). A cone appears toward the player and locks; then a fan of stingers flies down it (a second, tighter fan in the later phases). */
function* stingerFan(b, game) {
  b.hover = false;
  const o = {key: "stinger", ...FAN, len: FAN.cone, color: COLORS.gold, dmg: game.bosses.dmg("light", 1.2), life: 2, source: "Stinger fan", dt: () => b.dt};
  sfx(game, "queen_fan", b);
  yield* coneFan(game, b, o);
  yield 0.3;
  if (b.phase >= 2) { yield* coneFan(game, b, {...o, count: FAN.count - 2, spread: FAN.spread * 0.6, warn: 0.6, speed: FAN.speed * 1.1}); yield 0.3; }
}

/** Command (generator). The call: she glows, then drones come out around her (never more than DRONES.live alive). */
function* callDrones(b, game) {
  b.hover = false;
  const c = centerOf(b);
  sfx(game, "queen_call", b);
  game.bosses.zones.add({shape: {type: "circle", x: c.x, y: c.y, r: 50}, warn: 0.7, hold: 0.2, color: COLORS.gold, source: "Queen's call", track: z => { const cc = centerOf(b); z.shape.x = cc.x; z.shape.y = cc.y; }});
  yield* during(b, 0.7, () => { b.vx *= 0.9; b.vy *= 0.9; });
  const live = game.enemies.filter(e => e.key === "drone" && !e.dead).length;
  for (let i = 0; i < Math.min(DRONES.count, DRONES.live - live); i++) {
    const a = (i / DRONES.count) * TAU + game.rng.next(), cc = centerOf(b);
    const e = game.spawnEnemy("drone", cc.x + Math.cos(a) * DRONES.ring, cc.y + Math.sin(a) * DRONES.ring + 8, {persistent: true});
    e.fightMinion = true;
  }
  puff(game, c.x, c.y, 16, ["#ffe890", "#ffffff"], 130);
  yield 0.5;
}

/** Command (generator). Sunsap volley: red circles show where the globs land; puddles slow whoever stands in them. */
function* sunsap(b, game) {
  b.hover = false;
  sfx(game, "queen_call", b);
  markAndLob(game, b, "sunsap_glob", {...SAP, color: COLORS.orange, dmg: game.bosses.dmg("light", 1.3), source: "Sunsap"});
  yield* during(b, SAP.warn + SAP.count * 0.35, () => { b.vx *= 0.9; b.vy *= 0.9; });
  yield SAP.flight;
}

/** Command (generator). Phase 3: a ring shows around her, then rings of stingers fly out; each ring is turned half a step so the gaps move. */
function* beeNova(b, game) {
  b.hover = false;
  const c0 = centerOf(b);
  sfx(game, "queen_nova", b);
  game.bosses.zones.add({shape: {type: "circle", x: c0.x, y: c0.y, r: NOVA.radius}, warn: NOVA.warn, hold: 0.15, color: COLORS.red, source: "Bee nova", track: z => { const c = centerOf(b); z.shape.x = c.x; z.shape.y = c.y; }});
  yield* during(b, NOVA.warn, () => { b.vx *= 0.9; b.vy *= 0.9; });
  const base = game.rng.next() * TAU;
  for (let i = 0; i < NOVA.rings; i++) {
    const c = centerOf(b);
    ring(game, b, "stinger", c.x, c.y, NOVA.count, NOVA.speed * (1 + 0.15 * i), {dmg: game.bosses.dmg("light", 1.2), life: 4}, base + (i * TAU) / NOVA.count / 2);
    shockRing(game, c.x, c.y, 60, ["#ffb060", "#ffffff"], 20);
    shake(game, 2, 0.15);
    yield 0.55;
  }
}

/** Command (generator). Phase 3: a curling stream of stingers. A ring shows first; the stream turns one way, then the other. */
function* beeSpiral(b, game) {
  b.hover = false;
  const c0 = centerOf(b), dir = game.rng.sign();
  game.bosses.zones.add({shape: {type: "circle", x: c0.x, y: c0.y, r: NOVA.radius * 0.6}, warn: SPIRAL.warn, hold: 0.15, color: COLORS.red, source: "Bee spiral", track: z => { const c = centerOf(b); z.shape.x = c.x; z.shape.y = c.y; }});
  yield* during(b, SPIRAL.warn, () => { b.vx *= 0.9; b.vy *= 0.9; });
  let a = game.rng.next() * TAU;
  for (let i = 0; i < SPIRAL.shots; i++) {
    const c = centerOf(b);
    for (const arm of [0, Math.PI]) shoot(game, b, "stinger", c.x, c.y, a + arm, SPIRAL.speed * game.bosses.speed(), {dmg: game.bosses.dmg("light", 1.1), life: 3.5});
    a += dir * SPIRAL.turn * (i < SPIRAL.shots / 2 ? 1 : -1);
    yield SPIRAL.gap;
  }
}

/** Command (generator). Phase 3: dashes that drip sunsap behind her. */
function* rageDash(b, game) {
  b.hover = false;
  for (let i = 0; i < RAGE.dashes; i++) {
    sfx(game, "queen_charge", b);
    const st = {drip: 0};
    const side = i % 2 === 0 ? b.ai.side : -b.ai.side;
    yield* lineDash(game, b, dashOptions(b, {warn: DASH.warn[2], color: COLORS.red, source: "Rage dash", time: DASH.time * 1.2, steer: (e, dt) => lineUp(game, b, side, dt), onFrame: c => {
      st.drip -= b.dt;
      if (st.drip <= 0) { st.drip = RAGE.drip; shoot(game, b, "sunsap_glob", c.x, c.y, Math.PI / 2, 40, {dmg: game.bosses.dmg("light", 1.2), life: 2}); }
    }}));
    yield 0.2;
  }
}

// ---------------------------------------------------------------- drawing

/** Command. Draw the queen (wing frames, a shield while armored) and the guards' link lines. */
function draw(batch, game, b, time) {
  const c = centerOf(b), alpha = b.alpha ?? 1, frame = Math.floor(time * FRAME_HZ) % FRAMES, flash = b.flash > 0 ? 0.85 : 0;
  batch.glow(c.x, c.y, 80, [...LIGHT[b.phase - 1].map(v => v * 1.8), 0.4 * alpha]);
  batch.draw(`boss_amberwing_${b.phase}_${frame}`, c.x, c.y + Math.sin(time * 3) * 2, {w: SPRITE.w, h: SPRITE.h, flip: b.facing < 0, flash, color: [1, 1, 1, alpha]});
  if (b.armored()) batch.draw("boss_amberwing_shield", c.x, c.y, {w: SHIELD_SPRITE, h: SHIELD_SPRITE, color: [1, 1, 1, 0.55 + 0.2 * Math.sin(time * 6)], add: true});
  game.bosses.drawFx(batch, time);
}

/** Command. Draw one guard. */
function drawGuard(batch, g, time) {
  const c = centerOf(g);
  batch.draw(`boss_guard_${Math.floor(time * FRAME_HZ) % 2}`, c.x, c.y, {w: GUARD_SPRITE, h: GUARD_SPRITE, flash: g.flash > 0 ? 0.85 : 0, flip: g.facing < 0});
}
