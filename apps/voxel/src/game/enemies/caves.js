/**
 * Cave creatures of the underground layers: gloombat (a cave bat that roosts in some dark, roomy caves and keeps away from you and from light), mudmaw (a burrower), dripfang (an icicle that drops),
 * magmaleaper (a lava hopper), cavefin (a flooded-cave eel) and snarevine (a rooted lasher). Spawn rules live in enemies/index.js.
 */
import {blk, limb, stalk, inRange, touching, arrived, hurtPlayer, yankPlayer, puff, say, go, warn, steer, drive, hover, sees, eye, wander, progress, bump, heading, offView, frontSpot} from "./kit.js";
import {isWaterId} from "../animals.js";

const DIRT = [0.45, 0.35, 0.22], FROST = [0.75, 0.9, 1], LAVA = [1, 0.5, 0.15];

/** Query. y of the lowest solid block above (x, y, z) within `reach` blocks, or -1. */
function ceilingAbove(world, x, y, z, reach) {
  for (let k = 1; k <= reach; k++) if (world.getBlock(Math.floor(x), Math.floor(y) + k, Math.floor(z)) > 0) return Math.floor(y) + k;
  return -1;
}

/* ---------- gloombat: a cave bat. It roosts upside down on the ceiling of some dark, roomy caves (see `batRoost`). When you or a light come near
   it flits off in jerky turns, keeps its distance, flies toward the darker side, and settles on a ceiling again once it is dark and quiet. It does not
   hunt you: at most a rare, weak nip when you corner one face to face ---------- */
const BAT = {wake: 5, dark: 4, flitSpeed: 3.2, fleeSpeed: 5, turn: [0.25, 0.6], keep: 3, scare: 8, flight: [6, 8], settle: 4, climb: 2.4, cling: 10, probe: 3,
  probes: 6, nipReach: 0.9, nipRate: 0.1, nipDamage: 1, nipKnock: 1.5, nipRest: 4, nipFlee: 3, cone: 0.8, swarm: [2, 4]};
/** Where bats roost: the share of cave regions that have them, the region size (blocks across, blocks high), how much of the space around must be
 * open air (share of samples), the least ceiling height (blocks) and the sample box (half-width, height, step). Not all caves have bats. */
const ROOST = {share: 0.35, cell: 32, cellY: 16, open: 0.5, ceiling: 4, half: 4, up: 4, step: 2};

