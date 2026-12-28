/** Bouncers: shells that do not blow on the first touch. Pogo Bomb hops, Limpet sticks and counts down, Skip Disc skips along the ground. */
import {weapon, launch, blast, bounce, detonate} from "./kit.js";

// Pogo Bomb
const POGO_HOPS = 3;               // hops with a small blast each, then the big one
const POGO_KEEP = 0.85;            // share of speed kept per hop
const POGO_UP = 0.45;              // extra upward speed on each hop, as a share of the speed (so it always springs up)
const POGO_SMALL = blast(22, 14, {kind: "pop"});
const POGO_BIG = blast(44, 48);

// Limpet
const LIMPET_FUSE = 3;             // seconds from sticking to the blast
const LIMPET_BEEP_EVERY = 1;       // seconds between beeps while it counts down
const LIMPET_GRAVITY = 0.8;

// Skip Disc
const DISC_SKIPS = 6;              // skips before it blows
const DISC_KEEP = 0.9;             // speed kept per skip
const DISC_HOP = 0.45;             // share of the rebound height it keeps: low skips
const DISC_FLAT = 0.5;             // a surface whose normal points up less than this (0-1) is a wall: it blows
const DISC_MIN_SPEED = 90;         // px/s: slower than this it has stopped and blows
const DISC_GRAVITY = 0.7;
const DISC_BLAST = blast(26, 22, {kind: "pop"});
const DISC_BIG = blast(40, 38);

/** Command. Hop: reflects the shell off the ground it hit, with extra spring upward, and flags a small blast at the hit point. */
function pogoHit(g, p, h) {
  p.hops = (p.hops ?? 0) + 1;
  if (h.kind === "tank" || p.hops > POGO_HOPS) { g.explode(h.x, h.y, {...POGO_BIG, owner: p.owner, weapon: p.weapon}); return false; }
  bounce(p, h, POGO_KEEP);
  p.vy -= Math.hypot(p.vx, p.vy) * POGO_UP;
  g.explode(h.x, h.y, {...POGO_SMALL, owner: p.owner, weapon: p.weapon});
  g.emit({t: "sfx", name: "boing", x: h.x, y: h.y});
  return true;
}

/** Command. Sticks the Limpet where it hit (to a tank, it rides along) and starts its fuse. */
function limpetHit(g, p, h) {
  if (p.stuck) return true;
  p.stuck = true; p.fixed = true; p.vx = 0; p.vy = 0; p.life = LIMPET_FUSE; p.noTanks = true; p.beepAt = 0;
  if (h.kind === "tank") { p.host = h.tank; p.hostDx = p.x - h.tank.x; p.hostDy = p.y - h.tank.cy; }
  g.emit({t: "stick", x: p.x, y: p.y}); g.emit({t: "sfx", name: "thunk", x: p.x, y: p.y});
  return true;
}

/** Command. Rides on its host tank and beeps once a second while the fuse burns. */
function limpetTick(g, p) {
  if (!p.stuck) return;
  if (p.host?.alive) { p.x = p.host.x + p.hostDx; p.y = p.host.cy + p.hostDy; }
  if (p.life <= LIMPET_FUSE - p.beepAt) { p.beepAt += LIMPET_BEEP_EVERY; g.emit({t: "sfx", name: "beep", x: p.x, y: p.y}); }
}

/** Command. Skip: reflects off ground that faces up, flattening the path; blows on a wall, a tank, or when it runs out of speed or skips. */
function discHit(g, p, h) {
  p.skips = (p.skips ?? 0) + 1;
  const wall = -h.ny < DISC_FLAT, slow = Math.abs(p.vx) < DISC_MIN_SPEED;
  if (h.kind === "tank" || wall || slow || p.skips > DISC_SKIPS) { g.explode(h.x, h.y, {...DISC_BIG, owner: p.owner, weapon: p.weapon}); return false; }
  bounce(p, h, DISC_KEEP);
  p.vy *= DISC_HOP;
  g.explode(h.x, h.y, {...DISC_BLAST, owner: p.owner, weapon: p.weapon});
  g.emit({t: "sfx", name: "zip", x: h.x, y: h.y});
  return true;
}

export default [
  weapon({
    id: "pogobomb", name: "Pogo Bomb", group: "Bouncers", icon: "mdi:heating-coil", rating: 3, sfx: "boing",
    desc: "Springs off the ground three times with a small pop, then the big blast.", ai: {r: 56, dmg: 52},
    fire: (g, tank, aim) => launch(g, tank, aim, {look: "pogo", color: "#6ad0ff", r: 5, trail: "spark", hit: pogoHit}),
  }),
  weapon({
    id: "limpet", name: "Limpet", group: "Bouncers", icon: "mdi:timer-sand", rating: 3, sfx: "thunk",
    desc: "Sticks to whatever it touches, even a tank, and blows three seconds later.", ai: {r: 46, dmg: 60, spreadBonus: 1.1},
    fire: (g, tank, aim) => launch(g, tank, aim, {
      look: "limpet", color: "#ffd23a", r: 5, trail: "smoke", gravMul: LIMPET_GRAVITY, blast: blast(46, 60), expire: detonate, hit: limpetHit, tick: limpetTick,
    }),
  }),
  weapon({
    id: "skipdisc", name: "Skip Disc", group: "Bouncers", icon: "mdi:disc", rating: 3, sfx: "zip",
    desc: "A flat disc that skips along the ground with small pops, then blows.", ai: {r: 50, dmg: 44, spreadBonus: 1.2, carrier: {gravMul: DISC_GRAVITY}},
    fire: (g, tank, aim) => launch(g, tank, aim, {look: "disc", color: "#d9dde6", halo: "#9ad6ff", r: 4, trail: "streak", gravMul: DISC_GRAVITY, hit: discHit}),
  }),
];
