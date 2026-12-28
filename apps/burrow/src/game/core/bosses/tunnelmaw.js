/**
 * Tunnelmaw, the Burrowing Wyrm (boss 2, tier 2). A 24-segment worm (head, 22 body segments, tail) that swims through earth. The segments are separate
 * `part` entities that follow the head's path; a hit on any segment is subtracted from the head's hit points (body segments take only BODY_DAMAGE_TAKEN of a hit,
 * so the head is the target). Anything buried in solid tiles cannot be hurt and does not hurt: it is drawn as a faint silhouette so the player can read where it is.
 *
 *   Phase 1: swims in waves under the player (hittable whenever it is above the floor) (dust and rumble on the floor above it); ERUPTION: a dust column marks the hole (1 s), the wyrm bursts out in an arc and dives back
 *            into the marked landing spot. Double eruption from both sides.
 *   Phase 2: ACID SPIT (the head rises out of the floor, a cone shows the aim, three lobbed globs leave acid pools); COIL (an arch of worm circles the player; the middle
 *            is safe until the squeeze marker closes: leave through the gap).
 *   Phase 3: TREMOR (the head rears up, then slams the floor: shock waves run along the ground in both directions, jump them), faster everything.
 *
 * sfx keys: maw_rumble, maw_erupt, maw_spit, maw_slam, maw_coil.
 */
import {centerOf, playerCenter, floorUnder, makeEntity, sharePool, stepScript, during, rest, pickWeighted, markAndLob, groundWave, steerFlying, sfx, shake, puff} from "./helpers.js";

const SEGMENTS = 24, SPACING = 17;  // head + 22 body + tail; px between segment centres along the path
const TRAIL_STEP = 2;  // px between stored path points
const HEAD = {w: 30, h: 30}, BODY = {w: 24, h: 24}, TAIL = {w: 18, h: 18};
const BODY_DAMAGE_TAKEN = 0.6;  // share of a hit that lands when a body segment is struck
const LURK_MEAN = 20, LURK_SWING = 90, LURK_HZ = 1.7, LURK_SPEED = 230;  // the lurking worm swims in waves: mean px below the floor, wave height px, rad/s, px/s (it is hittable while above the floor)
const BURY_DEPTH = 150;  // px below the floor where eruptions start
const ERUPT_SPEED = 860, ERUPT_GRAVITY = 1100, ERUPT_DRIFT = 130;  // px/s launch speed, px/s^2, px/s sideways (the arc's slant)
const ERUPT_WARN = [1.0, 0.85, 0.7], ERUPT_COLUMN = 54, LAND_RADIUS = 42;  // seconds per phase, px
const SPIT_RISE = 95, SPIT_RISE_TIME = 0.45, SPIT_STANDOFF = 190, SPIT_GLOBS = 3, SPIT_SPREAD = 70, SPIT_GAP = 0.35;  // px above the floor, seconds, px from the player, count, px between globs' targets, seconds between globs (matches the stagger of markAndLob)
const SPIT_WARN = 0.8, SPIT_FLIGHT = 0.9, SPLASH_RADIUS = 30, RISE_WARN = 0.8, RISE_RADIUS = 40;  // seconds the red circle shows, seconds a glob flies, px
const SIDE_MARGIN = 60, DIVE_TIME = 0.5, DIVE_SPEED = 320, GREEN = [0.7, 0.9, 0.3];  // px from the arena wall, seconds and px/s of the dive back under
const COIL_RADIUS = 150, COIL_SPEED = 2.1, COIL_TIME = 3.0, COIL_WARN = 0.9, SQUEEZE_RADIUS = 80;  // px, rad/s, seconds
const TREMOR_RISE = 150, TREMOR_COUNT = 3, TREMOR_WARN = 1.0, WAVE_SPEED = 280;  // px, slams in a row, seconds, px/s
const BURIED_MUL = 1;  // contact damage share while swimming or diving: any exposed part of the worm hurts like a hit
const REST = [0.9, 0.6, 0.4];  // seconds of lurking between attacks per phase
const DUST = ["#a08868", "#c8b090", "#7a5a38"];
const SPRITE_HEAD = 44, SPRITE_BODY = 32, SPRITE_TAIL = 26, SILHOUETTE = [0.45, 0.4, 0.35, 0.38], HEADING_LOOKBACK = 4;  // trail points behind the head used for its heading (smooths the turn)