/** Pure function. FNV-1a hash of a string, as an unsigned 32-bit integer. @example seedHash("penguin") === seedHash("penguin") // true */
export function seedHash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Pure function. A number in [0, 1) fixed by a seed and three integers. @example cellHash(1, 2, 3, 4) === cellHash(1, 2, 3, 4) // true */
export function cellHash(seed, i, j, k) {
  let h = (seed ^ Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(k, 1440662683)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/**
 * Pure function. Whether the cave region holding a cell is one where bats live (ROOST.share of the regions, ROOST.cell x ROOST.cellY x ROOST.cell
 * blocks each, fixed by the world seed).
 *
 * @example [...Array(400).keys()].filter(i => roostRegion(7, i * 32, 0, 0)).length // about 140 (35 %)
 */
export const roostRegion = (seed, x, y, z) => cellHash(seed, Math.floor(x / ROOST.cell), Math.floor(y / ROOST.cellY), Math.floor(z / ROOST.cell)) < ROOST.share;

/**
 * Nests (owner msg 293: monsters "in local areas, not spread evenly"). A cave region is one block of NEST.cell x NEST.cellY x NEST.cell; NEST.share of the regions hold a nest,
 * fixed by the world seed, and a nest holds one kind of monster (crawler pack, stalker lair or brute camp, by NEST.kinds weight). Inside it most spawns are that kind
 * (enemies/index.js `caveEnemy`); outside it caves keep their old pools, so a nest is something you come to and leave.
 */
export const NEST = {share: 0.1, cell: 40, cellY: 20, salt: 7717, kindSalt: 0x5bd1e995, kinds: [["cave_crawler", 0.3], ["dusk_stalker", 0.25], ["bruntusk", 0.2], ["delver_worm", 0.15], ["gloam_slug", 0.1]]};

/**
 * Pure function. The kind of monster that nests in the cave region holding a cell, or null (most regions hold none).
 *
 * @param {number} seed - seedHash of the world seed @example nestKind(7, 0, 0, 0) === nestKind(7, 5, 3, 9) // true (one region)
 * @example [...Array(500).keys()].filter(i => nestKind(7, i * 40, 0, 0)).length // about 50 (10 %)
 */
export function nestKind(seed, x, y, z) {
  const i = Math.floor(x / NEST.cell), j = Math.floor(y / NEST.cellY), k = Math.floor(z / NEST.cell);
  if (cellHash(seed ^ NEST.salt, i, j, k) >= NEST.share) return null;
  let roll = cellHash(seed ^ NEST.kindSalt, i, j, k);
  for (const [kind, w] of NEST.kinds) if ((roll -= w) < 0) return kind;
  return NEST.kinds.at(-1)[0];
}

/**
 * Query. Whether bats may roost at a cave floor spot: a bat region (roostRegion), dark (no lamp or daylight above BAT.dark), and roomy (at least
 * ROOST.open of the space around is air, and the ceiling is at least ROOST.ceiling blocks up).
 * @param {number} x @param {number} y @param {number} z - the air cell above the floor
 */
export function batRoost(world, x, y, z) {
  if (!roostRegion(seedHash(String(world.seed)), x, y, z)) return false;
  const l = world.getLight(x, y, z);
  if (l.block > BAT.dark || l.sky > BAT.dark) return false;
  const c = ceilingAbove(world, x, y, z, BAT.cling);
  if (c >= 0 && c - y < ROOST.ceiling) return false;
  let open = 0, all = 0;
  for (let dy = 0; dy <= ROOST.up; dy += ROOST.step) for (let dz = -ROOST.half; dz <= ROOST.half; dz += ROOST.step) for (let dx = -ROOST.half; dx <= ROOST.half; dx += ROOST.step) {
    all++; if (world.getBlock(x + dx, y + dy, z + dz) === 0) open++;
  }
  return open / all >= ROOST.open;
}

/** Query. Heading (yaw) toward the darkest open cell among a few random headings `reach` blocks away, or null when none is open. */
function darkest(world, b, reach, probes) {
  let best = null, bestLight = Infinity;
  for (let i = 0; i < probes; i++) {
    const yaw = Math.random() * Math.PI * 2, x = Math.floor(b.x - Math.sin(yaw) * reach), y = Math.floor(b.y + b.h / 2), z = Math.floor(b.z - Math.cos(yaw) * reach);
    if (world.getBlock(x, y, z) !== 0) continue;
    const l = world.getLight(x, y, z), v = Math.max(l.block, l.sky);
    if (v < bestLight) { best = yaw; bestLight = v; }
  }
  return best;
}

const gloombat = {
  def: {name: "Gloombat", size: [0.8, 0.5], health: 4, speed: BAT.flitSpeed, fly: true, cap: 8, swarm: BAT.swarm, blood: [0.4, 0.3, 0.5],
    drops: [["bat_wing", 1, 2, 0.6]], snd: {idle: "foe_screech", hurt: "foe_screech", die: "foe_screech"}},
  model: () => [
    blk("body", "root", [0.26, 0.22, 0.36], [0, 0.17, 0], "#7a6458"), blk("head", "body", [0.22, 0.2, 0.2], [0, 0.04, -0.26], "#8a7466"), // warm brown fur: it shows against dark stone
    blk("eyeL", "head", [0.06, 0.06, 0.03], [-0.05, 0.02, -0.11], "#ffd27a", {glow: true}), blk("eyeR", "head", [0.06, 0.06, 0.03], [0.05, 0.02, -0.11], "#ffd27a", {glow: true}),
    blk("earL", "head", [0.05, 0.13, 0.04], [-0.07, 0.15, 0], "#c89a8a"), blk("earR", "head", [0.05, 0.13, 0.04], [0.07, 0.15, 0], "#c89a8a"),
    blk("wingL", "body", [0.6, 0.02, 0.34], [-0.15, 0.05, 0], "#5a4650", {}), blk("wingR", "body", [0.6, 0.02, 0.34], [0.15, 0.05, 0], "#5a4650", {}),
    blk("edgeL", "wingL", [0.6, 0.025, 0.05], [0, 0, -0.17], "#d8c0b0"), blk("edgeR", "wingR", [0.6, 0.025, 0.05], [0, 0, -0.17], "#d8c0b0"), // pale wing edges
  ],
  ai(a) {
    const {m, dt, dist} = a, b = m.body, T = BAT, p = a.ctx.player, world = a.mobs.world;
    if (!m.init) { // roost on the ceiling above the spawn spot, when there is one
      m.init = true;
      const c = ceilingAbove(world, b.x, b.y, b.z, T.cling);
      if (c >= 0) { b.y = c - b.h; go(m, "hang", 1e9); } else go(m, "flit", T.flight[0]);
    }
    const near = Math.hypot(dist, p.y - b.y);
    const lit = world.getLight(Math.floor(b.x), Math.floor(b.y + b.h / 2), Math.floor(b.z)).block > T.dark;
    const scared = m.fleeTimer > 0 || (a.ctx.lamp > 0 && near < a.ctx.lamp) || lit;
    if (m.state === "hang") {
      b.vx = b.vy = b.vz = 0; m.speedNow = 0;
      if (scared || (near < T.wake && !p.dead) || m.provoked > 0) { go(m, "flit", T.flight[0] + Math.random() * T.flight[1]); m.turn = 0; say(a, "foe_screech", 0.35); }
      return true;
    }
    if (m.state === "flit" && m.timer <= 0 && !scared) go(m, "settle", T.settle);
    if (m.state === "settle") {
      const c = ceilingAbove(world, b.x, b.y, b.z, T.cling);
      if (c < 0 || scared || m.timer <= 0) go(m, "flit", T.flight[0] + Math.random() * T.flight[1]);
      else {
        steer(a, m.dir, 0, {fly: true}); b.vy = T.climb;
        if (b.y + b.h > c - 0.15) { b.y = c - b.h; b.vx = b.vy = b.vz = 0; go(m, "hang", 1e9); return true; }
        return drive(a, {gravity: 0, drag: 1, jump: 0});
      }
    }
    m.turn = (m.turn ?? 0) - dt;
    if (m.turn <= 0 || b.hitWall) { // a jerky new heading: away from the player when close or scared, else toward the darker side
      m.turn = T.turn[0] + Math.random() * T.turn[1];
      const away = heading(b.x - p.x, b.z - p.z) + (Math.random() - 0.5) * 1.6;
      m.dir = near < T.keep || (scared && near < T.scare) ? away : darkest(world, b, T.probe, T.probes) ?? Math.random() * Math.PI * 2;
      m.climb = (Math.random() - 0.5) * T.climb;
    }
    if (near < T.nipReach && !p.dead && m.cooldown <= 0 && offView(p, b) < T.cone && Math.random() < dt * T.nipRate) {
      m.cooldown = T.nipRest; hurtPlayer(a, T.nipDamage, T.nipKnock, "gloombat"); say(a, "foe_screech", 0.5); m.fleeTimer = T.nipFlee;
    }
    steer(a, m.dir, scared ? T.fleeSpeed : T.flitSpeed, {fly: true});
    hover(a, b.y + m.climb, {gain: 1.5, max: 2});
    return drive(a, {gravity: 0, drag: 0.3, jump: 0});
  },
  anim(m, {set, g}) {
    const hang = m.state === "hang";
    const f = hang ? 1.3 : Math.sin(m.age * 24 + Math.sin(m.age * 3 + m.id) * 2) * 0.9;
    set("wingL", 0, 0, hang ? -1.3 : f); set("wingR", 0, 0, hang ? 1.3 : -f);
    g.rotation.x = hang ? Math.PI : 0;
    g.rotation.z = hang ? 0 : Math.sin(m.age * 5 + m.id) * 0.3;
    if (hang) g.position.y += m.body.h; // upside down it turns about its feet: lift it so it touches the ceiling
  },
};

/* ---------- mudmaw: lies buried under a mound; shakes the dirt (the tell), springs up and bites, then sinks again ---------- */
const MAW = {wake: 5.5, rise: 0.7, chase: 6, bite: 1.5, damage: 5, knock: 6, every: 1.2, sink: 0.6, speed: 3, buried: 0.3, giveUp: 14};
const mudmaw = {
  def: {name: "Mudmaw", size: [0.9, 0.7], health: 18, speed: MAW.speed, hostile: true, blood: DIRT, cap: 3,
    drops: [["grub_oil", 1, 2, 0.8], ["clay", 1, 2, 0.3]], snd: {idle: "foe_squelch", hurt: "foe_squelch", die: "foe_squelch"}},
  model: () => [
    blk("mound", "root", [1.1, 0.22, 1.1], [0, 0.11, 0], "#4a3a28"),
    blk("body", "root", [0.8, 0.5, 0.9], [0, 0.35, 0], "#7a6a42"),
    blk("jawU", "body", [0.7, 0.14, 0.5], [0, 0.06, -0.5], "#8a7a52"), blk("jawL", "body", [0.66, 0.1, 0.46], [0, -0.14, -0.5], "#6a5a38"),
    blk("teeth", "body", [0.6, 0.06, 0.04], [0, -0.04, -0.72], "#f0ead8"),
    blk("eyeL", "body", [0.1, 0.1, 0.06], [-0.22, 0.2, -0.36], "#ffe070", {glow: true}), blk("eyeR", "body", [0.1, 0.1, 0.06], [0.22, 0.2, -0.36], "#ffe070", {glow: true}),
  ],
  ai(a) {
    const {m, dist, toP} = a, b = m.body, T = MAW;
    if (!m.state || m.state === "idle" || m.state === "walk") go(m, "buried", 0);
    if (m.state === "buried") {
      steer(a, 0, 0, {face: false});
      if ((dist < T.wake && inRange(a, T.wake) && Math.abs(a.ctx.player.y - b.y) < 2.5) || m.provoked > 0) { go(m, "rise", T.rise); warn(m, T.rise); say(a, "foe_squelch"); }
    } else if (m.state === "rise") {
      steer(a, 0, 0, {face: false}); a.face(toP);
      if (m.timer <= 0) { go(m, "chase", T.chase); b.vy = 5; b.onGround = false; puff(a, DIRT, 14, 2.5, 0.12, 0.7, 6, 0.1); say(a, "foe_lunge"); }
    } else if (m.state === "chase") {
      steer(a, toP, T.speed);
      if (touching(a, T.bite) && m.cooldown <= 0) { m.cooldown = T.every; hurtPlayer(a, T.damage, T.knock, "mudmaw"); m.bite = 0.3; say(a, "foe_lunge"); }
      if (m.timer <= 0 || dist > T.giveUp) go(m, "sink", T.sink);
    } else if (m.state === "sink") { steer(a, 0, 0, {face: false}); if (m.timer <= 0) { go(m, "buried", 0); puff(a, DIRT, 8, 1.5, 0.1, 0.5, 5, 0.1); } }
    m.bite = Math.max(0, (m.bite ?? 0) - a.dt);
    return drive(a, {jump: 0});
  },
  /** A buried mudmaw takes only a share of a blow (the dirt on top). */
  hurt: (m, amount) => m.state === "buried" || m.state === "sink" ? amount * MAW.buried : amount,
  anim(m, {P, g}) {
    const hidden = m.state === "buried" || m.state === "sink";
    if (P.body) P.body.visible = !hidden;
    const shake = m.state === "rise" ? Math.sin(m.age * 50) * 0.06 : 0;
    if (P.mound) { P.mound.visible = m.state !== "chase"; P.mound.position.x = shake; P.mound.scale.y = m.state === "rise" ? 1 + bump(progress(m.timer, MAW.rise)) * 0.8 : 1; }
    const bite = m.state === "chase" ? (m.bite > 0 ? 0.6 : Math.sin(m.age * 6) * 0.15) : 0;
    if (P.jawL) P.jawL.rotation.x = bite;
    g.rotation.x = 0;
  },
};

/* ---------- dripfang: an icicle that hangs over the path, drops when you walk under it, then crawls after you ---------- */
const FANG = {trigger: 2.2, fall: 34, dropDamage: 6, crawlSpeed: 3.4, bite: 1.3, biteDamage: 3, knock: 4, every: 1.2, cling: 12, sight: 14, reach: 0.9};
/** Turn (radians, about x) that lays the hanging body down to crawl. */
const FANG_LYING = Math.PI / 2;
const dripfang = {
  def: {name: "Dripfang", size: [0.5, 1.2], health: 10, speed: FANG.crawlSpeed, hostile: true, light: 3, blood: FROST, cap: 5,
    drops: [["frost_fang", 1, 1, 0.8], ["frostgem", 1, 1, 0.1]], snd: {idle: "foe_chime", hurt: "foe_crack", die: "foe_crack"}},
  model: () => [
    blk("body", "root", [0.3, 0.8, 0.3], [0, 0.6, 0], "#bfe6ff"), blk("tip", "body", [0.18, 0.4, 0.18], [0, -0.55, 0], "#e4f6ff"),
    blk("eyeL", "body", [0.06, 0.06, 0.03], [-0.07, 0.2, -0.16], "#101a40"), blk("eyeR", "body", [0.06, 0.06, 0.03], [0.07, 0.2, -0.16], "#101a40"),
    blk("fangL", "body", [0.04, 0.12, 0.04], [-0.06, 0.08, -0.16], "#ffffff"), blk("fangR", "body", [0.04, 0.12, 0.04], [0.06, 0.08, -0.16], "#ffffff"),
    ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z], i) => limb(`leg${i}`, "root", [0.06, 0.2, 0.06], [x * 0.14, 0.2, z * 0.16], "#9acaf0")),
  ],
  ai(a) {
    const {m, toP} = a, b = m.body, T = FANG, p = a.ctx.player;
    if (!m.init) {
      m.init = true;
      const c = ceilingAbove(a.mobs.world, b.x, b.y, b.z, T.cling);
      if (c >= 0) { b.y = c - b.h; go(m, "hang", 1e9); } else go(m, "crawl", 0);
    }
    if (m.state === "hang") {
      b.vx = b.vy = b.vz = 0; m.speedNow = 0;
      if (Math.hypot(p.x - b.x, p.z - b.z) < T.trigger && p.y < b.y && !p.dead || m.provoked > 0) { go(m, "fall", 3); warn(m, 0.25); say(a, "foe_crack"); }
      return true;
    }
    if (m.state === "fall") {
      steer(a, 0, 0, {face: false});
      if (touching(a, T.reach, 1.3) && !m.struck) { m.struck = true; hurtPlayer(a, T.dropDamage, 3, "dripfang"); }
      if (b.onGround) { go(m, "crawl", 0); puff(a, FROST, 12, 2, 0.08, 0.6, 5, 0.05); say(a, "foe_crack"); }
      return drive(a, {gravity: T.fall, jump: 0});
    }
    if (inRange(a, T.sight)) {
      steer(a, toP, T.crawlSpeed);
      if (touching(a, T.bite) && m.cooldown <= 0) { m.cooldown = T.every; hurtPlayer(a, T.biteDamage, T.knock, "dripfang"); say(a, "foe_hiss"); }
    } else wander(a, 6, 1.2);
    return drive(a, {jump: 5});
  },
  anim(m, {P, set, g, swing}) {
    const crawl = m.state === "crawl" || m.state === "idle" || m.state === "walk";
    // crawling: the body lies down with its wide, eyed end forward (-z) and the face up, the tip trailing behind (turned half a turn about its own length first, then laid down)
    if (P.body) { P.body.rotation.set(crawl ? FANG_LYING : 0, 0, crawl ? Math.PI : 0); P.body.position.y = crawl ? 0.35 : 0.6; }
    for (let i = 0; i < 4; i++) { const leg = P[`leg${i}`]; if (leg) { leg.visible = crawl; leg.rotation.x = i % 2 ? swing : -swing; } }
    if (m.state === "hang") g.position.y += 0;
  },
};

/* ---------- magmaleaper: a boulder of cooling lava. It glows white before each leap and the landing hurts ---------- */
const LEAPER = {sight: 16, crouch: 0.55, speed: 7.5, up: 9, range: 9, shock: 2.4, damage: 5, knock: 8, recover: 1.1, wander: 1.4};
const magmaleaper = {
  def: {name: "Magmaleaper", size: [0.8, 0.8], health: 20, speed: LEAPER.wander, hostile: true, light: 9, fireproof: true, blood: LAVA, cap: 3, weight: 0.5,
    drops: [["cinder_scale", 1, 3, 0.9], ["slag_chunk", 1, 2, 0.6]], snd: {idle: "foe_squelch", hurt: "foe_crack", die: "foe_roar"}},
  model: () => [
    blk("body", "root", [0.8, 0.6, 0.8], [0, 0.5, 0], "#3a2a2a"),
    blk("crackA", "body", [0.6, 0.05, 0.1], [0, 0.3, 0.1], "#ff6a1a", {glow: true}), blk("crackB", "body", [0.1, 0.5, 0.05], [0.2, 0, -0.41], "#ff8a2a", {glow: true}),
    blk("belly", "body", [0.5, 0.2, 0.5], [0, -0.28, 0], "#ff5a10", {glow: true}),
    blk("eyeL", "body", [0.12, 0.08, 0.04], [-0.2, 0.12, -0.41], "#fff0a0", {glow: true}), blk("eyeR", "body", [0.12, 0.08, 0.04], [0.2, 0.12, -0.41], "#fff0a0", {glow: true}),
    blk("maw", "body", [0.4, 0.06, 0.04], [0, -0.06, -0.41], "#ff9a3a", {glow: true}),
    limb("legL", "root", [0.24, 0.3, 0.3], [-0.28, 0.3, 0], "#2a1a1a"), limb("legR", "root", [0.24, 0.3, 0.3], [0.28, 0.3, 0], "#2a1a1a"),
  ],
  ai(a) {
    const {m, dist, toP} = a, b = m.body, T = LEAPER;
    if (m.state === "crouch") { steer(a, toP, 0); a.face(toP); if (m.timer <= 0) { go(m, "leap", 2); b.vy = T.up; b.vx = -Math.sin(toP) * T.speed; b.vz = -Math.cos(toP) * T.speed; b.onGround = false; say(a, "foe_lunge"); } }
    else if (m.state === "leap") {
      if (b.onGround && m.timer < 1.8) {
        say(a, "foe_crack"); puff(a, LAVA, 24, 4, 0.12, 0.8, 7, 0.1);
        if (dist < T.shock && Math.abs(a.ctx.player.y - b.y) < 1.4) hurtPlayer(a, T.damage, T.knock, "magmaleaper");
        go(m, "stagger", T.recover); m.stunned = T.recover;
      }
    } else if (m.state === "stagger") { steer(a, toP, 0, {face: false}); if (m.timer <= 0) go(m, "idle", 0.4); }
    else if (inRange(a, T.sight)) {
      steer(a, toP, T.wander);
      if (dist < T.range && b.onGround && m.timer <= 0) { go(m, "crouch", T.crouch); warn(m, T.crouch); say(a, "foe_hiss"); }
    } else wander(a, 8, T.wander);
    if (b.onGround && m.state !== "leap") { b.vx *= 0.7; b.vz *= 0.7; }
    return drive(a, {jump: 0});
  },
  anim(m, {P, set, g}) {
    const air = m.state === "leap" ? 1 : 0;
    set("legL", -0.8 * air); set("legR", -0.8 * air);
    g.scale.y = m.state === "crouch" ? 0.7 : 1;
    const heat = m.state === "crouch" ? 1 + bump(progress(m.timer, LEAPER.crouch)) * 0.5 : 1;
    if (P.belly) P.belly.scale.set(heat, heat, heat);
  },
};