/** Command. Create the wyrm with its head at (x, y) centre px; its segments are queued in `main.parts`. */
export function spawn(game, x, y, def) {
  const dmg = def.damage;
  const head = makeEntity(game, {key: "tunnelmaw", name: def.name, kind: "boss", x, y, ...HEAD, hp: def.hp, defense: def.defense, blood: def.blood});
  Object.assign(head, {def, damage: dmg.heavy, dmgMul: 1, script: null, wait: 0, hover: true, age: 0, ai: {trail: [], mouth: 0, glow: 0, dust: 0}});
  head.parts = Array.from({length: SEGMENTS - 1}, (_, i) => {
    const tail = i === SEGMENTS - 2, size = tail ? TAIL : BODY;
    const seg = makeEntity(game, {key: "tunnelmaw_segment", name: def.name, kind: "part", x, y: y + (i + 1) * SPACING, ...size, hp: 1, defense: def.defense, blood: def.blood});
    seg.damage = dmg.medium; seg.dmgMul = 0.6; seg.index = i + 1; seg.update = (g, dt) => { seg.flash = Math.max(0, seg.flash - dt); };
    seg.draw = () => {};  // the head draws the whole worm so the order is right
    return sharePool(seg, head, BODY_DAMAGE_TAKEN);
  });
  head.update = (g, dt) => update(g, head, dt);
  head.onPhase = (g, n) => { head.ai.glow = 1; if (n === 3) head.ai.wild = true; };
  head.draw = (batch, g, time) => draw(batch, g, head, time);
  resetTrail(head, x, y, 0, 1);
  return head;
}

// ---------------------------------------------------------------- path following

/** Command. Lay the stored path out in a straight line behind the head: `(dx, dy)` is the unit direction from the head toward the tail. */
function resetTrail(b, x, y, dx, dy) {
  const n = Math.ceil((SEGMENTS * SPACING) / TRAIL_STEP) + 2;
  b.ai.trail = Array.from({length: n}, (_, i) => ({x: x + dx * i * TRAIL_STEP, y: y + dy * i * TRAIL_STEP}));
  b.x = x - b.w / 2; b.y = y - b.h / 2;
  placeSegments(b);
}

/** Command. Remember the head's path and put every segment on it, SPACING px apart. Also sets each segment's velocity (for the bot and the draw). */
function placeSegments(b) {
  const trail = b.ai.trail, c = centerOf(b);
  if (!trail.length || Math.hypot(c.x - trail[0].x, c.y - trail[0].y) >= TRAIL_STEP) { trail.unshift({x: c.x, y: c.y}); trail.length = Math.min(trail.length, Math.ceil((SEGMENTS * SPACING) / TRAIL_STEP) + 2); }
  let walked = 0, i = 0, want = SPACING;
  for (const seg of b.parts) {
    while (i < trail.length - 1 && walked + segLen(trail, i) < want) { walked += segLen(trail, i); i++; }
    const a = trail[i], n = trail[Math.min(i + 1, trail.length - 1)], l = segLen(trail, i) || 1, k = (want - walked) / l;
    const nx = a.x + (n.x - a.x) * Math.min(1, k), ny = a.y + (n.y - a.y) * Math.min(1, k);
    seg.vx = (nx - seg.w / 2 - seg.x) * 60; seg.vy = (ny - seg.h / 2 - seg.y) * 60;
    seg.x = nx - seg.w / 2; seg.y = ny - seg.h / 2;
    seg.heading = Math.atan2(a.y - n.y, a.x - n.x);
    want += SPACING;
  }
}

/** Pure function. Length of trail segment i (the gap between point i and i + 1). @example segLen([{x: 0, y: 0}, {x: 3, y: 4}], 0) // 5 */
function segLen(trail, i) { const a = trail[i], n = trail[i + 1]; return n ? Math.hypot(n.x - a.x, n.y - a.y) : 0; }

// ---------------------------------------------------------------- frame

/** Command. One frame: timers, the attack, lurking between attacks, the segments, what is buried. */
function update(game, b, dt) {
  if (b.dead) return;
  b.age += dt;
  b.flash = Math.max(0, b.flash - dt);
  b.ai.glow = Math.max(0, b.ai.glow - dt); b.ai.mouth = Math.max(0, b.ai.mouth - dt * 2);
  stepScript(b, game, dt, nextAttack);
  if (b.hover && !b.dying) lurk(game, b, dt);
  placeSegments(b);
  keepInside(game, b);
  for (const e of [b, ...b.parts]) e.untouchable = buried(game, e);
}

/** Query. Is the entity's centre inside solid tiles? (then it cannot be hurt and cannot hurt) */
function buried(game, e) { return game.world.isSolid(Math.floor((e.x + e.w / 2) / 16), Math.floor((e.y + e.h / 2) / 16)); }

/** Command. Between attacks: swim underground beneath the player, throwing dust up through the floor and rumbling the screen. */
function lurk(game, b, dt) {
  const p = playerCenter(game), floorY = floorUnder(game, p.x), s = game.bosses.speed();
  b.dmgMul = BURIED_MUL;
  steerFlying(b, {x: p.x + Math.sin(b.age * 0.9) * 140, y: floorY + LURK_MEAN + Math.sin(b.age * LURK_HZ) * LURK_SWING}, {accel: 600 * s, max: LURK_SPEED * s}, dt);
  b.ai.dust -= dt;
  if (b.ai.dust <= 0) {
    b.ai.dust = 0.09;
    const c = centerOf(b), fy = floorUnder(game, c.x);
    if (Math.abs(c.x - p.x) < 520) game.particles.burst(c.x, fy, 2, {colors: DUST, speed: 50, life: 0.5, spread: 1.2, angle: -Math.PI / 2, grav: 200});
    if (Math.abs(c.x - p.x) < 260 && game.rng.next() < 0.05) { shake(game, 1.5, 0.15); sfx(game, "maw_rumble", {x: c.x, y: fy}, 0.5); }
  }
}

/** Command. Keep the head inside the arena rectangle (sideways only: it works below the floor). */
function keepInside(game, b) {
  const a = game.bosses.arena();
  if (a) b.x = Math.max(a.x - a.rx, Math.min(a.x + a.rx - b.w, b.x));
}

// ---------------------------------------------------------------- attack choice

const ATTACKS = [
  [[3, eruption], [1.5, doubleEruption]],
  [[2.5, acidSpit], [2.5, coil], [2, eruption]],
  [[3, tremor], [2, doubleEruption], [2, coil]],
];

/** Command (returns a generator). Weighted pick per phase, never the same attack twice in a row, followed by a short lurk. */
function nextAttack(b, game) {
  const pick = pickWeighted(game.rng, ATTACKS[b.phase - 1], b.ai.last);
  b.ai.last = pick;
  const gap = REST[b.phase - 1];
  return (function* () { yield* pick(b, game); yield* rest(b, gap); })();
}

// ---------------------------------------------------------------- attacks