/* ---------- cavefin: an eel of flooded caves. When you wade in it swims round to where you can see it, coils with a hiss and a blink (the tell),
   darts once, and swims off to rest. A glowing lamp and a glowing stripe show it in dark water; the hit box is bigger than the eel ---------- */
const EEL = {sight: 12, ring: 3, wind: 0.8, dart: 0.6, dartSpeed: 7, lurk: 1.4, swim: 2.4, reach: 1.1, damage: 2, knock: 3, rest: 2.5, cone: 1, near: 1.2, dryDamage: 1};
const cavefin = {
  def: {name: "Cavefin", size: [0.9, 0.6], health: 10, speed: EEL.lurk, hostile: true, light: 6, water: true, blood: [0.4, 0.7, 0.9], cap: 3,
    drops: [["eel_skin", 1, 1, 0.7]], snd: {idle: "foe_squelch", hurt: "foe_hurt", die: "foe_squelch"}},
  model: () => [
    blk("body", "root", [0.3, 0.26, 0.6], [0, 0.17, 0], "#3a6a8a"), blk("belly", "body", [0.26, 0.08, 0.56], [0, -0.1, 0], "#9acae0"),
    blk("stripe", "body", [0.08, 0.04, 0.56], [0, 0.14, 0], "#8aeaff", {glow: true}),
    blk("head", "body", [0.28, 0.24, 0.26], [0, 0, -0.42], "#4a7a9a"), blk("eyeL", "head", [0.06, 0.06, 0.04], [-0.1, 0.05, -0.13], "#ffe070", {glow: true}), blk("eyeR", "head", [0.06, 0.06, 0.04], [0.1, 0.05, -0.13], "#ffe070", {glow: true}),
    blk("tail", "body", [0.22, 0.2, 0.4], [0, 0, 0.5], "#3a6a8a"), blk("tailTip", "tail", [0.1, 0.32, 0.3], [0, 0, 0.32], "#5a9aba"),
    blk("lamp", "body", [0.14, 0.14, 0.14], [0, 0.2, -0.2], "#8aeaff", {glow: true}),
  ],
  ai(a) {
    const {m, dist, toP, water, dt} = a, b = m.body, T = EEL, p = a.ctx.player;
    if (!water) { // beached: flops about and suffers
      m.dryTime = (m.dryTime ?? 0) + dt;
      if (m.dryTime > 1) { m.dryTime = 0; m.health -= T.dryDamage; if (m.health <= 0) { a.mobs.kill(m); return true; } }
      if (b.onGround && Math.random() < dt * 2) { b.vy = 4; b.vx = (Math.random() - 0.5) * 3; b.vz = (Math.random() - 0.5) * 3; }
      return drive(a, {jump: 0});
    }
    const world = a.mobs.world;
    const wet = (x, y, z) => isWaterId(world.getBlock(Math.floor(x), Math.floor(y), Math.floor(z)));
    const wading = wet(p.x, p.y + 0.5, p.z) || wet(p.x, p.y + 1.2, p.z); // it only goes for what is in its water
    const hunting = inRange(a, T.sight) && wading, seen = offView(p, b) < T.cone;
    if (m.state === "dart") {
      b.vx = m.aim[0] * T.dartSpeed; b.vy = m.aim[1] * T.dartSpeed; b.vz = m.aim[2] * T.dartSpeed;
      const hit = touching(a, T.reach, 1.5) && m.cooldown <= 0, past = (p.x - b.x) * m.aim[0] + (p.z - b.z) * m.aim[2] < 0;
      if (hit) { m.cooldown = T.rest; hurtPlayer(a, T.damage, T.knock, "cavefin"); say(a, "foe_lunge"); }
      if (hit || past || arrived(a) || m.timer <= 0 || !wet(b.x + m.aim[0], b.y + 0.2, b.z + m.aim[2])) go(m, "back", T.rest);
      return drive(a, {gravity: 0, jump: 0});
    }
    let yaw = m.dir, speed = T.lurk, goalY = b.y;
    if (m.state === "wind") {
      speed = 0; a.face(toP);
      if (!seen || !hunting) go(m, "close", 0); // you looked away or climbed out: no dart from out of sight
      else if (m.timer <= 0) { const d = [p.x - b.x, p.y + 0.6 - b.y, p.z - b.z], len = Math.hypot(...d) || 1; m.aim = d.map(v => v / len); go(m, "dart", T.dart); }
    } else if (m.state === "back") {
      yaw = heading(b.x - p.x, b.z - p.z); speed = T.swim; // swims off after a dart
      if (m.timer <= 0) go(m, "close", 0);
    } else if (hunting) {
      if (m.state !== "close") go(m, "close", 0);
      const s = frontSpot(p, heading(b.x - p.x, b.z - p.z), T.ring, 1);
      yaw = heading(s.x - b.x, s.z - b.z); speed = Math.min(T.swim, Math.hypot(s.x - b.x, s.z - b.z) * 2); goalY = p.y + 0.4;
      if (Math.hypot(s.x - b.x, s.z - b.z) < T.near && seen && dist < T.ring + T.near) { go(m, "wind", T.wind); warn(m, T.wind); say(a, "foe_hiss"); }
    } else if (m.timer <= 0) { go(m, "idle", 2 + Math.random() * 3); m.dir = Math.random() * Math.PI * 2; }
    const ahead = [b.x - Math.sin(yaw) * 1.2, b.y + 0.2, b.z - Math.cos(yaw) * 1.2];
    if (!wet(...ahead)) { speed = 0; if (!hunting) m.dir += Math.PI / 2; }
    steer(a, yaw, speed, {fly: true, face: m.state !== "wind"});
    hover(a, wet(b.x, goalY + 0.2, b.z) ? goalY : b.y, {gain: 2, max: 3});
    return drive(a, {gravity: 0, drag: 0.8, jump: 0});
  },
  anim(m, {P, set, g}) {
    const coil = m.state === "wind";
    const wag = coil ? 0.9 : Math.sin(m.age * (m.state === "dart" ? 22 : 8) + m.id) * 0.5; // the tell: the tail curls round and holds
    set("tail", 0, wag, 0); set("tailTip", 0, wag * 1.4, 0); set("body", 0, wag * -0.2, 0);
    g.rotation.x = clamp01(-m.body.vy * 0.1);
  },
};
const clamp01 = v => Math.max(-0.5, Math.min(0.5, v));