/** Pure function. Where an eruption started at (xl) comes out of the floor and where it comes back down, given the drift direction. @example eruptionSpots(0, 1).emerge // 26 */
export function eruptionSpots(xl, dir) {
  const a = ERUPT_GRAVITY / 2, c = BURY_DEPTH, disc = Math.sqrt(ERUPT_SPEED ** 2 - 4 * a * c);
  const tOut = (ERUPT_SPEED - disc) / (2 * a), tIn = (ERUPT_SPEED + disc) / (2 * a);
  return {emerge: xl + dir * ERUPT_DRIFT * tOut, land: xl + dir * ERUPT_DRIFT * tIn, tOut, tIn};
}

/**
 * Command (generator). One eruption: marker columns for the exit hole (under the player when it locks) and for the landing, then the arc.
 * @param {number} [dir] drift direction (1 right, -1 left); random when omitted
 * @param {number} [offset] px between the player's x and the exit hole
 */
function* eruptOnce(b, game, dir = game.rng.sign(), offset = 0, warn = ERUPT_WARN[b.phase - 1]) {
  b.hover = false;
  const lockSt = {x: playerCenter(game).x + offset}, floorY = floorUnder(game, lockSt.x), d = dir;
  const spots = eruptionSpots(lockSt.x, d);
  const exitX = () => lockSt.x + d * ERUPT_DRIFT * spots.tOut;
  const zones = game.bosses.zones;
  const hole = zones.add({shape: {type: "rect", x: exitX() - ERUPT_COLUMN / 2, y: floorY - 70, w: ERUPT_COLUMN, h: 70}, warn, hold: 0.5, color: [0.85, 0.7, 0.4], source: "Tunnelmaw eruption",
    track: z => { if (z.t < warn - 0.35) { lockSt.x = playerCenter(game).x + offset; z.shape.x = exitX() - ERUPT_COLUMN / 2; } }});
  const land = zones.add({shape: {type: "circle", x: spots.land, y: floorY, r: LAND_RADIUS}, warn: warn + spots.tIn - spots.tOut, hold: 0.4, color: [1, 0.55, 0.25], source: "Tunnelmaw landing",
    track: z => { const s = eruptionSpots(lockSt.x, d); z.shape.x = s.land; }});
  sfx(game, "maw_rumble", {x: exitX(), y: floorY});
  yield* during(b, warn, () => { dustAt(game, exitX(), floorY); shake(game, 1.2, 0.1); });
  // launch from below the marked hole
  const xl = lockSt.x;
  resetTrail(b, xl, floorY + BURY_DEPTH, 0, 1);
  b.dmgMul = 1;
  let vx = d * ERUPT_DRIFT * game.bosses.speed(), vy = -ERUPT_SPEED;
  b.ai.mouth = 1;
  sfx(game, "maw_erupt", {x: xl, y: floorY});
  const total = spots.tIn + 0.15;
  yield* during(b, total, () => {
    const dt = b.dt;
    vy += ERUPT_GRAVITY * dt;
    b.x += vx * dt; b.y += vy * dt;
    if (centerOf(b).y < floorY && game.rng.next() < 0.4) dustAt(game, centerOf(b).x, floorY);
  });
  shake(game, 5, 0.25);
  puff(game, centerOf(b).x, floorY, 14, DUST, 140, {grav: 300});
  hole.done = true; land.done = true;
  b.dmgMul = BURIED_MUL;
  // keep diving until it is well buried
  yield* during(b, 0.5, () => { b.y += 300 * b.dt; });
}

/** Command (generator). Dust and a few rocks thrown up from the floor at x. */
function dustAt(game, x, floorY) { game.particles.burst(x, floorY, 3, {colors: DUST, speed: 90, life: 0.6, spread: 1.4, angle: -Math.PI / 2, grav: 300, size: 3}); }

/** Command (generator). Phase 1 staple: one eruption under the player. */
function* eruption(b, game) { yield* eruptOnce(b, game); }

/** Command (generator). Two arcs back to back, one from each side, the second a little ahead of the first's landing. */
function* doubleEruption(b, game) {
  const dir = game.rng.sign(), warn = ERUPT_WARN[b.phase - 1];
  yield* eruptOnce(b, game, dir, 0, warn);
  yield 0.2;
  yield* eruptOnce(b, game, -dir, 0, Math.max(0.55, warn * 0.8));
}

/** Command (generator). The head rises beside the player; red circles mark where three acid globs will land; the globs are lobbed, the head dives. */
function* acidSpit(b, game) {
  b.hover = false;
  const p0 = playerCenter(game), a = game.bosses.arena(), side = p0.x > a.x ? -1 : 1;
  const x = Math.max(a.x - a.rx + SIDE_MARGIN, Math.min(a.x + a.rx - SIDE_MARGIN, p0.x + side * SPIT_STANDOFF)), floorY = floorUnder(game, x);
  game.bosses.zones.add({shape: {type: "circle", x, y: floorY, r: RISE_RADIUS}, warn: RISE_WARN, hold: 0.3, color: GREEN, source: "Tunnelmaw rises"});
  yield* during(b, RISE_WARN, () => dustAt(game, x, floorY));
  resetTrail(b, x, floorY + BURY_DEPTH, 0, 1);
  sfx(game, "maw_erupt", {x, y: floorY});
  const top = floorY - SPIT_RISE;
  yield* during(b, SPIT_RISE_TIME, k => { b.y = (floorY + BURY_DEPTH) * (1 - k) + top * k - b.h / 2; b.x = x - b.w / 2; });
  b.ai.mouth = SPIT_WARN + SPIT_FLIGHT;
  markAndLob(game, b, "acid", {count: SPIT_GLOBS, spread: SPIT_SPREAD, warn: SPIT_WARN, flight: SPIT_FLIGHT, radius: SPLASH_RADIUS, color: GREEN, dmg: game.bosses.dmg("medium"), source: "Tunnelmaw acid"});
  yield SPIT_WARN + SPIT_FLIGHT + SPIT_GAP * SPIT_GLOBS;
  yield* during(b, DIVE_TIME, () => { b.y += DIVE_SPEED * b.dt; });
}

/** Command (generator). The coil: an arch of worm circles an area around the player; a squeeze marker closes on the middle at the end. */
function* coil(b, game) {
  b.hover = false;
  const p0 = playerCenter(game), floorY = floorUnder(game, p0.x), cx = p0.x, cy = floorY - 20;
  game.bosses.zones.add({shape: {type: "circle", x: cx, y: cy, r: COIL_RADIUS}, warn: COIL_WARN, hold: COIL_TIME + 0.3, color: [0.85, 0.7, 0.4], source: "Tunnelmaw coil"});
  yield* during(b, COIL_WARN, () => dustAt(game, cx + (game.rng.next() - 0.5) * COIL_RADIUS * 2, floorY));
  sfx(game, "maw_coil", {x: cx, y: cy});
  let theta = Math.PI / 2;
  const speed = COIL_SPEED * game.bosses.speed();
  resetTrail(b, cx, cy + COIL_RADIUS, 0, 1);
  b.dmgMul = 1;
  game.bosses.zones.add({shape: {type: "circle", x: cx, y: cy, r: SQUEEZE_RADIUS}, warn: COIL_TIME, hold: 0.25, dmg: game.bosses.dmg("heavy"), kb: 2, color: [1, 0.35, 0.25], source: "Tunnelmaw squeeze"});
  yield* during(b, COIL_TIME, () => {
    theta -= speed * b.dt;
    const x = cx + Math.cos(theta) * COIL_RADIUS, y = cy + Math.sin(theta) * COIL_RADIUS;
    b.x = x - b.w / 2; b.y = y - b.h / 2;
  });
  shake(game, 6, 0.3);
  puff(game, cx, cy, 18, DUST, 160);
  b.dmgMul = BURIED_MUL;
  yield* during(b, 0.6, () => { b.y += 360 * b.dt; });
}