/* ---------- snarevine: a rooted vine. It coils (a clear tell) and lashes out, pulling you toward its roots ---------- */
const VINE = {sight: 7, coil: 0.8, damage: 4, pull: 7, every: 2.6, reach: 7.5};
const snarevine = {
  def: {name: "Snarevine", size: [0.6, 1.6], health: 14, speed: 0, hostile: true, light: 4, blood: [0.3, 0.6, 0.25], cap: 4, weight: 0, step: 0,
    drops: [["berries", 1, 3, 0.8], ["fiber", 1, 2, 0.3]], snd: {idle: "foe_hiss", hurt: "foe_squelch", die: "foe_squelch"}},
  model: () => [
    stalk("stem", "root", [0.2, 0.9, 0.2], [0, 0, 0], "#3a7a3a"), stalk("stem2", "stem", [0.16, 0.6, 0.16], [0, 0.9, 0], "#4a8a42", {rot: [-0.3, 0, 0]}),
    blk("bulb", "stem2", [0.46, 0.36, 0.46], [0, 0.66, 0], "#a03a5a"), blk("maw", "bulb", [0.3, 0.1, 0.04], [0, -0.02, -0.24], "#2a0a14"),
    blk("berryA", "bulb", [0.1, 0.1, 0.1], [-0.18, 0.2, 0.1], "#ffd870", {glow: true}), blk("berryB", "bulb", [0.1, 0.1, 0.1], [0.16, 0.2, -0.08], "#ffd870", {glow: true}),
    stalk("leafL", "stem", [0.4, 0.04, 0.2], [-0.12, 0.3, 0], "#2a6a30", {rot: [0, 0, 0.5]}), stalk("leafR", "stem", [0.4, 0.04, 0.2], [0.12, 0.3, 0], "#2a6a30", {rot: [0, 0, -0.5]}),
    blk("whip", "bulb", [0.08, 0.08, 6], [0, 0, -3.1], "#4a9a3a"), blk("whipTip", "whip", [0.2, 0.2, 0.2], [0, 0, -3.05], "#a03a5a"),
  ],
  ai(a) {
    const {m, dist, toP} = a, T = VINE;
    a.face(toP); steer(a, 0, 0, {face: false});
    if (m.state === "coil") { if (m.timer <= 0) { say(a, "foe_lunge"); if (dist < T.reach && sees(a, eye(a, 0.9))) yankPlayer(a, T.damage, T.pull, "snarevine"); go(m, "lash", 0.35); } }
    else if (m.state === "lash") { if (m.timer <= 0) go(m, "idle", T.every); }
    else if (inRange(a, T.sight) && m.timer <= 0 && sees(a, eye(a, 0.9))) { go(m, "coil", T.coil); warn(m, T.coil); say(a, "foe_hiss"); }
    return drive(a, {jump: 0, step: 0});
  },
  anim(m, {P, set}) {
    const coil = m.state === "coil" ? progress(m.timer, VINE.coil) : 0;
    set("stem", Math.sin(m.age * 1.5 + m.id) * 0.08 - coil * 0.4);
    if (P.stem2) P.stem2.rotation.x = -0.3 + (m.state === "coil" ? coil * 0.9 : m.state === "lash" ? -0.5 : 0);
    if (P.whip) P.whip.visible = m.state === "lash";
    if (P.bulb) P.bulb.scale.set(1 + coil * 0.3, 1 + coil * 0.3, 1 + coil * 0.3);
  },
};

export const CAVE_ENEMIES = {gloombat, mudmaw, dripfang, magmaleaper, cavefin, snarevine};