/** Command (generator). Tremor: three slams. Each: a column marks the spot, the head rears up, hangs, then crashes down; ground waves run both ways. */
function* tremor(b, game) {
  b.hover = false;
  const a = game.bosses.arena();
  for (let n = 0; n < TREMOR_COUNT; n++) {
    const p = playerCenter(game), side = n % 2 === 0 ? 1 : -1;
    const x = Math.max(a.x - a.rx + 60, Math.min(a.x + a.rx - 60, p.x + side * (100 + game.rng.next() * 100))), floorY = floorUnder(game, x);
    const warn = TREMOR_WARN * (b.ai.wild ? 0.85 : 1);
    game.bosses.zones.add({shape: {type: "rect", x: x - 36, y: floorY - TREMOR_RISE, w: 72, h: TREMOR_RISE}, warn, hold: 0.3, dmg: game.bosses.dmg("heavy"), kb: 2, color: [1, 0.5, 0.3], source: "Tunnelmaw slam"});
    resetTrail(b, x, floorY + BURY_DEPTH, 0, 1);
    b.dmgMul = BURIED_MUL;
    sfx(game, "maw_rumble", {x, y: floorY});
    const rise = warn * 0.6, top = floorY - TREMOR_RISE;
    yield* during(b, rise, k => { b.x = x - b.w / 2; b.y = (floorY + BURY_DEPTH) * (1 - k) + top * k - b.h / 2; shake(game, 1.5, 0.1); });
    b.ai.glow = 0.5;
    yield warn - rise;
    b.dmgMul = 1;
    yield* during(b, 0.16, k => { b.y = top * (1 - k * k) + (floorY - 12) * k * k - b.h / 2; });
    const impact = {x, y: floorY};
    shake(game, 9, 0.35);
    sfx(game, "maw_slam", impact);
    puff(game, x, floorY, 24, DUST, 200, {grav: 400, size: 4});
    for (const dir of [-1, 1]) groundWave(game, b, "shockwave", x + dir * 18, floorY - 4, dir, WAVE_SPEED * game.bosses.speed(), {dmg: game.bosses.dmg("medium"), life: 2.4});
    b.dmgMul = BURIED_MUL;
    yield* during(b, 0.45, () => { b.y += 330 * b.dt; });
    yield 0.35;
  }
}

// ---------------------------------------------------------------- drawing

/** Command. Draw the whole worm from the tail to the head. Buried parts are faint silhouettes. */
function draw(batch, game, b, time) {
  const p = b.phase, alpha = b.alpha ?? 1;
  const all = [...b.parts].reverse();
  for (const seg of all) {
    const c = centerOf(seg), tail = seg.index === SEGMENTS - 1, hurt = seg.flash > 0 || b.flash > 0 ? 0.85 : 0;
    const key = tail ? `boss_tunnelmaw_tail_${p}` : `boss_tunnelmaw_body_${p}`, size = tail ? SPRITE_TAIL : SPRITE_BODY;
    batch.draw(key, c.x, c.y, {w: size, h: size, rot: seg.heading ?? 0, flash: hurt, color: seg.untouchable ? SILHOUETTE.map((v, i) => (i === 3 ? v * alpha : v)) : [1, 1, 1, alpha]});
  }
  const c = centerOf(b), frame = b.ai.mouth > 0 ? 1 : 0, back = b.ai.trail[Math.min(b.ai.trail.length - 1, HEADING_LOOKBACK)];
  batch.draw(`boss_tunnelmaw_head_${p}_${frame}`, c.x, c.y, {w: SPRITE_HEAD, h: SPRITE_HEAD, rot: Math.atan2(c.y - back.y, c.x - back.x), flash: b.flash > 0 ? 0.85 : 0, color: b.untouchable ? SILHOUETTE : [1, 1, 1, alpha]});
  if (b.ai.glow > 0) batch.glow(c.x, c.y, 50, [1, 0.8, 0.4, b.ai.glow * 0.6]);
  game.bosses.drawFx(batch, time);
}

